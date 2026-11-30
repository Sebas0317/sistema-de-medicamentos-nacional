import { useState, useEffect, useRef, useMemo } from 'react'
import { useLocation } from 'react-router-dom'
import {
  MapPin, Phone, Clock, Navigation, Building2, Pill, Hospital,
  Heart, LocateFixed, Route, Car, Footprints, Database, Search, Loader2, X
} from 'lucide-react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import useStore from '../../store/useStore'
import {
  DEFAULT_BOGOTA_COORDS,
  calcularDistanciaKm,
  obtenerUbicacionActual,
  calcularRutaOSRM
} from '../../services/geoApi'
import { buscarPrestadoresREPS } from '../../services/datosAbiertosApi'
import Modal from '../../components/shared/Modal'
import Badge from '../../components/shared/Badge'
import Navbar from '../../components/shared/Navbar'
import Breadcrumb from '../../components/shared/Breadcrumb'

delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
})

const coloredIcon = (color) => L.icon({
  iconUrl: `https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-${color}.png`,
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
})

const blueIcon = coloredIcon('blue')
const redIcon = coloredIcon('red')
const orangeIcon = coloredIcon('orange')
const goldIcon = coloredIcon('gold')

const tabs = [
  { id: 'todas', label: 'Todas', icon: MapPin },
  { id: 'farmacias', label: 'Farmacias', icon: Pill },
  { id: 'centros', label: 'Centros de Salud', icon: Hospital },
  { id: 'favoritos', label: 'Favoritos', icon: Heart },
  { id: 'reps', label: 'IPS REPS (En vivo)', icon: Database },
]

const TAB_TITLES = {
  todas: 'Todos los lugares',
  farmacias: 'Farmacias',
  centros: 'Centros de Salud',
  favoritos: 'Favoritos',
  reps: 'Prestadores habilitados REPS',
}

function getMarkerIcon(lugar, lugarDestino) {
  if (lugar.id === lugarDestino) return goldIcon
  if (lugar.tipo === 'Farmacia') return orangeIcon
  return redIcon
}

function MapContent({ lugares, ubicacionUsuario, lugarDestino, rutaActiva }) {
  const map = useMap()

  useEffect(() => {
    if (rutaActiva?.coordinates?.length > 1) {
      const bounds = L.latLngBounds(rutaActiva.coordinates)
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 15 })
      return
    }
    if (lugares.length === 0) {
      map.setView([ubicacionUsuario.lat, ubicacionUsuario.lng], 13)
      return
    }
    const bounds = L.latLngBounds(lugares.map((l) => [l.lat, l.lng]))
    bounds.extend([ubicacionUsuario.lat, ubicacionUsuario.lng])
    map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 })
  }, [lugares, ubicacionUsuario.lat, ubicacionUsuario.lng, rutaActiva, map])

  return (
    <>
      <Marker position={[ubicacionUsuario.lat, ubicacionUsuario.lng]} icon={blueIcon}>
        <Popup>{ubicacionUsuario.label}</Popup>
      </Marker>
      {lugares.map((l) => (
        <Marker
          key={l.id}
          position={[l.lat, l.lng]}
          icon={getMarkerIcon(l, lugarDestino)}
        >
          <Popup>
            <strong>{l.nombre}</strong>
            <br />
            {l.distancia.toFixed(1)} km
          </Popup>
        </Marker>
      ))}
      {rutaActiva?.coordinates?.length > 1 && (
        <Polyline
          positions={rutaActiva.coordinates}
          pathOptions={{ color: '#2563eb', weight: 5, opacity: 0.85 }}
        />
      )}
    </>
  )
}

export default function FarmaciasCercanas() {
  const location = useLocation()
  const farmacias = useStore((s) => s.farmacias)
  const centrosSalud = useStore((s) => s.centrosSalud)
  const favoritos = useStore((s) => s.favoritos)
  const toggleFavorito = useStore((s) => s.toggleFavorito)
  const lugarDestino = location.state?.lugarId || null
  const tabInicial = location.state?.tab || (lugarDestino && farmacias.some((f) => f.id === lugarDestino) ? 'farmacias' : 'todas')

  const [activeTab, setActiveTab] = useState(tabInicial)
  const [detalleModal, setDetalleModal] = useState(null)
  const [ubicacionUsuario, setUbicacionUsuario] = useState(DEFAULT_BOGOTA_COORDS)
  const [locating, setLocating] = useState(false)

  // Rutas OSRM
  const [perfilRuta, setPerfilRuta] = useState('driving') // 'driving' | 'foot'
  const [rutaActiva, setRutaActiva] = useState(null)
  const [destinoRuta, setDestinoRuta] = useState(null)
  const [calculandoRuta, setCalculandoRuta] = useState(false)
  const [errorRuta, setErrorRuta] = useState('')

  // REPS en vivo (datos.gov.co)
  const [repsMunicipio, setRepsMunicipio] = useState('BOGOTA')
  const [repsBusqueda, setRepsBusqueda] = useState('')
  const [repsResultados, setRepsResultados] = useState([])
  const [repsLoading, setRepsLoading] = useState(false)
  const [repsError, setRepsError] = useState('')

  const lugarRefs = useRef({})

  useEffect(() => {
    if (!lugarDestino || !lugarRefs.current[lugarDestino]) return
    const timer = setTimeout(() => {
      lugarRefs.current[lugarDestino]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 100)
    return () => clearTimeout(timer)
  }, [lugarDestino])

  const handleDetectarGPS = async () => {
    setLocating(true)
    const coords = await obtenerUbicacionActual()
    setUbicacionUsuario(coords)
    setLocating(false)
    if (destinoRuta) {
      handleTrazarRuta(destinoRuta, perfilRuta, coords)
    }
  }

  const handleTrazarRuta = async (lugar, profileOverride = perfilRuta, originOverride = ubicacionUsuario) => {
    setCalculandoRuta(true)
    setErrorRuta('')
    setDestinoRuta(lugar)
    try {
      const route = await calcularRutaOSRM(originOverride, { lat: lugar.lat, lng: lugar.lng }, profileOverride)
      setRutaActiva(route)
    } catch {
      setErrorRuta('No se pudo calcular la ruta con OSRM en este momento.')
      setRutaActiva(null)
    } finally {
      setCalculandoRuta(false)
    }
  }

  const handleBuscarREPS = async (e) => {
    e?.preventDefault()
    setRepsLoading(true)
    setRepsError('')
    try {
      const rows = await buscarPrestadoresREPS(repsMunicipio, repsBusqueda, 15)
      setRepsResultados(rows)
      if (rows.length === 0) setRepsError('No se encontraron IPS habilitadas con esos criterios.')
    } catch {
      setRepsError('Error consultando la API oficial del REPS (datos.gov.co).')
    } finally {
      setRepsLoading(false)
    }
  }

  const farmaciasConDistancia = useMemo(() => (
    farmacias.map((f) => ({
      ...f,
      tipo: 'Farmacia',
      distancia: calcularDistanciaKm(ubicacionUsuario.lat, ubicacionUsuario.lng, f.lat, f.lng),
    })).sort((a, b) => a.distancia - b.distancia)
  ), [farmacias, ubicacionUsuario])

  const centrosConDistancia = useMemo(() => (
    centrosSalud.map((c) => ({
      ...c,
      distancia: calcularDistanciaKm(ubicacionUsuario.lat, ubicacionUsuario.lng, c.lat, c.lng),
    })).sort((a, b) => a.distancia - b.distancia)
  ), [centrosSalud, ubicacionUsuario])

  const todos = useMemo(
    () => [...farmaciasConDistancia, ...centrosConDistancia].sort((a, b) => a.distancia - b.distancia),
    [farmaciasConDistancia, centrosConDistancia]
  )

  const lugares = useMemo(() => {
    if (activeTab === 'todas') return todos
    if (activeTab === 'farmacias') return farmaciasConDistancia
    if (activeTab === 'favoritos') return todos.filter((l) => favoritos.includes(l.id))
    return centrosConDistancia
  }, [activeTab, todos, farmaciasConDistancia, centrosConDistancia, favoritos])

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar rol="paciente" />
      <div className="max-w-7xl mx-auto px-4 py-6">
        <Breadcrumb />
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Farmacias y Centros de Salud Cercanos</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Ubicación actual: <strong>{ubicacionUsuario.label}</strong>
            </p>
          </div>
          <button
            onClick={handleDetectarGPS}
            disabled={locating}
            className="flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-accent hover:opacity-90 rounded-lg disabled:opacity-50"
          >
            {locating ? <Loader2 size={15} className="animate-spin" /> : <LocateFixed size={15} />}
            {locating ? 'Ubicando...' : 'Usar mi ubicación GPS'}
          </button>
        </div>

        <div className="flex flex-wrap gap-1 mb-6 bg-white p-1 rounded-lg border border-gray-100 w-fit mt-4">
          {tabs.map((t) => {
            const Icon = t.icon
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`flex items-center gap-1.5 px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${
                  activeTab === t.id ? 'bg-accent text-white' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Icon size={14} />{t.label}
              </button>
            )
          })}
        </div>

        {activeTab === 'reps' ? (
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Database size={18} className="text-accent" />
              Directorio oficial REPS — Prestadores de Servicios de Salud
            </h2>
            <p className="text-xs text-gray-500 mt-1 mb-4">
              Consulta en vivo de IPS y sedes habilitadas en Colombia desde <code>datos.gov.co/resource/b4dp-ximh.json</code>.
            </p>

            <form onSubmit={handleBuscarREPS} className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-5">
              <input
                type="text"
                value={repsMunicipio}
                onChange={(e) => setRepsMunicipio(e.target.value)}
                placeholder="Municipio (ej: BOGOTA, IBAGUE, MEDELLIN)"
                className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-accent outline-none"
              />
              <input
                type="text"
                value={repsBusqueda}
                onChange={(e) => setRepsBusqueda(e.target.value)}
                placeholder="Nombre IPS o clínica (opcional)..."
                className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-accent outline-none"
              />
              <button
                type="submit"
                disabled={repsLoading}
                className="px-4 py-2 bg-accent text-white text-sm font-medium rounded-lg hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {repsLoading ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
                {repsLoading ? 'Consultando REPS...' : 'Buscar IPS'}
              </button>
            </form>

            {repsError && (
              <div className="p-3 mb-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800">{repsError}</div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {repsResultados.map((ips) => (
                <div key={ips.id} className="p-4 border border-gray-200 rounded-xl space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-sm text-gray-900">{ips.nombre}</h3>
                    <Badge text={ips.naturaleza || 'IPS'} variant="info" />
                  </div>
                  <p className="text-xs text-gray-500">{ips.clasePrestador} · {ips.municipio}, {ips.departamento}</p>
                  <p className="text-xs text-gray-600 flex items-center gap-1.5"><MapPin size={12} className="text-gray-400" /> {ips.direccion}</p>
                  <p className="text-xs text-gray-600 flex items-center gap-1.5"><Phone size={12} className="text-gray-400" /> {ips.telefono}</p>
                  <p className="text-[11px] font-mono text-gray-400">Cód. habilitación REPS: {ips.codigoHabilitacion}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="text-lg font-semibold text-gray-900">Vista en mapa + Rutas OSRM</h2>
                <div className="flex gap-1 bg-gray-100 p-0.5 rounded-lg">
                  <button
                    onClick={() => {
                      setPerfilRuta('driving')
                      if (destinoRuta) handleTrazarRuta(destinoRuta, 'driving')
                    }}
                    className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md ${
                      perfilRuta === 'driving' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'
                    }`}
                  >
                    <Car size={13} /> Carro
                  </button>
                  <button
                    onClick={() => {
                      setPerfilRuta('foot')
                      if (destinoRuta) handleTrazarRuta(destinoRuta, 'foot')
                    }}
                    className={`flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md ${
                      perfilRuta === 'foot' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'
                    }`}
                  >
                    <Footprints size={13} /> A pie
                  </button>
                </div>
              </div>

              {rutaActiva && destinoRuta && (
                <div className="mb-3 p-3 bg-blue-50 border border-blue-200 rounded-lg flex items-center justify-between gap-2 text-xs text-blue-900">
                  <div>
                    <p className="font-semibold">Ruta hacia {destinoRuta.nombre}</p>
                    <p>
                      Distancia real: <strong>{rutaActiva.distanceKm} km</strong> · Tiempo estimado:{' '}
                      <strong>{rutaActiva.durationMin} min</strong> ({rutaActiva.profile === 'foot' ? 'a pie' : 'en vehículo'})
                    </p>
                  </div>
                  <button
                    onClick={() => { setRutaActiva(null); setDestinoRuta(null) }}
                    className="p-1 text-blue-600 hover:bg-blue-100 rounded"
                    title="Limpiar ruta"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              {errorRuta && (
                <p className="mb-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
                  {errorRuta}
                </p>
              )}

              <MapContainer
                center={[ubicacionUsuario.lat, ubicacionUsuario.lng]}
                zoom={13}
                className="w-full h-80 rounded-lg z-0"
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <MapContent
                  lugares={lugares}
                  ubicacionUsuario={ubicacionUsuario}
                  lugarDestino={destinoRuta?.id || lugarDestino}
                  rutaActiva={rutaActiva}
                />
              </MapContainer>
            </div>

            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-gray-900">
                {TAB_TITLES[activeTab] || 'Centros de Salud'}
                <span className="text-sm font-normal text-gray-500 ml-2">({lugares.length})</span>
              </h2>
              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                {lugares.map((l) => (
                  <div
                    key={l.id}
                    ref={(el) => { lugarRefs.current[l.id] = el }}
                    className={`bg-white rounded-xl border shadow-sm p-4 hover:shadow-md transition-all ${
                      l.id === (destinoRuta?.id || lugarDestino) ? 'border-accent ring-2 ring-accent/30' : 'border-gray-100'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className={`p-1.5 rounded-lg ${l.tipo === 'Farmacia' ? 'bg-amber-100' : 'bg-red-100'}`}>
                          {l.tipo === 'Farmacia' ? <Pill size={16} className="text-amber-600" /> : <Building2 size={16} className="text-red-600" />}
                        </div>
                        <div>
                          <button onClick={() => setDetalleModal(l)} className="font-semibold text-gray-900 hover:text-accent text-left">{l.nombre}</button>
                          {l.tipo !== 'Farmacia' && <span className="text-xs text-gray-400 block">{l.tipo}</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <div className="flex items-center gap-1 text-xs font-medium bg-accent/10 text-accent px-2 py-0.5 rounded-full whitespace-nowrap">
                          <MapPin size={10} />{l.distancia.toFixed(1)} km
                        </div>
                        <button
                          onClick={(e) => { e.stopPropagation(); toggleFavorito(l.id) }}
                          className="ml-1 p-0.5 rounded-full hover:bg-gray-100 transition-colors"
                        >
                          {favoritos.includes(l.id) ? <Heart size={18} className="text-red-500 fill-red-500" /> : <Heart size={18} className="text-gray-300 hover:text-red-400" />}
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1 text-sm text-gray-600">
                      <div className="flex items-center gap-2"><MapPin size={14} className="text-gray-400 shrink-0" />{l.direccion}</div>
                      <div className="flex items-center gap-2"><Phone size={14} className="text-gray-400 shrink-0" />{l.telefono}</div>
                      <div className="flex items-center gap-2"><Clock size={14} className="text-gray-400 shrink-0" />{l.horario}</div>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-3">
                      <button
                        onClick={() => handleTrazarRuta(l)}
                        disabled={calculandoRuta}
                        className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-accent hover:opacity-90 rounded-lg transition-colors disabled:opacity-50"
                      >
                        <Route size={12} />
                        {calculandoRuta && destinoRuta?.id === l.id ? 'Calculando...' : 'Trazar ruta aquí'}
                      </button>
                      <a
                        href={`https://www.google.com/maps/dir/${ubicacionUsuario.lat},${ubicacionUsuario.lng}/${l.lat},${l.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                      >
                        <Navigation size={12} />Google Maps
                      </a>
                      <a
                        href={`tel:${l.telefono}`}
                        className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                      >
                        <Phone size={12} />Llamar
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <Modal isOpen={!!detalleModal} onClose={() => setDetalleModal(null)} title={detalleModal?.nombre || ''} size="md">
          {detalleModal && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-gray-500 text-xs">Tipo</span>
                  <p className="font-medium text-gray-900">{detalleModal.tipo || 'Farmacia'}</p>
                </div>
                <div>
                  <span className="text-gray-500 text-xs">Distancia</span>
                  <p className="font-medium text-gray-900">{detalleModal.distancia?.toFixed(1)} km</p>
                </div>
                <div className="col-span-2">
                  <span className="text-gray-500 text-xs">Dirección</span>
                  <p className="font-medium text-gray-900">{detalleModal.direccion}</p>
                </div>
                <div>
                  <span className="text-gray-500 text-xs">Teléfono</span>
                  <p className="font-medium text-gray-900">{detalleModal.telefono}</p>
                </div>
                <div>
                  <span className="text-gray-500 text-xs">Horario</span>
                  <p className="font-medium text-gray-900">{detalleModal.horario}</p>
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => {
                    const target = detalleModal
                    setDetalleModal(null)
                    handleTrazarRuta(target)
                  }}
                  className="flex-1 py-2 text-sm font-medium text-white bg-accent hover:opacity-90 rounded-lg text-center"
                >
                  Trazar ruta en mapa
                </button>
                <button
                  onClick={() => setDetalleModal(null)}
                  className="flex-1 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
                >
                  Cerrar
                </button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </div>
  )
}
