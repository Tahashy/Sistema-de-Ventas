// D:\restaurante-pos\src\components\AlertaNuevoPedidoBanner.jsx

import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, VolumeX, Eye, X, UtensilsCrossed, Truck, ShoppingBag } from 'lucide-react';
import { useNotificaciones } from '../context/NotificacionesContext';

export default function AlertaNuevoPedidoBanner() {
  const { alertaActiva, sonando, silenciarAlerta } = useNotificaciones();
  const navigate = useNavigate();

  if (!alertaActiva) return null;

  const handleVerPedido = () => {
    silenciarAlerta();
    navigate('/pedidos');
  };

  const tipo = alertaActiva.tipo || 'delivery';
  const esMesa = tipo === 'mesa';
  const total = parseFloat(alertaActiva.total || 0).toFixed(2);
  const ordenDia = alertaActiva.orden_dia || '1';

  return (
    <div
      style={{
        position: 'fixed',
        top: '80px',
        right: '16px',
        zIndex: 9999,
        maxWidth: '420px',
        width: 'calc(100% - 32px)',
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        boxShadow: '0 20px 40px -10px rgba(255, 107, 53, 0.4), 0 0 0 2px #FF6B35',
        overflow: 'hidden',
        animation: 'slideInRight 0.35s ease-out'
      }}
    >
      <style>{`
        @keyframes slideInRight {
          from {
            opacity: 0;
            transform: translateX(50px) scale(0.95);
          }
          to {
            opacity: 1;
            transform: translateX(0) scale(1);
          }
        }
        @keyframes ringBell {
          0%, 100% { transform: rotate(0); }
          20%, 60% { transform: rotate(-15deg); }
          40%, 80% { transform: rotate(15deg); }
        }
        @keyframes shrinkProgress {
          from { width: 100%; }
          to { width: 0%; }
        }
      `}</style>

      {/* Barra de progreso de los 5 segundos de sonido */}
      {sonando && (
        <div style={{ height: '4px', width: '100%', backgroundColor: '#FED7AA' }}>
          <div
            style={{
              height: '100%',
              backgroundColor: '#EA580C',
              animation: 'shrinkProgress 5s linear forwards'
            }}
          />
        </div>
      )}

      <div style={{ padding: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
          {/* Ícono de Campana Animada */}
          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, #FF6B35 0%, #F7931E 100%)',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 4px 12px rgba(255, 107, 53, 0.35)',
              animation: sonando ? 'ringBell 0.7s infinite ease-in-out' : 'none'
            }}
          >
            <Bell size={24} />
          </div>

          {/* Información del Pedido */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span
                  style={{
                    backgroundColor: '#FEF2F2',
                    color: '#DC2626',
                    fontSize: '11px',
                    fontWeight: '800',
                    padding: '2px 6px',
                    borderRadius: '6px',
                    textTransform: 'uppercase',
                    border: '1px solid #FECACA'
                  }}
                >
                  Pedido Web
                </span>
                <span style={{ fontSize: '15px', fontWeight: '800', color: '#1F2937' }}>
                  Orden #{ordenDia}
                </span>
              </div>

              {/* Botón Cerrar rápido */}
              <button
                onClick={silenciarAlerta}
                style={{
                  border: 'none',
                  background: 'none',
                  color: '#9CA3AF',
                  cursor: 'pointer',
                  padding: '4px',
                  display: 'flex',
                  alignItems: 'center'
                }}
                title="Cerrar"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modalidad y Ubicación */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px', fontSize: '13px', color: '#4B5563', fontWeight: '600' }}>
              {esMesa ? (
                <>
                  <UtensilsCrossed size={14} color="#EA580C" />
                  <span style={{ color: '#EA580C', fontWeight: '700' }}>
                    En Mesa: {alertaActiva.numero_mesa || 'Mesa'}
                  </span>
                </>
              ) : tipo === 'delivery' ? (
                <>
                  <Truck size={14} color="#2563EB" />
                  <span style={{ color: '#2563EB', fontWeight: '700' }}>Delivery a domicilio</span>
                </>
              ) : (
                <>
                  <ShoppingBag size={14} color="#059669" />
                  <span style={{ color: '#059669', fontWeight: '700' }}>Para Llevar / Recojo</span>
                </>
              )}
            </div>

            {/* Cliente y Monto */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: '6px' }}>
              <span style={{ fontSize: '12px', color: '#6B7280', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '180px' }}>
                {alertaActiva.cliente_nombre || 'Cliente Web'}
              </span>
              <span style={{ fontSize: '16px', fontWeight: '900', color: '#DC2626' }}>
                S/. {total}
              </span>
            </div>

            {sonando && (
              <span style={{ fontSize: '10px', color: '#EA580C', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                <span>🔊</span> Sonando alerta (5s)...
              </span>
            )}
          </div>
        </div>

        {/* Botones de Acción */}
        <div style={{ display: 'flex', gap: '8px', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid #F3F4F6' }}>
          <button
            onClick={silenciarAlerta}
            style={{
              flex: 1,
              padding: '8px 12px',
              backgroundColor: '#F3F4F6',
              border: '1px solid #E5E7EB',
              borderRadius: '10px',
              color: '#4B5563',
              fontSize: '12px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              transition: 'background 0.2s'
            }}
          >
            <VolumeX size={15} />
            <span>Silenciar</span>
          </button>

          <button
            onClick={handleVerPedido}
            style={{
              flex: 1.5,
              padding: '8px 14px',
              background: 'linear-gradient(135deg, #FF6B35 0%, #F7931E 100%)',
              border: 'none',
              borderRadius: '10px',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              boxShadow: '0 4px 10px rgba(255, 107, 53, 0.3)',
              transition: 'transform 0.15s'
            }}
          >
            <Eye size={15} />
            <span>Ver Pedido</span>
          </button>
        </div>
      </div>
    </div>
  );
}
