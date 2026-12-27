const RADIO_TIERRA_KM = 6371

const aRadianes = (grados) => (grados * Math.PI) / 180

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

export function evaluarViabilidad(distanciaMinKm, tieneTransportePropio) {
  const limiteAlto = tieneTransportePropio ? 25 : 12
  const limiteMedio = tieneTransportePropio ? 45 : 25

  if (distanciaMinKm <= limiteAlto) {
    return {
      nivel: 'Alta',
      color: '#059669',
      badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      dotClass: 'bg-emerald-600',
      descripcion: tieneTransportePropio
        ? 'Cobertura favorable para traslado diario con vehículo propio.'
        : 'Cercanía óptima respecto a la finca más próxima.',
    }
  }

  if (distanciaMinKm <= limiteMedio) {
    return {
      nivel: 'Media',
      color: '#d97706',
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
      dotClass: 'bg-amber-500',
      descripcion: tieneTransportePropio
        ? 'Traslado manejable con vehículo propio; validar corredor asignado.'
        : 'Distancia moderada; confirmar ruta y tiempos de transporte.',
    }
  }

  return {
    nivel: 'Revisar traslado',
    color: '#dc2626',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
    dotClass: 'bg-rose-600',
    descripcion: tieneTransportePropio
      ? 'Distancia elevada; evaluar viabilidad operativa y costo de traslado.'
      : 'Distancia considerable sin vehículo propio; revisar apoyo de traslado.',
  }
}
