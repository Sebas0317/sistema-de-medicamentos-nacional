import mockMedicamentos from '../../data/mockMedicamentos'
import mockInventario from '../../data/mockInventario'
import mockSuministros from '../../data/mockSuministros'
import mockFarmacias from '../../data/mockFarmacias'
import mockEPS from '../../data/mockEPS'
import mockCentrosSalud from '../../data/mockCentrosSalud'
import { suministroSchema } from '../../schemas/domainSchemas'
import { generateId, getStockDisponible } from '../helpers'

export const createInventorySlice = (set, get) => ({
  medicamentos: mockMedicamentos.map((m) => ({ ...m })),
  inventario: mockInventario.map((i) => ({ ...i, stockReservado: i.stockReservado || 0 })),
  suministros: mockSuministros.map((s) => ({ ...s })),
  farmacias: mockFarmacias.map((f) => ({ ...f })),
  eps: mockEPS.map((e) => ({ ...e })),
  centrosSalud: mockCentrosSalud.map((c) => ({ ...c })),
  movimientosInventario: [],
  listaEspera: [],

  // === LISTA DE ESPERA INTELIGENTE ("Avísame cuando llegue") ===
  suscribirListaEspera: (pacienteId, medicamentoId, farmaciaId) => {
    const state = get()
    const existe = state.listaEspera.find(
      (w) =>
        w.pacienteId === pacienteId &&
        w.medicamentoId === medicamentoId &&
        w.farmaciaId === farmaciaId &&
        w.estado === 'esperando'
    )
    if (existe) {
      return { ok: false, error: 'Ya estás en la lista de espera para este medicamento en esta farmacia' }
    }

    const med = state.medicamentos.find((m) => m.id === medicamentoId)
    const farm = state.farmacias.find((f) => f.id === farmaciaId)
    const registro = {
      id: generateId('wait'),
      pacienteId,
      medicamentoId,
      farmaciaId,
      medicamentoNombre: med?.nombre || '',
      farmaciaNombre: farm?.nombre || '',
      fechaSolicitud: new Date().toISOString(),
      fechaNotificacion: null,
      estado: 'esperando',
    }

    set({ listaEspera: [registro, ...state.listaEspera] })
    get().agregarNotificacion(
      `Te avisaremos en cuanto llegue ${med?.nombre || 'el medicamento'} a ${farm?.nombre || 'la farmacia'}`,
      'info',
      { usuarioId: pacienteId }
    )
    get().registrarEvento(
      'SUSCRIBIR_LISTA_ESPERA',
      `Paciente ${pacienteId} en lista de espera por ${med?.nombre || medicamentoId} en ${farm?.nombre || farmaciaId}`,
      pacienteId
    )
    return { ok: true, registro }
  },

  cancelarListaEspera: (waitId) => {
    const state = get()
    set({
      listaEspera: state.listaEspera.map((w) =>
        w.id === waitId ? { ...w, estado: 'cancelada' } : w
      ),
    })
  },

  notificarListaEsperaPorStock: (farmaciaId, medicamentoId, stockDisponible) => {
    if (stockDisponible <= 0) return 0
    const state = get()
    const enCola = state.listaEspera.filter(
      (w) =>
        w.farmaciaId === farmaciaId &&
        w.medicamentoId === medicamentoId &&
        w.estado === 'esperando'
    )
    if (enCola.length === 0) return 0

    const med = state.medicamentos.find((m) => m.id === medicamentoId)
    const farm = state.farmacias.find((f) => f.id === farmaciaId)
    const ahora = new Date().toISOString()

    const nuevasNotifs = enCola.map((w) => ({
      id: generateId('notif'),
      mensaje: `¡Ya disponible! ${med?.nombre || 'Tu medicamento'} llegó a ${farm?.nombre || 'la farmacia'} (${stockDisponible} uds disponibles)`,
      tipo: 'success',
      timestamp: ahora,
      leida: false,
      usuarioId: w.pacienteId,
    }))

    set({
      listaEspera: state.listaEspera.map((w) =>
        enCola.some((e) => e.id === w.id)
          ? { ...w, estado: 'notificada', fechaNotificacion: ahora }
          : w
      ),
      notificaciones: [...nuevasNotifs, ...state.notificaciones].slice(0, 20),
    })
    return enCola.length
  },

  // === EQUIVALENTES GENÉRICOS POR CÓDIGO ATC / CATEGORÍA ===
  getEquivalentesGenericos: (medicamentoId) => {
    const state = get()
    const origen = state.medicamentos.find((m) => m.id === medicamentoId)
    if (!origen) return []

    const atcPrefix = (origen.codigoATC || '').slice(0, 5)
    return state.medicamentos
      .filter((m) => {
        if (m.id === medicamentoId) return false
        const mismoSubgrupoATC = atcPrefix.length >= 4 && (m.codigoATC || '').startsWith(atcPrefix)
        const mismaCategoria = m.categoria === origen.categoria
        return mismoSubgrupoATC || mismaCategoria
      })
      .map((m) => {
        const stockTotal = state.inventario
          .filter((i) => i.medicamentoId === m.id)
          .reduce((acc, i) => acc + getStockDisponible(i), 0)
        const farmaciasDisponibles = state.inventario
          .filter((i) => i.medicamentoId === m.id && getStockDisponible(i) > 0)
          .map((i) => {
            const farm = state.farmacias.find((f) => f.id === i.farmaciaId)
            return { farmaciaId: i.farmaciaId, farmaciaNombre: farm?.nombre || '', disponible: getStockDisponible(i) }
          })
        return {
          ...m,
          mismoSubgrupoATC: atcPrefix.length >= 4 && (m.codigoATC || '').startsWith(atcPrefix),
          stockTotal,
          farmaciasDisponibles,
        }
      })
      .filter((m) => m.stockTotal > 0)
      .sort((a, b) => Number(b.mismoSubgrupoATC) - Number(a.mismoSubgrupoATC) || b.stockTotal - a.stockTotal)
  },

  // === PREDICCIÓN DE DESABASTECIMIENTO (DÍAS DE COBERTURA) ===
  getPrediccionDesabastecimiento: (farmaciaId = null) => {
    const state = get()
    const invFiltrado = farmaciaId
      ? state.inventario.filter((i) => i.farmaciaId === farmaciaId)
      : state.inventario

    return invFiltrado
      .map((item) => {
        const med = state.medicamentos.find((m) => m.id === item.medicamentoId)
        const farm = state.farmacias.find((f) => f.id === item.farmaciaId)
        const disponible = getStockDisponible(item)

        // Demanda observada: entregas + reservas activas de los últimos 30 días + demanda base proporcional al stock mínimo
        const demandaReservas = state.reservas.filter(
          (r) =>
            r.farmaciaId === item.farmaciaId &&
            r.medicamentoId === item.medicamentoId &&
            r.estado !== 'cancelada'
        ).length
        const salidasRecientes = state.movimientosInventario
          .filter(
            (m) =>
              m.farmaciaId === item.farmaciaId &&
              m.medicamentoId === item.medicamentoId &&
              m.tipo === 'salida'
          )
          .reduce((acc, m) => acc + (m.cantidad || 1), 0)

        const consumoDiarioBase = Math.max(0.5, (item.stockMinimo || 10) / 14)
        const consumoDiario = Number((consumoDiarioBase + (demandaReservas + salidasRecientes) / 30).toFixed(2))
        const diasCobertura = disponible === 0 ? 0 : Math.floor(disponible / consumoDiario)

        let riesgo = 'estable'
        if (diasCobertura <= 3) riesgo = 'critico'
        else if (diasCobertura <= 7) riesgo = 'alerta'

        return {
          ...item,
          stockDisponible: disponible,
          medicamentoNombre: med?.nombre || '',
          codigoATC: med?.codigoATC || '',
          farmaciaNombre: farm?.nombre || '',
          consumoDiario,
          diasCobertura,
          riesgo,
        }
      })
      .sort((a, b) => a.diasCobertura - b.diasCobertura)
  },

  // === AJUSTE DE STOCK + NOTIFICACIÓN A LISTA DE ESPERA ===
  actualizarStock: (farmaciaId, medicamentoId, cantidad, operacion) => {
    const numericQty = Number(cantidad)
    if (Number.isNaN(numericQty)) return
    if ((operacion === 'sumar' || operacion === 'restar') && numericQty < 0) return

    const state = get()
    let movimiento = null
    let nuevoDisponible = 0

    const nuevoInventario = state.inventario.map((item) => {
      if (item.farmaciaId === farmaciaId && item.medicamentoId === medicamentoId) {
        let nuevoStock = item.stock
        if (operacion === 'sumar') nuevoStock += numericQty
        else if (operacion === 'restar') nuevoStock = Math.max(0, item.stock - numericQty)
        else if (operacion === 'setear') nuevoStock = Math.max(0, numericQty)

        const stockReservado = Math.min(item.stockReservado || 0, nuevoStock)
        nuevoDisponible = Math.max(0, nuevoStock - stockReservado)

        const diferencia = nuevoStock - item.stock
        movimiento = {
          id: generateId('mov'),
          farmaciaId,
          medicamentoId,
          tipo: diferencia >= 0 ? 'entrada' : 'salida',
          cantidad: Math.abs(diferencia),
          stockAnterior: item.stock,
          stockNuevo: nuevoStock,
          fecha: new Date().toISOString(),
        }

        return {
          ...item,
          stock: nuevoStock,
          stockReservado,
          ultimaActualizacion: new Date().toISOString(),
        }
      }
      return item
    })

    const updated = nuevoInventario.find(
      (i) => i.farmaciaId === farmaciaId && i.medicamentoId === medicamentoId
    )

    let notif = null
    if (updated && getStockDisponible(updated) <= updated.stockMinimo) {
      const medicamento = state.medicamentos.find((m) => m.id === medicamentoId)
      const farmacia = state.farmacias.find((f) => f.id === farmaciaId)
      notif = {
        id: generateId('notif'),
        mensaje: `Stock crítico: ${medicamento?.nombre || ''} en ${farmacia?.nombre || ''} (${getStockDisponible(updated)} disponibles)`,
        tipo: 'warning',
        timestamp: new Date().toISOString(),
        leida: false,
      }
    }

    set({
      inventario: nuevoInventario,
      movimientosInventario: movimiento
        ? [movimiento, ...state.movimientosInventario].slice(0, 200)
        : state.movimientosInventario,
      notificaciones: notif
        ? [notif, ...state.notificaciones].slice(0, 20)
        : state.notificaciones,
    })

    if (movimiento && movimiento.tipo === 'entrada' && nuevoDisponible > 0) {
      get().notificarListaEsperaPorStock(farmaciaId, medicamentoId, nuevoDisponible)
    }
  },

  // === REGISTRO DE SUMINISTRO (VALIDADO CON ZOD) ===
  registrarSuministro: (datos) => {
    const parsed = suministroSchema.safeParse(datos)
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message || 'Datos de suministro inválidos',
      }
    }

    const valid = parsed.data
    const state = get()
    const sumId = generateId('sum')

    const nuevoSuministro = {
      id: sumId,
      proveedorId: valid.proveedorId,
      farmaciaId: valid.farmaciaId,
      medicamentoId: valid.medicamentoId,
      cantidad: valid.cantidad,
      numeroLote: valid.numeroLote,
      fechaVencimiento: valid.fechaVencimiento,
      fechaRegistro: new Date().toISOString(),
      estado: 'entregado',
      observaciones: valid.observaciones || '',
      condicionesTransporte: valid.condicionesTransporte || '',
    }

    set({ suministros: [...state.suministros, nuevoSuministro] })

    // Sumar al stock (también dispara alertas de lista de espera automáticamente)
    get().actualizarStock(valid.farmaciaId, valid.medicamentoId, valid.cantidad, 'sumar')

    get().agregarNotificacion(
      `Suministro registrado: ${valid.cantidad} unidades del lote ${valid.numeroLote}`,
      'success'
    )
    get().registrarEvento(
      'REGISTRAR_SUMINISTRO',
      `Suministro: ${valid.cantidad} unidades de lote ${valid.numeroLote} a farmacia ${valid.farmaciaId}`,
      valid.proveedorId
    )

    return { ok: true, suministro: nuevoSuministro }
  },

  // === SELECTORES DE INVENTARIO ===
  getInventarioPorFarmacia: (farmaciaId) => {
    const state = get()
    return state.inventario
      .filter((i) => i.farmaciaId === farmaciaId)
      .map((item) => {
        const med = state.medicamentos.find((m) => m.id === item.medicamentoId)
        return {
          ...item,
          stockDisponible: getStockDisponible(item),
          medicamentoNombre: med ? med.nombre : '',
          medicamento: med || null,
        }
      })
  },

  getMedicamentosCriticos: () => {
    const state = get()
    return state.inventario
      .filter((i) => getStockDisponible(i) <= i.stockMinimo)
      .map((item) => {
        const med = state.medicamentos.find((m) => m.id === item.medicamentoId)
        const farm = state.farmacias.find((f) => f.id === item.farmaciaId)
        return {
          ...item,
          stockDisponible: getStockDisponible(item),
          medicamentoNombre: med ? med.nombre : '',
          medicamento: med || null,
          farmaciaNombre: farm ? farm.nombre : '',
          farmacia: farm || null,
        }
      })
  },

  getSuministrosPorProveedor: (proveedorId) => {
    const state = get()
    return state.suministros
      .filter((s) => s.proveedorId === proveedorId)
      .map((s) => {
        const farm = state.farmacias.find((f) => f.id === s.farmaciaId)
        const med = state.medicamentos.find((m) => m.id === s.medicamentoId)
        return {
          ...s,
          farmaciaNombre: farm ? farm.nombre : '',
          medicamentoNombre: med ? med.nombre : '',
        }
      })
  },
})
