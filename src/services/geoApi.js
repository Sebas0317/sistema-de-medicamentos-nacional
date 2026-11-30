export const DEFAULT_BOGOTA_COORDS = {
  lat: 4.6386,
  lng: -74.0868,
  label: 'Chapinero, Bogotá (referencia)',
  esReal: false,
}

export function calcularDistanciaKm(lat1, lon1, lat2, lon2) {
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

/**
 * Obtiene la ubicación real del navegador con fallback controlado a Bogotá
 */
export function obtenerUbicacionActual(timeoutMs = 7000) {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve(DEFAULT_BOGOTA_COORDS)
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'Tu ubicación GPS actual',
          esReal: true,
        })
      },
      () => {
        resolve(DEFAULT_BOGOTA_COORDS)
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 }
    )
  })
}

/**
 * Calcula ruta real con geometría GeoJSON usando OSRM (OpenStreetMap)
 */
export async function calcularRutaOSRM(origin, dest, profile = 'driving') {
  const validProfile = profile === 'foot' ? 'foot' : 'driving'
  const url = `https://router.project-osrm.org/route/v1/${validProfile}/${origin.lng},${origin.lat};${dest.lng},${dest.lat}?overview=full&geometries=geojson`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`)
    const data = await res.json()
    const route = data?.routes?.[0]
    if (!route?.geometry?.coordinates?.length) {
      throw new Error('Ruta no encontrada')
    }
    // GeoJSON usa [lng, lat]; Leaflet Polyline espera [lat, lng]
    const coordinates = route.geometry.coordinates.map(([lng, lat]) => [lat, lng])
    return {
      coordinates,
      distanceKm: Number((route.distance / 1000).toFixed(2)),
      durationMin: Math.max(1, Math.round(route.duration / 60)),
      profile: validProfile,
    }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Autocompletado de direcciones en Colombia vía Nominatim (OpenStreetMap)
 */
export async function buscarDireccionesColombia(query) {
  const clean = String(query || '').trim()
  if (clean.length < 4) return []

  const params = new URLSearchParams({
    q: clean,
    countrycodes: 'co',
    format: 'json',
    addressdetails: '1',
    limit: '5',
  })

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 6000)
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!res.ok) return []
    const rows = await res.json()
    if (!Array.isArray(rows)) return []
    return rows.map((r) => ({
      id: String(r.place_id),
      displayName: r.display_name,
      lat: Number(r.lat),
      lng: Number(r.lon),
    }))
  } catch {
    return []
  } finally {
    clearTimeout(timer)
  }
}
