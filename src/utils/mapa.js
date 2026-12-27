import { Map as MapaMapLibre, Marker, NavigationControl } from 'maplibre-gl'

export const COLORES_ASR = {
  verde: '#008F4C',
  acento: '#7EC34A',
  lima: '#BCD853',
  gris: '#636466',
  grisClaro: '#A7A9AC',
  marino: '#003A70',
  amarillo: '#FFDD09',
  naranja: '#DB6B30',
}

export const VUELO_FINCA = {
  zoom: 15.2,
  pitch: 58,
  bearing: -22,
  speed: 1.05,
  curve: 1.6,
}

const URLS_GOOGLE_HIBRIDO = [
  'https://mt0.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
  'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
  'https://mt2.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
  'https://mt3.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
]

const crearEstiloSatelite = () => ({
  version: 8,
  sources: {
    'google-hibrido': {
      type: 'raster',
      tiles: URLS_GOOGLE_HIBRIDO,
      tileSize: 256,
      maxzoom: 20,
      attribution: 'Imágenes &copy; Google',
    },
  },
  layers: [{ id: 'google-hibrido', type: 'raster', source: 'google-hibrido' }],
})

export function crearMapa(contenedor, { centro, zoom, pitch = 0, bearing = 0 }) {
  const map = new MapaMapLibre({
    container: contenedor,
    style: crearEstiloSatelite(),
    center: centro,
    zoom,
    pitch,
    bearing,
    maxPitch: 75,
    attributionControl: { compact: true },
  })
  map.addControl(
    new NavigationControl({ visualizePitch: true }),
    'bottom-right'
  )
  return map
}

export function asegurarFuente(map, id, data) {
  if (!map || !map.getStyle()) {
    return
  }
  const fuente = map.getSource(id)
  if (fuente) {
    fuente.setData(data)
    return
  }
  map.addSource(id, { type: 'geojson', data })
}

export function crearMarcador(elemento, lngLat) {
  return new Marker({ element: elemento, anchor: 'center' }).setLngLat(
    lngLat
  )
}

export function crearElementoMarcador({
  color,
  titulo,
  etiqueta,
  base = false,
  pulso = false,
  activo = false,
  clase = '',
}) {
  const elemento = document.createElement('div')
  elemento.className = `upcj-marker ${clase}`.trim()
  elemento.style.setProperty('--c', color)
  elemento.setAttribute('role', 'button')
  elemento.setAttribute('aria-label', titulo)
  elemento.tabIndex = 0

  const punto = document.createElement('span')
  punto.className = 'upcj-punto'
  elemento.appendChild(punto)

  if (etiqueta) {
    const texto = document.createElement('span')
    texto.className = 'upcj-etiqueta'
    texto.textContent = etiqueta
    elemento.appendChild(texto)
  }

  if (base) {
    elemento.classList.add('upcj-base')
  }
  if (pulso) {
    elemento.classList.add('upcj-pulso')
  }
  if (activo) {
    elemento.classList.add('upcj-activo')
  }

  return elemento
}

export function obtenerEstiloMarcador(finca) {
  if (finca.id === 'taller-agricola-asr') {
    return {
      fillColor: COLORES_ASR.marino,
      etiqueta: 'Base',
      dotClass: 'bg-asr-marino',
    }
  }
  if (finca.verificada) {
    return {
      fillColor: COLORES_ASR.verde,
      etiqueta: 'Exacta',
      dotClass: 'bg-asr-verde',
    }
  }
  return {
    fillColor: COLORES_ASR.amarillo,
    etiqueta: 'Aproximada',
    dotClass: 'bg-asr-amarillo',
  }
}
