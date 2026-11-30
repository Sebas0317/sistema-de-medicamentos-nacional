import { generateId } from '../helpers'

export const createNotificationSlice = (set, get) => ({
  notificaciones: [],
  notificacionesProgramadas: [],

  agregarNotificacion: (mensaje, tipo = 'info', meta = {}) => {
    const { notificaciones } = get()
    const notif = {
      id: generateId('notif'),
      mensaje,
      tipo,
      timestamp: new Date().toISOString(),
      leida: false,
      ...meta,
    }
    set({ notificaciones: [notif, ...notificaciones].slice(0, 20) })
  },

  marcarNotificacionLeida: (id) => {
    const { notificaciones } = get()
    set({
      notificaciones: notificaciones.map((n) => (n.id === id ? { ...n, leida: true } : n)),
    })
  },

  marcarTodasNotificacionesLeidas: () => {
    const { notificaciones } = get()
    set({
      notificaciones: notificaciones.map((n) => ({ ...n, leida: true })),
    })
  },

  limpiarNotificaciones: () => {
    set({ notificaciones: [] })
  },

  programarNotificacion: (datos) => {
    const state = get()
    const notif = {
      id: generateId('prog'),
      mensaje: datos.mensaje,
      tipo: datos.tipo || 'info',
      fechaProgramada: datos.fechaProgramada,
      creada: new Date().toISOString(),
      activa: true,
      usuarioId: datos.usuarioId || state.usuarioActual?.id || '',
    }
    set({ notificacionesProgramadas: [...state.notificacionesProgramadas, notif].slice(0, 50) })
    get().agregarNotificacion(`Notificación programada: ${datos.mensaje}`, 'info')
    return { ok: true, notificacion: notif }
  },

  cancelarNotificacionProgramada: (notifId) => {
    const state = get()
    set({
      notificacionesProgramadas: state.notificacionesProgramadas.map((n) =>
        n.id === notifId ? { ...n, activa: false } : n
      ),
    })
    get().agregarNotificacion('Notificación programada cancelada', 'info')
  },

  ejecutarNotificacionesProgramadas: () => {
    const state = get()
    const ahora = Date.now()
    const pendientes = []
    const activas = []
    state.notificacionesProgramadas.forEach((n) => {
      if (n.activa && new Date(n.fechaProgramada).getTime() <= ahora) {
        pendientes.push(n)
      } else {
        activas.push(n)
      }
    })
    if (pendientes.length > 0) {
      const nuevasNotifs = pendientes.map((n) => ({
        id: generateId('notif'),
        mensaje: n.mensaje,
        tipo: n.tipo,
        timestamp: new Date().toISOString(),
        leida: false,
        usuarioId: n.usuarioId,
      }))
      set({
        notificacionesProgramadas: activas,
        notificaciones: [...nuevasNotifs, ...state.notificaciones].slice(0, 20),
      })
    }
  },
})
