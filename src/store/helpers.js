import { getLocalDateString } from '../utils/formatters'

let idCounter = 0

export function generateId(prefix) {
  idCounter += 1
  return `${prefix}${Date.now()}-${idCounter}`
}

export function sanitizeUser(user) {
  if (!user) return null
  const { password: _password, ...safeUser } = user
  return safeUser
}

export function maskEmail(email = '') {
  const [local, domain] = email.split('@')
  if (!local || !domain) return '***'
  const visible = local.slice(0, Math.min(3, local.length))
  return `${visible}****@${domain}`
}

export function maskPhone(phone = '') {
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 4) return '*** ****'
  return `*** *** ${digits.slice(-4)}`
}

export function getStockDisponible(item) {
  if (!item) return 0
  return Math.max(0, (item.stock || 0) - (item.stockReservado || 0))
}

export { getLocalDateString }
