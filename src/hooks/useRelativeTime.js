function parseDateSafe(input) {
  if (!input) return null
  const normalized =
    typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)
      ? `${input}T12:00:00`
      : input
  const date = new Date(normalized)
  return Number.isNaN(date.getTime()) ? null : date
}

export default function useRelativeTime() {
  function formatRelativeTime(isoString) {
    const date = parseDateSafe(isoString)
    if (!date) return ''
    const now = new Date()
    const diffMs = now - date
    const diffMin = Math.floor(diffMs / (1000 * 60))
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

    if (diffMin < 1) return 'Ahora'
    if (diffMin < 60) return `Hace ${diffMin} min`
    if (diffHours < 24) return `Hace ${diffHours} h`
    if (diffDays === 1) return 'Ayer'
    if (diffDays < 7) return `Hace ${diffDays} días`

    const day = String(date.getDate()).padStart(2, '0')
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const year = date.getFullYear()
    return `${day}/${month}/${year}`
  }

  function formatDate(isoString) {
    const date = parseDateSafe(isoString)
    if (!date) return ''
    const day = String(date.getDate()).padStart(2, '0')
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const year = date.getFullYear()
    return `${day}/${month}/${year}`
  }

  function formatDateTime(isoString) {
    const date = parseDateSafe(isoString)
    if (!date) return ''
    const day = String(date.getDate()).padStart(2, '0')
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const year = date.getFullYear()
    const hours = String(date.getHours()).padStart(2, '0')
    const mins = String(date.getMinutes()).padStart(2, '0')
    return `${day}/${month}/${year} ${hours}:${mins}`
  }

  return { formatRelativeTime, formatDate, formatDateTime }
}
