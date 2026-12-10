import { supabase } from './supabaseClient';
import { showToast } from '../components/Toast';

const QUEUE_STORAGE_KEY = 'mirkos_print_queue_v1';
const DEDUP_STORAGE_KEY = 'mirkos_print_dedup_v1';
const LOCK_STORAGE_KEY = 'mirkos_print_queue_lock_v1';

const LOCK_TTL_MS = 15000;
const JOB_COOLDOWN_MS = 250;
const MAX_ATTEMPTS = 20;
const MAX_JOB_AGE_MS = 2 * 60 * 60 * 1000; // 2 horas
const MAX_DEDUP_ENTRIES = 300;

const tabId = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

// Callbacks en memoria para promesas de la sesión actual (no se persisten)
const pendingResolvers = new Map();

let printExecutor = null;
let isProcessing = false;
let retryTimer = null;
let initialized = false;

const readJson = (key, fallback) => {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
        console.error(`Error leyendo ${key}:`, e);
        return fallback;
    }
};

const writeJson = (key, value) => {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
        console.error(`Error escribiendo ${key}:`, e);
    }
};

const getQueue = () => {
    const queue = readJson(QUEUE_STORAGE_KEY, []);
    return Array.isArray(queue) ? queue : [];
};

const saveQueue = (queue) => {
    writeJson(QUEUE_STORAGE_KEY, queue);
};

const getDedupList = () => {
    const list = readJson(DEDUP_STORAGE_KEY, []);
    return Array.isArray(list) ? list : [];
};

const hasDedupKey = (dedupKey) => {
    if (!dedupKey) return false;
    const queue = getQueue();
    if (queue.some(j => j.dedupKey === dedupKey)) return true;
    return getDedupList().includes(dedupKey);
};

const markDedupKey = (dedupKey) => {
    if (!dedupKey) return;
    const list = getDedupList().filter(k => k !== dedupKey);
    list.push(dedupKey);
    if (list.length > MAX_DEDUP_ENTRIES) {
        list.splice(0, list.length - MAX_DEDUP_ENTRIES);
    }
    writeJson(DEDUP_STORAGE_KEY, list);
};

const acquireLock = () => {
    const now = Date.now();
    const lock = readJson(LOCK_STORAGE_KEY, null);
    if (lock && lock.tabId !== tabId && lock.expiresAt > now) {
        return false;
    }
    writeJson(LOCK_STORAGE_KEY, { tabId, expiresAt: now + LOCK_TTL_MS });
    return true;
};

const refreshLock = () => {
    const lock = readJson(LOCK_STORAGE_KEY, null);
    if (!lock || lock.tabId === tabId) {
        writeJson(LOCK_STORAGE_KEY, { tabId, expiresAt: Date.now() + LOCK_TTL_MS });
    }
};

const releaseLock = () => {
    const lock = readJson(LOCK_STORAGE_KEY, null);
    if (lock && lock.tabId === tabId) {
        localStorage.removeItem(LOCK_STORAGE_KEY);
    }
};

const recoverInterruptedJobs = () => {
    const now = Date.now();
    const queue = getQueue();
    let changed = false;

    const cleaned = queue
        .filter(job => {
            const expired = now - (job.createdAt || now) > MAX_JOB_AGE_MS;
            if (expired) changed = true;
            return !expired;
        })
        .map(job => {
            if (job.status === 'printing') {
                changed = true;
                return { ...job, status: 'pending' };
            }
            return job;
        });

    if (changed) {
        saveQueue(cleaned);
    }
};

const finalizeJobMetadata = async (job) => {
    const meta = job?.meta;
    if (!meta) return;

    try {
        if (meta.esAutomatico && meta.numeroPedido) {
            const msg = meta.esAdicional
                ? `🖨️ Agregados de #${meta.numeroPedido} impresos en cocina`
                : `🖨️ Pedido #${meta.numeroPedido} impreso automáticamente`;
            showToast(msg, 'info');
        }

        if (meta.pedidoId && Array.isArray(meta.itemIds) && meta.itemIds.length > 0) {
            await supabase
                .from('pedido_items')
                .update({ impreso: true })
                .in('id', meta.itemIds);

            await supabase
                .from('pedidos')
                .update({ tiene_productos_sin_imprimir: false })
                .eq('id', meta.pedidoId);
        }
    } catch (err) {
        console.error('Error actualizando estado post-impresión:', err);
    }
};

const scheduleNextRun = (delayMs) => {
    if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
    }
    retryTimer = setTimeout(() => {
        retryTimer = null;
        processQueue();
    }, Math.max(50, delayMs));
};

const processQueue = async () => {
    if (isProcessing || !printExecutor) return;

    const queue = getQueue();
    if (queue.length === 0) return;

    if (!acquireLock()) {
        // Otra pestaña está imprimiendo; reintentar luego por si esa pestaña se cerró
        scheduleNextRun(2000);
        return;
    }

    isProcessing = true;

    try {
        while (true) {
            refreshLock();
            const currentQueue = getQueue();
            const now = Date.now();

            // Buscar el primer trabajo pendiente listo para ejecutarse
            const nextIndex = currentQueue.findIndex(
                job => job.status === 'pending' && (job.nextRetryAt || 0) <= now
            );

            if (nextIndex === -1) {
                // Ver si hay trabajos esperando su tiempo de reintento
                const waitingJobs = currentQueue.filter(j => j.status === 'pending');
                if (waitingJobs.length > 0) {
                    const earliest = Math.min(...waitingJobs.map(j => j.nextRetryAt || now));
                    scheduleNextRun(Math.max(500, earliest - now));
                }
                break;
            }

            const job = currentQueue[nextIndex];
            currentQueue[nextIndex] = { ...job, status: 'printing' };
            saveQueue(currentQueue);

            try {
                await printExecutor(job.operaciones, job.nombreImpresora);

                // Éxito: remover de la cola y registrar dedupKey si aplica
                const updated = getQueue().filter(j => j.id !== job.id);
                saveQueue(updated);

                if (job.dedupKey) {
                    markDedupKey(job.dedupKey);
                }

                await finalizeJobMetadata(job);

                const resolver = pendingResolvers.get(job.id);
                if (resolver) {
                    pendingResolvers.delete(job.id);
                    resolver.resolve(true);
                }

                // Pequeña pausa entre tickets para no saturar el buffer de la impresora térmica
                if (updated.length > 0) {
                    await new Promise(r => setTimeout(r, JOB_COOLDOWN_MS));
                }
            } catch (error) {
                console.warn('[PrintQueue] Error ejecutando impresión:', job.id, job.nombreImpresora, error);
                const attempts = (job.attempts || 0) + 1;
                const maxAttempts = job.maxAttempts || MAX_ATTEMPTS;

                if (!job.persistent || attempts >= maxAttempts) {
                    // Descartar trabajo no persistente o que excedió intentos
                    const updated = getQueue().filter(j => j.id !== job.id);
                    saveQueue(updated);

                    const resolver = pendingResolvers.get(job.id);
                    if (resolver) {
                        pendingResolvers.delete(job.id);
                        resolver.reject(error);
                    }
                } else {
                    // Backoff progresivo: 3s, 6s, 10s, 15s...
                    const backoffMs = Math.min(15000, attempts * 3000);
                    const updated = getQueue().map(j =>
                        j.id === job.id
                            ? {
                                ...j,
                                status: 'pending',
                                attempts,
                                lastError: error?.message || 'Error de impresión',
                                nextRetryAt: Date.now() + backoffMs
                            }
                            : j
                    );
                    saveQueue(updated);

                    // Si el llamador espera respuesta inmediata (ej. botón manual), resolvemos/notificamos o esperamos?
                    // Para impresiones manuales, si falla la primera vez notificamos pero dejamos en cola o rechazamos?
                    // Si es manual (no automático) y tiene resolver, rechazamos la promesa de UI para avisar al usuario,
                    // pero si es automático queda en cola reintentando en segundo plano.
                    const resolver = pendingResolvers.get(job.id);
                    if (resolver && !job.meta?.esAutomatico) {
                        // Para impresión manual, si QZ está apagado, informamos al usuario y no dejamos duplicado
                        const cleaned = getQueue().filter(j => j.id !== job.id);
                        saveQueue(cleaned);
                        pendingResolvers.delete(job.id);
                        resolver.reject(error);
                    } else if (resolver && job.meta?.esAutomatico) {
                        // Para auto-impresión, resolvemos false en la promesa inmediata pero sigue reintentando en cola
                        pendingResolvers.delete(job.id);
                        resolver.resolve(false);
                    }

                    // Detener el bucle actual y esperar al backoff para no martillar QZ Tray
                    scheduleNextRun(backoffMs);
                    break;
                }
            }
        }
    } finally {
        isProcessing = false;
        releaseLock();
    }
};

export const printQueueService = {
    registerExecutor: (executorFn) => {
        printExecutor = executorFn;
    },

    init: () => {
        if (initialized) {
            processQueue();
            return;
        }
        initialized = true;

        recoverInterruptedJobs();

        if (typeof window !== 'undefined') {
            window.addEventListener('storage', (e) => {
                if (e.key === QUEUE_STORAGE_KEY && e.newValue) {
                    scheduleNextRun(100);
                }
            });
            window.addEventListener('online', () => {
                processQueue();
            });
        }

        processQueue();
    },

    hasDedupKey,

    enqueue: ({ operaciones, nombreImpresora, dedupKey = null, persistent = true, maxAttempts = MAX_ATTEMPTS, meta = null }) => {
        if (dedupKey && hasDedupKey(dedupKey)) {
            return Promise.resolve(false);
        }

        const job = {
            id: `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            dedupKey,
            operaciones,
            nombreImpresora,
            persistent,
            maxAttempts,
            meta,
            status: 'pending',
            attempts: 0,
            createdAt: Date.now(),
            nextRetryAt: 0
        };

        const queue = getQueue();
        queue.push(job);
        saveQueue(queue);

        if (dedupKey) {
            markDedupKey(dedupKey);
        }

        return new Promise((resolve, reject) => {
            pendingResolvers.set(job.id, { resolve, reject });
            processQueue();
        });
    },

    getPendingCount: () => getQueue().length,

    clearQueue: () => {
        saveQueue([]);
        releaseLock();
    }
};
