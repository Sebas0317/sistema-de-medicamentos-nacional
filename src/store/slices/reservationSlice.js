import mockReservas from '../../data/mockReservas'
import mockCitasMedicas from '../../data/mockCitasMedicas'
import mockFormulasMedicas from '../../data/mockFormulasMedicas'
import { reservaSchema } from '../../schemas/domainSchemas'
import { generarCodigoQRReserva } from '../../services/qrService'
import { generateId, sanitizeUser, getStockDisponible, getLocalDateString } from '../helpers'

export const createReservationSlice = (set, get) => ({
  reservas: mockReservas.map((r) => ({
    ...r,
    cantidad: r.cantidad || 1,
    codigoQR: r.codigoQR || generarCodigoQRReserva(r),
  })),
  citasMedicas: mockCitasMedicas.map((c) => ({ ...c })),
  formulasMedicas: mockFormulasMedicas.map((f) => ({ ...f })),

  crearReserva: (datos) => {
    const parsed = reservaSchema.safeParse(datos)
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message || 'Datos de reserva inválidos',
      }
    }

    const {
      pacienteId,
      medicamentoId,
      farmaciaId,
      fechaReclamacion,
      horaReclamacion,
      cantidad,
      notas,
      esADomicilio,
      direccion,
    } = parsed.data

    const state = get()

    // Verificar stock disponible (descontando unidades ya bloqueadas por reservas activas)
    const inventarioItem = state.inventario.find(
      (i) => i.farmaciaId === farmaciaId && i.medicamentoId === medicamentoId
    )
    const disponible = getStockDisponible(inventarioItem)
    if (!inventarioItem || disponible < cantidad) {
      return {
        ok: false,
        error:
          disponible === 0
            ? 'Sin stock disponible en esta farmacia (todas las unidades están agotadas o reservadas)'
            : `Solo hay ${disponible} unidad(es) disponible(s) en esta farmacia`,
      }
    }

    const medicamento = state.medicamentos.find((m) => m.id === medicamentoId)
    const reservaId = generateId('res')
    const codigoQR = generarCodigoQRReserva({ id: reservaId, pacienteId, farmaciaId })
    let autorizacionId = null
    let estadoReserva = 'pendiente'
    let nuevasAutorizaciones = [...state.autorizaciones]
    let nuevasEntregas = [...state.entregas]

    if (medicamento && medicamento.requiereAutorizacion) {
      const paciente = state.usuarios.find((u) => u.id === pacienteId)
      const authId = generateId('auth')
      autorizacionId = authId
      nuevasAutorizaciones = [
        ...nuevasAutorizaciones,
        {
          id: authId,
          reservaId,
          pacienteId,
          medicamentoId,
          epsId: paciente ? paciente.epsId : 'eps1',
          estado: 'pendiente',
          motivoRechazo: '',
          cobertura: 'Pendiente',
          observaciones: 'Autorización generada automáticamente al crear la reserva.',
          fechaSolicitud: new Date().toISOString(),
          fechaRespuesta: null,
        },
      ]
    } else {
      estadoReserva = 'confirmada'
      const entregaId = generateId('ent')
      nuevasEntregas = [
        ...nuevasEntregas,
        {
          id: entregaId,
          reservaId,
          farmaciaId,
          pacienteId,
          medicamentoId,
          cantidadSolicitada: cantidad,
          cantidadEntregada: 0,
          cantidadPendiente: cantidad,
          codigoQR,
          estado: 'pendiente',
          fechaAsignacion: new Date().toISOString(),
          fechaEntrega: null,
          esADomicilio,
          direccion: esADomicilio ? direccion : '',
          firmaDigital: '',
        },
      ]
    }

    // Bloqueo atómico de stock (hold temporal hasta entrega, cancelación o vencimiento)
    const nuevoInventario = state.inventario.map((i) =>
      i.farmaciaId === farmaciaId && i.medicamentoId === medicamentoId
        ? { ...i, stockReservado: (i.stockReservado || 0) + cantidad }
        : i
    )

    const nuevaReserva = {
      id: reservaId,
      pacienteId,
      medicamentoId,
      farmaciaId,
      cantidad,
      codigoQR,
      fechaCreacion: new Date().toISOString(),
      fechaReclamacion,
      horaReclamacion,
      notas,
      estado: estadoReserva,
      requiereAutorizacion: medicamento ? medicamento.requiereAutorizacion : false,
      autorizacionId,
      esADomicilio,
      direccion: esADomicilio ? direccion : '',
    }

    set({
      inventario: nuevoInventario,
      reservas: [...state.reservas, nuevaReserva],
      autorizaciones: nuevasAutorizaciones,
      entregas: nuevasEntregas,
    })

    const medNombre = medicamento ? medicamento.nombre : 'medicamento'
    const farmNombre = state.farmacias.find((f) => f.id === farmaciaId)?.nombre || ''
    get().agregarNotificacion(`Reserva creada para ${medNombre} (${cantidad} ud.)`, 'success')
    get().registrarEvento(
      'CREAR_RESERVA',
      `Reserva creada para ${medNombre} (${cantidad} ud.) en ${farmNombre}`,
      pacienteId
    )

    return { ok: true, reserva: nuevaReserva }
  },

  cancelarReserva: (reservaId) => {
    const state = get()
    const reserva = state.reservas.find((r) => r.id === reservaId)
    if (!reserva || reserva.estado === 'cancelada' || reserva.estado === 'entregada') return

    const qtyToRelease = reserva.cantidad || 1

    const nuevoInventario = state.inventario.map((i) =>
      i.farmaciaId === reserva.farmaciaId && i.medicamentoId === reserva.medicamentoId
        ? { ...i, stockReservado: Math.max(0, (i.stockReservado || 0) - qtyToRelease) }
        : i
    )

    let nuevasAutorizaciones = [...state.autorizaciones]
    if (reserva.autorizacionId) {
      nuevasAutorizaciones = nuevasAutorizaciones.map((a) =>
        a.id === reserva.autorizacionId ? { ...a, estado: 'cancelada' } : a
      )
    }

    const nuevasEntregas = state.entregas.map((e) =>
      e.reservaId === reservaId ? { ...e, estado: 'fallida' } : e
    )

    set({
      inventario: nuevoInventario,
      reservas: state.reservas.map((r) =>
        r.id === reservaId ? { ...r, estado: 'cancelada' } : r
      ),
      autorizaciones: nuevasAutorizaciones,
      entregas: nuevasEntregas,
      notificaciones: [
        {
          id: generateId('notif'),
          mensaje: `Reserva #${reservaId.slice(0, 6)} cancelada y stock liberado`,
          tipo: 'warning',
          leida: false,
          timestamp: new Date().toISOString(),
        },
        ...state.notificaciones,
      ].slice(0, 20),
      auditoria: [
        {
          id: generateId('evt'),
          accion: 'CANCELAR_RESERVA',
          detalle: `Reserva ${reservaId} cancelada por el usuario`,
          usuarioId: reserva.pacienteId,
          usuarioNombre: state.usuarios.find((u) => u.id === reserva.pacienteId)?.nombre || '',
          usuarioRol: 'paciente',
          fecha: new Date().toISOString(),
        },
        ...state.auditoria,
      ].slice(0, 500),
    })

    // Si liberar el stock hace disponible el medicamento, notificar lista de espera
    const invActualizado = nuevoInventario.find(
      (i) => i.farmaciaId === reserva.farmaciaId && i.medicamentoId === reserva.medicamentoId
    )
    if (invActualizado && getStockDisponible(invActualizado) > 0) {
      get().notificarListaEsperaPorStock(
        reserva.farmaciaId,
        reserva.medicamentoId,
        getStockDisponible(invActualizado)
      )
    }
  },

  reprogramarReserva: (reservaId, nuevaFecha, nuevaHora) => {
    if (!nuevaFecha || !nuevaHora) return { ok: false, error: 'Fecha y hora son requeridas' }
    const state = get()
    const reserva = state.reservas.find((r) => r.id === reservaId)
    if (!reserva) return { ok: false, error: 'Reserva no encontrada' }
    if (reserva.estado !== 'pendiente' && reserva.estado !== 'confirmada') {
      return { ok: false, error: 'Solo se pueden reprogramar reservas pendientes o confirmadas' }
    }
    set({
      reservas: state.reservas.map((r) =>
        r.id === reservaId ? { ...r, fechaReclamacion: nuevaFecha, horaReclamacion: nuevaHora } : r
      ),
    })
    get().agregarNotificacion('Reserva reprogramada exitosamente', 'success')
    get().registrarEvento(
      'REPROGRAMAR_RESERVA',
      `Reserva ${reservaId} reprogramada a ${nuevaFecha} ${nuevaHora}`,
      reserva.pacienteId
    )
    return { ok: true }
  },

  verificarVencimientoReservas: (pacienteId = null) => {
    const state = get()
    const hoy = getLocalDateString()
    let vencidas = 0
    const liberaciones = []

    const nuevasReservas = state.reservas.map((r) => {
      const aplicaPaciente = !pacienteId || r.pacienteId === pacienteId
      if (
        aplicaPaciente &&
        (r.estado === 'pendiente' || r.estado === 'confirmada') &&
        r.fechaReclamacion &&
        r.fechaReclamacion < hoy
      ) {
        vencidas += 1
        liberaciones.push({ farmaciaId: r.farmaciaId, medicamentoId: r.medicamentoId, qty: r.cantidad || 1 })
        return { ...r, estado: 'cancelada' }
      }
      return r
    })

    if (vencidas > 0) {
      let nuevoInventario = [...state.inventario]
      for (const lib of liberaciones) {
        nuevoInventario = nuevoInventario.map((i) =>
          i.farmaciaId === lib.farmaciaId && i.medicamentoId === lib.medicamentoId
            ? { ...i, stockReservado: Math.max(0, (i.stockReservado || 0) - lib.qty) }
            : i
        )
      }
      set({ reservas: nuevasReservas, inventario: nuevoInventario })
      get().agregarNotificacion(
        `${vencidas} reserva(s) vencida(s) cancelada(s) automáticamente`,
        'warning'
      )
    }
    return vencidas
  },

  solicitarAutorizacionFormula: (formulaId) => {
    const state = get()
    const formula = state.formulasMedicas.find((f) => f.id === formulaId)
    if (!formula) return { ok: false, error: 'Fórmula no encontrada' }
    if (formula.estado !== 'vencida') {
      return { ok: false, error: 'Solo se puede solicitar autorización para fórmulas vencidas' }
    }

    const paciente = state.usuarios.find((u) => u.id === formula.pacienteId)
    const authId = generateId('auth')

    const nuevasAutorizaciones = [
      ...state.autorizaciones,
      {
        id: authId,
        epsId: paciente ? paciente.epsId : 'eps1',
        pacienteId: formula.pacienteId,
        medicamentoId: formula.medicamentos[0]?.medicamentoId || '',
        tipo: 'extension_formula',
        estado: 'pendiente',
        cobertura: 'Pendiente',
        fechaSolicitud: new Date().toISOString(),
        fechaRespuesta: null,
        diagnosticoCIE10: '',
        diagnostico: formula.diagnostico,
        observaciones: `Solicitud de extensión de fórmula médica #${formulaId} - ${formula.medico} (${formula.especialidad}). Vencimiento original: ${formula.fechaVencimiento}`,
        reservaId: null,
        motivoRechazo: '',
        formulaId,
      },
    ]

    set({
      autorizaciones: nuevasAutorizaciones,
      formulasMedicas: state.formulasMedicas.map((f) =>
        f.id === formulaId ? { ...f, estado: 'autorizacion_pendiente' } : f
      ),
    })

    get().agregarNotificacion('Solicitud de autorización enviada a la EPS', 'success')
    get().registrarEvento(
      'SOLICITAR_AUTORIZACION_FORMULA',
      `Solicitud de extensión para fórmula ${formulaId} del paciente ${formula.pacienteId}`,
      formula.pacienteId
    )

    return { ok: true, autorizacionId: authId }
  },

  getReservasPorPaciente: (pacienteId) => {
    const state = get()
    return state.reservas
      .filter((r) => r.pacienteId === pacienteId)
      .map((r) => {
        const med = state.medicamentos.find((m) => m.id === r.medicamentoId)
        const farm = state.farmacias.find((f) => f.id === r.farmaciaId)
        const auth = r.autorizacionId
          ? state.autorizaciones.find((a) => a.id === r.autorizacionId)
          : null
        const entrega = state.entregas.find((e) => e.reservaId === r.id) || null
        return {
          ...r,
          codigoQR: r.codigoQR || generarCodigoQRReserva(r),
          medicamentoNombre: med ? med.nombre : '',
          medicamento: med || null,
          farmaciaNombre: farm ? farm.nombre : '',
          farmacia: farm || null,
          autorizacion: auth || null,
          entrega,
        }
      })
  },

  getReservasPorFarmaciaId: (farmaciaId) => {
    const state = get()
    return state.reservas.filter((r) => r.farmaciaId === farmaciaId)
  },

  getCitasMedicasPorPaciente: (pacienteId) => {
    const state = get()
    return state.citasMedicas
      .filter((c) => c.pacienteId === pacienteId)
      .map((c) => {
        const cs = state.centrosSalud.find((h) => h.id === c.centroSaludId)
        const formula = c.formulaId
          ? state.formulasMedicas.find((f) => f.id === c.formulaId)
          : null
        return { ...c, centroSalud: cs || null, formula: formula || null }
      })
      .sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
  },

  getFormulasPorPaciente: (pacienteId) => {
    const state = get()
    return state.formulasMedicas
      .filter((f) => f.pacienteId === pacienteId)
      .map((f) => {
        const cita = state.citasMedicas.find((c) => c.id === f.citaMedicaId)
        const cs = cita ? state.centrosSalud.find((h) => h.id === cita.centroSaludId) : null
        return {
          ...f,
          cita: cita ? { ...cita, centroSalud: cs || null } : null,
          requiereAutorizacion: f.medicamentos.some((m) => {
            const med = state.medicamentos.find((medItem) => medItem.id === m.medicamentoId)
            return med ? med.requiereAutorizacion : false
          }),
        }
      })
      .sort((a, b) => new Date(b.fechaEmision) - new Date(a.fechaEmision))
  },

  getHistorialClinico: (pacienteId) => {
    const state = get()
    const citas = state.getCitasMedicasPorPaciente(pacienteId)
    const formulas = state.getFormulasPorPaciente(pacienteId)
    const reservas = state.getReservasPorPaciente(pacienteId)
    const paciente = sanitizeUser(state.usuarios.find((u) => u.id === pacienteId))
    return { paciente, citas, formulas, reservas }
  },
})
