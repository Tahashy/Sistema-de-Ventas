/**
 * Servicio de Impresión para Impresoras Térmicas usando QZ Tray
 * Proporciona una conexión estable vía Websockets y soporte para comandos RAW (ESC/POS).
 */
import * as qz from 'qz-tray';
import { formatearFechaHora, sanitizarNombreMesa } from '../modules/pedidos/utils/pedidoHelpers';
import { certificate } from './qz-certificate';
import { privateKey } from './qz-private-key';
import { printQueueService } from './printQueueService';

// Convierte PEM a ArrayBuffer para Web Crypto API
function pemToArrayBuffer(pem) {
    const lines = pem.split('\n').filter(l => !l.startsWith('-----'));
    const b64 = lines.join('');
    const binary = atob(b64);
    const buffer = new ArrayBuffer(binary.length);
    const view = new Uint8Array(buffer);
    for (let i = 0; i < binary.length; i++) {
        view[i] = binary.charCodeAt(i);
    }
    return buffer;
}

// Configurar certificados para impresión silenciosa
qz.security.setCertificatePromise((resolve) => {
    resolve(certificate);
});

qz.security.setSignatureAlgorithm('SHA512');

qz.security.setSignaturePromise((toSign) => {
    return async (resolve, reject) => {
        try {
            const keyBuffer = pemToArrayBuffer(privateKey);
            const cryptoKey = await window.crypto.subtle.importKey(
                'pkcs8',
                keyBuffer,
                { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-512' },
                false,
                ['sign']
            );
            const encoder = new TextEncoder();
            const dataBuffer = encoder.encode(toSign);
            const signatureBuffer = await window.crypto.subtle.sign(
                'RSASSA-PKCS1-v1_5',
                cryptoKey,
                dataBuffer
            );
            const signatureArray = Array.from(new Uint8Array(signatureBuffer));
            const signatureB64 = btoa(String.fromCharCode(...signatureArray));
            resolve(signatureB64);
        } catch (err) {
            console.error('Error firmando QZ Tray:', err);
            reject(err);
        }
    };
});

export const impresionService = {
    /**
     * Asegura que exista una conexión activa con el agente QZ Tray
     */
    conectar: async () => {
        try {
            if (qz.websocket.isActive()) return true;
            await qz.websocket.connect();
            return true;
        } catch (error) {
            console.error('Error al conectar con QZ Tray:', error);
            throw new Error('QZ Tray no está ejecutándose. Por favor ábrelo.');
        }
    },

    /**
     * Busca impresoras instaladas en el Sistema Operativo
     */
    buscarImpresoras: async () => {
        await impresionService.conectar();
        return await qz.printers.find();
    },

    /**
     * Envía una lista de comandos RAW directamente a QZ Tray (usado internamente por la cola)
     */
    _enviarDirectoQZ: async (operaciones, nombreImpresora) => {
        await impresionService.conectar();
        const config = qz.configs.create(nombreImpresora);
        await qz.print(config, operaciones);
        return true;
    },

    /**
     * Encola una lista de comandos RAW para impresión secuencial persistente en QZ Tray
     */
    enviarAlPlugin: async (operaciones, nombreImpresora, options = {}) => {
        try {
            return await printQueueService.enqueue({
                operaciones,
                nombreImpresora,
                dedupKey: options.dedupKey || null,
                persistent: options.persistent !== false,
                maxAttempts: options.maxAttempts,
                meta: options.meta || null
            });
        } catch (error) {
            console.error('Error de impresión QZ:', error);
            throw error;
        }
    },

    /**
     * Genera comandos ESC/POS para QZ Tray
     * Nota: QZ usa caracteres de escape estándar o Hex.
     */
    formatearTicket: (pedido, opciones = {}) => {
        // Estructura de datos para QZ Tray (RAW commands)
        const char = {
            init: '\x1B\x40',
            center: '\x1B\x61\x01',
            left: '\x1B\x61\x00',
            right: '\x1B\x61\x02',
            boldOn: '\x1B\x45\x01',
            boldOff: '\x1B\x45\x00',
            cut: '\x1D\x56\x41\x03'
        };

        const rest = opciones.restaurante || {};
        const nombreEmpresa = (rest.nombre || 'RESTAURANTE').toUpperCase();
        const direccion = rest.direccion || '';
        const telefono = rest.telefono || '';

        let data = "";
        data += char.init;
        data += char.center + char.boldOn + nombreEmpresa + "\n" + char.boldOff;
        
        if (direccion) data += direccion + "\n";
        if (telefono) data += "Tel: " + telefono + "\n";
        
        data += "\n";
        data += char.boldOn + "ORDEN #" + (pedido.orden_dia || '-') + char.boldOff + "\n";
        data += "ID: #" + pedido.numero_pedido + "\n";
        data += "Fecha: " + formatearFechaHora(pedido.created_at) + "\n";
        data += "Cliente: " + (pedido.cliente_nombre || 'General') + "\n";
        data += "--------------------------------\n";

        data += char.left;
        (pedido.pedido_items || []).forEach(item => {
            let nombreLimpio = (item.nombre || item.producto_nombre || 'Producto').substring(0, 20);
            const cant = item.cantidad.toString().padStart(2, ' ');
            const precio = (parseFloat(item.precio || item.precio_unitario || item.subtotal || 0) * (item.subtotal ? 1 : item.cantidad)).toFixed(2);
            data += `${cant}x ${nombreLimpio.padEnd(20, ' ')} ${precio.padStart(7, ' ')}\n`;

            if (item.agregados && item.agregados.length > 0) {
                item.agregados.forEach(ag => {
                    data += `   + ${(ag.nombre || '').substring(0, 25)}\n`;
                });
            }

            // Notas del producto en el ticket de caja
            if (item.notas) {
                data += `   NOTA: ${item.notas}\n`;
            }
        });

        data += "--------------------------------\n";
        
        // Extras
        const subtotalBase = parseFloat(pedido.subtotal || 0);
        const dto = parseFloat(pedido.descuento || 0);
        const svc = parseFloat(pedido.cargo_servicio || 0);
        const emb = parseFloat(pedido.cargo_embalaje || 0);
        const prop = parseFloat(pedido.propina || 0);

        data += char.right;
        
        if (dto > 0 || svc > 0 || emb > 0 || prop > 0) {
            data += `Subtotal: $${subtotalBase.toFixed(2)}\n`;
            if (dto > 0) data += `Descuento: -$${dto.toFixed(2)}\n`;
            if (svc > 0) data += `Servicio: +$${svc.toFixed(2)}\n`;
            if (emb > 0) data += `Embalaje: +$${emb.toFixed(2)}\n`;
            if (prop > 0) data += `Propina: +$${prop.toFixed(2)}\n`;
            data += "--------------------------------\n";
        }

        data += char.boldOn + "TOTAL: $" + parseFloat(pedido.total || 0).toFixed(2) + "\n" + char.boldOff;

        data += char.center + "\n¡Gracias por su preferencia!\n\n\n";
        data += char.cut;

        return [data];
    },

    /**
     * Genera comandos para comanda de cocina
     */
    formatearComanda: (pedido) => {
        const char = {
            init: '\x1B\x40',
            center: '\x1B\x61\x01',
            left: '\x1B\x61\x00',
            boldOn: '\x1B\x45\x01',
            boldOff: '\x1B\x45\x00',
            doubleH: '\x1B\x21\x10',
            normal: '\x1B\x21\x00',
            cut: '\x1D\x56\x41\x03'
        };

        let data = "";
        data += char.init;
        data += char.center + char.boldOn + (pedido.esAdicional ? "*** ADICIONAL DE COCINA ***\n" : "*** COMANDA DE COCINA ***\n") + char.boldOff;
        data += char.doubleH + "ORDEN #" + (pedido.orden_dia || '-') + char.normal + "\n";
        data += "ID Pedido: #" + pedido.numero_pedido + "\n";
        
        data += "\n";
        data += char.left;

        if (pedido.numero_mesa || pedido.mesa) {
            data += char.boldOn + "MESA: " + sanitizarNombreMesa(pedido.numero_mesa || pedido.mesa) + "\n" + char.boldOff;
        } else {
            data += "Cliente: " + (pedido.cliente_nombre || 'General') + "\n";
        }
        
        data += "Tipo: " + (pedido.tipo_servicio || 'Mostrador').toUpperCase() + "\n";
        data += "Fecha: " + formatearFechaHora(pedido.created_at) + "\n";

        data += "--------------------------------\n";

        (pedido.pedido_items || []).forEach(item => {
            // Nombre del producto en negrita y tamaño grande
            data += char.boldOn + item.cantidad + "x " + (item.producto_nombre || item.nombre || 'Producto') + "\n" + char.boldOff;
            
            // Notas del producto (comentario especial): INMEDIATAMENTE despues del nombre
            // Se usa doble línea de resalte para que el cocinero no se lo pierda
            const notasItem = item.notas || item.nota || item.comentario || null;
            if (notasItem && notasItem.trim() !== '') {
                data += char.boldOn + `  !! NOTA: ${notasItem.trim()} !!\n` + char.boldOff;
            }

            // Agregados/extras del producto
            const agregados = item.agregados;
            if (agregados && Array.isArray(agregados) && agregados.length > 0) {
                const gruposMap = {};
                const simples = [];

                agregados.forEach(ag => {
                    if (ag.grupo_nombre) {
                        if (!gruposMap[ag.grupo_nombre]) gruposMap[ag.grupo_nombre] = [];
                        gruposMap[ag.grupo_nombre].push(ag);
                    } else {
                        simples.push(ag);
                    }
                });

                // Imprimir grupos
                Object.keys(gruposMap).forEach(grupoNombre => {
                    data += char.boldOn + `  [${grupoNombre}]:\n` + char.boldOff;
                    gruposMap[grupoNombre].forEach(ag => {
                        const nombre = ag.nombre || ag.name || '';
                        const cant = (ag.cantidad && ag.cantidad > 1) ? `${ag.cantidad}x ` : '';
                        if (nombre) data += `    - ${cant}${nombre}\n`;
                    });
                });

                // Imprimir simples
                simples.forEach(ag => {
                    const nombre = ag.nombre || ag.name || '';
                    const cant = (ag.cantidad && ag.cantidad > 1) ? `${ag.cantidad}x ` : '';
                    if (nombre) data += `  > + ${cant}${nombre}\n`;
                });
            }

            data += "--------------------------------\n";
        });

        // Mostrar notas generales siempre que existan y no hayan sido suprimidas explícitamente.
        // En impresión individual, handleImprimirIndividual pasa notas: null para suprimirlas.
        if (pedido.notas !== null && pedido.notas !== undefined && pedido.notas.trim() !== '') {
            data += "--------------------------------\n";
            data += char.center + char.boldOn + "NOTAS GENERALES:\n" + char.boldOff + char.left;
            data += char.boldOn + pedido.notas + "\n" + char.boldOff;
        }

        data += "\n\n" + char.cut;

        return [data];
    }
};

// Registrar el ejecutor de QZ Tray en la cola persistente e iniciar recuperación si hay trabajos pendientes
printQueueService.registerExecutor(impresionService._enviarDirectoQZ);
if (typeof window !== 'undefined') {
    printQueueService.init();
}
