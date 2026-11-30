import { useEffect } from 'react'
import AppRouter from './routes/AppRouter'
import ToastContainer from './components/shared/ToastContainer'
import useStore from './store/useStore'

const COLOR_MAP = {
  default: '#6366f1',
  blue: '#2563eb',
  green: '#16a34a',
  amber: '#d97706',
  red: '#dc2626',
  purple: '#8b5cf6',
}

export default function App() {
  const darkMode = useStore((s) => s.darkMode)
  const accentColor = useStore((s) => s.accentColor)
  const fontScale = useStore((s) => s.fontScale)
  const highContrast = useStore((s) => s.highContrast)
  const ejecutarNotificacionesProgramadas = useStore((s) => s.ejecutarNotificacionesProgramadas)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode)
    document.body.style.backgroundColor = darkMode ? '#111827' : '#f9fafb'
    document.body.style.color = darkMode ? '#f3f4f6' : '#111827'
  }, [darkMode])

  useEffect(() => {
    document.documentElement.style.setProperty('--accent', COLOR_MAP[accentColor] || COLOR_MAP.default)
  }, [accentColor])

  useEffect(() => {
    const root = document.documentElement
    root.classList.remove('font-scale-large', 'font-scale-xlarge')
    if (fontScale === 'large') root.classList.add('font-scale-large')
    if (fontScale === 'xlarge') root.classList.add('font-scale-xlarge')
  }, [fontScale])

  useEffect(() => {
    document.documentElement.classList.toggle('high-contrast', highContrast)
  }, [highContrast])

  useEffect(() => {
    const interval = setInterval(() => {
      ejecutarNotificacionesProgramadas()
    }, 30000)
    return () => clearInterval(interval)
  }, [ejecutarNotificacionesProgramadas])

  return (
    <>
      <AppRouter />
      <ToastContainer />
    </>
  )
}
