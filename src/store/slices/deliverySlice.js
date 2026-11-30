import mockEntregas from '../../data/mockEntregas'
import { parsearCodigoQR, generarCodigoQRReserva } from '../../services/qrService'
import { generateId, getStockDisponible } from '../helpers'

export const createDeliverySlice = (set, get) => ({
  entregas: mockEntregas.map((e) => ({
    ...e,
    cantidadSolicitada: e.cantidadSolicitada || 1,
    cantidadEntregada: e.estado === 'entregada' ? (e.cantidadSolicitada || 1) : (e.cantidadEntregada || 0),
    cantidadPendiente: e.estado === 'entregada' ? 0 : (e.cantidadPendiente ?? (e.cantidadSolicitada || 1)),
  })),

  /**
   * Confirma entrega completa o parcial ("pendientes").
   * Si cantidadAEntregar < pendiente actual, queda en estado 'parcial' conservando el saldo restante.
   */
  confirmarEntrega: (entregaId, firmaDigital, cantidadAEntregar = null) => {
    const state = get()
    const entrega = state.entregas.find((e) => e.id === entregaId)
    if (!entrega || entrega.estado === 'entregada') return null

    const solicitada = entrega.cantidadSolicitada || 1
    const yaEntregada = entrega.cantidadEntregada || 0
    const pendienteAntes = entrega.cantidadPendiente ?? Math.max(1, solicitada - yaEntregada)
    const entregarAhora =
      cantidadAEntregar === null || cantidadAEntregar === undefined
        ? pendienteAntes
        : Math.max(1, Math.min(pendienteAntes, Number(cantidadAEntregar) || 1))

    const totalEntregada = yaEntregada + entregarAhora
    const pendienteDespues = Math.max(0, solicitada - totalEntregada)
    const esCompleta = pendienteDespues === 0
    const nuevoEstado = esCompleta ? 'entregada' : 'parcial'

    const nuevasEntregas = state.entregas.map((e) =>
      e.id === entregaId
        ? {
            ...e,
            estado: nuevoEstado,
            firmaDigital,
            cantidadSolicitada: solicitada,
            cantidadEntregada: totalEntregada,
            cantidadPendiente: pendienteDespues,
            fechaEntrega: new Date().toISOString(),
            entregasParciales: [
              ...(e.entregasParciales || []),
              {
                cantidad: entregarAhora,
                firmaDigital,
                fecha: new Date().toISOString(),
              },
            ],
          }
        : e
    )

    const nuevasReservas = state.reservas.map((r) => {
      if (r.id !== entrega.reservaId) return r
      return { ...r, estado: esCompleta ? 'entregada' : 'confirmada' }
    })

    const entregaActualizada = nuevasEntregas.find((e) => e.id === entregaId)

    let nuevoInventario = [...state.inventario]
    let movimientos = [...state.movimientosInventario]
    if (entrega.medicamentoId && entrega.farmaciaId) {
      nuevoInventario = nuevoInventario.map((item) => {
        if (item.farmaciaId === entrega.farmaciaId && item.medicamentoId === entrega.medicamentoId) {
          const nuevoStock = Math.max(0, item.stock - entregarAhora)
          const nuevoReservado = Math.max(0, (item.stockReservado || 0) - entregarAhora)
          const movimiento = {
            id: generateId('mov'),
            farmaciaId: entrega.farmaciaId,
            medicamentoId: entrega.medicamentoId,
            tipo: 'salida',
            cantidad: entregarAhora,
            stockAnterior: item.stock,
            stockNuevo: nuevoStock,
            fecha: new Date().toISOString(),
          }
          movimientos = [movimiento, ...movimientos].slice(0, 200)
          return {
            ...item,
            stock: nuevoStock,
            stockReservado: Math.min(nuevoReservado, nuevoStock),
            ultimaActualizacion: new Date().toISOString(),
          }
        }
        return item
      })
    }

    const updated = nuevoInventario.find(
      (i) => i.farmaciaId === entrega.farmaciaId && i.medicamentoId === entrega.medicamentoId
    )
    let notifStock = null
    if (updated && getStockDisponible(updated) <= updated.stockMinimo) {
      const medicamento = state.medicamentos.find((m) => m.id === entrega.medicamentoId)
      const farmacia = state.farmacias.find((f) => f.id === entrega.farmaciaId)
      notifStock = {
        id: generateId('notif'),
        mensaje: `Stock crítico: ${medicamento?.nombre || ''} en ${farmacia?.nombre || ''} (${getStockDisponible(updated)} disponibles)`,
        tipo: 'warning',
        timestamp: new Date().toISOString(),
        leida: false,
      }
    }

    const mensajeEntrega = esCompleta
      ? `Entrega ${entregaId.slice(0, 6)} confirmada exitosamente`
      : `Entrega parcial (${entregarAhora}/${solicitada} uds). Quedan ${pendienteDespues} unidad(es) pendientes.`

    set({
      entregas: nuevasEntregas,
      reservas: nuevasReservas,
      inventario: nuevoInventario,
      movimientosInventario: movimientos,
      notificaciones: [
        {
          id: generateId('notif'),
          mensaje: mensajeEntrega,
          tipo: esCompleta ? 'success' : 'warning',
          timestamp: new Date().toISOString(),
          leida: false,
        },
        ...(notifStock ? [notifStock] : []),
        ...state.notificaciones,
      ].slice(0, 20),
      auditoria: [
        {
          id: generateId('evt'),
          accion: esCompleta ? 'CONFIRMAR_ENTREGA' : 'CONFIRMAR_ENTREGA_PARCIAL',
          detalle: esCompleta
            ? `Entrega ${entregaId} completada (${totalEntregada}/${solicitada}) para ${entrega.pacienteId}`
            : `Entrega parcial ${entregaId} (${entregarAhora} entregadas, ${pendienteDespues} pendientes) para ${entrega.pacienteId}`,
          usuarioId: state.usuarioActual?.id || '',
          usuarioNombre: state.usuarioActual?.nombre || '',
          usuarioRol: state.usuarioActual?.rol || 'farmacia',
          fecha: new Date().toISOString(),
        },
        ...state.auditoria,
      ].slice(0, 500),
    })

    return entregaActualizada
  },

  buscarEntregaPorQR: (rawCode, farmaciaId = null) => {
    const parsed = parsearCodigoQR(rawCode)
    if (!parsed.valid) return { ok: false, error: parsed.error }
    if (farmaciaId && parsed.farmaciaId !== farmaciaId) {
      return { ok: false, error: 'Este código QR corresponde a otra farmacia' }
    }

    const state = get()
    const entrega = state.entregas.find((e) => e.reservaId === parsed.reservaId)
    if (!entrega) {
      return { ok: false, error: 'No existe una entrega activa asociada a este QR (puede requerir aprobación EPS)' }
    }

    const paciente = state.usuarios.find((u) => u.id === entrega.pacienteId)
    const medicamento = state.medicamentos.find((m) => m.id === entrega.medicamentoId)
    const reserva = state.reservas.find((r) => r.id === entrega.reservaId)

    return {
      ok: true,
      entrega: {
        ...entrega,
        codigoQR: entrega.codigoQR || (reserva ? generarCodigoQRReserva(reserva) : parsed.code),
        pacienteNombre: paciente?.nombre || '',
        pacienteDocumento: paciente?.documento || '',
        medicamentoNombre: medicamento?.nombre || '',
        medicamento: medicamento || null,
        reserva: reserva || null,
      },
    }
  },

  marcarEntregaLista: (entregaId) => {
    const state = get()
    set({
      entregas: state.entregas.map((e) =>
        e.id === entregaId ? { ...e, estado: 'lista' } : e
      ),
      notificaciones: [
        {
          id: generateId('notif'),
          mensaje: `Entrega ${entregaId.slice(0, 6)} marcada como lista`,
          tipo: 'info',
          timestamp: new Date().toISOString(),
          leida: false,
        },
        ...state.notificaciones,
      ].slice(0, 20),
    })
  },

  registrarFalloEntrega: (entregaId, motivo) => {
    const state = get()
    const entrega = state.entregas.find((e) => e.id === entregaId)
    if (!entrega) return
    set({
      entregas: state.entregas.map((e) =>
        e.id === entregaId ? { ...e, estado: 'fallida', motivoFallo: motivo } : e
      ),
      reservas: state.reservas.map((r) =>
        r.id === entrega.reservaId ? { ...r, estado: 'pendiente' } : r
      ),
    })
    get().agregarNotificacion(`Entrega ${entregaId.slice(0, 6)} registrada como fallida: ${motivo}`, 'error')
    get().registrarEvento(
      'REGISTRAR_FALLO_ENTREGA',
      `Entrega ${entregaId}: ${motivo}`,
      state.usuarioActual?.id || ''
    )
  },

  getEntregasPorFarmacia: (farmaciaId) => {
    const state = get()
    return state.entregas
      .filter((e) => e.farmaciaId === farmaciaId)
      .map((e) => {
        const paciente = state.usuarios.find((u) => u.id === e.pacienteId)
        const medicamento = state.medicamentos.find((m) => m.id === e.medicamentoId)
        const reserva = state.reservas.find((r) => r.id === e.reservaId)
        return {
          ...e,
          codigoQR: e.codigoQR || (reserva ? generarCodigoQRReserva(reserva) : ''),
          pacienteNombre: paciente ? paciente.nombre : '',
          pacienteDocumento: paciente ? paciente.documento : '',
          medicamentoNombre: medicamento ? medicamento.nombre : '',
          medicamento: medicamento || null,
          reserva: reserva || null,
        }
      })
  },
})
