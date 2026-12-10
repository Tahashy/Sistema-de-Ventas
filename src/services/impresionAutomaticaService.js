import { impresionService } from './impresionService';
import { impresorasService } from './impresorasService';
import { printQueueService } from './printQueueService';
import { showToast } from '../components/Toast';

// Set global en window para deduplicar de forma infalible entre módulos y eventos Realtime
const getPedidosProcesados = () => {
    if (typeof window !== 'undefined') {
        if (!window.__pedidosProcesadosAuto) {
            window.__pedidosProcesadosAuto = new Set();
        }
        return window.__pedidosProcesadosAuto;
    }
    return new Set();
};

/**
 * Obtiene lista de impresoras deduplicada por IP/nombre para evitar enviar doble a la misma impresora física
 */
const getImpresorasUnicas = (tipo) => {
    const list = impresorasService.getImpresorasPorTipo(tipo);
    const unicas = [];
    const vistas = new Set();
    for (const imp of list) {
        const clave = (imp.ip || imp.nombre || '').trim().toLowerCase();
        if (clave && !vistas.has(clave)) {
            vistas.add(clave);
            unicas.push(imp);
        }
    }
    return unicas;
};

/**
 * Función centralizada para ejecutar la impresión automática de un pedido nuevo
 * @param {Object} pedido - Pedido completo con sus pedido_items
 * @param {Object} restaurante - Datos del restaurante
 * @returns {Promise<boolean>}
 */
export const imprimirPedidoAutomatico = async (pedido, restaurante) => {
    if (!pedido || !pedido.id) return false;

    // Verificar si la impresión automática está activada
    const config = impresorasService.getAutoPrintConfig();
    console.info('[AutoPrint] Config:', config, 'Pedido:', pedido.id);
    if (!config || !config.activo) {
        console.info('[AutoPrint] Desactivado en configuración.');
        return false;
    }

    // Evitar imprimir dos veces el mismo pedido nuevo (en memoria o tras recarga)
    const procesados = getPedidosProcesados();
    if (procesados.has(pedido.id)) {
        console.info('[AutoPrint] Pedido ya procesado:', pedido.id);
        return false;
    }

    try {
        let seEncolo = false;
        const itemIds = (pedido.pedido_items || []).map((i) => i.id).filter(Boolean);
        const numeroPedido = pedido.orden_dia || pedido.numero_pedido;

        // 1. Imprimir comanda de cocina si está configurado
        if (config.tipo === 'cocina' || config.tipo === 'ambas') {
            const impresorasCocina = getImpresorasUnicas('cocina');
            console.info('[AutoPrint] Impresoras cocina encontradas:', impresorasCocina.map(i => i.ip));
            if (impresorasCocina.length > 0) {
                const opsCocina = impresionService.formatearComanda(pedido);
                for (let idx = 0; idx < impresorasCocina.length; idx++) {
                    const imp = impresorasCocina[idx];
                    const esUltima = idx === impresorasCocina.length - 1 && config.tipo !== 'ambas';
                    const dedupKey = `auto_pedido_${pedido.id}_cocina_${imp.ip}`;
                    if (!printQueueService.hasDedupKey(dedupKey)) {
                        impresionService.enviarAlPlugin(opsCocina, imp.ip, {
                            dedupKey,
                            persistent: true,
                            meta: {
                                esAutomatico: true,
                                esAdicional: false,
                                pedidoId: esUltima ? pedido.id : null,
                                itemIds: esUltima ? itemIds : [],
                                numeroPedido: idx === 0 ? numeroPedido : null
                            }
                        });
                        seEncolo = true;
                    }
                }
            } else {
                console.warn('Auto-impresión: No hay impresoras de tipo cocina configuradas.');
            }
        }

        // 2. Imprimir ticket de caja si está configurado
        if (config.tipo === 'caja' || config.tipo === 'ambas') {
            const impresorasCaja = getImpresorasUnicas('caja');
            if (impresorasCaja.length > 0) {
                const opsCaja = impresionService.formatearTicket(pedido, { restaurante });
                for (let idx = 0; idx < impresorasCaja.length; idx++) {
                    const imp = impresorasCaja[idx];
                    const esUltima = idx === impresorasCaja.length - 1;
                    const dedupKey = `auto_pedido_${pedido.id}_caja_${imp.ip}`;
                    if (!printQueueService.hasDedupKey(dedupKey)) {
                        impresionService.enviarAlPlugin(opsCaja, imp.ip, {
                            dedupKey,
                            persistent: true,
                            meta: {
                                esAutomatico: true,
                                esAdicional: false,
                                pedidoId: esUltima ? pedido.id : null,
                                itemIds: esUltima ? itemIds : [],
                                numeroPedido: (config.tipo === 'caja' && idx === 0) ? numeroPedido : null
                            }
                        });
                        seEncolo = true;
                    }
                }
            } else {
                console.warn('Auto-impresión: No hay impresoras de tipo caja configuradas.');
            }
        }

        if (seEncolo) {
            procesados.add(pedido.id);
        } else {
            console.warn('Auto-impresión: Ninguna impresora ejecutó la orden.');
        }
        return seEncolo;
    } catch (error) {
        console.error('Error al encolar pedido automático:', error);
        showToast('Error en auto-impresión. Verifica que QZ Tray esté abierto.', 'warning');
        return false;
    }
};

/**
 * Imprime automáticamente únicamente los productos/agregados nuevos que se añaden a un pedido existente
 * @param {Object} pedido - Objeto del pedido (para cabecera: mesa, orden_dia, etc.)
 * @param {Array} nuevosItems - Lista de items recién agregados
 * @param {Object} restaurante - Datos del restaurante
 */
export const imprimirAdicionalesAutomatico = async (pedido, nuevosItems, restaurante) => {
    if (!pedido || !nuevosItems || nuevosItems.length === 0) return false;

    const config = impresorasService.getAutoPrintConfig();
    if (!config || !config.activo) return false;

    // Solo mandamos adicionales a la cocina si cocina o ambas está activada
    if (config.tipo !== 'cocina' && config.tipo !== 'ambas') return false;

    try {
        const impresorasCocina = getImpresorasUnicas('cocina');
        if (impresorasCocina.length === 0) {
            console.warn('Auto-impresión adicionales: No hay impresoras de cocina configuradas.');
            return false;
        }

        const pedidoAdicional = {
            ...pedido,
            esAdicional: true,
            pedido_items: nuevosItems
        };

        const opsCocina = impresionService.formatearComanda(pedidoAdicional);
        const itemIds = nuevosItems.map(i => i.id || i.item_id).filter(Boolean);
        const itemKey = itemIds.length > 0 ? itemIds.join(',') : Date.now();
        const numeroPedido = pedido.orden_dia || pedido.numero_pedido;

        for (let idx = 0; idx < impresorasCocina.length; idx++) {
            const imp = impresorasCocina[idx];
            const esUltima = idx === impresorasCocina.length - 1;
            impresionService.enviarAlPlugin(opsCocina, imp.ip, {
                dedupKey: itemIds.length > 0 ? `auto_adicional_${pedido.id}_${itemKey}_${imp.ip}` : null,
                persistent: true,
                meta: {
                    esAutomatico: true,
                    esAdicional: true,
                    pedidoId: esUltima ? pedido.id : null,
                    itemIds: esUltima ? itemIds : [],
                    numeroPedido: idx === 0 ? numeroPedido : null
                }
            });
        }

        return true;
    } catch (error) {
        console.error('Error al imprimir adicionales automáticamente:', error);
        showToast('Error al imprimir adicionales en cocina', 'warning');
        return false;
    }
};
