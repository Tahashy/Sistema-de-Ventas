// D:\restaurante-pos\src\context\NotificacionesContext.jsx

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { supabase } from '../services/supabaseClient';
import { 
  reproducirAlertaNuevoPedido, 
  detenerSonidoAlerta, 
  solicitarPermisoNotificaciones, 
  mostrarNotificacionEscritorio 
} from '../services/sonidoService';

const NotificacionesContext = createContext(null);

export const useNotificaciones = () => {
  const context = useContext(NotificacionesContext);
  if (!context) {
    throw new Error('useNotificaciones debe usarse dentro de un NotificacionesProvider');
  }
  return context;
};

export const NotificacionesProvider = ({ children, restauranteId }) => {
  const [alertaActiva, setAlertaActiva] = useState(null); // Pedido que está sonando/mostrándose en pantalla
  const [notificaciones, setNotificaciones] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [sonando, setSonando] = useState(false);
  const alertTimerRef = useRef(null);

  // Pedir permiso para notificaciones nativas de Windows/Navegador al iniciar
  useEffect(() => {
    solicitarPermisoNotificaciones();
  }, []);

  // Escuchar nuevos pedidos en tiempo real desde Supabase (Landing Page o App)
  useEffect(() => {
    if (!restauranteId) return;

    const channel = supabase
      .channel(`notificaciones_pedidos_${restauranteId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'pedidos',
          filter: `restaurante_id=eq.${restauranteId}`
        },
        (payload) => {
          const nuevoPedido = payload?.new;
          if (!nuevoPedido) return;

          // Ignorar pedidos que ya nacen cancelados o anulados
          if (['cancelado', 'anulado'].includes(nuevoPedido.estado)) return;

          // 1. Activar sonido de timbre durante 5 segundos
          setSonando(true);
          reproducirAlertaNuevoPedido(5);

          // 2. Mostrar Alerta Flotante en Pantalla
          setAlertaActiva(nuevoPedido);

          // 3. Agregar a la lista de notificaciones y aumentar contador de la campanita
          const itemNotif = {
            id: nuevoPedido.id,
            ordenDia: nuevoPedido.orden_dia,
            numeroPedido: nuevoPedido.numero_pedido,
            cliente: nuevoPedido.cliente_nombre || 'Cliente Web',
            tipo: nuevoPedido.tipo || 'delivery',
            mesa: nuevoPedido.numero_mesa,
            total: nuevoPedido.total,
            hora: new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }),
            leido: false
          };

          setNotificaciones(prev => [itemNotif, ...prev.slice(0, 19)]);
          setUnreadCount(prev => prev + 1);

          // 4. Notificación de escritorio de Windows / Navegador
          const descripcionUbicacion = nuevoPedido.tipo === 'mesa'
            ? `Mesa: ${nuevoPedido.numero_mesa || '1'}`
            : (nuevoPedido.tipo === 'delivery' ? 'Delivery a domicilio' : 'Para Llevar');

          mostrarNotificacionEscritorio(
            `🔔 ¡Nuevo Pedido Web #${nuevoPedido.orden_dia || ''}!`,
            `${descripcionUbicacion} • Total: S/. ${parseFloat(nuevoPedido.total || 0).toFixed(2)} • ${nuevoPedido.cliente_nombre || 'Cliente Web'}`,
            () => {
              if (window.location.pathname !== '/pedidos') {
                window.location.href = '/pedidos';
              }
            }
          );

          // 5. El sonido se apaga a los 5 segundos automáticamente en sonidoService.
          // El banner flotante se oculta automáticamente a los 8 segundos si no se interactúa antes.
          if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
          
          setTimeout(() => {
            setSonando(false);
          }, 5000);

          alertTimerRef.current = setTimeout(() => {
            setAlertaActiva(null);
          }, 8000);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
      detenerSonidoAlerta();
    };
  }, [restauranteId]);

  // Silenciar sonido y cerrar banner actual
  const silenciarAlerta = () => {
    detenerSonidoAlerta();
    setSonando(false);
    setAlertaActiva(null);
    if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
  };

  // Probar el sonido de 5 segundos manualmente (útil para verificar parlantes/volumen)
  const probarSonido = () => {
    setSonando(true);
    reproducirAlertaNuevoPedido(5);
    setTimeout(() => {
      setSonando(false);
    }, 5000);
  };

  // Limpiar contador de notificaciones de la campanita
  const marcarComoLeidas = () => {
    setUnreadCount(0);
    setNotificaciones(prev => prev.map(n => ({ ...n, leido: true })));
  };

  return (
    <NotificacionesContext.Provider
      value={{
        alertaActiva,
        notificaciones,
        unreadCount,
        sonando,
        silenciarAlerta,
        probarSonido,
        marcarComoLeidas
      }}
    >
      {children}
    </NotificacionesContext.Provider>
  );
};
