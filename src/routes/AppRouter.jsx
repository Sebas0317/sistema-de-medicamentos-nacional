import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import ProtectedRoute from '../components/shared/ProtectedRoute'
import LandingPage from '../pages/LandingPage'
import NotFound from '../pages/NotFound'

// Lazy loading por portal para reducir el bundle inicial
const LoginPaciente = lazy(() => import('../pages/paciente/LoginPaciente'))
const DashboardPaciente = lazy(() => import('../pages/paciente/DashboardPaciente'))
const BuscarMedicamento = lazy(() => import('../pages/paciente/BuscarMedicamento'))
const MisReservas = lazy(() => import('../pages/paciente/MisReservas'))
const MisCitas = lazy(() => import('../pages/paciente/MisCitas'))
const FarmaciasCercanas = lazy(() => import('../pages/paciente/FarmaciasCercanas'))
const HistorialMedico = lazy(() => import('../pages/paciente/HistorialMedico'))

const LoginEPS = lazy(() => import('../pages/eps/LoginEPS'))
const DashboardEPS = lazy(() => import('../pages/eps/DashboardEPS'))
const SolicitudesPendientes = lazy(() => import('../pages/eps/SolicitudesPendientes'))
const HistorialAutorizaciones = lazy(() => import('../pages/eps/HistorialAutorizaciones'))

const LoginFarmacia = lazy(() => import('../pages/farmacia/LoginFarmacia'))
const DashboardFarmacia = lazy(() => import('../pages/farmacia/DashboardFarmacia'))
const GestionInventario = lazy(() => import('../pages/farmacia/GestionInventario'))
const ConfirmarEntregas = lazy(() => import('../pages/farmacia/ConfirmarEntregas'))

const LoginProveedor = lazy(() => import('../pages/proveedor/LoginProveedor'))
const DashboardProveedor = lazy(() => import('../pages/proveedor/DashboardProveedor'))
const AlertasStock = lazy(() => import('../pages/proveedor/AlertasStock'))
const RegistrarSuministro = lazy(() => import('../pages/proveedor/RegistrarSuministro'))
const MensajesProveedor = lazy(() => import('../pages/proveedor/MensajesProveedor'))

const LoginAdmin = lazy(() => import('../pages/admin/LoginAdmin'))
const DashboardAdmin = lazy(() => import('../pages/admin/DashboardAdmin'))
const ReportesAdmin = lazy(() => import('../pages/admin/ReportesAdmin'))
const AuditoriaAdmin = lazy(() => import('../pages/admin/AuditoriaAdmin'))

const Perfil = lazy(() => import('../pages/shared/Perfil'))

function RouteFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-gray-500 dark:text-gray-400">Cargando módulo...</p>
      </div>
    </div>
  )
}

export default function AppRouter() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/paciente/login" element={<LoginPaciente />} />
        <Route path="/eps/login" element={<LoginEPS />} />
        <Route path="/farmacia/login" element={<LoginFarmacia />} />
        <Route path="/proveedor/login" element={<LoginProveedor />} />

        {/* Panel Paciente */}
        <Route path="/paciente" element={<ProtectedRoute rol="paciente" />}>
          <Route path="dashboard" element={<DashboardPaciente />} />
          <Route path="buscar" element={<BuscarMedicamento />} />
          <Route path="reservas" element={<MisReservas />} />
          <Route path="citas" element={<MisCitas />} />
          <Route path="historial-medico" element={<HistorialMedico />} />
          <Route path="farmacias" element={<FarmaciasCercanas />} />
          <Route path="perfil" element={<Perfil />} />
          <Route index element={<Navigate to="dashboard" replace />} />
        </Route>

        {/* Panel EPS */}
        <Route path="/eps" element={<ProtectedRoute rol="eps" />}>
          <Route path="dashboard" element={<DashboardEPS />} />
          <Route path="solicitudes" element={<SolicitudesPendientes />} />
          <Route path="historial" element={<HistorialAutorizaciones />} />
          <Route path="perfil" element={<Perfil />} />
          <Route index element={<Navigate to="dashboard" replace />} />
        </Route>

        {/* Panel Farmacia */}
        <Route path="/farmacia" element={<ProtectedRoute rol="farmacia" />}>
          <Route path="dashboard" element={<DashboardFarmacia />} />
          <Route path="inventario" element={<GestionInventario />} />
          <Route path="entregas" element={<ConfirmarEntregas />} />
          <Route path="perfil" element={<Perfil />} />
          <Route index element={<Navigate to="dashboard" replace />} />
        </Route>

        {/* Panel Proveedor */}
        <Route path="/proveedor" element={<ProtectedRoute rol="proveedor" />}>
          <Route path="dashboard" element={<DashboardProveedor />} />
          <Route path="alertas" element={<AlertasStock />} />
          <Route path="suministro" element={<RegistrarSuministro />} />
          <Route path="mensajes" element={<MensajesProveedor />} />
          <Route path="perfil" element={<Perfil />} />
          <Route index element={<Navigate to="dashboard" replace />} />
        </Route>

        {/* Panel Admin */}
        <Route path="/admin/login" element={<LoginAdmin />} />
        <Route path="/admin" element={<ProtectedRoute rol="admin" />}>
          <Route path="dashboard" element={<DashboardAdmin />} />
          <Route path="reportes" element={<ReportesAdmin />} />
          <Route path="auditoria" element={<AuditoriaAdmin />} />
          <Route path="perfil" element={<Perfil />} />
          <Route index element={<Navigate to="dashboard" replace />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}
