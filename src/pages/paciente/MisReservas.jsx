import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { XCircle, Eye, AlertTriangle, Calendar, QrCode, Copy, BellRing, Trash2 } from 'lucide-react'
import useStore from '../../store/useStore'
import { generarCodigoQRReserva, generarQRDataURL } from '../../services/qrService'
import { getLocalDateString } from '../../utils/formatters'
import Navbar from '../../components/shared/Navbar'
import Breadcrumb from '../../components/shared/Breadcrumb'
import Badge from '../../components/shared/Badge'
import Modal from '../../components/shared/Modal'
import EmptyState from '../../components/shared/EmptyState'

const estadoBadge = {
  pendiente: 'warning',
  confirmada: 'success',
  cancelada: 'danger',
  entregada: 'info'
}

const estadoLabel = {
  pendiente: 'Pendiente',
  confirmada: 'Confirmada',
  cancelada: 'Cancelada',
  entregada: 'Entregada'
}

const AUTH_STATUS_BADGE = {
  aprobada: { text: 'Aprobada', variant: 'success' },
  rechazada: { text: 'Rechazada', variant: 'danger' },
  cancelada: { text: 'Cancelada', variant: 'neutral' },
  pendiente: { text: 'Pendiente', variant: 'warning' },
}

const tabs = ['Todas', 'Pendientes', 'Confirmadas', 'Entregadas', 'Canceladas']

const horarios = Array.from({ length: 10 }, (_, i) => {
  const h = i + 8
  return `${String(h).padStart(2, '0')}:00`
})

function getTomorrowLocalDate() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return getLocalDateString(d)
}

export default function MisReservas() {
  const navigate = useNavigate()
  const usuarioActual = useStore((s) => s.usuarioActual)
  const reservasState = useStore((s) => s.reservas)
  const medicamentos = useStore((s) => s.medicamentos)
  const farmacias = useStore((s) => s.farmacias)
  const autorizaciones = useStore((s) => s.autorizaciones)
  const entregas = useStore((s) => s.entregas)
  const listaEspera = useStore((s) => s.listaEspera)
  const cancelarReserva = useStore((s) => s.cancelarReserva)
  const reprogramarReserva = useStore((s) => s.reprogramarReserva)
  const cancelarListaEspera = useStore((s) => s.cancelarListaEspera)
  const agregarNotificacion = useStore((s) => s.agregarNotificacion)

  const [activeTab, setActiveTab] = useState('Todas')
  const [detailReserva, setDetailReserva] = useState(null)
  const [cancelModal, setCancelModal] = useState(null)
  const [reprogramarModal, setReprogramarModal] = useState(null)
  const [nuevaFecha, setNuevaFecha] = useState('')
  const [nuevaHora, setNuevaHora] = useState('10:00')
  const [qrModal, setQrModal] = useState(null)
  const [qrImage, setQrImage] = useState('')

  let reservas = reservasState
    .filter((r) => r.pacienteId === usuarioActual?.id)
    .map((r) => {
      const med = medicamentos.find((m) => m.id === r.medicamentoId)
      const farm = farmacias.find((f) => f.id === r.farmaciaId)
      const auth = r.autorizacionId ? autorizaciones.find((a) => a.id === r.autorizacionId) : null
      const entrega = entregas.find((e) => e.reservaId === r.id) || null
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

  if (activeTab !== 'Todas') {
    const estadoMap = { pendientes: 'pendiente', confirmadas: 'confirmada', entregadas: 'entregada', canceladas: 'cancelada' }
    const estadoFiltro = estadoMap[activeTab.toLowerCase()]
    if (estadoFiltro) reservas = reservas.filter((r) => r.estado === estadoFiltro)
  }

  const miListaEspera = listaEspera.filter(
    (w) => w.pacienteId === usuarioActual?.id && w.estado !== 'cancelada'
  )

  const handleAbrirQR = async (reserva) => {
    setQrModal(reserva)
    setQrImage('')
    try {
      const dataUrl = await generarQRDataURL(reserva.codigoQR, 220)
      setQrImage(dataUrl)
    } catch {
      setQrImage('')
    }
  }

  const handleCopyQRCode = async (code) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code)
        agregarNotificacion('Código QR copiado para validación en farmacia', 'success')
      }
    } catch {
      agregarNotificacion('No se pudo copiar automáticamente', 'warning')
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar rol="paciente" />
      <div className="max-w-7xl mx-auto px-4 py-6">
        <Breadcrumb />
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-xl font-bold text-gray-900">Mis Reservas</h1>
          <Badge text={`${reservas.length} reservas`} variant="info" />
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1 mb-4 bg-white p-1 rounded-lg border border-gray-100 w-fit">
          {tabs.map((t) => (
            <button key={t} onClick={() => setActiveTab(t)} className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${activeTab === t ? 'bg-accent text-white' : 'text-gray-600 hover:text-gray-900'}`}>{t}</button>
          ))}
        </div>

        {/* Tabla */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-x-auto">
          {reservas.length === 0 ? (
            <EmptyState icon={XCircle} title="No hay reservas" description={`No se encontraron reservas ${activeTab.toLowerCase()}`} actionLabel="Buscar medicamento" onAction={() => navigate('/paciente/buscar')} />
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">#</th>
                  <th className="text-left px-4 py-3 font-medium">Medicamento</th>
                  <th className="text-left px-4 py-3 font-medium">Farmacia</th>
                  <th className="text-left px-4 py-3 font-medium">Fecha</th>
                  <th className="text-left px-4 py-3 font-medium">Estado</th>
                  <th className="text-left px-4 py-3 font-medium">Auth.</th>
                  <th className="text-left px-4 py-3 font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {reservas.map((r, i) => {
                  const authBadge = r.autorizacion
                    ? AUTH_STATUS_BADGE[r.autorizacion.estado] || AUTH_STATUS_BADGE.pendiente
                    : null
                  const esParcial = r.entrega?.estado === 'parcial'
                  return (
                    <tr key={r.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-gray-500">{i + 1}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-gray-900">{r.medicamentoNombre}</p>
                        <p className="text-xs text-gray-400">
                          Cant: {r.cantidad || 1}
                          {esParcial && (
                            <span className="ml-2 text-amber-600 font-medium">
                              · Parcial ({r.entrega.cantidadEntregada}/{r.entrega.cantidadSolicitada} entregadas, {r.entrega.cantidadPendiente} pendientes)
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-gray-600">{r.farmaciaNombre}</td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{r.fechaReclamacion} · {r.horaReclamacion}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1 items-start">
                          <Badge text={estadoLabel[r.estado]} variant={estadoBadge[r.estado]} />
                          {esParcial && <Badge text="Entrega parcial" variant="warning" />}
                        </div>
                      </td>
                      <td className="px-4 py-3">{authBadge ? <Badge text={authBadge.text} variant={authBadge.variant} /> : '-'}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1">
                          {(r.estado === 'confirmada' || r.estado === 'pendiente') && (
                            <button
                              onClick={() => handleAbrirQR(r)}
                              className="p-1.5 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"
                              title="Ver código QR de reclamación"
                            >
                              <QrCode size={16} />
                            </button>
                          )}
                          <button onClick={() => setDetailReserva(r)} className="p-1.5 text-gray-400 hover:text-accent hover:bg-accent/10 rounded-lg" title="Ver detalle"><Eye size={16} /></button>
                          {(r.estado === 'pendiente' || r.estado === 'confirmada') && (
                            <>
                              <button onClick={() => { setReprogramarModal(r); setNuevaFecha(r.fechaReclamacion); setNuevaHora(r.horaReclamacion) }} className="p-1.5 text-gray-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg" title="Reprogramar"><Calendar size={16} /></button>
                              <button onClick={() => setCancelModal(r.id)} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg" title="Cancelar"><XCircle size={16} /></button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Lista de espera inteligente */}
        {miListaEspera.length > 0 && (
          <div className="mt-8 bg-white rounded-xl border border-gray-100 shadow-sm p-5">
            <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2 mb-3">
              <BellRing size={16} className="text-amber-600" />
              Mi lista de espera de medicamentos agotados
            </h2>
            <div className="space-y-2">
              {miListaEspera.map((w) => (
                <div key={w.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg text-sm">
                  <div>
                    <p className="font-medium text-gray-900">{w.medicamentoNombre}</p>
                    <p className="text-xs text-gray-500">{w.farmaciaNombre}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      text={w.estado === 'notificada' ? 'Disponible — Notificado' : 'Esperando stock'}
                      variant={w.estado === 'notificada' ? 'success' : 'warning'}
                    />
                    {w.estado === 'esperando' && (
                      <button
                        onClick={() => cancelarListaEspera(w.id)}
                        className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg"
                        title="Salir de la lista de espera"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Modal QR de reclamación */}
      <Modal isOpen={!!qrModal} onClose={() => setQrModal(null)} title="Código QR de reclamación" size="sm">
        {qrModal && (
          <div className="text-center space-y-4">
            <p className="text-sm text-gray-600">
              Presenta este código en <strong>{qrModal.farmaciaNombre}</strong> para reclamar <strong>{qrModal.medicamentoNombre}</strong>.
            </p>
            <div className="flex justify-center">
              {qrImage ? (
                <img src={qrImage} alt="Código QR de reserva SNSDM" className="w-52 h-52 rounded-xl border border-gray-200 p-2 bg-white" />
              ) : (
                <div className="w-52 h-52 rounded-xl border border-gray-200 flex items-center justify-center text-xs text-gray-400">
                  Generando QR...
                </div>
              )}
            </div>
            <div className="p-2.5 bg-gray-50 rounded-lg border border-gray-200">
              <p className="text-[10px] uppercase tracking-wider text-gray-400 mb-1">Código verificable</p>
              <p className="font-mono text-xs text-gray-800 break-all">{qrModal.codigoQR}</p>
            </div>
            <button
              onClick={() => handleCopyQRCode(qrModal.codigoQR)}
              className="w-full py-2 text-sm font-medium text-white bg-accent hover:opacity-90 rounded-lg flex items-center justify-center gap-1.5"
            >
              <Copy size={14} /> Copiar código QR
            </button>
          </div>
        )}
      </Modal>

      <Modal isOpen={!!detailReserva} onClose={() => setDetailReserva(null)} title="Detalle de reserva" size="md">
        {detailReserva && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div><span className="text-gray-500">Medicamento:</span><p className="font-medium text-gray-900">{detailReserva.medicamentoNombre}</p></div>
              <div><span className="text-gray-500">Farmacia:</span><p className="font-medium text-gray-900">{detailReserva.farmaciaNombre}</p></div>
              <div><span className="text-gray-500">Fecha:</span><p className="font-medium text-gray-900">{detailReserva.fechaReclamacion}</p></div>
              <div><span className="text-gray-500">Hora:</span><p className="font-medium text-gray-900">{detailReserva.horaReclamacion}</p></div>
              <div><span className="text-gray-500">Cantidad:</span><p className="font-medium text-gray-900">{detailReserva.cantidad || 1} unidad(es)</p></div>
              <div><span className="text-gray-500">Estado:</span><Badge text={estadoLabel[detailReserva.estado]} variant={estadoBadge[detailReserva.estado]} /></div>
              <div><span className="text-gray-500">Requiere auth.:</span><p className="font-medium text-gray-900">{(detailReserva.requiereAutorizacion ?? Boolean(detailReserva.autorizacionId)) ? 'Sí' : 'No'}</p></div>
            </div>
            {detailReserva.notas && <div><span className="text-gray-500">Notas:</span><p className="text-gray-700 mt-1">{detailReserva.notas}</p></div>}
            {detailReserva.autorizacion && (
              <div className="p-3 bg-gray-50 rounded-lg">
                <p className="font-medium mb-1">Autorización:</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <span className="text-gray-500">Estado: <Badge text={(AUTH_STATUS_BADGE[detailReserva.autorizacion.estado] || AUTH_STATUS_BADGE.pendiente).text} variant={(AUTH_STATUS_BADGE[detailReserva.autorizacion.estado] || AUTH_STATUS_BADGE.pendiente).variant} /></span>
                  <span className="text-gray-500">Cobertura: {detailReserva.autorizacion.cobertura}</span>
                  {detailReserva.autorizacion.motivoRechazo && <span className="text-gray-500 col-span-2">Motivo rechazo: {detailReserva.autorizacion.motivoRechazo}</span>}
                </div>
              </div>
            )}
            <p className="text-xs text-gray-400 mt-2">
              Creada: {(detailReserva.fechaCreacion || detailReserva.createdAt) ? new Date(detailReserva.fechaCreacion || detailReserva.createdAt).toLocaleString('es-CO') : '-'}
            </p>
          </div>
        )}
      </Modal>

      {/* Modal reprogramar */}
      <Modal isOpen={!!reprogramarModal} onClose={() => setReprogramarModal(null)} title="Reprogramar cita" size="md">
        {reprogramarModal && (
          <div className="space-y-4">
            <div className="p-3 bg-gray-50 rounded-lg text-sm">
              <p><strong>Medicamento:</strong> {reprogramarModal.medicamentoNombre}</p>
              <p><strong>Farmacia:</strong> {reprogramarModal.farmaciaNombre}</p>
              <p className="text-xs text-gray-500 mt-1">Fecha actual: {reprogramarModal.fechaReclamacion} — {reprogramarModal.horaReclamacion}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nueva fecha</label>
              <input type="date" value={nuevaFecha} onChange={(e) => setNuevaFecha(e.target.value)}
                min={getTomorrowLocalDate()}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-accent outline-none" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nueva hora</label>
              <select value={nuevaHora} onChange={(e) => setNuevaHora(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-accent outline-none">
                {horarios.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setReprogramarModal(null)} className="flex-1 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg">Cancelar</button>
              <button onClick={() => {
                if (nuevaFecha) {
                  reprogramarReserva(reprogramarModal.id, nuevaFecha, nuevaHora)
                  setReprogramarModal(null)
                }
              }} className="flex-1 py-2 text-sm font-medium text-white bg-accent hover:opacity-90 rounded-lg flex items-center justify-center gap-1"><Calendar size={16} />Reprogramar</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal confirmar cancelación */}
      <Modal isOpen={!!cancelModal} onClose={() => setCancelModal(null)} title="Cancelar reserva" size="sm">
        <div className="text-center space-y-4">
          <div className="mx-auto w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
            <AlertTriangle size={24} className="text-red-600" />
          </div>
          <p className="text-gray-700 text-sm">¿Estás seguro de cancelar esta reserva?</p>
          <p className="text-xs text-gray-400">El stock apartado se liberará automáticamente para otros pacientes.</p>
          <div className="flex gap-3">
            <button onClick={() => setCancelModal(null)} className="flex-1 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg">Volver</button>
            <button onClick={() => { cancelarReserva(cancelModal); setCancelModal(null) }} className="flex-1 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg flex items-center justify-center gap-1"><XCircle size={16} />Cancelar reserva</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
