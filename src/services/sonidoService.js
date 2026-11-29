// D:\restaurante-pos\src\services\sonidoService.js

let audioCtx = null;
let currentTimer = null;
let currentInterval = null;

const getAudioContext = () => {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
};

/**
 * Toca un acorde de campana / timbre de restaurante (Ding-Dong metálico armónico)
 */
const tocarCampana = (ctx, tiempoInicio) => {
  // Nota 1: Ding (Agudo brillante ~ 1046.5 Hz - C6)
  tocarNota(ctx, 1046.5, tiempoInicio, 0.6);
  // Armónico para brillo de campana metálica
  tocarNota(ctx, 2093.0, tiempoInicio, 0.4);

  // Nota 2: Dong (Cálido y resonante ~ 783.99 Hz - G5)
  tocarNota(ctx, 783.99, tiempoInicio + 0.25, 0.8);
  tocarNota(ctx, 1567.98, tiempoInicio + 0.25, 0.5);
};

const tocarNota = (ctx, frecuencia, inicio, duracion) => {
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(frecuencia, inicio);

    // Curva de volumen natural de campana: ataque rápido y caída exponencial
    gain.gain.setValueAtTime(0, inicio);
    gain.gain.linearRampToValueAtTime(0.5, inicio + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, inicio + duracion);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(inicio);
    osc.stop(inicio + duracion);
  } catch (e) {
    console.warn('Error sintetizando nota de audio:', e);
  }
};

/**
 * Detiene cualquier sonido de alerta que se esté reproduciendo actualmente
 */
export const detenerSonidoAlerta = () => {
  if (currentInterval) {
    clearInterval(currentInterval);
    currentInterval = null;
  }
  if (currentTimer) {
    clearTimeout(currentTimer);
    currentTimer = null;
  }
};

/**
 * Reproduce la alerta sonora de nuevo pedido durante exactamente `duracionSegundos` (por defecto 5s)
 */
export const reproducirAlertaNuevoPedido = (duracionSegundos = 5) => {
  detenerSonidoAlerta();

  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    // Tocar el primer timbre inmediatamente
    tocarCampana(ctx, ctx.currentTime);

    // Repetir el timbre cada 1.2 segundos durante los 5 segundos
    currentInterval = setInterval(() => {
      if (ctx && ctx.state === 'running') {
        tocarCampana(ctx, ctx.currentTime);
      }
    }, 1200);

    // Apagar automáticamente al cumplirse la duración especificada (5 segundos)
    currentTimer = setTimeout(() => {
      detenerSonidoAlerta();
    }, duracionSegundos * 1000);

    return {
      detener: detenerSonidoAlerta
    };
  } catch (err) {
    console.warn('No se pudo reproducir la alerta sonora:', err);
  }
};

/**
 * Solicita permiso para notificaciones de escritorio de Windows / Navegador
 */
export const solicitarPermisoNotificaciones = async () => {
  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch (e) {
        console.warn('Error solicitando permisos de notificación:', e);
      }
    }
  }
};

/**
 * Muestra una notificación nativa en Windows / Escritorio
 */
export const mostrarNotificacionEscritorio = (titulo, cuerpo, onClick) => {
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      const notif = new Notification(titulo, {
        body: cuerpo,
        icon: '/favicon.ico',
        tag: 'nuevo-pedido',
        renotify: true
      });
      if (onClick) {
        notif.onclick = () => {
          window.focus();
          onClick();
          notif.close();
        };
      }
    } catch (e) {
      console.warn('No se pudo mostrar la notificación nativa:', e);
    }
  }
};
