import { generateId } from '../helpers'

export const createAuditSlice = (set, get) => ({
  auditoria: [],

  registrarEvento: (accion, detalle, usuarioId) => {
    const state = get()
    const usuario = state.usuarios.find((u) => u.id === usuarioId)
    const evento = {
      id: generateId('evt'),
      accion,
      detalle,
      usuarioId,
      usuarioNombre: usuario ? usuario.nombre : 'Sistema',
      usuarioRol: usuario ? usuario.rol : 'sistema',
      fecha: new Date().toISOString(),
    }
    set({ auditoria: [evento, ...state.auditoria].slice(0, 500) })
  },

  getEventosAuditoria: (filtros = {}) => {
    const state = get()
    let eventos = [...state.auditoria]
    if (filtros.accion) eventos = eventos.filter((e) => e.accion === filtros.accion)
    if (filtros.rol) eventos = eventos.filter((e) => e.usuarioRol === filtros.rol)
    if (filtros.desde) eventos = eventos.filter((e) => e.fecha >= filtros.desde)
    if (filtros.hasta) eventos = eventos.filter((e) => e.fecha <= filtros.hasta)
    return eventos
  },
})
