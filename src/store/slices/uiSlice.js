import { generateId, getStockDisponible, getLocalDateString } from '../helpers'

export const createUiSlice = (set, get) => ({
  darkMode: false,
  accentColor: 'default',
  fontScale: 'normal', // 'normal' | 'large' | 'xlarge'
  highContrast: false,
  favoritos: [],
  mensajesChat: [],

  toggleDarkMode: () => {
    set((state) => ({ darkMode: !state.darkMode }))
  },

  setAccentColor: (color) => {
    set({ accentColor: color })
  },

  setFontScale: (scale) => {
    if (!['normal', 'large', 'xlarge'].includes(scale)) return
    set({ fontScale: scale })
  },

  toggleHighContrast: () => {
    set((state) => ({ highContrast: !state.highContrast }))
  },

  toggleFavorito: (farmaciaId) => {
    const state = get()
    const favs = state.favoritos
    if (favs.includes(farmaciaId)) {
      set({ favoritos: favs.filter((f) => f !== farmaciaId) })
    } else {
      set({ favoritos: [...favs, farmaciaId] })
    }
  },

  enviarMensajeChat: (mensaje) => {
    const state = get()
    const msg = {
      id: generateId('msg'),
      ...mensaje,
      fecha: new Date().toISOString(),
    }
    let destinatarios = []
    if (msg.destinatarioRol === 'farmacia') {
      destinatarios = state.usuarios.filter(
        (u) => u.rol === 'farmacia' && u.entidadId === msg.destinatarioId
      )
    } else if (msg.destinatarioRol === 'proveedor') {
      destinatarios = state.usuarios.filter((u) => u.rol === 'proveedor')
    }
    const nuevasNotifs = destinatarios.map((u) => ({
      id: generateId('notif'),
      mensaje: 'Nuevo mensaje de ' + msg.remitenteNombre,
      tipo: 'info',
      timestamp: new Date().toISOString(),
      leida: false,
      usuarioId: u.id,
      rol: u.rol,
    }))
    set({
      mensajesChat: [...state.mensajesChat, msg],
      notificaciones: [...nuevasNotifs, ...state.notificaciones].slice(0, 20),
    })
  },

  getMensajesPorFarmacia: (farmaciaId) => {
    const state = get()
    return state.mensajesChat
      .filter((m) => {
        const farmaciaEnvia =
          m.remitenteRol === 'farmacia' &&
          m.remitenteId === farmaciaId &&
          m.destinatarioRol === 'proveedor'
        const farmaciaRecibe =
          m.destinatarioRol === 'farmacia' &&
          m.destinatarioId === farmaciaId &&
          m.remitenteRol === 'proveedor'
        return farmaciaEnvia || farmaciaRecibe
      })
      .sort((a, b) => new Date(a.fecha) - new Date(b.fecha))
  },

  getStatsGenerales: () => {
    const state = get()
    const hoy = getLocalDateString()
    return {
      totalReservas: state.reservas.length,
      reservasPendientes: state.reservas.filter((r) => r.estado === 'pendiente').length,
      autorizacionesPendientes: state.autorizaciones.filter((a) => a.estado === 'pendiente').length,
      medicamentosCriticos: state.inventario.filter((i) => getStockDisponible(i) <= i.stockMinimo).length,
      entregasHoy: state.entregas.filter((e) => {
        if (!e.fechaEntrega) return false
        return e.fechaEntrega.startsWith(hoy)
      }).length,
      entregasParciales: state.entregas.filter((e) => e.estado === 'parcial').length,
      pacientesEnListaEspera: state.listaEspera.filter((w) => w.estado === 'esperando').length,
    }
  },
})
