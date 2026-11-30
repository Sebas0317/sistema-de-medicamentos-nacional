import { Navigate, Outlet } from 'react-router-dom'
import useStore from '../../store/useStore'

const loginPaths = {
  paciente: '/paciente/login',
  eps: '/eps/login',
  farmacia: '/farmacia/login',
  proveedor: '/proveedor/login',
  admin: '/admin/login'
}

const dashboardPaths = {
  paciente: '/paciente/dashboard',
  eps: '/eps/dashboard',
  farmacia: '/farmacia/dashboard',
  proveedor: '/proveedor/dashboard',
  admin: '/admin/dashboard'
}

export default function ProtectedRoute({ rol }) {
  const usuarioActual = useStore((s) => s.usuarioActual)

  if (!usuarioActual) {
    return <Navigate to={loginPaths[rol] || '/'} replace />
  }

  if (usuarioActual.rol !== rol) {
    return <Navigate to={dashboardPaths[usuarioActual.rol] || '/'} replace />
  }

  return <Outlet />
}
