import QRCode from 'qrcode'

function computeSimpleChecksum(str) {
  let hash = 0
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0
  }
  return hash.toString(36).toUpperCase().padStart(6, '0').slice(0, 6)
}

/**
 * Genera código verificable para una reserva o entrega:
 * Formato: SNSDM|RES|<reservaId>|<pacienteId>|<farmaciaId>|<checksum>
 */
export function generarCodigoQRReserva({ id, pacienteId, farmaciaId }) {
  const base = `SNSDM|RES|${id}|${pacienteId}|${farmaciaId}`
  return `${base}|${computeSimpleChecksum(base)}`
}

/**
 * Valida y parsea un código QR leído/pegado en farmacia
 */
export function parsearCodigoQR(raw) {
  const text = String(raw || '').trim()
  const parts = text.split('|')
  if (parts.length !== 6 || parts[0] !== 'SNSDM' || parts[1] !== 'RES') {
    return { valid: false, error: 'Formato de código QR inválido' }
  }
  const [prefix, type, reservaId, pacienteId, farmaciaId, checksum] = parts
  const expected = computeSimpleChecksum(`${prefix}|${type}|${reservaId}|${pacienteId}|${farmaciaId}`)
  if (checksum !== expected) {
    return { valid: false, error: 'Código QR alterado o corrupto (checksum inválido)' }
  }
  return { valid: true, reservaId, pacienteId, farmaciaId, code: text }
}

/**
 * Renderiza el código QR a PNG DataURL para mostrar en UI o incrustar en jsPDF
 */
export async function generarQRDataURL(payload, width = 180) {
  if (!payload) return ''
  return QRCode.toDataURL(String(payload), {
    width,
    margin: 1,
    color: { dark: '#111827', light: '#ffffff' },
  })
}
