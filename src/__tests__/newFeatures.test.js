import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import useStore from '../store/useStore'
import { getStockDisponible } from '../store/helpers'
import { generarCodigoQRReserva, parsearCodigoQR } from '../services/qrService'
import {
  buscarMedicamentosINVIMA,
  consultarPreciosSISMED,
  buscarPrestadoresREPS,
  clearDatosAbiertosCache,
} from '../services/datosAbiertosApi'
import { calcularRutaOSRM, buscarDireccionesColombia } from '../services/geoApi'
import { formatCOP, csvCell } from '../utils/formatters'
import mockUsuarios from '../data/mockUsuarios'
import mockMedicamentos from '../data/mockMedicamentos'
import mockInventario from '../data/mockInventario'
import mockReservas from '../data/mockReservas'
import mockAutorizaciones from '../data/mockAutorizaciones'
import mockEntregas from '../data/mockEntregas'
import mockSuministros from '../data/mockSuministros'
import mockFarmacias from '../data/mockFarmacias'

function resetStore() {
  useStore.setState({
    usuarioActual: null,
    usuarios: mockUsuarios.map((u) => ({ ...u })),
    medicamentos: mockMedicamentos.map((m) => ({ ...m })),
    inventario: mockInventario.map((i) => ({ ...i, stockReservado: 0 })),
    reservas: mockReservas.map((r) => ({ ...r, cantidad: 1 })),
    autorizaciones: mockAutorizaciones.map((a) => ({ ...a })),
    entregas: mockEntregas.map((e) => ({
      ...e,
      cantidadSolicitada: 1,
      cantidadEntregada: e.estado === 'entregada' ? 1 : 0,
      cantidadPendiente: e.estado === 'entregada' ? 0 : 1,
    })),
    suministros: mockSuministros.map((s) => ({ ...s })),
    farmacias: mockFarmacias.map((f) => ({ ...f })),
    notificaciones: [],
    auditoria: [],
    movimientosInventario: [],
    listaEspera: [],
    fontScale: 'normal',
    highContrast: false,
  })
}

describe('QR Verificable + Stock Atómico + Entregas Parciales', () => {
  beforeEach(resetStore)

  it('genera y valida un código QR con checksum y rechaza códigos alterados', () => {
    const code = generarCodigoQRReserva({ id: 'res99', pacienteId: 'u1', farmaciaId: 'f1' })
    const parsed = parsearCodigoQR(code)
    expect(parsed.valid).toBe(true)
    expect(parsed.reservaId).toBe('res99')
    expect(parsed.farmaciaId).toBe('f1')

    const tampered = parsearCodigoQR(code.replace('res99', 'res88'))
    expect(tampered.valid).toBe(false)
  })

  it('aparta stock atómicamente evitando sobreventa y libera al cancelar', () => {
    const medSinAuth = mockMedicamentos.find((m) => !m.requiereAutorizacion)
    useStore.setState({
      inventario: useStore.getState().inventario.map((i) =>
        i.farmaciaId === 'f1' && i.medicamentoId === medSinAuth.id
          ? { ...i, stock: 3, stockReservado: 0 }
          : i
      ),
    })

    const r1 = useStore.getState().crearReserva({
      pacienteId: 'u1',
      medicamentoId: medSinAuth.id,
      farmaciaId: 'f1',
      cantidad: 2,
      fechaReclamacion: '2099-12-20',
      horaReclamacion: '10:00',
    })
    expect(r1.ok).toBe(true)

    const invAfter1 = useStore.getState().inventario.find((i) => i.farmaciaId === 'f1' && i.medicamentoId === medSinAuth.id)
    expect(invAfter1.stockReservado).toBe(2)
    expect(getStockDisponible(invAfter1)).toBe(1)

    // Intentar reservar 2 unidades más debe fallar porque solo queda 1 disponible
    const r2 = useStore.getState().crearReserva({
      pacienteId: 'u2',
      medicamentoId: medSinAuth.id,
      farmaciaId: 'f1',
      cantidad: 2,
      fechaReclamacion: '2099-12-20',
      horaReclamacion: '11:00',
    })
    expect(r2.ok).toBe(false)

    // Cancelar r1 libera las 2 unidades
    useStore.getState().cancelarReserva(r1.reserva.id)
    const invReleased = useStore.getState().inventario.find((i) => i.farmaciaId === 'f1' && i.medicamentoId === medSinAuth.id)
    expect(invReleased.stockReservado).toBe(0)
    expect(getStockDisponible(invReleased)).toBe(3)
  })

  it('soporta entrega parcial ("pendientes") y cierre posterior del saldo restante con QR', () => {
    const medSinAuth = mockMedicamentos.find((m) => !m.requiereAutorizacion)
    useStore.setState({
      inventario: useStore.getState().inventario.map((i) =>
        i.farmaciaId === 'f1' && i.medicamentoId === medSinAuth.id
          ? { ...i, stock: 10, stockReservado: 0 }
          : i
      ),
    })

    const { reserva } = useStore.getState().crearReserva({
      pacienteId: 'u1',
      medicamentoId: medSinAuth.id,
      farmaciaId: 'f1',
      cantidad: 4,
      fechaReclamacion: '2099-12-20',
      horaReclamacion: '10:00',
    })

    // Verificar búsqueda por QR desde farmacia correcta e incorrecta
    const wrongFarm = useStore.getState().buscarEntregaPorQR(reserva.codigoQR, 'f2')
    expect(wrongFarm.ok).toBe(false)

    const found = useStore.getState().buscarEntregaPorQR(reserva.codigoQR, 'f1')
    expect(found.ok).toBe(true)
    expect(found.entrega.cantidadSolicitada).toBe(4)

    // Despacho parcial de 2 unidades
    const parcial = useStore.getState().confirmarEntrega(found.entrega.id, 'CC 1020345678', 2)
    expect(parcial.estado).toBe('parcial')
    expect(parcial.cantidadEntregada).toBe(2)
    expect(parcial.cantidadPendiente).toBe(2)

    const invMid = useStore.getState().inventario.find((i) => i.farmaciaId === 'f1' && i.medicamentoId === medSinAuth.id)
    expect(invMid.stock).toBe(8)
    expect(invMid.stockReservado).toBe(2)

    // Completar saldo restante de 2 unidades
    const final = useStore.getState().confirmarEntrega(found.entrega.id, 'CC 1020345678', 2)
    expect(final.estado).toBe('entregada')
    expect(final.cantidadEntregada).toBe(4)
    expect(final.cantidadPendiente).toBe(0)

    const invEnd = useStore.getState().inventario.find((i) => i.farmaciaId === 'f1' && i.medicamentoId === medSinAuth.id)
    expect(invEnd.stock).toBe(6)
    expect(invEnd.stockReservado).toBe(0)
  })
})

describe('Lista de espera inteligente, Equivalentes ATC, Predicción y Accesibilidad', () => {
  beforeEach(resetStore)

  it('notifica automáticamente a pacientes en lista de espera cuando un proveedor registra suministro', () => {
    const sinStock = mockInventario.find((i) => i.stock === 0)
    const sub = useStore.getState().suscribirListaEspera('u1', sinStock.medicamentoId, sinStock.farmaciaId)
    expect(sub.ok).toBe(true)

    // Evitar duplicados
    const dup = useStore.getState().suscribirListaEspera('u1', sinStock.medicamentoId, sinStock.farmaciaId)
    expect(dup.ok).toBe(false)

    // Proveedor abastece el medicamento agotado
    const sum = useStore.getState().registrarSuministro({
      proveedorId: 'prov1',
      farmaciaId: sinStock.farmaciaId,
      medicamentoId: sinStock.medicamentoId,
      cantidad: 30,
      numeroLote: 'LOT-WAIT-01',
      fechaVencimiento: '2028-06-01',
    })
    expect(sum.ok).toBe(true)

    const waitItem = useStore.getState().listaEspera.find((w) => w.id === sub.registro.id)
    expect(waitItem.estado).toBe('notificada')
    expect(
      useStore.getState().notificaciones.some((n) => n.usuarioId === 'u1' && n.mensaje.includes('¡Ya disponible!'))
    ).toBe(true)
  })

  it('sugiere equivalentes genéricos disponibles por grupo terapéutico / categoría', () => {
    const med = mockMedicamentos[0]
    const eqs = useStore.getState().getEquivalentesGenericos(med.id)
    expect(Array.isArray(eqs)).toBe(true)
    for (const eq of eqs) {
      expect(eq.id).not.toBe(med.id)
      expect(eq.stockTotal).toBeGreaterThan(0)
    }
  })

  it('calcula predicción de desabastecimiento (días de cobertura y nivel de riesgo)', () => {
    const pred = useStore.getState().getPrediccionDesabastecimiento()
    expect(pred.length).toBe(mockInventario.length)
    expect(pred[0].diasCobertura).toBeLessThanOrEqual(pred[pred.length - 1].diasCobertura)
    const sinStock = pred.find((p) => p.stockDisponible === 0)
    expect(sinStock.diasCobertura).toBe(0)
    expect(sinStock.riesgo).toBe('critico')
  })

  it('actualiza preferencias de accesibilidad (fontScale y highContrast) y formatea COP + CSV seguro', () => {
    useStore.getState().setFontScale('xlarge')
    useStore.getState().toggleHighContrast()
    expect(useStore.getState().fontScale).toBe('xlarge')
    expect(useStore.getState().highContrast).toBe(true)

    expect(formatCOP(15000)).toMatch(/15\.000/)
    expect(csvCell('=SUM(A1:A2)')).toBe('"\'=SUM(A1:A2)"')
  })
})

describe('Servicios API externos (Datos Abiertos Colombia + OSRM + Nominatim)', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    clearDatosAbiertosCache()
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  it('normaliza resultados de INVIMA, SISMED y REPS correctamente', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          expedientecum: '20048021',
          consecutivocum: '41',
          producto: 'ACETAMINOFEN 500MG',
          principioactivo: 'ACETAMINOFEN',
          titular: 'LAB DEMO',
          registrosanitario: 'INVIMA 2023M-001',
          estadoregistro: 'Vigente',
          atc: 'N02BE01',
          valorminimo: '1200',
          valorpromedio: '2500',
          valormaximo: '4000',
          codigohabilitacion: '11001001',
          nombre_sede: 'IPS DEMO BOGOTA',
          municipio: 'BOGOTA',
        },
      ],
    })

    const invima = await buscarMedicamentosINVIMA('Acetaminofen')
    expect(invima[0].cum).toBe('20048021-41')
    expect(invima[0].codigoATC).toBe('N02BE01')

    const sismed = await consultarPreciosSISMED('N02BE01')
    expect(sismed[0].valorPromedio).toBe(2500)

    const reps = await buscarPrestadoresREPS('BOGOTA')
    expect(reps[0].nombre).toBe('IPS DEMO BOGOTA')
  })

  it('parsea rutas GeoJSON de OSRM (invirtiendo [lng,lat] a [lat,lng]) y sugerencias Nominatim', async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          routes: [
            {
              distance: 4250,
              duration: 720,
              geometry: { coordinates: [[-74.08, 4.63], [-74.06, 4.65]] },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [{ place_id: 101, display_name: 'Calle 72, Bogotá, Colombia', lat: '4.65', lon: '-74.06' }],
      })

    const ruta = await calcularRutaOSRM({ lat: 4.63, lng: -74.08 }, { lat: 4.65, lng: -74.06 }, 'driving')
    expect(ruta.distanceKm).toBe(4.25)
    expect(ruta.durationMin).toBe(12)
    expect(ruta.coordinates[0]).toEqual([4.63, -74.08])

    const dirs = await buscarDireccionesColombia('Calle 72 Bogota')
    expect(dirs[0].displayName).toContain('Bogotá')
  })
})
