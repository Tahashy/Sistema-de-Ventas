import React, { useState, useRef, useEffect } from 'react';
import { Search, Bell, Moon, Sun, Plus, Menu, Volume2, UtensilsCrossed, Truck, ShoppingBag, X } from 'lucide-react';
import useWindowSize from '../hooks/useWindowSize';
import { useNotificaciones } from '../context/NotificacionesContext';
import { useNavigate } from 'react-router-dom';

const Navbar = ({ restaurante, onNuevoPedido, darkMode, setDarkMode, setSidebarOpen }) => {
  const { unreadCount, notificaciones, marcarComoLeidas, probarSonido, sonando } = useNotificaciones();
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef(null);
  const navigate = useNavigate();
  const [searchFocused, setSearchFocused] = useState(false);
  const { isMobile, isDesktop } = useWindowSize();

  // Cerrar dropdown al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
    };
    if (showDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showDropdown]);

  return (
    <div className="navbar" style={{
      height: '70px',
      background: 'white',
      borderBottom: '1px solid #e2e8f0',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0 16px',
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 50
    }}>
      {/* Left Side: Hamburger */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        flex: 1,
        minWidth: 0
      }}>
        {!isDesktop && (
          <button
            className="btn-hamburger"
            onClick={() => setSidebarOpen(prev => !prev)}
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              border: '2px solid #e2e8f0',
              background: 'white',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.2s',
              flexShrink: 0
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.borderColor = '#FF6B35';
              e.currentTarget.style.background = '#fff5f0';
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.borderColor = '#e2e8f0';
              e.currentTarget.style.background = 'white';
            }}
          >
            <Menu size={20} color="#4a5568" />
          </button>
        )}
      </div>

      {/* Right Actions */}
      <div className="navbar-actions" style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        flexShrink: 0
      }}>
        {/* Nuevo Pedido Button */}
        <button
          onClick={onNuevoPedido}
          style={{
            padding: isMobile ? '10px 12px' : '10px 20px',
            background: 'linear-gradient(135deg, #FF6B35 0%, #F7931E 100%)',
            border: 'none',
            borderRadius: '10px',
            color: 'white',
            fontSize: '14px',
            fontWeight: '600',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 4px 12px rgba(255,107,53,0.3)',
            transition: 'all 0.2s',
            whiteSpace: 'nowrap'
          }}
          onMouseOver={(e) => {
            e.currentTarget.style.transform = 'translateY(-2px)';
            e.currentTarget.style.boxShadow = '0 6px 16px rgba(255,107,53,0.4)';
          }}
          onMouseOut={(e) => {
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.boxShadow = '0 4px 12px rgba(255,107,53,0.3)';
          }}
        >
          <Plus size={18} />
          {!isMobile && <span className="btn-nuevo-pedido-text">Nuevo pedido</span>}
        </button>

        {/* Notifications - Campanita con Sonido y Dropdown */}
        <div style={{ position: 'relative' }} ref={dropdownRef}>
          <button
            className="btn-notifications"
            onClick={() => {
              setShowDropdown(prev => !prev);
              if (unreadCount > 0) marcarComoLeidas();
            }}
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              border: unreadCount > 0 ? '2px solid #FF6B35' : '2px solid #e2e8f0',
              background: unreadCount > 0 ? '#fff5f0' : 'white',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
              transition: 'all 0.2s',
              flexShrink: 0
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.borderColor = '#FF6B35';
              e.currentTarget.style.background = '#fff5f0';
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.borderColor = unreadCount > 0 ? '#FF6B35' : '#e2e8f0';
              e.currentTarget.style.background = unreadCount > 0 ? '#fff5f0' : 'white';
            }}
            title="Avisos de nuevos pedidos"
          >
            <Bell size={20} color={unreadCount > 0 ? '#FF6B35' : '#4a5568'} />
            {unreadCount > 0 && (
              <span style={{
                position: 'absolute',
                top: '-4px',
                right: '-4px',
                minWidth: '18px',
                height: '18px',
                padding: '0 4px',
                background: '#EF4444',
                borderRadius: '9px',
                color: 'white',
                fontSize: '11px',
                fontWeight: '700',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 2px 6px rgba(239, 68, 68, 0.4)'
              }}>
                {unreadCount}
              </span>
            )}
          </button>

          {/* Menú Dropdown de Notificaciones */}
          {showDropdown && (
            <div
              style={{
                position: 'absolute',
                top: '50px',
                right: 0,
                width: '320px',
                backgroundColor: 'white',
                borderRadius: '16px',
                boxShadow: '0 12px 30px rgba(0,0,0,0.15)',
                border: '1px solid #e2e8f0',
                overflow: 'hidden',
                zIndex: 1000
              }}
            >
              {/* Header */}
              <div style={{
                padding: '12px 16px',
                borderBottom: '1px solid #f1f5f9',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: '#fafafa'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Bell size={16} color="#FF6B35" />
                  <span style={{ fontWeight: '700', fontSize: '13px', color: '#1e293b' }}>
                    Avisos de Pedidos
                  </span>
                </div>
                <button
                  onClick={() => setShowDropdown(false)}
                  style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#94a3b8' }}
                >
                  <X size={16} />
                </button>
              </div>

              {/* Botón Probar Sonido 5 Segundos */}
              <div style={{ padding: '10px 16px', borderBottom: '1px solid #f1f5f9', backgroundColor: '#fff7ed' }}>
                <button
                  onClick={probarSonido}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    border: '1px solid #fdba74',
                    backgroundColor: '#ffedd5',
                    color: '#c2410c',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  <Volume2 size={15} />
                  <span>{sonando ? '🔔 Sonando timbre (5s)...' : 'Probar sonido (5 seg)'}</span>
                </button>
              </div>

              {/* Lista de Pedidos Recientes */}
              <div style={{ maxHeight: '260px', overflowY: 'auto' }}>
                {notificaciones.length === 0 ? (
                  <div style={{ padding: '24px 16px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                    <p style={{ margin: 0 }}>No hay nuevos pedidos pendientes.</p>
                    <p style={{ margin: '4px 0 0 0', fontSize: '11px', color: '#cbd5e1' }}>
                      Cuando un cliente pida por la landing page, sonará la alerta durante 5 segundos.
                    </p>
                  </div>
                ) : (
                  notificaciones.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => {
                        marcarComoLeidas();
                        setShowDropdown(false);
                        navigate(`/pedidos?pedido=${n.id}`, { state: { selectedPedidoId: n.id, ts: Date.now() } });
                      }}
                      style={{
                        padding: '12px 16px',
                        borderBottom: '1px solid #f8fafc',
                        cursor: 'pointer',
                        transition: 'background 0.15s'
                      }}
                      onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#f8fafc'}
                      onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: '800', fontSize: '13px', color: '#1e293b' }}>
                          Orden #{n.ordenDia || '1'}
                        </span>
                        <span style={{ fontSize: '11px', color: '#94a3b8' }}>{n.hora}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '2px' }}>
                        <span style={{ fontSize: '12px', color: '#475569' }}>
                          {n.tipo === 'mesa' ? `🍽️ Mesa: ${n.mesa || '1'}` : (n.tipo === 'delivery' ? '🛵 Delivery' : '🛍️ Para Llevar')}
                        </span>
                        <span style={{ fontWeight: '700', fontSize: '12px', color: '#ea580c' }}>
                          S/. {parseFloat(n.total || 0).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Footer */}
              {notificaciones.length > 0 && (
                <div style={{ padding: '8px 16px', borderTop: '1px solid #f1f5f9', textAlign: 'center', backgroundColor: '#fafafa' }}>
                  <button
                    onClick={() => {
                      marcarComoLeidas();
                      setShowDropdown(false);
                      navigate('/pedidos', { state: { clearSelectedPedido: true, ts: Date.now() } });
                    }}
                    style={{
                      border: 'none',
                      background: 'none',
                      color: '#FF6B35',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    Ver todos los pedidos →
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Dark Mode Toggle */}
        <button
          onClick={() => setDarkMode(!darkMode)}
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '10px',
            border: '2px solid #e2e8f0',
            background: 'white',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'all 0.2s',
            flexShrink: 0
          }}
          onMouseOver={(e) => {
            e.currentTarget.style.borderColor = '#FF6B35';
            e.currentTarget.style.background = '#fff5f0';
          }}
          onMouseOut={(e) => {
            e.currentTarget.style.borderColor = '#e2e8f0';
            e.currentTarget.style.background = 'white';
          }}
        >
          {darkMode ? <Sun size={20} color="#F59E0B" /> : <Moon size={20} color="#4a5568" />}
        </button>

        {/* Restaurant Info (solo tablet+) */}
        {!isMobile && (
          <div className="restaurant-badge hide-mobile" style={{
            padding: '8px 16px',
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            borderRadius: '10px',
            color: 'white',
            fontSize: '13px',
            fontWeight: '600',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            maxWidth: '200px'
          }}>
            {restaurante?.nombre}
          </div>
        )}
      </div>
    </div>
  );
};

export default Navbar;
