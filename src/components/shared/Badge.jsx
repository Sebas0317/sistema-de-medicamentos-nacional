import Tooltip from './Tooltip'

const tooltipTexts = {
  success: 'Operación completada exitosamente',
  warning: 'Requiere atención o está pendiente',
  danger: 'Se requiere acción inmediata',
  error: 'Se requiere acción inmediata',
  info: 'Información general',
  neutral: 'Sin estado específico',
  purple: 'Información de laboratorio o categoría'
}

const variants = {
  success: 'bg-green-100 text-green-800',
  warning: 'bg-yellow-100 text-yellow-800',
  danger: 'bg-red-100 text-red-800',
  error: 'bg-red-100 text-red-800',
  info: 'bg-blue-100 text-blue-800',
  neutral: 'bg-gray-100 text-gray-700',
  purple: 'bg-purple-100 text-purple-800'
}

export default function Badge({ text, children, variant = 'neutral' }) {
  const content = text ?? children
  const tooltipText = tooltipTexts[variant] || ''

  return (
    <span
      className={`inline-flex items-center text-xs font-medium px-2.5 py-0.5 rounded-full whitespace-nowrap ${variants[variant] || variants.neutral}`}
    >
      {content}
      {tooltipText && <Tooltip text={tooltipText} size={12} />}
    </span>
  )
}
