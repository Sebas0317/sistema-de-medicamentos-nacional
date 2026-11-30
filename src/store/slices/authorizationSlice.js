import mockAutorizaciones from '../../data/mockAutorizaciones'
import { generarCodigoQRReserva } from '../../services/qrService'
import { generateId, getLocalDateString } from '../helpers'

export const createAuthorizationSlice = (set, get) => ({
  autorizaciones: mockAutorizaciones.map((a) => ({ ...a })),

  aprobarAutorizacion: (autorizacionId) => {
    const state = get()
    const auth = state.autorizaciones.find((a) => a.id === autorizacionId)
    if (!auth || auth.estado !== 'pendiente') return

    let nuevasFormulas = [...state.formulasMedicas]
    const nuevasEntregas = [...state.entregas]
    let nuevasReservas = [...state.reservas]

    if (auth.tipo === 'extension_formula' && auth.formulaId) {
      const formula = state.formulasMedicas.find((f) => f.id === auth.formulaId)
      if (formula) {
        const nuevaFecha = new Date()
        nuevaFecha.setDate(nuevaFecha.getDate() + 90)
        nuevasFormulas = nuevasFormulas.map((f) =>
          f.id === auth.formulaId
            ? { ...f, estado: 'activa', fechaVencimiento: getLocalDateString(nuevaFecha) }
            : f
        )
      }
    } else {
      const reserva = auth.reservaId
        ? state.reservas.find((r) => r.id === auth.reservaId)
        : null
      const cantidad = reserva?.cantidad || 1
      const farmaciaId = reserva?.farmaciaId || ''
      const codigoQR = reserva?.codigoQR || (reserva ? generarCodigoQRReserva(reserva) : '')

      const nuevaEntrega = {
        id: generateId('ent'),
        reservaId: auth.reservaId,
        farmaciaId,
        pacienteId: auth.pacienteId,
        medicamentoId: auth.medicamentoId,
        cantidadSolicitada: cantidad,
        cantidadEntregada: 0,
        cantidadPendiente: cantidad,
        codigoQR,
        estado: 'pendiente',
        fechaAsignacion: new Date().toISOString(),
        fechaEntrega: null,
        esADomicilio: reserva?.esADomicilio || false,
        direccion: reserva?.direccion || '',
        firmaDigital: '',
      }

      if (reserva) {
        nuevasReservas = nuevasReservas.map((r) =>
          r.id === auth.reservaId ? { ...r, estado: 'confirmada' } : r
        )
      }
      nuevasEntregas.push(nuevaEntrega)
    }

    set({
      autorizaciones: state.autorizaciones.map((a) =>
        a.id === autorizacionId
          ? { ...a, estado: 'aprobada', fechaRespuesta: new Date().toISOString() }
          : a
      ),
      reservas: nuevasReservas,
      entregas: nuevasEntregas,
      formulasMedicas: nuevasFormulas,
      notificaciones: [
        {
          id: generateId('notif'),
          mensaje: `Autorización ${autorizacionId.slice(0, 6)} aprobada exitosamente`,
          tipo: 'success',
          timestamp: new Date().toISOString(),
          leida: false,
        },
        ...state.notificaciones,
      ].slice(0, 20),
      auditoria: [
        {
          id: generateId('evt'),
          accion: 'APROBAR_AUTORIZACION',
          detalle: `Autorización ${autorizacionId} aprobada para ${auth.pacienteId}`,
          usuarioId: state.usuarioActual?.id || '',
          usuarioNombre: state.usuarioActual?.nombre || '',
          usuarioRol: state.usuarioActual?.rol || 'eps',
          fecha: new Date().toISOString(),
        },
        ...state.auditoria,
      ].slice(0, 500),
    })
  },

  rechazarAutorizacion: (autorizacionId, motivo) => {
    const state = get()
    const auth = state.autorizaciones.find((a) => a.id === autorizacionId)
    if (!auth || auth.estado !== 'pendiente') return

    let nuevasFormulas = [...state.formulasMedicas]
    let nuevasReservas = [...state.reservas]
    let nuevoInventario = [...state.inventario]

    if (auth.tipo === 'extension_formula' && auth.formulaId) {
      nuevasFormulas = nuevasFormulas.map((f) =>
        f.id === auth.formulaId ? { ...f, estado: 'vencida' } : f
      )
    }

    if (auth.reservaId) {
      const reserva = state.reservas.find((r) => r.id === auth.reservaId)
      if (reserva) {
        const qty = reserva.cantidad || 1
        nuevoInventario = nuevoInventario.map((i) =>
          i.farmaciaId === reserva.farmaciaId && i.medicamentoId === reserva.medicamentoId
            ? { ...i, stockReservado: Math.max(0, (i.stockReservado || 0) - qty) }
            : i
        )
      }
      nuevasReservas = nuevasReservas.map((r) =>
        r.id === auth.reservaId ? { ...r, estado: 'cancelada' } : r
      )
    }

    set({
      inventario: nuevoInventario,
      autorizaciones: state.autorizaciones.map((a) =>
        a.id === autorizacionId
          ? { ...a, estado: 'rechazada', motivoRechazo: motivo, fechaRespuesta: new Date().toISOString() }
          : a
      ),
      formulasMedicas: nuevasFormulas,
      reservas: nuevasReservas,
      notificaciones: [
        {
          id: generateId('notif'),
          mensaje: `Autorización ${autorizacionId.slice(0, 6)} rechazada`,
          tipo: 'error',
          timestamp: new Date().toISOString(),
          leida: false,
        },
        ...state.notificaciones,
      ].slice(0, 20),
      auditoria: [
        {
          id: generateId('evt'),
          accion: 'RECHAZAR_AUTORIZACION',
          detalle: `Autorización ${autorizacionId} rechazada: ${motivo}`,
          usuarioId: state.usuarioActual?.id || '',
          usuarioNombre: state.usuarioActual?.nombre || '',
          usuarioRol: state.usuarioActual?.rol || 'eps',
          fecha: new Date().toISOString(),
        },
        ...state.auditoria,
      ].slice(0, 500),
    })
  },

  actualizarEstadoAutorizacion: (id, estado, motivo) => {
    if (estado === 'aprobada') {
      get().aprobarAutorizacion(id)
    } else if (estado === 'rechazada') {
      get().rechazarAutorizacion(id, motivo || '')
    }
  },

  getAutorizacionesPorEPS: (epsId) => {
    const state = get()
    return state.autorizaciones
      .filter((a) => a.epsId === epsId)
      .map((a) => {
        const paciente = state.usuarios.find((u) => u.id === a.pacienteId)
        const medicamento = state.medicamentos.find((m) => m.id === a.medicamentoId)
        return {
          ...a,
          pacienteNombre: paciente ? paciente.nombre : '',
          pacienteDocumento: paciente ? paciente.documento : '',
          medicamentoNombre: medicamento ? medicamento.nombre : '',
          medicamento: medicamento || null,
        }
      })
  },
})
