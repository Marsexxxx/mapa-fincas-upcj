import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Clock, Loader2, MapPin, Navigation, Route } from 'lucide-react'
import { FINCAS, INGENIO_SAN_NICOLAS, ZONAS } from '../data/fincas'
import {
  construirUrlRutaGoogle,
  crearElementoMarcador,
  crearMapa,
  crearMarcador,
  crearMarcadorIngenio,
  obtenerEstiloMarcador,
  registrarRutaIngenio,
  VUELO_FINCA,
} from '../utils/mapa'
import { formatearTiempo, obtenerRutaSugerida } from '../utils/geo'

const LOCALE_GESTOS_ES = {
  'CooperativeGesturesHandler.MobileHelpText': 'Usa dos dedos para mover el mapa',
  'CooperativeGesturesHandler.WindowsHelpText': 'Usa Ctrl + rueda para acercar el mapa',
  'CooperativeGesturesHandler.MacHelpText': 'Usa ⌘ + rueda para acercar el mapa',
}

const LINEA_VACIA = { type: 'FeatureCollection', features: [] }
const ALTO_ETIQUETA_PX = 20
const SEPARACION_ETIQUETA_PX = 4
const ANCHO_PUNTO_PX = 20
const FINCAS_VISIBLES = FINCAS
const FINCAS_POR_ID = new Map(FINCAS_VISIBLES.map((finca) => [finca.id, finca]))

const nombreCorto = (finca) =>
  finca.id === 'taller-agricola-asr' ? 'Taller ASR' : finca.nombre.replace(/^Finca\s+/i, '')

const rectanguloEtiqueta = (punto, caracteres) => {
  const ancho = caracteres * 6.6 + 18
  return {
    izquierda: punto.x + 12 - SEPARACION_ETIQUETA_PX,
    derecha: punto.x + 12 + ancho + SEPARACION_ETIQUETA_PX,
    arriba: punto.y - ALTO_ETIQUETA_PX / 2 - SEPARACION_ETIQUETA_PX,
    abajo: punto.y + ALTO_ETIQUETA_PX / 2 + SEPARACION_ETIQUETA_PX,
  }
}

const rectangulosSeCruzan = (a, b) =>
  a.izquierda < b.derecha && a.derecha > b.izquierda && a.arriba < b.abajo && a.abajo > b.arriba

const calcularLimites = (coordenadas) => {
  let minLng = Infinity
  let minLat = Infinity
  let maxLng = -Infinity
  let maxLat = -Infinity
  coordenadas.forEach(([lng, lat]) => {
    minLng = Math.min(minLng, lng)
    minLat = Math.min(minLat, lat)
    maxLng = Math.max(maxLng, lng)
    maxLat = Math.max(maxLat, lat)
  })
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ]
}

const LIMITES_INICIALES = calcularLimites([
  ...FINCAS_VISIBLES.map((finca) => [finca.lng, finca.lat]),
  [INGENIO_SAN_NICOLAS.lng, INGENIO_SAN_NICOLAS.lat],
])

const obtenerPaddingSeguro = (contenedor, base = 40) => {
  const maxHorizontal = Math.max(12, Math.floor(contenedor.clientWidth * 0.2))
  const maxVertical = Math.max(12, Math.floor(contenedor.clientHeight * 0.2))
  return {
    top: Math.min(base, maxVertical),
    bottom: Math.min(base, maxVertical),
    left: Math.min(base, maxHorizontal),
    right: Math.min(base, maxHorizontal),
  }
}

export default function VisorRutasIngenio() {
  const [zona, setZona] = useState(ZONAS[0])
  const [seleccionId, setSeleccionId] = useState(null)
  const [ruta, setRuta] = useState(null)
  const [mapaListo, setMapaListo] = useState(false)

  const contenedorRef = useRef(null)
  const mapRef = useRef(null)
  const marcadoresRef = useRef(new Map())
  const seleccionarRef = useRef(null)
  const colisionesRef = useRef({ frame: 0 })
  const seleccionIdRef = useRef(null)
  const lineaRef = useRef(LINEA_VACIA)
  const cargadoRef = useRef(false)
  const vistaInicialAjustadaRef = useRef(false)

  const fincasZona = useMemo(
    () => FINCAS_VISIBLES.filter((finca) => finca.zona === zona),
    [zona]
  )

  const fincaSeleccionada = seleccionId ? FINCAS_POR_ID.get(seleccionId) : null
  const rutaActual = ruta && ruta.clave === seleccionId ? ruta : null
  const calculando = Boolean(fincaSeleccionada) && !rutaActual

  const linea = useMemo(
    () =>
      rutaActual
        ? { type: 'Feature', properties: {}, geometry: rutaActual.geometry }
        : LINEA_VACIA,
    [rutaActual]
  )

  const seleccionarFinca = useCallback((finca) => {
    setZona(finca.zona)
    setSeleccionId(finca.id)
    const map = mapRef.current
    const contenedor = contenedorRef.current
    if (map && contenedor && contenedor.clientWidth > 0 && contenedor.clientHeight > 0) {
      map.flyTo({
        center: [finca.lng, finca.lat],
        zoom: VUELO_FINCA.zoom - 2,
        pitch: 0,
        bearing: 0,
        speed: VUELO_FINCA.speed,
        curve: VUELO_FINCA.curve,
        essential: true,
      })
    }
  }, [])

  useEffect(() => {
    seleccionarRef.current = seleccionarFinca
  }, [seleccionarFinca])

  const resolverColisiones = useCallback(() => {
    const map = mapRef.current
    const contenedor = contenedorRef.current
    if (!map || !contenedor || contenedor.clientWidth <= 0 || contenedor.clientHeight <= 0) {
      return
    }
    const lienzo = map.getCanvas()
    const ancho = lienzo.clientWidth
    const alto = lienzo.clientHeight
    if (ancho <= 0 || alto <= 0) {
      return
    }
    const datos = []
    marcadoresRef.current.forEach(({ elemento }, id) => {
      const finca = FINCAS_POR_ID.get(id)
      datos.push({ id, elemento, finca, punto: map.project([finca.lng, finca.lat]) })
    })
    const enVista = ({ x, y }) => x > -80 && x < ancho + 40 && y > -30 && y < alto + 30
    const visibles = datos.filter((dato) => enVista(dato.punto))
    const puntos = visibles.map((dato) => ({
      id: dato.id,
      rect: {
        izquierda: dato.punto.x - ANCHO_PUNTO_PX / 2,
        derecha: dato.punto.x + ANCHO_PUNTO_PX / 2,
        arriba: dato.punto.y - ANCHO_PUNTO_PX / 2,
        abajo: dato.punto.y + ANCHO_PUNTO_PX / 2,
      },
    }))
    const ocupados = []
    const puntoIngenio = map.project([INGENIO_SAN_NICOLAS.lng, INGENIO_SAN_NICOLAS.lat])
    if (enVista(puntoIngenio)) {
      ocupados.push({
        izquierda: puntoIngenio.x - 15 - SEPARACION_ETIQUETA_PX,
        derecha: puntoIngenio.x + 15 + SEPARACION_ETIQUETA_PX,
        arriba: puntoIngenio.y - 15 - SEPARACION_ETIQUETA_PX,
        abajo: puntoIngenio.y + 15 + SEPARACION_ETIQUETA_PX,
      })
      ocupados.push(rectanguloEtiqueta(puntoIngenio, 'Ingenio San Nicolás'.length))
    }
    const mostrar = new Set()
    visibles
      .slice()
      .sort(
        (a, b) =>
          Number(b.id === seleccionIdRef.current) - Number(a.id === seleccionIdRef.current)
      )
      .forEach((dato) => {
        const rect = rectanguloEtiqueta(dato.punto, nombreCorto(dato.finca).length)
        const prioritaria = dato.id === seleccionIdRef.current
        const choca =
          !prioritaria &&
          (ocupados.some((ocupado) => rectangulosSeCruzan(rect, ocupado)) ||
            puntos.some((punto) => punto.id !== dato.id && rectangulosSeCruzan(rect, punto.rect)))
        if (!choca) {
          ocupados.push(rect)
          mostrar.add(dato.id)
        }
      })
    datos.forEach((dato) => {
      const pill = dato.elemento.querySelector('.upcj-nombre')
      if (pill) {
        pill.classList.toggle('upcj-nombre-oculto', !mostrar.has(dato.id))
      }
    })
  }, [])

  const programarColisiones = useCallback(() => {
    const estado = colisionesRef.current
    if (estado.frame) {
      return
    }
    estado.frame = window.requestAnimationFrame(() => {
      estado.frame = 0
      resolverColisiones()
    })
  }, [resolverColisiones])

  useEffect(() => {
    if (!contenedorRef.current) {
      return undefined
    }
    const colisiones = colisionesRef.current
    const marcadores = marcadoresRef.current
    const contenedor = contenedorRef.current
    cargadoRef.current = false
    vistaInicialAjustadaRef.current = false

    const map = crearMapa(contenedor, {
      centro: [-96.65, 18.78],
      zoom: 8.6,
      cooperativeGestures: true,
      locale: LOCALE_GESTOS_ES,
    })
    mapRef.current = map

    const sincronizarTamano = () => {
      if (!mapRef.current || !contenedorRef.current) {
        return
      }
      if (contenedor.clientWidth > 0 && contenedor.clientHeight > 0) {
        map.resize()
        if (
          cargadoRef.current &&
          !vistaInicialAjustadaRef.current &&
          !seleccionIdRef.current
        ) {
          vistaInicialAjustadaRef.current = true
          map.fitBounds(LIMITES_INICIALES, {
            padding: obtenerPaddingSeguro(contenedor, 36),
            duration: 0,
          })
        }
        programarColisiones()
      }
    }

    const observador = new ResizeObserver(sincronizarTamano)
    observador.observe(contenedor)

    const timer100 = window.setTimeout(sincronizarTamano, 100)
    const timer350 = window.setTimeout(sincronizarTamano, 350)

    const registrar = () => {
      if (cargadoRef.current && map.isStyleLoaded()) {
        registrarRutaIngenio(map, lineaRef.current)
      }
    }

    map.on('style.load', registrar)
    map.on('move', programarColisiones)
    map.on('zoom', programarColisiones)
    map.on('resize', programarColisiones)

    const alCargar = () => {
      cargadoRef.current = true
      if (map.isStyleLoaded()) {
        registrarRutaIngenio(map, lineaRef.current)
      }
      if (contenedor.clientWidth > 0 && contenedor.clientHeight > 0) {
        map.resize()
        if (!seleccionIdRef.current) {
          vistaInicialAjustadaRef.current = true
          map.fitBounds(LIMITES_INICIALES, {
            padding: obtenerPaddingSeguro(contenedor, 36),
            duration: 0,
          })
        }
      }
      setMapaListo(true)
      programarColisiones()
    }
    map.on('load', alCargar)

    FINCAS_VISIBLES.forEach((finca) => {
      const { fillColor } = obtenerEstiloMarcador(finca)
      const elemento = crearElementoMarcador({
        color: fillColor,
        titulo: finca.nombre,
        etiqueta: finca.nombre,
        base: finca.id === 'taller-agricola-asr',
      })
      const pill = document.createElement('span')
      pill.className = 'upcj-nombre'
      pill.textContent = nombreCorto(finca)
      elemento.classList.add('upcj-con-nombre')
      elemento.appendChild(pill)
      elemento.addEventListener('click', (evento) => {
        evento.stopPropagation()
        if (seleccionarRef.current) {
          seleccionarRef.current(finca)
        }
      })
      const marcador = crearMarcador(elemento, [finca.lng, finca.lat]).addTo(map)
      marcadores.set(finca.id, { marcador, elemento })
    })

    const marcadorIngenio = crearMarcadorIngenio(map, INGENIO_SAN_NICOLAS, () => {
      if (contenedor.clientWidth > 0 && contenedor.clientHeight > 0) {
        map.flyTo({
          center: [INGENIO_SAN_NICOLAS.lng, INGENIO_SAN_NICOLAS.lat],
          zoom: 13,
          essential: true,
        })
      }
    })

    return () => {
      window.clearTimeout(timer100)
      window.clearTimeout(timer350)
      observador.disconnect()
      map.off('style.load', registrar)
      map.off('move', programarColisiones)
      map.off('zoom', programarColisiones)
      map.off('resize', programarColisiones)
      map.off('load', alCargar)
      window.cancelAnimationFrame(colisiones.frame)
      colisiones.frame = 0
      marcadores.forEach(({ marcador }) => marcador.remove())
      marcadores.clear()
      marcadorIngenio.remove()
      map.remove()
      mapRef.current = null
      cargadoRef.current = false
      setMapaListo(false)
    }
  }, [programarColisiones])

  useEffect(() => {
    seleccionIdRef.current = seleccionId
    marcadoresRef.current.forEach(({ elemento }, id) => {
      const activo = id === seleccionId
      elemento.classList.toggle('upcj-activo', activo)
      elemento.classList.toggle('upcj-pulso', activo)
    })
    programarColisiones()
  }, [seleccionId, mapaListo, programarColisiones])

  useEffect(() => {
    const finca = FINCAS_POR_ID.get(seleccionId)
    if (!finca) {
      return undefined
    }
    const controlador = new AbortController()
    obtenerRutaSugerida(
      finca.lng,
      finca.lat,
      INGENIO_SAN_NICOLAS.lng,
      INGENIO_SAN_NICOLAS.lat,
      controlador.signal
    )
      .then((resultado) => {
        if (controlador.signal.aborted) {
          return
        }
        setRuta({ clave: finca.id, ...resultado })
        const map = mapRef.current
        const contenedor = contenedorRef.current
        if (map && contenedor && contenedor.clientWidth > 0 && contenedor.clientHeight > 0) {
          map.fitBounds(
            calcularLimites([
              [finca.lng, finca.lat],
              [INGENIO_SAN_NICOLAS.lng, INGENIO_SAN_NICOLAS.lat],
              ...resultado.geometry.coordinates,
            ]),
            {
              padding: obtenerPaddingSeguro(contenedor, 44),
              duration: 1100,
              maxZoom: 14,
            }
          )
        }
      })
      .catch(() => undefined)
    return () => controlador.abort()
  }, [seleccionId])

  useEffect(() => {
    lineaRef.current = linea
    const map = mapRef.current
    if (!mapaListo || !cargadoRef.current || !map || !map.isStyleLoaded()) {
      return
    }
    try {
      registrarRutaIngenio(map, linea)
    } catch {
      return
    }
  }, [linea, mapaListo])

  return (
    <section className="min-h-full w-full overflow-y-auto bg-slate-50 text-asr-gris">
      <div className="border-b-[3px] border-asr-amarillo bg-asr-marino px-3 py-1.5 text-white sm:px-4 sm:py-2">
        <p className="text-[11px] leading-snug sm:text-xs">
          Toda la caña cosechada en nuestras fincas se traslada al{' '}
          <strong className="text-asr-amarillo">Ingenio San Nicolás</strong>. Selecciona una finca
          para ver su recorrido sugerido y kilometraje.
        </p>
      </div>

      <div className="border-b border-[#E2E8F0] bg-white px-3 py-1.5 sm:px-4">
        <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto">
          <span className="shrink-0 text-[11px] font-bold tracking-wide text-asr-marino uppercase">
            Zona:
          </span>
          {ZONAS.map((nombre) => (
            <button
              key={nombre}
              type="button"
              onClick={() => setZona(nombre)}
              className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                zona === nombre
                  ? 'border-asr-marino bg-asr-marino text-white'
                  : 'border-[#E2E8F0] bg-slate-50 text-asr-gris hover:border-asr-marino/40'
              }`}
            >
              {nombre}
            </button>
          ))}
        </div>

        <div className="mt-1.5 flex flex-nowrap items-center gap-1.5 overflow-x-auto border-t border-slate-100 pt-1.5">
          <span className="shrink-0 text-[11px] font-bold tracking-wide text-asr-verde uppercase">
            Fincas:
          </span>
          {fincasZona.map((finca) => (
            <button
              key={finca.id}
              type="button"
              onClick={() => seleccionarFinca(finca)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                seleccionId === finca.id
                  ? 'border-asr-verde bg-asr-verde text-white'
                  : 'border-[#E2E8F0] bg-white text-asr-marino hover:border-asr-verde/50'
              }`}
            >
              <MapPin className="h-3 w-3" aria-hidden="true" />
              {nombreCorto(finca)}
            </button>
          ))}
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-3 p-3 sm:p-4">
        <div className="relative h-[300px] w-full overflow-hidden rounded-xl border border-[#E2E8F0] bg-slate-200 shadow-[0_10px_28px_-14px_rgba(0,58,112,0.26)] sm:h-[360px] lg:h-[430px]">
          <div ref={contenedorRef} className="absolute inset-0 h-full w-full" />
        </div>

        {fincaSeleccionada ? (
          <div className="asr-card rounded-xl p-3.5 sm:p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold tracking-wider text-asr-verde uppercase">
                  {fincaSeleccionada.zona}
                </p>
                <h2 className="text-base font-bold text-asr-marino sm:text-lg">
                  {fincaSeleccionada.nombre}
                </h2>
              </div>
              <span className="rounded-full border border-asr-marino/20 bg-asr-marino/5 px-2.5 py-0.5 text-[11px] font-semibold text-asr-marino">
                Destino: Ingenio San Nicolás
              </span>
            </div>

            {calculando ? (
              <p className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-asr-marino sm:text-sm">
                <Loader2 className="h-4 w-4 animate-spin text-asr-verde" aria-hidden="true" />
                Calculando recorrido al Ingenio San Nicolás...
              </p>
            ) : (
              <>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5 text-xs sm:text-sm">
                  <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/90 p-2.5">
                    <span className="flex items-center gap-1 text-xs font-medium text-asr-gris">
                      <Route className="h-3.5 w-3.5 text-asr-verde" aria-hidden="true" />
                      Kilómetros
                    </span>
                    <span className="mt-0.5 block text-sm font-bold text-asr-marino sm:text-base">
                      {rutaActual.distanciaKm} km
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/90 p-2.5">
                    <span className="flex items-center gap-1 text-xs font-medium text-asr-gris">
                      <Clock className="h-3.5 w-3.5 text-asr-verde" aria-hidden="true" />
                      Tiempo aprox.
                    </span>
                    <span className="mt-0.5 block text-sm font-bold text-asr-marino sm:text-base">
                      {formatearTiempo(rutaActual.duracionMin)}
                    </span>
                  </div>
                </div>
                {!rutaActual.esCarretera && (
                  <p className="mt-2 text-[11px] text-asr-gris">
                    Estimación en línea directa · Referencia visual
                  </p>
                )}
                <a
                  href={construirUrlRutaGoogle(fincaSeleccionada, INGENIO_SAN_NICOLAS)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-asr-verde px-3.5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#00733d] sm:w-auto sm:px-5"
                >
                  <Navigation className="h-4 w-4" aria-hidden="true" />
                  Ver recorrido en Google Maps
                </a>
              </>
            )}
          </div>
        ) : (
          <div className="asr-card rounded-xl px-3.5 py-2.5 text-xs text-asr-gris sm:text-sm">
            Toca una finca en el mapa o en la barra superior para ver su ruta sugerida,
            kilometraje y tiempo aproximado al Ingenio San Nicolás.
          </div>
        )}
      </div>
    </section>
  )
}
