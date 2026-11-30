import { useState, useMemo, useEffect } from 'react'
import {
  Search, Pill, AlertTriangle, MapPin, Clock, Package, Share2,
  BellRing, Sparkles, Database, DollarSign, RefreshCw, CheckCircle2, Loader2
} from 'lucide-react'
import useStore from '../../store/useStore'
import { getStockDisponible } from '../../store/helpers'
import { buscarMedicamentosINVIMA, consultarPreciosSISMED } from '../../services/datosAbiertosApi'
import { buscarDireccionesColombia } from '../../services/geoApi'
import { formatCOP, getLocalDateString } from '../../utils/formatters'
import Navbar from '../../components/shared/Navbar'
import Breadcrumb from '../../components/shared/Breadcrumb'
import Badge from '../../components/shared/Badge'
import Modal from '../../components/shared/Modal'
import EmptyState from '../../components/shared/EmptyState'

const categorias = [
  'todas', 'analgésico', 'antibiótico', 'cardiovascular', 'antidiabético',
  'gastrointestinal', 'respiratorio', 'neurológico', 'inmunosupresor', 'endocrino'
]

function getStockBadge(disponible, stockMinimo) {
  if (disponible === 0) return { text: 'Sin stock', variant: 'danger' }
  if (disponible <= stockMinimo) return { text: 'Stock bajo', variant: 'warning' }
  if (disponible <= stockMinimo * 2) return { text: 'Stock moderado', variant: 'info' }
  return { text: 'Disponible', variant: 'success' }
}

function getStockColorClass(disponible, stockMinimo) {
  if (disponible === 0) return 'text-red-500'
  if (disponible <= stockMinimo) return 'text-amber-500'
  return 'text-green-600'
}

function getTomorrowLocalDate() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return getLocalDateString(d)
}

export default function BuscarMedicamento() {
  const usuarioActual = useStore((s) => s.usuarioActual)
  const medicamentos = useStore((s) => s.medicamentos)
  const inventario = useStore((s) => s.inventario)
  const farmacias = useStore((s) => s.farmacias)
  const eps = useStore((s) => s.eps)
  const listaEspera = useStore((s) => s.listaEspera)
  const crearReserva = useStore((s) => s.crearReserva)
  const suscribirListaEspera = useStore((s) => s.suscribirListaEspera)
  const getEquivalentesGenericos = useStore((s) => s.getEquivalentesGenericos)
  const agregarNotificacion = useStore((s) => s.agregarNotificacion)

  const [modoVista, setModoVista] = useState('local') // 'local' | 'invima'
  const [busqueda, setBusqueda] = useState('')
  const [categoria, setCategoria] = useState('todas')
  const [soloDisponible, setSoloDisponible] = useState(false)
  const [selectedMed, setSelectedMed] = useState(null)

  // Modal reserva
  const [showModal, setShowModal] = useState(false)
  const [selectedFarmId, setSelectedFarmId] = useState('')
  const [cantidadReserva, setCantidadReserva] = useState(1)
  const [fechaReclamacion, setFechaReclamacion] = useState('')
  const [horaReclamacion, setHoraReclamacion] = useState('10:00')
  const [notas, setNotas] = useState('')
  const [esADomicilio, setEsADomicilio] = useState(false)
  const [direccion, setDireccion] = useState('')
  const [sugerenciasDir, setSugerenciasDir] = useState([])
  const [buscandoDir, setBuscandoDir] = useState(false)
  const [loading, setLoading] = useState(false)
  const [reservaError, setReservaError] = useState('')
  const [shareModal, setShareModal] = useState(null)

  // INVIMA (datos.gov.co)
  const [invimaQuery, setInvimaQuery] = useState('')
  const [invimaResultados, setInvimaResultados] = useState([])
  const [invimaLoading, setInvimaLoading] = useState(false)
  const [invimaError, setInvimaError] = useState('')

  // SISMED precios regulados (datos.gov.co)
  const [sismedData, setSismedData] = useState([])
  const [sismedLoading, setSismedLoading] = useState(false)
  const [sismedError, setSismedError] = useState('')
  const [sismedConsultadoId, setSismedConsultadoId] = useState(null)

  // Autocompletado Nominatim con debounce
  useEffect(() => {
    if (!esADomicilio || direccion.trim().length < 4) {
      setSugerenciasDir([])
      return
    }
    const timer = setTimeout(async () => {
      setBuscandoDir(true)
      const resultados = await buscarDireccionesColombia(direccion)
      setSugerenciasDir(resultados)
      setBuscandoDir(false)
    }, 450)
    return () => clearTimeout(timer)
  }, [direccion, esADomicilio])

  const filtrados = useMemo(() => {
    let result = [...medicamentos]
    if (busqueda) {
      const q = busqueda.toLowerCase()
      result = result.filter(
        (m) => m.nombre.toLowerCase().includes(q) || m.codigoATC.toLowerCase().includes(q)
      )
    }
    if (categoria !== 'todas') result = result.filter((m) => m.categoria === categoria)
    if (soloDisponible) {
      const medIdsConStock = new Set(
        inventario.filter((i) => getStockDisponible(i) > 0).map((i) => i.medicamentoId)
      )
      result = result.filter((m) => medIdsConStock.has(m.id))
    }
    return result
  }, [medicamentos, busqueda, categoria, soloDisponible, inventario])

  const disponibilidad = useMemo(() => {
    if (!selectedMed) return []
    return inventario
      .filter((i) => i.medicamentoId === selectedMed.id)
      .map((i) => {
        const farm = farmacias.find((f) => f.id === i.farmaciaId)
        return {
          ...i,
          stockDisponible: getStockDisponible(i),
          farmaciaNombre: farm?.nombre || '',
          farmacia: farm,
        }
      })
  }, [selectedMed, inventario, farmacias])

  const equivalentes = useMemo(() => {
    if (!selectedMed) return []
    return getEquivalentesGenericos(selectedMed.id)
  }, [selectedMed, inventario, medicamentos, getEquivalentesGenericos])

  const hayAlgunaSinStock = disponibilidad.some((d) => d.stockDisponible === 0)

  const handleSelectMed = (med) => {
    setSelectedMed(med)
    setSismedData([])
    setSismedError('')
    setSismedConsultadoId(null)
  }

  const handleConsultarSISMED = async () => {
    if (!selectedMed) return
    setSismedLoading(true)
    setSismedError('')
    try {
      const term = selectedMed.codigoATC || selectedMed.nombre.split(' ')[0]
      let rows = await consultarPreciosSISMED(term, 5)
      if (rows.length === 0 && selectedMed.codigoATC) {
        rows = await consultarPreciosSISMED(selectedMed.nombre.split(' ')[0], 5)
      }
      setSismedData(rows)
      setSismedConsultadoId(selectedMed.id)
    } catch {
      setSismedError('No se pudo conectar con SISMED (datos.gov.co). Intenta de nuevo en unos segundos.')
    } finally {
      setSismedLoading(false)
    }
  }

  const handleBuscarINVIMA = async (e) => {
    e?.preventDefault()
    if (invimaQuery.trim().length < 2) {
      setInvimaError('Escribe al menos 2 caracteres (ej: Acetaminofen, Losartan, Insulina)')
      return
    }
    setInvimaLoading(true)
    setInvimaError('')
    try {
      const rows = await buscarMedicamentosINVIMA(invimaQuery.trim(), 12)
      setInvimaResultados(rows)
      if (rows.length === 0) {
        setInvimaError('No se encontraron registros vigentes en INVIMA para esa búsqueda.')
      }
    } catch {
      setInvimaError('Error consultando la API oficial del INVIMA (datos.gov.co). Verifica tu conexión.')
    } finally {
      setInvimaLoading(false)
    }
  }

  const handleReservar = (farmaciaId) => {
    setSelectedFarmId(farmaciaId)
    setCantidadReserva(1)
    setReservaError('')
    setFechaReclamacion('')
    setHoraReclamacion('10:00')
    setNotas('')
    setEsADomicilio(false)
    setDireccion('')
    setSugerenciasDir([])
    setShowModal(true)
  }

  const handleConfirmarReserva = () => {
    if (!usuarioActual || !selectedMed) return
    if (!fechaReclamacion) { setReservaError('Selecciona una fecha'); return }
    if (esADomicilio && direccion.trim().length < 5) {
      setReservaError('Ingresa una dirección válida para envío a domicilio')
      return
    }
    setLoading(true)
    setReservaError('')
    setTimeout(() => {
      const result = crearReserva({
        pacienteId: usuarioActual.id,
        medicamentoId: selectedMed.id,
        farmaciaId: selectedFarmId,
        cantidad: Number(cantidadReserva) || 1,
        fechaReclamacion,
        horaReclamacion,
        notas,
        esADomicilio,
        direccion: direccion.trim()
      })
      if (result.ok) {
        setShowModal(false)
      } else {
        setReservaError(result.error)
      }
      setLoading(false)
    }, 350)
  }

  const handleUnirseListaEspera = (farmaciaId) => {
    if (!usuarioActual || !selectedMed) return
    suscribirListaEspera(usuarioActual.id, selectedMed.id, farmaciaId)
  }

  const estaEnListaEspera = (farmaciaId) => {
    if (!usuarioActual || !selectedMed) return false
    return listaEspera.some(
      (w) =>
        w.pacienteId === usuarioActual.id &&
        w.medicamentoId === selectedMed.id &&
        w.farmaciaId === farmaciaId &&
        w.estado === 'esperando'
    )
  }

  const handleCopyShareLink = async (medNombre) => {
    const shareUrl = `snsdm.gov.co/med/${medNombre.toLowerCase().replace(/\s+/g, '-')}`
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl)
        agregarNotificacion('Enlace copiado al portapapeles', 'success')
      }
    } catch {
      agregarNotificacion('No se pudo copiar el enlace automáticamente', 'warning')
    } finally {
      setShareModal(null)
    }
  }

  const epsPaciente = eps.find((e) => e.id === usuarioActual?.epsId)
  const selectedFarmInv = disponibilidad.find((d) => d.farmaciaId === selectedFarmId)
  const maxCantidad = Math.max(1, Math.min(30, selectedFarmInv?.stockDisponible || 1))

  const horarios = Array.from({ length: 10 }, (_, i) => {
    const h = i + 8
    return `${String(h).padStart(2, '0')}:00`
  })

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar rol="paciente" />
      <div className="max-w-7xl mx-auto px-4 py-6">
        <Breadcrumb />

        {/* Selector de modo: Red SNSDM vs Catálogo oficial INVIMA */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <h1 className="text-xl font-bold text-gray-900">Buscar medicamento</h1>
          <div className="flex gap-1 bg-white p-1 rounded-xl border border-gray-200 shadow-sm">
            <button
              onClick={() => setModoVista('local')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium rounded-lg transition-colors ${
                modoVista === 'local' ? 'bg-accent text-white' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Pill size={15} />
              Red de farmacias
            </button>
            <button
              onClick={() => setModoVista('invima')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium rounded-lg transition-colors ${
                modoVista === 'invima' ? 'bg-accent text-white' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Database size={15} />
              Catálogo INVIMA (En vivo)
            </button>
          </div>
        </div>

        {modoVista === 'invima' ? (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <div className="mb-4">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Database size={18} className="text-accent" />
                Consulta en vivo — INVIMA Medicamentos Vigentes (CUM)
              </h2>
              <p className="text-xs text-gray-500 mt-1">
                Conectado a la API oficial de Datos Abiertos Colombia (<code>datos.gov.co/resource/i7cb-raxc.json</code>).
              </p>
            </div>

            <form onSubmit={handleBuscarINVIMA} className="flex flex-col sm:flex-row gap-2 mb-5">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={invimaQuery}
                  onChange={(e) => setInvimaQuery(e.target.value)}
                  placeholder="Ej: Acetaminofen, Losartan, Metformina, Amoxicilina..."
                  className="w-full pl-9 pr-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-accent outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={invimaLoading}
                className="px-5 py-2.5 bg-accent text-white text-sm font-medium rounded-lg hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {invimaLoading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                {invimaLoading ? 'Consultando...' : 'Consultar INVIMA'}
              </button>
            </form>

            {invimaError && (
              <div className="p-3 mb-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">
                {invimaError}
              </div>
            )}

            {invimaResultados.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {invimaResultados.map((item) => (
                  <div key={item.id} className="p-4 border border-gray-200 rounded-xl hover:border-accent/40 transition-colors">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-gray-900 text-sm">{item.producto}</h3>
                        <p className="text-xs text-gray-500 mt-0.5">{item.principioActivo || item.descripcionATC}</p>
                      </div>
                      <Badge text={item.estadoRegistro} variant="success" />
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-gray-600">
                      <div><span className="text-gray-400">CUM:</span> <span className="font-mono font-medium">{item.cum}</span></div>
                      <div><span className="text-gray-400">ATC:</span> <span className="font-mono font-medium">{item.codigoATC || 'N/A'}</span></div>
                      <div className="col-span-2"><span className="text-gray-400">Reg. Sanitario:</span> {item.registroSanitario}</div>
                      <div className="col-span-2"><span className="text-gray-400">Titular:</span> {item.titular}</div>
                      {item.viaAdministracion && (
                        <div className="col-span-2"><span className="text-gray-400">Vía:</span> {item.viaAdministracion}</div>
                      )}
                    </div>
                    {item.descripcionComercial && (
                      <p className="text-[11px] text-gray-400 mt-2 line-clamp-2">{item.descripcionComercial}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Lista de medicamentos */}
            <div>
              <div className="flex flex-col sm:flex-row gap-2 mb-4">
                <div className="relative flex-1">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Buscar por nombre o código ATC..."
                    className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-accent outline-none"
                  />
                </div>
                <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-accent outline-none">
                  {categorias.map((c) => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-600 mb-4">
                <input type="checkbox" checked={soloDisponible} onChange={(e) => setSoloDisponible(e.target.checked)} className="rounded border-gray-300 text-accent focus:ring-accent" />
                Solo con stock disponible
              </label>

              <div className="space-y-2 max-h-[calc(100vh-300px)] overflow-y-auto scrollbar-thin pr-1">
                {filtrados.map((med) => (
                  <div
                    key={med.id}
                    onClick={() => handleSelectMed(med)}
                    className={`p-4 bg-white rounded-xl border cursor-pointer transition-all hover:shadow-md ${
                      selectedMed?.id === med.id ? 'border-accent shadow-md' : 'border-gray-100 shadow-sm'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-semibold text-gray-900">{med.nombre}</h3>
                        <p className="text-xs text-gray-400 mt-0.5">ATC: {med.codigoATC}</p>
                      </div>
                      <div className="flex gap-1 items-center">
                        <Badge text={med.categoria} variant="neutral" />
                        {med.requiereAutorizacion && <Badge text="Requiere auth. EPS" variant="warning" />}
                        <button
                          onClick={(e) => { e.stopPropagation(); setShareModal(med.nombre) }}
                          className="p-1.5 text-gray-400 hover:text-accent hover:bg-accent/10 rounded-lg"
                          title="Compartir"
                        >
                          <Share2 size={14} />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-gray-500 mt-2">{med.presentacion} · {med.laboratorio}</p>
                  </div>
                ))}
                {filtrados.length === 0 && (
                  <EmptyState icon={Search} title="Sin resultados" description="No se encontraron medicamentos con esos filtros" />
                )}
              </div>
            </div>

            {/* Disponibilidad + SISMED + Equivalentes */}
            <div>
              {!selectedMed ? (
                <EmptyState icon={Pill} title="Selecciona un medicamento" description="Haz clic en un medicamento de la lista para ver su disponibilidad, precios SISMED y equivalentes" />
              ) : (
                <div className="space-y-4">
                  <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-lg font-bold text-gray-900">{selectedMed.nombre}</h2>
                        <p className="text-sm text-gray-500 mt-1">{selectedMed.descripcion}</p>
                      </div>
                      <span className="text-xs font-mono bg-gray-100 text-gray-600 px-2 py-1 rounded">
                        {selectedMed.codigoATC}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-3">
                      <Badge text={selectedMed.categoria} variant="neutral" />
                      <Badge text={selectedMed.presentacion} variant="info" />
                      <Badge text={selectedMed.laboratorio} variant="purple" />
                    </div>

                    {/* Botón consulta SISMED en vivo */}
                    <div className="mt-4 pt-3 border-t border-gray-100">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-gray-600 flex items-center gap-1">
                          <DollarSign size={14} className="text-green-600" />
                          Precios públicos SISMED (datos.gov.co)
                        </span>
                        <button
                          onClick={handleConsultarSISMED}
                          disabled={sismedLoading}
                          className="text-xs font-medium text-accent hover:underline flex items-center gap-1 disabled:opacity-50"
                        >
                          <RefreshCw size={12} className={sismedLoading ? 'animate-spin' : ''} />
                          {sismedLoading ? 'Consultando...' : 'Consultar precios'}
                        </button>
                      </div>

                      {sismedError && (
                        <p className="text-xs text-amber-600 mt-2">{sismedError}</p>
                      )}

                      {sismedConsultadoId === selectedMed.id && !sismedLoading && sismedData.length === 0 && !sismedError && (
                        <p className="text-xs text-gray-400 mt-2">Sin reportes públicos recientes en SISMED para este código ATC.</p>
                      )}

                      {sismedData.length > 0 && (
                        <div className="mt-2 space-y-1.5">
                          {sismedData.slice(0, 3).map((p) => (
                            <div key={p.id} className="p-2.5 bg-green-50/60 border border-green-100 rounded-lg text-xs">
                              <p className="font-medium text-gray-800 line-clamp-1">{p.descripcionComercial || p.descripcionATC}</p>
                              <div className="flex flex-wrap gap-3 mt-1 text-gray-600">
                                <span>Mín: <strong>{formatCOP(p.valorMinimo)}</strong></span>
                                <span>Prom: <strong className="text-green-700">{formatCOP(p.valorPromedio)}</strong></span>
                                <span>Máx: <strong>{formatCOP(p.valorMaximo)}</strong></span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {selectedMed.requiereAutorizacion && (
                      <div className="mt-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg flex items-start gap-2">
                        <AlertTriangle size={16} className="text-yellow-600 mt-0.5 shrink-0" />
                        <p className="text-xs text-yellow-700">Este medicamento requiere autorización previa de tu EPS. Se enviará la solicitud automáticamente.</p>
                      </div>
                    )}
                  </div>

                  {/* Equivalentes genéricos por ATC / categoría */}
                  {hayAlgunaSinStock && equivalentes.length > 0 && (
                    <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <Sparkles size={16} className="text-indigo-600" />
                        <h3 className="text-sm font-semibold text-indigo-900">
                          Equivalentes disponibles en el mismo grupo terapéutico
                        </h3>
                      </div>
                      <div className="space-y-2">
                        {equivalentes.slice(0, 3).map((eq) => (
                          <div key={eq.id} className="flex items-center justify-between bg-white p-2.5 rounded-lg border border-indigo-100">
                            <div>
                              <p className="text-sm font-medium text-gray-900">{eq.nombre}</p>
                              <p className="text-xs text-gray-500">
                                ATC {eq.codigoATC} · {eq.stockTotal} uds disponibles en {eq.farmaciasDisponibles.length} farmacia(s)
                              </p>
                            </div>
                            <button
                              onClick={() => handleSelectMed(eq)}
                              className="px-3 py-1 text-xs font-medium text-indigo-700 bg-indigo-100 hover:bg-indigo-200 rounded-lg"
                            >
                              Ver stock
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <h3 className="font-semibold text-gray-900 mb-3">Disponibilidad en farmacias</h3>
                    <div className="space-y-3">
                      {disponibilidad.map((item) => {
                        const badge = getStockBadge(item.stockDisponible, item.stockMinimo)
                        const enEspera = estaEnListaEspera(item.farmaciaId)
                        return (
                          <div key={item.id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
                            <div className="flex items-start justify-between">
                              <div>
                                <h4 className="font-semibold text-gray-900">{item.farmaciaNombre}</h4>
                                {item.farmacia && (
                                  <div className="text-xs text-gray-500 mt-1 space-y-0.5">
                                    <div className="flex items-center gap-1"><MapPin size={12} /><span>{item.farmacia.direccion}</span></div>
                                    <div className="flex items-center gap-1"><Clock size={12} /><span>{item.farmacia.horario}</span></div>
                                  </div>
                                )}
                              </div>
                              <div className="text-right">
                                <span className={`text-xl font-bold ${getStockColorClass(item.stockDisponible, item.stockMinimo)}`}>
                                  {item.stockDisponible}
                                </span>
                                {(item.stockReservado || 0) > 0 && (
                                  <p className="text-[11px] text-gray-400">
                                    ({item.stockReservado} reservada{item.stockReservado > 1 ? 's' : ''})
                                  </p>
                                )}
                                <div className="mt-1"><Badge text={badge.text} variant={badge.variant} /></div>
                              </div>
                            </div>

                            {item.stockDisponible > 0 ? (
                              <button
                                onClick={() => handleReservar(item.farmaciaId)}
                                className="mt-3 w-full py-2 text-sm font-medium rounded-lg transition-colors bg-accent text-white hover:opacity-90"
                              >
                                Reservar
                              </button>
                            ) : (
                              <button
                                onClick={() => handleUnirseListaEspera(item.farmaciaId)}
                                disabled={enEspera}
                                className={`mt-3 w-full py-2 text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-1.5 ${
                                  enEspera
                                    ? 'bg-green-50 text-green-700 border border-green-200 cursor-default'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                                }`}
                              >
                                {enEspera ? <CheckCircle2 size={15} /> : <BellRing size={15} />}
                                {enEspera ? 'En lista de espera — te avisaremos al llegar stock' : 'Avísame cuando llegue'}
                              </button>
                            )}
                          </div>
                        )
                      })}
                      {disponibilidad.length === 0 && (
                        <p className="text-sm text-gray-500 text-center py-4">No hay farmacias con este medicamento actualmente</p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal de reserva */}
      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={`Reservar ${selectedMed?.nombre || ''}`} size="lg">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Seleccionar farmacia</label>
            <select value={selectedFarmId} onChange={(e) => setSelectedFarmId(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-accent outline-none">
              {disponibilidad.map((item) => (
                <option key={item.farmaciaId} value={item.farmaciaId} disabled={item.stockDisponible === 0}>
                  {item.farmaciaNombre} — Disponible: {item.stockDisponible}{item.stockDisponible === 0 ? ' (Sin stock)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Cantidad</label>
              <input
                type="number"
                min={1}
                max={maxCantidad}
                value={cantidadReserva}
                onChange={(e) => setCantidadReserva(Math.max(1, Math.min(maxCantidad, Number(e.target.value) || 1)))}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-accent outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Fecha de reclamación</label>
              <input type="date" value={fechaReclamacion} onChange={(e) => setFechaReclamacion(e.target.value)} min={getTomorrowLocalDate()} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-accent outline-none" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Hora</label>
              <select value={horaReclamacion} onChange={(e) => setHoraReclamacion(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-accent outline-none">
                {horarios.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notas adicionales (opcional)</label>
            <textarea value={notas} onChange={(e) => setNotas(e.target.value)} rows={2} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-accent outline-none resize-none" />
          </div>

          <div className="flex items-center gap-2">
            <input type="checkbox" id="domicilio" checked={esADomicilio} onChange={(e) => setEsADomicilio(e.target.checked)} className="rounded border-gray-300 text-accent focus:ring-accent" />
            <label htmlFor="domicilio" className="text-sm text-gray-700">Entrega a domicilio</label>
          </div>

          {esADomicilio && (
            <div className="relative">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Dirección de entrega (autocompletado Colombia — OpenStreetMap)
              </label>
              <input
                type="text"
                value={direccion}
                onChange={(e) => setDireccion(e.target.value)}
                placeholder="Ej: Calle 72 #10-34, Bogotá"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-accent outline-none"
              />
              {buscandoDir && (
                <p className="text-xs text-gray-400 mt-1">Buscando direcciones en Colombia...</p>
              )}
              {sugerenciasDir.length > 0 && (
                <ul className="mt-1 border border-gray-200 rounded-lg bg-white divide-y divide-gray-100 max-h-40 overflow-y-auto shadow-sm">
                  {sugerenciasDir.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setDireccion(s.displayName)
                          setSugerenciasDir([])
                        }}
                        className="w-full text-left px-3 py-2 text-xs text-gray-700 hover:bg-gray-50"
                      >
                        {s.displayName}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {selectedMed?.requiereAutorizacion && (
            <div className="p-3 bg-accent/10 border border-accent/30 rounded-lg flex items-start gap-2">
              <Package size={16} className="text-accent mt-0.5 shrink-0" />
              <p className="text-xs text-accent">
                Este medicamento requiere autorización previa de <strong>{epsPaciente?.nombre || 'tu EPS'}</strong>. Las unidades quedarán apartadas mientras se aprueba.
              </p>
            </div>
          )}

          {reservaError && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{reservaError}</div>}
          <div className="flex gap-3 pt-2">
            <button onClick={() => setShowModal(false)} className="flex-1 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors">Cancelar</button>
            <button onClick={handleConfirmarReserva} disabled={loading} className="flex-1 py-2 text-sm font-medium text-white bg-accent hover:opacity-90 rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
              {loading ? <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" /> : null}
              {loading ? 'Procesando...' : 'Confirmar reserva'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal de compartir */}
      <Modal isOpen={!!shareModal} onClose={() => setShareModal(null)} title="Compartir medicamento" size="sm">
        {shareModal && (
          <div className="space-y-4 text-sm">
            <p className="text-gray-600">Comparte la información de <strong>{shareModal}</strong></p>
            <div className="p-3 bg-gray-50 rounded-lg">
              <p className="text-gray-500 text-xs mb-1">Enlace simulado:</p>
              <p className="font-mono text-xs text-accent break-all">snsdm.gov.co/med/{shareModal.toLowerCase().replace(/\s+/g, '-')}</p>
            </div>
            <button
              onClick={() => handleCopyShareLink(shareModal)}
              className="w-full py-2 text-sm font-medium text-white bg-accent hover:opacity-90 rounded-lg"
            >
              Copiar enlace
            </button>
          </div>
        )}
      </Modal>
    </div>
  )
}
