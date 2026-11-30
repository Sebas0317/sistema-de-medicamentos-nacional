import { describe, it, expect, beforeEach } from 'vitest'
import useStore from '../store/useStore'
import mockUsuarios from '../data/mockUsuarios'
import mockMedicamentos from '../data/mockMedicamentos'
import mockInventario from '../data/mockInventario'
import mockReservas from '../data/mockReservas'
import mockAutorizaciones from '../data/mockAutorizaciones'
import mockEntregas from '../data/mockEntregas'
import mockSuministros from '../data/mockSuministros'
import mockFarmacias from '../data/mockFarmacias'
import mockEPS from '../data/mockEPS'
import mockCentrosSalud from '../data/mockCentrosSalud'
import mockCitasMedicas from '../data/mockCitasMedicas'
import mockFormulasMedicas from '../data/mockFormulasMedicas'

function resetStore() {
  useStore.setState({
    usuarioActual: null,
    medicamentos: mockMedicamentos.map((m) => ({ ...m })),
    inventario: mockInventario.map((i) => ({ ...i })),
    reservas: mockReservas.map((r) => ({ ...r })),
    autorizaciones: mockAutorizaciones.map((a) => ({ ...a })),
    entregas: mockEntregas.map((e) => ({ ...e })),
    suministros: mockSuministros.map((s) => ({ ...s })),
    farmacias: mockFarmacias.map((f) => ({ ...f })),
    eps: mockEPS.map((e) => ({ ...e })),
    centrosSalud: mockCentrosSalud.map((c) => ({ ...c })),
    citasMedicas: mockCitasMedicas.map((c) => ({ ...c })),
    formulasMedicas: mockFormulasMedicas.map((f) => ({ ...f })),
    usuarios: mockUsuarios.map((u) => ({ ...u })),
    notificaciones: [],
    auditoria: [],
    movimientosInventario: [],
    darkMode: false,
    mensajesChat: [],
    favoritos: [],
    ultimoAcceso: null,
    accentColor: 'default',
    codigosOTP: {},
    notificacionesProgramadas: [],
  })
}

describe('SNSDM Store — Autenticación y Seguridad (HU-01)', () => {
  beforeEach(resetStore)

  it('permite iniciar sesión por documento y oculta la contraseña en usuarioActual', () => {
    const res = useStore.getState().login('1020345678', 'paciente123', 'paciente')
    expect(res.ok).toBe(true)
    expect(res.usuario.rol).toBe('paciente')
    expect(res.usuario.password).toBeUndefined()
    expect(useStore.getState().usuarioActual.password).toBeUndefined()
    expect(useStore.getState().auditoria[0].accion).toBe('INICIO_SESION')
  })

  it('rechaza acceso cuando el rol no coincide sin dejar sesión abierta', () => {
    const res = useStore.getState().login('1020345678', 'paciente123', 'admin')
    expect(res.ok).toBe(false)
    expect(useStore.getState().usuarioActual).toBeNull()
    expect(useStore.getState().auditoria).toHaveLength(0)
  })

  it('genera OTP con contacto enmascarado y consume el código tras un solo uso', () => {
    const otpRes = useStore.getState().generarOTP('1020345678')
    expect(otpRes.ok).toBe(true)
    expect(otpRes.contactoEnmascarado.correo).toMatch(/\*\*\*\*@/)

    const loginOk = useStore.getState().loginConOTP('1020345678', '1234')
    expect(loginOk.ok).toBe(true)
    expect(loginOk.usuario.password).toBeUndefined()

    // Reutilizar el mismo OTP debe fallar
    useStore.getState().logout()
    const reuse = useStore.getState().loginConOTP('1020345678', '1234')
    expect(reuse.ok).toBe(false)
  })

  it('no expone la contraseña del paciente al consultar el historial clínico', () => {
    const historial = useStore.getState().getHistorialClinico('u1')
    expect(historial.paciente).toBeTruthy()
    expect(historial.paciente.password).toBeUndefined()
  })

  it('valida la contraseña actual y la longitud mínima al cambiar contraseña', () => {
    const badCurrent = useStore.getState().cambiarContrasena('u1', 'wrong', 'nueva123')
    expect(badCurrent.success).toBe(false)

    const tooShort = useStore.getState().cambiarContrasena('u1', 'paciente123', '123')
    expect(tooShort.success).toBe(false)

    const ok = useStore.getState().cambiarContrasena('u1', 'paciente123', 'nueva123')
    expect(ok.success).toBe(true)
    expect(useStore.getState().login('1020345678', 'nueva123', 'paciente').ok).toBe(true)
  })
})

describe('SNSDM Store — Reservas, Autorizaciones EPS y Fórmulas (HU-03, HU-04, HU-06)', () => {
  beforeEach(resetStore)

  it('crea reserva confirmada y entrega pendiente cuando el medicamento no requiere autorización', () => {
    const medSinAuth = mockMedicamentos.find((m) => !m.requiereAutorizacion)
    const invConStock = mockInventario.find((i) => i.medicamentoId === medSinAuth.id && i.stock > 0)

    const entregasAntes = useStore.getState().entregas.length
    const res = useStore.getState().crearReserva({
      pacienteId: 'u1',
      medicamentoId: medSinAuth.id,
      farmaciaId: invConStock.farmaciaId,
      fechaReclamacion: '2026-12-20',
      horaReclamacion: '10:00',
    })

    expect(res.ok).toBe(true)
    expect(res.reserva.estado).toBe('confirmada')
    expect(res.reserva.autorizacionId).toBeNull()
    expect(useStore.getState().entregas.length).toBe(entregasAntes + 1)
  })

  it('crea reserva pendiente + solicitud de autorización EPS cuando el medicamento requiere autorización', () => {
    const medConAuth = mockMedicamentos.find((m) => m.requiereAutorizacion)
    const invConStock = mockInventario.find((i) => i.medicamentoId === medConAuth.id && i.stock > 0)

    const res = useStore.getState().crearReserva({
      pacienteId: 'u1',
      medicamentoId: medConAuth.id,
      farmaciaId: invConStock.farmaciaId,
      fechaReclamacion: '2026-12-20',
      horaReclamacion: '11:00',
    })

    expect(res.ok).toBe(true)
    expect(res.reserva.estado).toBe('pendiente')
    expect(res.reserva.autorizacionId).toBeTruthy()

    const entregasAntes = useStore.getState().entregas.length
    useStore.getState().aprobarAutorizacion(res.reserva.autorizacionId)
    expect(useStore.getState().entregas.length).toBe(entregasAntes + 1)
    expect(useStore.getState().reservas.find((r) => r.id === res.reserva.id).estado).toBe('confirmada')

    // Idempotencia: volver a aprobar no duplica entregas
    useStore.getState().aprobarAutorizacion(res.reserva.autorizacionId)
    expect(useStore.getState().entregas.length).toBe(entregasAntes + 1)
  })

  it('impide reservar cuando el stock es 0', () => {
    const invSinStock = mockInventario.find((i) => i.stock === 0)
    const res = useStore.getState().crearReserva({
      pacienteId: 'u1',
      medicamentoId: invSinStock.medicamentoId,
      farmaciaId: invSinStock.farmaciaId,
      fechaReclamacion: '2026-12-20',
      horaReclamacion: '09:00',
    })
    expect(res.ok).toBe(false)
  })

  it('al rechazar una autorización cancela la reserva asociada y guarda el motivo', () => {
    const medConAuth = mockMedicamentos.find((m) => m.requiereAutorizacion)
    const invConStock = mockInventario.find((i) => i.medicamentoId === medConAuth.id && i.stock > 0)
    const { reserva } = useStore.getState().crearReserva({
      pacienteId: 'u1',
      medicamentoId: medConAuth.id,
      farmaciaId: invConStock.farmaciaId,
      fechaReclamacion: '2026-12-21',
      horaReclamacion: '14:00',
    })

    useStore.getState().rechazarAutorizacion(reserva.autorizacionId, 'Sin cobertura en plan actual')
    const updatedReserva = useStore.getState().reservas.find((r) => r.id === reserva.id)
    const updatedAuth = useStore.getState().autorizaciones.find((a) => a.id === reserva.autorizacionId)
    expect(updatedReserva.estado).toBe('cancelada')
    expect(updatedAuth.estado).toBe('rechazada')
    expect(updatedAuth.motivoRechazo).toBe('Sin cobertura en plan actual')
  })

  it('extiende una fórmula vencida por 90 días cuando la EPS aprueba la solicitud', () => {
    const vencida = mockFormulasMedicas.find((f) => f.estado === 'vencida')
    const sol = useStore.getState().solicitarAutorizacionFormula(vencida.id)
    expect(sol.ok).toBe(true)
    expect(useStore.getState().formulasMedicas.find((f) => f.id === vencida.id).estado).toBe('autorizacion_pendiente')

    useStore.getState().aprobarAutorizacion(sol.autorizacionId)
    const reactivada = useStore.getState().formulasMedicas.find((f) => f.id === vencida.id)
    expect(reactivada.estado).toBe('activa')
  })

  it('cancela reserva en cascada con esquema de notificación consistente (timestamp)', () => {
    const medConAuth = mockMedicamentos.find((m) => m.requiereAutorizacion)
    const invConStock = mockInventario.find((i) => i.medicamentoId === medConAuth.id && i.stock > 0)
    const { reserva } = useStore.getState().crearReserva({
      pacienteId: 'u1',
      medicamentoId: medConAuth.id,
      farmaciaId: invConStock.farmaciaId,
      fechaReclamacion: '2026-12-22',
      horaReclamacion: '08:00',
    })

    useStore.getState().cancelarReserva(reserva.id)
    expect(useStore.getState().reservas.find((r) => r.id === reserva.id).estado).toBe('cancelada')
    expect(useStore.getState().autorizaciones.find((a) => a.id === reserva.autorizacionId).estado).toBe('cancelada')
    expect(useStore.getState().notificaciones[0].timestamp).toBeTruthy()
    expect(typeof useStore.getState().notificaciones[0].id).toBe('string')
  })

  it('vence solo las reservas del paciente indicado cuando se pasa pacienteId', () => {
    useStore.setState({
      reservas: [
        { id: 'r_old_u1', pacienteId: 'u1', medicamentoId: 'm1', farmaciaId: 'f1', fechaReclamacion: '2020-01-01', horaReclamacion: '10:00', estado: 'confirmada' },
        { id: 'r_old_u2', pacienteId: 'u2', medicamentoId: 'm1', farmaciaId: 'f1', fechaReclamacion: '2020-01-01', horaReclamacion: '10:00', estado: 'confirmada' },
      ],
    })

    const count = useStore.getState().verificarVencimientoReservas('u1')
    expect(count).toBe(1)
    expect(useStore.getState().reservas.find((r) => r.id === 'r_old_u1').estado).toBe('cancelada')
    expect(useStore.getState().reservas.find((r) => r.id === 'r_old_u2').estado).toBe('confirmada')
  })
})

describe('SNSDM Store — Inventario, Entregas y Suministros (HU-05, HU-09, HU-10)', () => {
  beforeEach(resetStore)

  it('actualiza stock, impide valores negativos y registra movimientos en orden descendente', () => {
    const item = mockInventario[0]
    useStore.getState().actualizarStock(item.farmaciaId, item.medicamentoId, 10, 'sumar')
    useStore.getState().actualizarStock(item.farmaciaId, item.medicamentoId, 3, 'restar')

    const updated = useStore.getState().inventario.find(
      (i) => i.farmaciaId === item.farmaciaId && i.medicamentoId === item.medicamentoId
    )
    expect(updated.stock).toBe(item.stock + 7)
    expect(useStore.getState().movimientosInventario[0].tipo).toBe('salida')
    expect(useStore.getState().movimientosInventario[1].tipo).toBe('entrada')

    // Setear valor negativo se recorta a 0
    useStore.getState().actualizarStock(item.farmaciaId, item.medicamentoId, -50, 'setear')
    const clamped = useStore.getState().inventario.find(
      (i) => i.farmaciaId === item.farmaciaId && i.medicamentoId === item.medicamentoId
    )
    expect(clamped.stock).toBe(0)
  })

  it('confirma entrega, descuenta 1 unidad de stock y evita doble descuento por idempotencia', () => {
    const pendiente = mockEntregas.find((e) => e.estado === 'pendiente' || e.estado === 'lista')
    const invAntes = useStore.getState().inventario.find(
      (i) => i.farmaciaId === pendiente.farmaciaId && i.medicamentoId === pendiente.medicamentoId
    )

    const primera = useStore.getState().confirmarEntrega(pendiente.id, 'CC 1020345678')
    expect(primera).toBeTruthy()
    expect(primera.estado).toBe('entregada')

    const invDespues = useStore.getState().inventario.find(
      (i) => i.farmaciaId === pendiente.farmaciaId && i.medicamentoId === pendiente.medicamentoId
    )
    expect(invDespues.stock).toBe(Math.max(0, invAntes.stock - 1))

    // Segundo intento sobre entrega ya completada devuelve null y no vuelve a descontar
    const segunda = useStore.getState().confirmarEntrega(pendiente.id, 'CC 1020345678')
    expect(segunda).toBeNull()
    const invFinal = useStore.getState().inventario.find(
      (i) => i.farmaciaId === pendiente.farmaciaId && i.medicamentoId === pendiente.medicamentoId
    )
    expect(invFinal.stock).toBe(invDespues.stock)
  })

  it('registra suministro válido sumando al stock y rechaza cantidades inválidas', () => {
    const sampleInv = mockInventario[0]
    const bad = useStore.getState().registrarSuministro({
      proveedorId: 'prov1',
      farmaciaId: sampleInv.farmaciaId,
      medicamentoId: sampleInv.medicamentoId,
      cantidad: 0,
      numeroLote: 'LOT-BAD',
      fechaVencimiento: '2028-01-01',
    })
    expect(bad.ok).toBe(false)

    const ok = useStore.getState().registrarSuministro({
      proveedorId: 'prov1',
      farmaciaId: sampleInv.farmaciaId,
      medicamentoId: sampleInv.medicamentoId,
      cantidad: 25,
      numeroLote: 'LOT-2026-999',
      fechaVencimiento: '2028-01-01',
    })
    expect(ok.ok).toBe(true)
    const invDespues = useStore.getState().inventario.find(
      (i) => i.farmaciaId === sampleInv.farmaciaId && i.medicamentoId === sampleInv.medicamentoId
    )
    expect(invDespues.stock).toBe(sampleInv.stock + 25)
  })

  it('genera IDs únicos para notificaciones creadas en el mismo milisegundo', () => {
    useStore.getState().agregarNotificacion('Alerta 1', 'warning')
    useStore.getState().agregarNotificacion('Alerta 2', 'error')
    useStore.getState().agregarNotificacion('Alerta 3', 'info')
    const ids = useStore.getState().notificaciones.map((n) => n.id)
    expect(new Set(ids).size).toBe(3)
  })
})

describe('Integridad referencial de datos mock (12 archivos)', () => {
  it('todas las referencias entre inventario, reservas, autorizaciones, entregas, citas y fórmulas son válidas', () => {
    const userIds = new Set(mockUsuarios.map((u) => u.id))
    const medIds = new Set(mockMedicamentos.map((m) => m.id))
    const farmIds = new Set(mockFarmacias.map((f) => f.id))
    const epsIds = new Set(mockEPS.map((e) => e.id))
    const centroIds = new Set(mockCentrosSalud.map((c) => c.id))
    const reservaIds = new Set(mockReservas.map((r) => r.id))

    for (const inv of mockInventario) {
      expect(farmIds.has(inv.farmaciaId)).toBe(true)
      expect(medIds.has(inv.medicamentoId)).toBe(true)
    }
    for (const res of mockReservas) {
      expect(userIds.has(res.pacienteId)).toBe(true)
      expect(medIds.has(res.medicamentoId)).toBe(true)
      expect(farmIds.has(res.farmaciaId)).toBe(true)
    }
    for (const auth of mockAutorizaciones) {
      expect(userIds.has(auth.pacienteId)).toBe(true)
      expect(medIds.has(auth.medicamentoId)).toBe(true)
      expect(epsIds.has(auth.epsId)).toBe(true)
    }
    for (const ent of mockEntregas) {
      expect(userIds.has(ent.pacienteId)).toBe(true)
      expect(medIds.has(ent.medicamentoId)).toBe(true)
      expect(farmIds.has(ent.farmaciaId)).toBe(true)
      expect(reservaIds.has(ent.reservaId)).toBe(true)
    }
    for (const cita of mockCitasMedicas) {
      expect(userIds.has(cita.pacienteId)).toBe(true)
      expect(centroIds.has(cita.centroSaludId)).toBe(true)
    }
    for (const formula of mockFormulasMedicas) {
      expect(userIds.has(formula.pacienteId)).toBe(true)
      for (const m of formula.medicamentos) {
        expect(medIds.has(m.medicamentoId)).toBe(true)
      }
    }
  })
})
