import L from 'leaflet'

export const CAPAS_MAPA = {
  mapa: {
    id: 'mapa',
    label: 'Mapa',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
  },
  satelite: {
    id: 'satelite',
    label: 'Satélite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Esri, Maxar, Earthstar Geographics',
  },
}

export function crearTileLayer(capaId) {
  const capa = CAPAS_MAPA[capaId] || CAPAS_MAPA.mapa
  return L.tileLayer(capa.url, {
    attribution: capa.attribution,
    maxZoom: 19,
  })
}

export function obtenerEstiloMarcador(finca) {
  if (finca.corredor === 'Base') {
    return {
      fillColor: '#1e3a8a',
      etiqueta: 'Base',
      dotClass: 'bg-blue-900',
    }
  }
  if (finca.verificada) {
    return {
      fillColor: '#059669',
      etiqueta: 'Exacta',
      dotClass: 'bg-emerald-600',
    }
  }
  return {
    fillColor: '#d97706',
    etiqueta: 'Aproximada',
    dotClass: 'bg-amber-500',
  }
}
