import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import { FINCAS } from '../data/fincas'
import { calcularDistanciaKm, evaluarViabilidad } from '../utils/geo'
import { CAPAS_MAPA, crearTileLayer, obtenerEstiloMarcador } from '../utils/mapa'

const MEDIOS_TRANSPORTE = [
  'Vehículo propio',
  'Transporte público',
  'Requiere transporte de personal',
]

export default function FiltroCandidatos() {
  const tallerBase = useMemo(
    () => FINCAS.find((f) => f.corredor === 'Base') || FINCAS[0],
    []
  )
  const soloFincas = useMemo(
    () => FINCAS.filter((f) => f.corredor !== 'Base'),
    []
  )

  const [nombreCompleto, setNombreCompleto] = useState('')
  const [localidad, setLocalidad] = useState('')
  const [medioTransporte, setMedioTransporte] = useState('')
  const [disponibleRotar, setDisponibleRotar] = useState(false)
  const [ubicacion, setUbicacion] = useState(null)
  const [cargandoGps, setCargandoGps] = useState(false)
  const [errorGps, setErrorGps] = useState('')
  const [capaMapa, setCapaMapa] = useState('mapa')
  const [copiado, setCopiado] = useState(false)

  const mapContainerRef = useRef(null)
  const mapRef = useRef(null)
  const tileLayerRef = useRef(null)
  const refMarkersLayerRef = useRef(null)
  const candidateLayerRef = useRef(null)
  const copyTimerRef = useRef(null)

  const calculo = useMemo(() => {
    if (!ubicacion) {
      return null
    }

    const distanciaTaller = calcularDistanciaKm(
      ubicacion.lat,
      ubicacion.lng,
      tallerBase.lat,
      tallerBase.lng
    )

    const fincasOrdenadas = soloFincas
      .map((finca) => ({
        ...finca,
        distanciaCandidatoKm: calcularDistanciaKm(
          ubicacion.lat,
          ubicacion.lng,
          finca.lat,
          finca.lng
        ),
      }))
      .sort((a, b) => a.distanciaCandidatoKm - b.distanciaCandidatoKm)

    const top5 = fincasOrdenadas.slice(0, 5)
    const top3 = fincasOrdenadas.slice(0, 3)
    const tieneTransportePropio = medioTransporte === 'Vehículo propio'
    const viabilidad = evaluarViabilidad(
      top5[0].distanciaCandidatoKm,
      tieneTransportePropio
    )

    return {
      distanciaTaller,
      top5,
      top3,
      viabilidad,
    }
  }, [ubicacion, tallerBase, soloFincas, medioTransporte])

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) {
      return
    }

    const map = L.map(mapContainerRef.current, {
      center: [tallerBase.lat, tallerBase.lng],
      zoom: 9,
      zoomControl: true,
    })

    const refMarkersLayer = L.layerGroup().addTo(map)
    const candidateLayer = L.layerGroup().addTo(map)

    FINCAS.forEach((finca) => {
      const { fillColor } = obtenerEstiloMarcador(finca)
      L.circleMarker([finca.lat, finca.lng], {
        radius: finca.corredor === 'Base' ? 7 : 5,
        color: '#ffffff',
        weight: 1.5,
        opacity: 0.95,
        fillColor,
        fillOpacity: 0.85,
      })
        .bindTooltip(finca.nombre, { direction: 'top', offset: [0, -6] })
        .addTo(refMarkersLayer)
    })

    map.on('click', (event) => {
      setUbicacion({
        lat: Number(event.latlng.lat.toFixed(6)),
        lng: Number(event.latlng.lng.toFixed(6)),
        origen: 'mapa',
      })
      setErrorGps('')
      setCopiado(false)
    })

    mapRef.current = map
    refMarkersLayerRef.current = refMarkersLayer
    candidateLayerRef.current = candidateLayer

    const timerId = window.setTimeout(() => {
      map.invalidateSize()
    }, 100)

    return () => {
      window.clearTimeout(timerId)
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current)
      }
      map.remove()
      mapRef.current = null
      tileLayerRef.current = null
      refMarkersLayerRef.current = null
      candidateLayerRef.current = null
    }
  }, [tallerBase.lat, tallerBase.lng])

  useEffect(() => {
    const map = mapRef.current
    if (!map) {
      return
    }

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current)
    }

    const nextTileLayer = crearTileLayer(capaMapa)
    nextTileLayer.addTo(map)
    tileLayerRef.current = nextTileLayer
  }, [capaMapa])

  useEffect(() => {
    const candidateLayer = candidateLayerRef.current
    if (!candidateLayer) {
      return
    }

    candidateLayer.clearLayers()

    if (!ubicacion || !calculo) {
      return
    }

    const origen = [ubicacion.lat, ubicacion.lng]

    L.polyline([origen, [tallerBase.lat, tallerBase.lng]], {
      color: '#1e3a8a',
      weight: 1.5,
      dashArray: '5 5',
      opacity: 0.7,
      interactive: false,
    }).addTo(candidateLayer)

    if (calculo.top5[0]) {
      L.polyline([origen, [calculo.top5[0].lat, calculo.top5[0].lng]], {
        color: '#059669',
        weight: 2,
        dashArray: '4 4',
        opacity: 0.85,
        interactive: false,
      }).addTo(candidateLayer)
    }

    const candidateIcon = L.divIcon({
      className: 'upcj-div-icon',
      iconSize: [28, 28],
      iconAnchor: [14, 14],
      html: '<div style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;"><span style="width:24px;height:24px;border-radius:9999px;background:rgba(15,23,42,0.18);display:flex;align-items:center;justify-content:center;"><span style="width:14px;height:14px;border-radius:9999px;background:#0f172a;border:2.5px solid #ffffff;box-shadow:0 1px 4px rgba(0,0,0,0.4);"></span></span></div>',
    })

    L.marker(origen, { icon: candidateIcon })
      .bindTooltip('Residencia marcada', { direction: 'top', offset: [0, -10] })
      .addTo(candidateLayer)
  }, [ubicacion, calculo, tallerBase.lat, tallerBase.lng])

  const usarUbicacionActual = () => {
    if (!navigator.geolocation) {
      setErrorGps(
        'Tu navegador no permite geolocalización. Haz clic en el mapa para marcar tu localidad.'
      )
      return
    }

    setCargandoGps(true)
    setErrorGps('')

    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        const lat = Number(posicion.coords.latitude.toFixed(6))
        const lng = Number(posicion.coords.longitude.toFixed(6))
        setUbicacion({ lat, lng, origen: 'gps' })
        setCargandoGps(false)
        setCopiado(false)
        if (mapRef.current) {
          mapRef.current.setView([lat, lng], 12, { animate: true })
        }
      },
      (error) => {
        setCargandoGps(false)
        if (error.code === error.PERMISSION_DENIED) {
          setErrorGps(
            'Permiso de ubicación denegado. Marca directamente tu pueblo en el mapa.'
          )
        } else {
          setErrorGps(
            'No se pudo obtener tu ubicación actual. Marca directamente tu pueblo en el mapa.'
          )
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    )
  }

  const textoResumenRh = useMemo(() => {
    if (!calculo) {
      return ''
    }

    const fincasTexto = calculo.top3
      .map(
        (finca, indice) =>
          `${indice + 1}. ${finca.nombre} (${finca.distanciaCandidatoKm} km)`
      )
      .join('\n')

    return [
      '*Pre-filtro Candidato - UPCJ*',
      `Nombre: ${nombreCompleto.trim() || 'No especificado'}`,
      `Localidad: ${localidad.trim() || 'No especificada'}`,
      `Distancia al Taller ASR: ${calculo.distanciaTaller} km`,
      `Transporte: ${medioTransporte || 'No especificado'}`,
      `Disponibilidad rotar fincas: ${disponibleRotar ? 'Sí' : 'No'}`,
      `Semáforo: ${calculo.viabilidad.nivel}`,
      '3 fincas más cercanas:',
      fincasTexto,
    ].join('\n')
  }, [calculo, nombreCompleto, localidad, medioTransporte, disponibleRotar])

  const copiarResumenRh = async () => {
    if (!textoResumenRh) {
      return
    }

    try {
      await navigator.clipboard.writeText(textoResumenRh)
      setCopiado(true)
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = textoResumenRh
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
      setCopiado(true)
    }

    if (copyTimerRef.current) {
      window.clearTimeout(copyTimerRef.current)
    }

    copyTimerRef.current = window.setTimeout(() => {
      setCopiado(false)
    }, 2500)
  }

  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900 sm:text-lg">
              1. Datos del candidato
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              Completa tus datos de traslado para evaluar cercanía con nuestras
              fincas.
            </p>
          </div>

          <div className="mt-4 space-y-3.5">
            <div>
              <label
                htmlFor="candidato-nombre"
                className="mb-1 block text-xs font-semibold text-slate-700 sm:text-sm"
              >
                Nombre completo
              </label>
              <input
                id="candidato-nombre"
                type="text"
                value={nombreCompleto}
                onChange={(e) => {
                  setNombreCompleto(e.target.value)
                  setCopiado(false)
                }}
                placeholder="Ingresa nombre completo"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="candidato-localidad"
                className="mb-1 block text-xs font-semibold text-slate-700 sm:text-sm"
              >
                Localidad / Municipio
              </label>
              <input
                id="candidato-localidad"
                type="text"
                value={localidad}
                onChange={(e) => {
                  setLocalidad(e.target.value)
                  setCopiado(false)
                }}
                placeholder="Ingresa localidad o municipio"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="candidato-transporte"
                className="mb-1 block text-xs font-semibold text-slate-700 sm:text-sm"
              >
                Medio de transporte
              </label>
              <select
                id="candidato-transporte"
                value={medioTransporte}
                onChange={(e) => {
                  setMedioTransporte(e.target.value)
                  setCopiado(false)
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20 focus:outline-none"
              >
                <option value="">Selecciona medio de transporte...</option>
                {MEDIOS_TRANSPORTE.map((medio) => (
                  <option key={medio} value={medio}>
                    {medio}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800">
              <input
                type="checkbox"
                checked={disponibleRotar}
                onChange={(e) => {
                  setDisponibleRotar(e.target.checked)
                  setCopiado(false)
                }}
                className="h-4 w-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-700"
              />
              <span className="font-medium">
                Disponibilidad para rotar fincas
              </span>
            </label>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                2. Ubicación de residencia
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Usa tu GPS o haz clic directamente sobre tu pueblo en el mapa.
              </p>
            </div>

            <button
              type="button"
              onClick={usarUbicacionActual}
              disabled={cargandoGps}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60 sm:text-sm"
            >
              <svg
                className="h-4 w-4 shrink-0"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M9.69 18.933l.003.001C9.89 19.02 10 19 10 19s.11.02.308-.066l.002-.001.006-.003.018-.008a5.741 5.741 0 00.281-.14c.186-.096.446-.24.757-.433.62-.384 1.445-.966 2.274-1.765C15.302 14.988 17 12.493 17 9A7 7 0 103 9c0 3.492 1.698 5.988 3.355 7.584a13.731 13.731 0 002.273 1.765 11.842 11.842 0 00.976.544l.062.029.018.008.006.003zM10 11.25a2.25 2.25 0 100-4.5 2.25 2.25 0 000 4.5z"
                  clipRule="evenodd"
                />
              </svg>
              {cargandoGps ? 'Localizando...' : 'Usar mi ubicación actual'}
            </button>
          </div>

          {errorGps && (
            <p className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
              {errorGps}
            </p>
          )}

          <div className="relative mt-3 overflow-hidden rounded-xl border border-slate-200">
            <div
              className="absolute top-2.5 right-2.5 z-[400] inline-flex rounded-lg border border-slate-200 bg-white/95 p-0.5 shadow-sm backdrop-blur-xs"
              role="group"
              aria-label="Capa del mapa compacto"
            >
              {Object.values(CAPAS_MAPA).map((capa) => {
                const activa = capaMapa === capa.id
                return (
                  <button
                    key={capa.id}
                    type="button"
                    onClick={() => setCapaMapa(capa.id)}
                    aria-pressed={activa}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                      activa
                        ? 'bg-emerald-900 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {capa.label}
                  </button>
                )
              })}
            </div>

            <div
              ref={mapContainerRef}
              className="h-72 w-full cursor-crosshair sm:h-80"
            />
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            {ubicacion ? (
              <>
                <span>
                  Punto marcado ({ubicacion.origen === 'gps' ? 'GPS' : 'Mapa'}):{' '}
                  <strong className="font-mono text-slate-800">
                    {ubicacion.lat}, {ubicacion.lng}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setUbicacion(null)
                    setCopiado(false)
                  }}
                  className="font-semibold text-slate-500 hover:text-slate-800"
                >
                  Limpiar punto
                </button>
              </>
            ) : (
              <span>
                Haz clic en el mapa compacto para fijar el punto de salida.
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-4 lg:col-span-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="text-base font-bold text-slate-900 sm:text-lg">
            3. Análisis de viabilidad y fincas cercanas
          </h2>

          {!calculo ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-600">
              Marca tu residencia en el mapa o utiliza el botón{' '}
              <strong className="text-slate-800">Usar mi ubicación actual</strong>{' '}
              para calcular automáticamente la distancia al Taller Agrícola ASR,
              las 5 fincas más cercanas y el semáforo de viabilidad.
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                      Semáforo de viabilidad
                    </span>
                    <div className="mt-1.5 flex items-center gap-2.5">
                      <span
                        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-sm font-bold ${calculo.viabilidad.badgeClass}`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: calculo.viabilidad.color }}
                        />
                        {calculo.viabilidad.nivel}
                      </span>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 shadow-xs"
                    aria-label={`Semáforo: ${calculo.viabilidad.nivel}`}
                  >
                    <span
                      className={`h-3.5 w-3.5 rounded-full ${
                        calculo.viabilidad.nivel === 'Revisar traslado'
                          ? 'bg-rose-600 ring-2 ring-rose-200'
                          : 'bg-slate-200'
                      }`}
                    />
                    <span
                      className={`h-3.5 w-3.5 rounded-full ${
                        calculo.viabilidad.nivel === 'Media'
                          ? 'bg-amber-500 ring-2 ring-amber-200'
                          : 'bg-slate-200'
                      }`}
                    />
                    <span
                      className={`h-3.5 w-3.5 rounded-full ${
                        calculo.viabilidad.nivel === 'Alta'
                          ? 'bg-emerald-600 ring-2 ring-emerald-200'
                          : 'bg-slate-200'
                      }`}
                    />
                  </div>
                </div>

                <p className="mt-2 text-xs text-slate-600 sm:text-sm">
                  {calculo.viabilidad.descripcion}
                </p>

                {!medioTransporte && (
                  <p className="mt-1.5 text-xs font-medium text-amber-800">
                    Selecciona un medio de transporte para ajustar la evaluación.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <span className="text-xs font-medium text-slate-500">
                    Distancia al Taller Agrícola ASR
                  </span>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    {calculo.distanciaTaller} km
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <span className="text-xs font-medium text-slate-500">
                    Finca más cercana
                  </span>
                  <p className="mt-1 truncate text-base font-bold text-emerald-900">
                    {calculo.top5[0].nombre}
                  </p>
                  <p className="text-xs font-semibold text-slate-600">
                    {calculo.top5[0].distanciaCandidatoKm} km en línea recta
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-800">
                  5 fincas más cercanas desde tu punto
                </h3>
                <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {calculo.top5.map((finca, indice) => (
                    <li
                      key={finca.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700">
                          {indice + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">
                            {finca.nombre}
                          </p>
                          <p className="text-xs text-slate-500">
                            {finca.corredor} ·{' '}
                            {finca.verificada ? 'Exacta' : 'Aproximada'}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900">
                        {finca.distanciaCandidatoKm} km
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600">
                    Vista previa para WhatsApp / RH
                  </span>
                  {copiado && (
                    <span className="text-xs font-bold text-emerald-700">
                      Resumen copiado al portapapeles
                    </span>
                  )}
                </div>
                <pre className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-white p-3 font-sans text-xs whitespace-pre-wrap text-slate-700">
                  {textoResumenRh}
                </pre>
              </div>
            </div>
          )}

          <div className="mt-4 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={copiarResumenRh}
              disabled={!calculo}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
            >
              <svg
                className="h-4 w-4 shrink-0"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M7 3.5A1.5 1.5 0 018.5 2h3.879a1.5 1.5 0 011.06.44l3.122 3.12A1.5 1.5 0 0117 6.622V12.5a1.5 1.5 0 01-1.5 1.5h-1v-3.379a3 3 0 00-.879-2.121L10.5 5.379A3 3 0 008.379 4.5H7v-1z" />
                <path d="M4.5 6A1.5 1.5 0 003 7.5v9A1.5 1.5 0 004.5 18h7a1.5 1.5 0 001.5-1.5v-5.879a1.5 1.5 0 00-.44-1.06L9.44 6.439A1.5 1.5 0 008.378 6H4.5z" />
              </svg>
              {copiado ? 'Resumen copiado' : 'Copiar resumen para RH'}
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
