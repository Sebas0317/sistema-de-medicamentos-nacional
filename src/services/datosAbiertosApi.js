const INVIMA_ENDPOINT = 'https://www.datos.gov.co/resource/i7cb-raxc.json'
const SISMED_ENDPOINT = 'https://www.datos.gov.co/resource/3he6-m866.json'
const REPS_ENDPOINT = 'https://www.datos.gov.co/resource/b4dp-ximh.json'

const CACHE_TTL_MS = 5 * 60 * 1000
const responseCache = new Map()

async function fetchJsonWithCache(url, timeoutMs = 8000) {
  const cached = responseCache.get(url)
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`)
    }
    const data = await res.json()
    responseCache.set(url, { data, ts: Date.now() })
    return data
  } finally {
    clearTimeout(timer)
  }
}

function sanitizeSoql(input = '') {
  return String(input).replace(/['"\\;]/g, '').trim()
}

/**
 * Consulta medicamentos vigentes del catálogo oficial INVIMA (CUM) en datos.gov.co
 */
export async function buscarMedicamentosINVIMA(query, limit = 12) {
  const clean = sanitizeSoql(query)
  if (clean.length < 2) return []

  const params = new URLSearchParams({
    $limit: String(limit),
    $q: clean,
    estadoregistro: 'Vigente',
  })

  const rows = await fetchJsonWithCache(`${INVIMA_ENDPOINT}?${params.toString()}`)
  if (!Array.isArray(rows)) return []

  return rows.map((r, idx) => ({
    id: `invima-${r.expedientecum || r.expediente || idx}-${r.consecutivocum || idx}`,
    cum: r.expedientecum && r.consecutivocum ? `${r.expedientecum}-${r.consecutivocum}` : r.expediente || 'N/A',
    producto: r.producto || 'Sin nombre comercial',
    principioActivo: r.principioactivo || r.descripcionatc || '',
    titular: r.titular || 'Laboratorio no reportado',
    registroSanitario: r.registrosanitario || 'N/A',
    estadoRegistro: r.estadoregistro || 'Vigente',
    estadoCum: r.estadocum || 'Activo',
    codigoATC: r.atc || '',
    descripcionATC: r.descripcionatc || '',
    viaAdministracion: r.viaadministracion || '',
    concentracion: r.concentracion || '',
    unidadMedida: r.unidadmedida || '',
    descripcionComercial: r.descripcioncomercial || '',
    fechaExpedicion: r.fechaexpedicion || '',
  }))
}

/**
 * Consulta precios públicos reportados en SISMED (datos.gov.co) por código ATC o nombre
 */
export async function consultarPreciosSISMED(atcOrQuery, limit = 8) {
  const clean = sanitizeSoql(atcOrQuery)
  if (clean.length < 2) return []

  const isAtc = /^[A-Z]\d{2}[A-Z]{2}\d{2}$/i.test(clean)
  const params = new URLSearchParams({
    $limit: String(limit),
    $order: 'fechacorte DESC',
  })
  if (isAtc) {
    params.set('atc', clean.toUpperCase())
  } else {
    params.set('$q', clean)
  }

  const rows = await fetchJsonWithCache(`${SISMED_ENDPOINT}?${params.toString()}`)
  if (!Array.isArray(rows)) return []

  return rows
    .filter((r) => Number(r.valorpromedio) > 0 || Number(r.valormaximo) > 0)
    .map((r, idx) => ({
      id: `sismed-${r.expedientecum || idx}-${r.consecutivo || idx}-${idx}`,
      atc: r.atc || '',
      descripcionATC: r.descripcion_atc || '',
      descripcionComercial: r.descripcioncomercial || '',
      formaFarmaceutica: r.formafarmaceutica || '',
      unidadFactura: r.unidadfacturadesc || '',
      valorMinimo: Number(r.valorminimo) || 0,
      valorPromedio: Number(r.valorpromedio) || 0,
      valorMaximo: Number(r.valormaximo) || 0,
      fechaCorte: r.fechacorte || '',
      rolActor: r.rolactordesc || '',
    }))
}

/**
 * Consulta prestadores de salud habilitados en el REPS (datos.gov.co)
 */
export async function buscarPrestadoresREPS(municipio = 'BOGOTÁ', query = '', limit = 15) {
  const cleanMuni = sanitizeSoql(municipio)
  const cleanQuery = sanitizeSoql(query)

  const params = new URLSearchParams({
    $limit: String(limit),
  })
  const searchTerms = [cleanMuni, cleanQuery].filter(Boolean).join(' ')
  if (searchTerms) {
    params.set('$q', searchTerms)
  }

  const rows = await fetchJsonWithCache(`${REPS_ENDPOINT}?${params.toString()}`)
  if (!Array.isArray(rows)) return []

  return rows.map((r, idx) => ({
    id: `reps-${r.codigohabilitacion || idx}-${r.numero_sede || idx}`,
    codigoHabilitacion: r.codigohabilitacion || '',
    nombre: r.nombre_sede || r.nombreprestador || 'Prestador REPS',
    prestador: r.nombreprestador || '',
    clasePrestador: r.claseprestador || 'IPS',
    naturaleza: r.privadapublica || '',
    departamento: r.departamento || '',
    municipio: r.municipio || '',
    direccion: r.direccion || 'Sin dirección reportada',
    telefono: r.telefono || 'No reportado',
    email: r.email || '',
    barrio: r.barrio || '',
  }))
}

export function clearDatosAbiertosCache() {
  responseCache.clear()
}
