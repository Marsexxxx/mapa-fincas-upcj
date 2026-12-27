const RADIO_TIERRA_KM = 6371
const VELOCIDAD_OPERATIVA_KMH = 45

export const RADIOS_ANILLOS_KM = [10, 20, 30, 40, 50]

const aRadianes = (grados) => (grados * Math.PI) / 180
const aGrados = (radianes) => (radianes * 180) / Math.PI

export function calcularDistanciaKm(lat1, lng1, lat2, lng2) {
  if (
    typeof lat1 !== 'number' ||
    typeof lng1 !== 'number' ||
    typeof lat2 !== 'number' ||
    typeof lng2 !== 'number' ||
    Number.isNaN(lat1) ||
    Number.isNaN(lng1) ||
    Number.isNaN(lat2) ||
    Number.isNaN(lng2)
  ) {
    return 0
  }

  const dLat = aRadianes(lat2 - lat1)
  const dLng = aRadianes(lng2 - lng1)
  const senLat = Math.sin(dLat / 2)
  const senLng = Math.sin(dLng / 2)

  const a =
    senLat * senLat +
    Math.cos(aRadianes(lat1)) * Math.cos(aRadianes(lat2)) * senLng * senLng

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Number((RADIO_TIERRA_KM * c).toFixed(1))
}

export function generarCirculoGeoJSON(centerLng, centerLat, radioKm, pasos = 128) {
  const latRad = aRadianes(centerLat)
  const lngRad = aRadianes(centerLng)
  const distAngular = radioKm / RADIO_TIERRA_KM
  const coordenadas = []

  for (let i = 0; i <= pasos; i += 1) {
    const rumbo = (2 * Math.PI * i) / pasos
    const latPunto = Math.asin(
      Math.sin(latRad) * Math.cos(distAngular) +
        Math.cos(latRad) * Math.sin(distAngular) * Math.cos(rumbo)
    )
    const lngPunto =
      lngRad +
      Math.atan2(
        Math.sin(rumbo) * Math.sin(distAngular) * Math.cos(latRad),
        Math.cos(distAngular) - Math.sin(latRad) * Math.sin(latPunto)
      )
    coordenadas.push([aGrados(lngPunto), aGrados(latPunto)])
  }

  coordenadas[coordenadas.length - 1] = coordenadas[0]

  return {
    type: 'Feature',
    properties: { radioKm },
    geometry: { type: 'Polygon', coordinates: [coordenadas] },
  }
}

export function generarAnillosGeoJSON(centerLng, centerLat) {
  return {
    type: 'FeatureCollection',
    features: RADIOS_ANILLOS_KM.map((radio) =>
      generarCirculoGeoJSON(centerLng, centerLat, radio)
    ),
  }
}

export function generarLineaGeodesica(lng1, lat1, lng2, lat2, pasos = 64) {
  const phi1 = aRadianes(lat1)
  const lambda1 = aRadianes(lng1)
  const phi2 = aRadianes(lat2)
  const lambda2 = aRadianes(lng2)

  const delta =
    2 *
    Math.asin(
      Math.sqrt(
        Math.sin((phi2 - phi1) / 2) ** 2 +
          Math.cos(phi1) * Math.cos(phi2) * Math.sin((lambda2 - lambda1) / 2) ** 2
      )
    )

  const coordenadas = []
  for (let i = 0; i <= pasos; i += 1) {
    if (delta === 0) {
      coordenadas.push([lng1, lat1])
      continue
    }
    const f = i / pasos
    const a = Math.sin((1 - f) * delta) / Math.sin(delta)
    const b = Math.sin(f * delta) / Math.sin(delta)
    const x =
      a * Math.cos(phi1) * Math.cos(lambda1) +
      b * Math.cos(phi2) * Math.cos(lambda2)
    const y =
      a * Math.cos(phi1) * Math.sin(lambda1) +
      b * Math.cos(phi2) * Math.sin(lambda2)
    const z = a * Math.sin(phi1) + b * Math.sin(phi2)
    coordenadas.push([
      aGrados(Math.atan2(y, x)),
      aGrados(Math.atan2(z, Math.sqrt(x * x + y * y))),
    ])
  }

  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'LineString', coordinates: coordenadas },
  }
}

export function estimarTiempoMinutos(distanciaKm) {
  if (!distanciaKm || distanciaKm <= 0) {
    return 0
  }
  const minutos = (distanciaKm / VELOCIDAD_OPERATIVA_KMH) * 60
  return Math.max(5, Math.round(minutos / 5) * 5)
}

export function formatearTiempo(minutos) {
  if (!minutos) {
    return '—'
  }
  const horas = Math.floor(minutos / 60)
  const resto = minutos % 60
  if (horas === 0) {
    return `${resto} min`
  }
  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`
}

const PALABRAS_TRANSPORTE_PROPIO = [
  'propio',
  'propia',
  'moto',
  'auto',
  'carro',
  'camioneta',
  'vehiculo',
]

export function tieneTransportePropioTexto(transporte) {
  if (typeof transporte === 'boolean') {
    return transporte
  }
  if (typeof transporte !== 'string') {
    return false
  }
  const texto = transporte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  return PALABRAS_TRANSPORTE_PROPIO.some((palabra) => texto.includes(palabra))
}

export function evaluarViabilidad(distanciaMinKm, transporte) {
  const tieneTransportePropio = tieneTransportePropioTexto(transporte)
  const limiteAlto = tieneTransportePropio ? 25 : 12
  const limiteMedio = tieneTransportePropio ? 45 : 25

  if (distanciaMinKm <= limiteAlto) {
    return {
      nivel: 'Alta',
      color: '#008F4C',
      badgeClass: 'bg-asr-verde/10 text-asr-verde border-asr-verde/30',
      dotClass: 'bg-asr-verde',
      descripcion: tieneTransportePropio
        ? 'Cobertura favorable para traslado diario con vehículo propio.'
        : 'Cercanía óptima respecto a la finca más próxima.',
    }
  }

  if (distanciaMinKm <= limiteMedio) {
    return {
      nivel: 'Media',
      color: '#FFDD09',
      badgeClass: 'bg-asr-amarillo text-slate-900 border-[#e5c700]',
      dotClass: 'bg-asr-amarillo',
      descripcion: tieneTransportePropio
        ? 'Traslado manejable con vehículo propio; validar corredor asignado.'
        : 'Distancia moderada; confirmar ruta y tiempos de transporte.',
    }
  }

  return {
    nivel: 'Revisar traslado',
    color: '#DB6B30',
    badgeClass: 'bg-asr-naranja/10 text-[#a8501f] border-asr-naranja/40',
    dotClass: 'bg-asr-naranja',
    descripcion: tieneTransportePropio
      ? 'Distancia elevada; evaluar viabilidad operativa y costo de traslado.'
      : 'Distancia considerable sin vehículo propio; revisar apoyo de traslado.',
  }
}

const TIMEOUT_RUTA_MS = 4000
const URL_OSRM = 'https://router.project-osrm.org/route/v1/driving'

const crearLineaRecta = (origenLng, origenLat, destinoLng, destinoLat) => {
  const distanciaKm = Number(
    calcularDistanciaKm(origenLat, origenLng, destinoLat, destinoLng).toFixed(1)
  )
  return {
    geometry: {
      type: 'LineString',
      coordinates: [
        [origenLng, origenLat],
        [destinoLng, destinoLat],
      ],
    },
    distanciaKm,
    duracionMin: estimarTiempoMinutos(distanciaKm),
    esCarretera: false,
  }
}

export async function obtenerRutaSugerida(
  origenLng,
  origenLat,
  destinoLng,
  destinoLat,
  senalExterna
) {
  const controlador = new AbortController()
  const alAbortarExterna = () => controlador.abort()
  if (senalExterna) {
    if (senalExterna.aborted) {
      controlador.abort()
    } else {
      senalExterna.addEventListener('abort', alAbortarExterna, { once: true })
    }
  }
  const temporizador = window.setTimeout(() => controlador.abort(), TIMEOUT_RUTA_MS)

  try {
    const url = `${URL_OSRM}/${origenLng},${origenLat};${destinoLng},${destinoLat}?overview=full&geometries=geojson`
    const respuesta = await fetch(url, { signal: controlador.signal })
    if (!respuesta.ok) {
      throw new Error('Respuesta no válida')
    }
    const datos = await respuesta.json()
    const ruta = datos && Array.isArray(datos.routes) ? datos.routes[0] : null
    if (
      !ruta ||
      !ruta.geometry ||
      !Array.isArray(ruta.geometry.coordinates) ||
      ruta.geometry.coordinates.length < 2
    ) {
      throw new Error('Sin ruta')
    }
    return {
      geometry: ruta.geometry,
      distanciaKm: Number((ruta.distance / 1000).toFixed(1)),
      duracionMin: Math.round(ruta.duration / 60),
      esCarretera: true,
    }
  } catch (error) {
    if (senalExterna && senalExterna.aborted) {
      throw error
    }
    return crearLineaRecta(origenLng, origenLat, destinoLng, destinoLat)
  } finally {
    window.clearTimeout(temporizador)
    if (senalExterna) {
      senalExterna.removeEventListener('abort', alAbortarExterna)
    }
  }
}
