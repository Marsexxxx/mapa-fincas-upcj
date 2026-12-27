import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import { FINCAS } from '../data/fincas'
import { CAPAS_MAPA, crearTileLayer, obtenerEstiloMarcador } from '../utils/mapa'

const CORREDORES = ['Todos', 'Noreste', 'Sur / Sureste', 'Oeste']

const normalizarTexto = (texto) =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

export default function MapaOperativo() {
  const tallerBase = useMemo(
    () => FINCAS.find((f) => f.corredor === 'Base') || FINCAS[0],
    []
  )

  const [capaMapa, setCapaMapa] = useState('mapa')
  const [busqueda, setBusqueda] = useState('')
  const [corredor, setCorredor] = useState('Todos')
  const [soloAproximadas, setSoloAproximadas] = useState(false)
  const [fincaSeleccionadaId, setFincaSeleccionadaId] = useState(null)

  const mapContainerRef = useRef(null)
  const mapRef = useRef(null)
  const tileLayerRef = useRef(null)
  const markersLayerRef = useRef(null)
  const cardRefs = useRef({})

  const fincasFiltradas = useMemo(() => {
    const termino = normalizarTexto(busqueda)
    return FINCAS.filter((finca) => {
      if (soloAproximadas && finca.verificada) {
        return false
      }
      if (corredor !== 'Todos' && finca.corredor !== corredor) {
        return false
      }
      if (termino && !normalizarTexto(finca.nombre).includes(termino)) {
        return false
      }
      return true
    })
  }, [busqueda, corredor, soloAproximadas])

  const fincaSeleccionada = useMemo(
    () => fincasFiltradas.find((f) => f.id === fincaSeleccionadaId) || null,
    [fincasFiltradas, fincaSeleccionadaId]
  )

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) {
      return
    }

    const map = L.map(mapContainerRef.current, {
      center: [tallerBase.lat, tallerBase.lng],
      zoom: 10,
      zoomControl: true,
    })

    const markersLayer = L.layerGroup().addTo(map)
    mapRef.current = map
    markersLayerRef.current = markersLayer

    const timerId = window.setTimeout(() => {
      map.invalidateSize()
    }, 100)

    return () => {
      window.clearTimeout(timerId)
      map.remove()
      mapRef.current = null
      tileLayerRef.current = null
      markersLayerRef.current = null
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
    const markersLayer = markersLayerRef.current
    if (!markersLayer) {
      return
    }

    markersLayer.clearLayers()

    fincasFiltradas.forEach((finca) => {
      const esBase = finca.corredor === 'Base'
      const seleccionada = fincaSeleccionada?.id === finca.id
      const { fillColor } = obtenerEstiloMarcador(finca)

      if (seleccionada) {
        L.circleMarker([finca.lat, finca.lng], {
          radius: esBase ? 17 : 15,
          color: fillColor,
          weight: 2,
          opacity: 0.9,
          fillColor,
          fillOpacity: 0.2,
          interactive: false,
        }).addTo(markersLayer)
      }

      const marker = L.circleMarker([finca.lat, finca.lng], {
        radius: seleccionada ? (esBase ? 12 : 10.5) : esBase ? 10 : 8,
        color: '#ffffff',
        weight: seleccionada ? 3 : 2,
        opacity: 1,
        fillColor,
        fillOpacity: 0.95,
      })

      marker.bindTooltip(`${finca.nombre} · ${finca.distanciaTallerKm} km`, {
        direction: 'top',
        offset: [0, -8],
      })

      marker.on('click', () => {
        setFincaSeleccionadaId(finca.id)
        const cardEl = cardRefs.current[finca.id]
        if (cardEl) {
          cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
        }
      })

      marker.addTo(markersLayer)
    })
  }, [fincasFiltradas, fincaSeleccionada])

  const seleccionarFincaDesdeLista = (finca) => {
    setFincaSeleccionadaId(finca.id)
    if (mapRef.current) {
      mapRef.current.setView(
        [finca.lat, finca.lng],
        Math.max(mapRef.current.getZoom(), 12),
        { animate: true }
      )
    }
  }

  const centrarEnTaller = () => {
    if (mapRef.current) {
      mapRef.current.setView([tallerBase.lat, tallerBase.lng], 10, {
        animate: true,
      })
    }
  }

  const limpiarFiltros = () => {
    setBusqueda('')
    setCorredor('Todos')
    setSoloAproximadas(false)
  }

  const hayFiltrosActivos =
    busqueda.trim() !== '' || corredor !== 'Todos' || soloAproximadas

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-center">
          <div className="md:col-span-5">
            <label htmlFor="buscador-fincas" className="sr-only">
              Buscar finca por nombre
            </label>
            <div className="relative">
              <svg
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z"
                  clipRule="evenodd"
                />
              </svg>
              <input
                id="buscador-fincas"
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar finca por nombre..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20 focus:outline-none"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="filtro-corredor" className="sr-only">
              Corredor
            </label>
            <select
              id="filtro-corredor"
              value={corredor}
              onChange={(e) => setCorredor(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20 focus:outline-none"
            >
              {CORREDORES.map((opcion) => (
                <option key={opcion} value={opcion}>
                  {opcion === 'Todos' ? 'Corredor: Todos' : opcion}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-4 md:justify-end">
            <button
              type="button"
              aria-pressed={soloAproximadas}
              onClick={() => setSoloAproximadas((prev) => !prev)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                soloAproximadas
                  ? 'border-amber-500 bg-amber-50 text-amber-900 shadow-xs'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  soloAproximadas ? 'bg-amber-500' : 'bg-slate-300'
                }`}
              />
              Solo aproximadas
            </button>

            <span className="text-xs font-medium text-slate-500">
              {fincasFiltradas.length} de {FINCAS.length}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-8">
          <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="absolute top-3 right-3 z-[400] flex flex-wrap items-center gap-2">
              <div
                className="inline-flex rounded-lg border border-slate-200 bg-white/95 p-0.5 shadow-md backdrop-blur-xs"
                role="group"
                aria-label="Selector de capa del mapa"
              >
                {Object.values(CAPAS_MAPA).map((capa) => {
                  const activa = capaMapa === capa.id
                  return (
                    <button
                      key={capa.id}
                      type="button"
                      onClick={() => setCapaMapa(capa.id)}
                      aria-pressed={activa}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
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

              <button
                type="button"
                onClick={centrarEnTaller}
                className="rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-md backdrop-blur-xs transition-colors hover:bg-slate-100 sm:text-sm"
              >
                Centrar Taller
              </button>
            </div>

            <div
              ref={mapContainerRef}
              className="h-[360px] w-full sm:h-[440px] lg:h-[580px]"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="h-3 w-3 rounded-full border border-white bg-blue-900 shadow-xs" />
                  Taller Agrícola (Base)
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="h-3 w-3 rounded-full border border-white bg-emerald-600 shadow-xs" />
                  Finca exacta
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="h-3 w-3 rounded-full border border-white bg-amber-500 shadow-xs" />
                  Finca aproximada
                </span>
              </div>
              <span className="text-slate-500">
                Toca un marcador para consultar su ficha
              </span>
            </div>
          </div>
        </div>

        <aside className="flex flex-col gap-3 lg:col-span-4">
          {fincaSeleccionada ? (
            <div className="rounded-xl border border-emerald-800/20 bg-white p-4 shadow-sm ring-1 ring-emerald-900/10">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold tracking-wide text-emerald-800 uppercase">
                    Ficha de ubicación
                  </span>
                  <h2 className="mt-0.5 text-lg font-bold text-slate-900">
                    {fincaSeleccionada.nombre}
                  </h2>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    fincaSeleccionada.verificada
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  {fincaSeleccionada.verificada ? 'Exacta' : 'Aproximada'}
                </span>
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-2.5 rounded-lg bg-slate-50 p-3 text-sm">
                <div>
                  <dt className="text-xs font-medium text-slate-500">Corredor</dt>
                  <dd className="font-semibold text-slate-800">
                    {fincaSeleccionada.corredor}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">
                    Distancia desde Taller
                  </dt>
                  <dd className="font-semibold text-slate-800">
                    {fincaSeleccionada.distanciaTallerKm} km
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-xs font-medium text-slate-500">
                    Coordenadas
                  </dt>
                  <dd className="font-mono text-xs text-slate-700">
                    {fincaSeleccionada.lat}, {fincaSeleccionada.lng}
                  </dd>
                </div>
              </dl>

              <div className="mt-3 flex items-center gap-2">
                <a
                  href={fincaSeleccionada.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-900 px-3.5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800"
                >
                  Cómo llegar en Google Maps
                  <svg
                    className="h-4 w-4 shrink-0"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      fillRule="evenodd"
                      d="M4.25 5.5a.75.75 0 00-.75.75v8.5c0 .414.336.75.75.75h8.5a.75.75 0 00.75-.75v-4a.75.75 0 011.5 0v4A2.25 2.25 0 0112.75 17h-8.5A2.25 2.25 0 012 14.75v-8.5A2.25 2.25 0 014.25 4h5a.75.75 0 010 1.5h-5z"
                      clipRule="evenodd"
                    />
                    <path
                      fillRule="evenodd"
                      d="M6.194 12.753a.75.75 0 001.06.053L16.5 4.44v2.81a.75.75 0 001.5 0v-4.5a.75.75 0 00-.75-.75h-4.5a.75.75 0 000 1.5h2.553l-9.056 8.194a.75.75 0 00-.053 1.06z"
                      clipRule="evenodd"
                    />
                  </svg>
                </a>
                <button
                  type="button"
                  onClick={() => setFincaSeleccionadaId(null)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cerrar
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600">
              Selecciona una finca en el mapa o en el listado para ver su ficha
              operativa y abrir la ruta en Google Maps.
            </div>
          )}

          <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <h3 className="text-sm font-semibold text-slate-800">
                Ubicaciones ({fincasFiltradas.length})
              </h3>
              {hayFiltrosActivos && (
                <button
                  type="button"
                  onClick={limpiarFiltros}
                  className="text-xs font-semibold text-emerald-800 hover:underline"
                >
                  Limpiar filtros
                </button>
              )}
            </div>

            {fincasFiltradas.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                No se encontraron fincas con los filtros actuales.
              </div>
            ) : (
              <ul className="max-h-[380px] divide-y divide-slate-100 overflow-y-auto lg:max-h-[430px]">
                {fincasFiltradas.map((finca) => {
                  const activa = fincaSeleccionada?.id === finca.id
                  const estilo = obtenerEstiloMarcador(finca)
                  return (
                    <li
                      key={finca.id}
                      ref={(el) => {
                        cardRefs.current[finca.id] = el
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => seleccionarFincaDesdeLista(finca)}
                        className={`flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors ${
                          activa
                            ? 'bg-emerald-50/90 ring-1 ring-emerald-700/20 ring-inset'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span
                            className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${estilo.dotClass}`}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {finca.nombre}
                            </p>
                            <p className="text-xs text-slate-500">
                              {finca.corredor} · {finca.distanciaTallerKm} km
                              desde Taller
                            </p>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            finca.verificada
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {finca.verificada ? 'Exacta' : 'Aproximada'}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </section>
  )
}
