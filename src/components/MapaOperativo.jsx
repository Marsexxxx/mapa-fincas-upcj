import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Box,
  Check,
  Clock,
  Crosshair,
  Link2,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Orbit,
  RefreshCw,
  Route,
  Ruler,
  Search,
  Send,
  X,
} from 'lucide-react'
import { FINCAS, INGENIO_SAN_NICOLAS, ZONAS } from '../data/fincas'
import {
  asegurarFuente,
  COLORES_ASR,
  construirUrlRutaGoogle,
  crearElementoMarcador,
  crearMapa,
  crearMarcador,
  crearMarcadorIngenio,
  obtenerEstiloMarcador,
  registrarRutaIngenio,
  VUELO_FINCA,
} from '../utils/mapa'
import {
  estimarTiempoMinutos,
  formatearTiempo,
  generarAnillosGeoJSON,
  generarLineaGeodesica,
  obtenerRutaSugerida,
  RADIOS_ANILLOS_KM,
} from '../utils/geo'

const LOCALE_GESTOS_ES = {
  'CooperativeGesturesHandler.MobileHelpText': 'Usa dos dedos para mover el mapa',
  'CooperativeGesturesHandler.WindowsHelpText': 'Usa Ctrl + rueda para acercar el mapa',
  'CooperativeGesturesHandler.MacHelpText': 'Usa ⌘ + rueda para acercar el mapa',
}

const ZONAS_FILTRO = ['Todas', ...ZONAS]

const TALLER = FINCAS.find((f) => f.id === 'taller-agricola-asr') || FINCAS[0]
const ANILLOS = generarAnillosGeoJSON(TALLER.lng, TALLER.lat)
const LINEA_VACIA = { type: 'FeatureCollection', features: [] }
const KM_POR_GRADO_LAT = 111.195
const COLOR_OPERADOR = '#1a73e8'
const COLOR_MEDICION = '#FFDD09'
const COLOR_MEDICION_BORDE = '#111827'
const MEDICION_INICIAL = { activa: false, origenId: null, destinoId: null }
const DATOS_VACIOS = {
  ruta: LINEA_VACIA,
  rutaGps: LINEA_VACIA,
  medicion: LINEA_VACIA,
  rutaIngenio: LINEA_VACIA,
}
const OPCIONES_GPS = { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
const ALTO_ETIQUETA_PX = 20
const SEPARACION_ETIQUETA_PX = 4
const ANCHO_PUNTO_PX = 20

const SECUENCIA_TRAZO = [
  [0, 4, 3],
  [0.5, 4, 2.5],
  [1, 4, 2],
  [1.5, 4, 1.5],
  [2, 4, 1],
  [2.5, 4, 0.5],
  [3, 4, 0],
  [0, 0.5, 3, 3.5],
  [0, 1, 3, 3],
  [0, 1.5, 3, 2.5],
  [0, 2, 3, 2],
  [0, 2.5, 3, 1.5],
  [0, 3, 3, 1],
  [0, 3.5, 3, 0.5],
]

const detectarPantallaTactilOCompacta = () => {
  const esTactilOCompacto =
    window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 1024
  return esTactilOCompacto
}

const normalizarTexto = (texto) =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

const FINCAS_POR_ID = new Map(FINCAS.map((finca) => [finca.id, finca]))

const obtenerPaddingVista = (contenedor, modoCompacto) => {
  const ancho = contenedor ? contenedor.clientWidth : 0
  const alto = contenedor ? contenedor.clientHeight : 0
  if (modoCompacto) {
    const maxV = Math.max(16, Math.floor(alto * 0.22))
    const maxH = Math.max(16, Math.floor(ancho * 0.18))
    return {
      top: Math.min(60, maxV),
      bottom: Math.min(36, maxV),
      left: Math.min(36, maxH),
      right: Math.min(36, maxH),
    }
  }
  return {
    top: Math.min(90, Math.max(24, Math.floor(alto * 0.18))),
    bottom: Math.min(230, Math.max(36, Math.floor(alto * 0.36))),
    left: Math.min(400, Math.max(40, Math.floor(ancho * 0.38))),
    right: Math.min(90, Math.max(24, Math.floor(ancho * 0.15))),
  }
}

const nombreCorto = (finca) =>
  finca.id === 'taller-agricola-asr'
    ? 'Taller ASR'
    : finca.nombre.replace(/^Finca\s+/i, '')

const agregarNombre = (elemento, finca) => {
  const pill = document.createElement('span')
  pill.className = 'upcj-nombre'
  pill.textContent = nombreCorto(finca)
  elemento.classList.add('upcj-con-nombre')
  elemento.appendChild(pill)
}

const estimarRectanguloEtiqueta = (punto, caracteres) => {
  const ancho = caracteres * 6.6 + 18
  return {
    izquierda: punto.x + 12 - SEPARACION_ETIQUETA_PX,
    derecha: punto.x + 12 + ancho + SEPARACION_ETIQUETA_PX,
    arriba: punto.y - ALTO_ETIQUETA_PX / 2 - SEPARACION_ETIQUETA_PX,
    abajo: punto.y + ALTO_ETIQUETA_PX / 2 + SEPARACION_ETIQUETA_PX,
  }
}

const rectangulosSeCruzan = (a, b) =>
  a.izquierda < b.derecha &&
  a.derecha > b.izquierda &&
  a.arriba < b.abajo &&
  a.abajo > b.arriba

const crearFeatureLinea = (geometry) => ({ type: 'Feature', properties: {}, geometry })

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

const obtenerFincaInicialId = () => {
  const slug = new URLSearchParams(window.location.search).get('finca')
  const finca = FINCAS.find((f) => f.slug === slug)
  return finca ? finca.id : null
}

const construirEnlaceDirecto = (finca) =>
  `${window.location.origin}${window.location.pathname}?finca=${finca.slug}`

const etiquetaEstatus = (finca) => {
  if (finca.id === 'taller-agricola-asr') {
    return 'Base'
  }
  return finca.verificada ? 'Exacta' : 'Aproximada'
}

const claseEstatus = (finca) => {
  if (finca.id === 'taller-agricola-asr') {
    return 'border-asr-marino/30 bg-asr-marino/10 text-asr-marino'
  }
  return finca.verificada
    ? 'border-asr-verde/30 bg-asr-verde/10 text-asr-verde'
    : 'border-[#e5c700] bg-asr-amarillo text-slate-900'
}

function registrarCapasGeo(map, datos, anillosVisibles) {
  if (!map || !map.getStyle()) {
    return
  }

  try {
    const visibilidad = anillosVisibles ? 'visible' : 'none'

    asegurarFuente(map, 'anillos', ANILLOS)
    asegurarFuente(map, 'ruta', datos.ruta)
    asegurarFuente(map, 'ruta-gps', datos.rutaGps)
    asegurarFuente(map, 'medicion', datos.medicion)

    if (!map.getLayer('anillos-relleno')) {
      map.addLayer({
        id: 'anillos-relleno',
        type: 'fill',
        source: 'anillos',
        layout: { visibility: visibilidad },
        paint: { 'fill-color': COLORES_ASR.acento, 'fill-opacity': 0.05 },
      })
    }

    if (!map.getLayer('anillos-linea')) {
      map.addLayer({
        id: 'anillos-linea',
        type: 'line',
        source: 'anillos',
        layout: { visibility: visibilidad },
        paint: {
          'line-color': COLORES_ASR.acento,
          'line-width': 2,
          'line-opacity': 0.95,
        },
      })
    }

    if (!map.getLayer('ruta-borde')) {
      map.addLayer({
        id: 'ruta-borde',
        type: 'line',
        source: 'ruta',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.55 },
      })
    }

    if (!map.getLayer('ruta')) {
      map.addLayer({
        id: 'ruta',
        type: 'line',
        source: 'ruta',
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': COLORES_ASR.naranja,
          'line-width': 3.2,
          'line-dasharray': SECUENCIA_TRAZO[0],
        },
      })
    }

    if (!map.getLayer('ruta-gps-borde')) {
      map.addLayer({
        id: 'ruta-gps-borde',
        type: 'line',
        source: 'ruta-gps',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#ffffff', 'line-width': 9, 'line-opacity': 0.92 },
      })
    }

    if (!map.getLayer('ruta-gps')) {
      map.addLayer({
        id: 'ruta-gps',
        type: 'line',
        source: 'ruta-gps',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': COLORES_ASR.verde, 'line-width': 5.5 },
      })
    }

    if (!map.getLayer('ruta-gps-centro')) {
      map.addLayer({
        id: 'ruta-gps-centro',
        type: 'line',
        source: 'ruta-gps',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': COLORES_ASR.acento, 'line-width': 2 },
      })
    }

    if (!map.getLayer('medicion-borde')) {
      map.addLayer({
        id: 'medicion-borde',
        type: 'line',
        source: 'medicion',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': COLOR_MEDICION_BORDE, 'line-width': 9, 'line-opacity': 0.9 },
      })
    }

    if (!map.getLayer('medicion')) {
      map.addLayer({
        id: 'medicion',
        type: 'line',
        source: 'medicion',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': COLOR_MEDICION, 'line-width': 5 },
      })
    }
  } catch {
    return
  }
  registrarRutaIngenio(map, datos.rutaIngenio)
}

function BotonIcono({ onClick, icono: Icono, titulo, compacto = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={titulo}
      aria-label={titulo}
      className={`glass inline-flex shrink-0 items-center justify-center text-asr-gris transition-all hover:bg-white hover:text-asr-marino ${
        compacto ? 'rounded-lg p-1.5' : 'rounded-xl p-2 hover:-translate-y-px'
      }`}
    >
      <Icono className={compacto ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" />
    </button>
  )
}

function BotonControl({
  activo,
  onClick,
  icono: Icono,
  children,
  titulo,
  compacto = false,
  girando = false,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      title={titulo}
      className={`glass inline-flex shrink-0 items-center font-semibold transition-all ${
        compacto
          ? 'gap-1 rounded-lg px-2 py-1 text-[11px]'
          : 'gap-1.5 rounded-xl px-3 py-2 text-xs hover:-translate-y-px sm:text-sm'
      } ${
        activo
          ? 'border-asr-verde bg-asr-verde text-white'
          : 'text-asr-gris hover:border-asr-verde/40 hover:bg-white hover:text-asr-marino'
      }`}
    >
      <Icono
        className={`${compacto ? 'h-3.5 w-3.5' : 'h-4 w-4'} shrink-0 ${
          girando ? 'animate-spin' : ''
        }`}
        aria-hidden="true"
      />
      {children}
    </button>
  )
}

export default function MapaOperativo() {
  const [esTactilOCompacto, setEsTactilOCompacto] = useState(detectarPantallaTactilOCompacta)
  const [busqueda, setBusqueda] = useState('')
  const [zona, setZona] = useState('Todas')
  const [soloAproximadas, setSoloAproximadas] = useState(false)
  const [fincaSeleccionadaId, setFincaSeleccionadaId] = useState(obtenerFincaInicialId)
  const [mapaListo, setMapaListo] = useState(false)
  const [modo3d, setModo3d] = useState(false)
  const [orbitando, setOrbitando] = useState(false)
  const [anillosVisibles, setAnillosVisibles] = useState(false)
  const [enlaceCopiado, setEnlaceCopiado] = useState(false)
  const [reportando, setReportando] = useState(false)
  const [errorReporte, setErrorReporte] = useState('')
  const [ubicacion, setUbicacion] = useState(null)
  const [ubicando, setUbicando] = useState(false)
  const [errorUbicacion, setErrorUbicacion] = useState('')
  const [rutaGps, setRutaGps] = useState(null)
  const [medicion, setMedicion] = useState(MEDICION_INICIAL)
  const [resultadoMedicion, setResultadoMedicion] = useState(null)
  const [rutaIngenioId, setRutaIngenioId] = useState(null)
  const [rutaIngenio, setRutaIngenio] = useState(null)

  const contenedorRef = useRef(null)
  const mapRef = useRef(null)
  const marcadoresRef = useRef(new Map())
  const tallerElRef = useRef(null)
  const etiquetasAnillosRef = useRef([])
  const orbitaRef = useRef({ activa: false, frame: 0, espera: 0 })
  const datosRef = useRef(DATOS_VACIOS)
  const prioridadRef = useRef({ seleccionId: null, segundaId: null })
  const colisionesRef = useRef({ frame: 0 })
  const manejarSeleccionRef = useRef(null)
  const solicitudUbicacionRef = useRef({ id: 0 })
  const anillosVisiblesRef = useRef(false)
  const fincaInicialRef = useRef(fincaSeleccionadaId)
  const tarjetasRef = useRef({})
  const copiaTimerRef = useRef(0)
  const cargadoRef = useRef(false)
  const esTactilOCompactoRef = useRef(esTactilOCompacto)

  useEffect(() => {
    esTactilOCompactoRef.current = esTactilOCompacto
  }, [esTactilOCompacto])

  useEffect(() => {
    const mediaCoarse = window.matchMedia('(pointer: coarse)')
    const actualizarModo = () => {
      const compacto = mediaCoarse.matches || window.innerWidth < 1024
      esTactilOCompactoRef.current = compacto
      setEsTactilOCompacto(compacto)
    }
    window.addEventListener('resize', actualizarModo)
    mediaCoarse.addEventListener('change', actualizarModo)
    return () => {
      window.removeEventListener('resize', actualizarModo)
      mediaCoarse.removeEventListener('change', actualizarModo)
    }
  }, [])

  const fincasFiltradas = useMemo(() => {
    const termino = normalizarTexto(busqueda)
    return FINCAS.filter((finca) => {
      if (soloAproximadas && finca.verificada) {
        return false
      }
      if (zona !== 'Todas' && finca.zona !== zona) {
        return false
      }
      if (termino && !normalizarTexto(finca.nombre).includes(termino)) {
        return false
      }
      return true
    })
  }, [busqueda, zona, soloAproximadas])

  const fincaSeleccionada = useMemo(
    () => fincasFiltradas.find((f) => f.id === fincaSeleccionadaId) || null,
    [fincasFiltradas, fincaSeleccionadaId]
  )

  const hayRuta = Boolean(fincaSeleccionada && fincaSeleccionada.id !== TALLER.id)

  const fincaOrigenMedicion = FINCAS_POR_ID.get(medicion.origenId) || null
  const fincaDestinoMedicion = FINCAS_POR_ID.get(medicion.destinoId) || null
  const claveMedicion =
    fincaOrigenMedicion && fincaDestinoMedicion
      ? `${fincaOrigenMedicion.id}:${fincaDestinoMedicion.id}`
      : null
  const medicionActual =
    resultadoMedicion && resultadoMedicion.clave === claveMedicion ? resultadoMedicion : null
  const midiendoEntreFincas = Boolean(claveMedicion)
  const calculandoMedicion = midiendoEntreFincas && !medicionActual

  const claveRutaGps =
    ubicacion && fincaSeleccionada
      ? `${fincaSeleccionada.id}:${ubicacion.lng},${ubicacion.lat}`
      : null
  const rutaGpsActual = rutaGps && rutaGps.clave === claveRutaGps ? rutaGps : null
  const calculandoRutaGps = Boolean(claveRutaGps) && !rutaGpsActual

  const rutaIngenioActual =
    fincaSeleccionada &&
    rutaIngenioId === fincaSeleccionada.id &&
    rutaIngenio &&
    rutaIngenio.clave === rutaIngenioId
      ? rutaIngenio
      : null
  const calculandoRutaIngenio = Boolean(
    fincaSeleccionada && rutaIngenioId === fincaSeleccionada.id && !rutaIngenioActual
  )

  const lineaIngenio = useMemo(
    () => (rutaIngenioActual ? crearFeatureLinea(rutaIngenioActual.geometry) : LINEA_VACIA),
    [rutaIngenioActual]
  )

  const mostrarReferencia =
    hayRuta && !ubicacion && !midiendoEntreFincas && !rutaIngenioActual

  const lineaReferencia = useMemo(
    () =>
      mostrarReferencia
        ? generarLineaGeodesica(
            TALLER.lng,
            TALLER.lat,
            fincaSeleccionada.lng,
            fincaSeleccionada.lat
          )
        : LINEA_VACIA,
    [mostrarReferencia, fincaSeleccionada]
  )

  const lineaGps = useMemo(
    () =>
      rutaGpsActual && !midiendoEntreFincas
        ? crearFeatureLinea(rutaGpsActual.geometry)
        : LINEA_VACIA,
    [rutaGpsActual, midiendoEntreFincas]
  )

  const lineaMedicion = useMemo(
    () => (medicionActual ? crearFeatureLinea(medicionActual.geometry) : LINEA_VACIA),
    [medicionActual]
  )

  const detenerOrbita = useCallback(() => {
    const estado = orbitaRef.current
    const estabaActiva = estado.activa
    estado.activa = false
    window.clearTimeout(estado.espera)
    window.cancelAnimationFrame(estado.frame)
    if (estabaActiva) {
      setOrbitando(false)
    }
  }, [])

  const resolverColisiones = useCallback(() => {
    const map = mapRef.current
    const contenedor = contenedorRef.current
    if (!map || !contenedor || contenedor.clientWidth <= 0 || contenedor.clientHeight <= 0) {
      return
    }
    const { seleccionId, segundaId } = prioridadRef.current
    const lienzo = map.getCanvas()
    const ancho = lienzo.clientWidth
    const alto = lienzo.clientHeight
    if (ancho <= 0 || alto <= 0) {
      return
    }

    const entradas = []
    marcadoresRef.current.forEach(({ elemento }, id) => entradas.push({ id, elemento }))
    if (tallerElRef.current) {
      entradas.push({ id: TALLER.id, elemento: tallerElRef.current })
    }

    const datos = entradas.map((entrada) => {
      const finca = FINCAS_POR_ID.get(entrada.id)
      return { ...entrada, finca, punto: map.project([finca.lng, finca.lat]) }
    })

    const obtenerRango = (id) => {
      if (id === seleccionId) {
        return 0
      }
      if (id === segundaId) {
        return 1
      }
      return id === TALLER.id ? 2 : 3
    }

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
      ocupados.push(estimarRectanguloEtiqueta(puntoIngenio, 'Ingenio San Nicolás'.length))
    }
    const mostrar = new Set()
    visibles
      .slice()
      .sort((a, b) => obtenerRango(a.id) - obtenerRango(b.id))
      .forEach((dato) => {
        const rect = estimarRectanguloEtiqueta(dato.punto, nombreCorto(dato.finca).length)
        const prioritaria = obtenerRango(dato.id) < 2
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

  const volarAFinca = useCallback(
    (finca) => {
      const map = mapRef.current
      const contenedor = contenedorRef.current
      if (!map || !contenedor || contenedor.clientWidth <= 0 || contenedor.clientHeight <= 0) {
        return
      }
      detenerOrbita()
      const usar3d = !esTactilOCompactoRef.current || map.getPitch() > 1
      map.flyTo({
        center: [finca.lng, finca.lat],
        zoom: esTactilOCompactoRef.current ? 14.4 : VUELO_FINCA.zoom,
        pitch: usar3d ? VUELO_FINCA.pitch : 0,
        bearing: usar3d ? VUELO_FINCA.bearing : 0,
        speed: VUELO_FINCA.speed,
        curve: VUELO_FINCA.curve,
        essential: true,
      })
    },
    [detenerOrbita]
  )

  const seleccionarFinca = useCallback(
    (finca) => {
      setFincaSeleccionadaId(finca.id)
      setRutaIngenioId(null)
      setErrorReporte('')
      setEnlaceCopiado(false)
      volarAFinca(finca)
      if (!esTactilOCompactoRef.current) {
        const tarjeta = tarjetasRef.current[finca.id]
        if (tarjeta) {
          tarjeta.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
        }
      }
    },
    [volarAFinca]
  )

  useEffect(() => {
    if (!contenedorRef.current) {
      return undefined
    }

    const orbita = orbitaRef.current
    const colisiones = colisionesRef.current
    const solicitudUbicacion = solicitudUbicacionRef.current
    const marcadores = marcadoresRef.current
    const fincaInicial = FINCAS.find((f) => f.id === fincaInicialRef.current)
    const contenedor = contenedorRef.current
    const esCompactoInicial =
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 1024

    cargadoRef.current = false

    const map = crearMapa(contenedor, {
      centro: [TALLER.lng, TALLER.lat],
      zoom: esCompactoInicial ? 9.2 : 10,
      cooperativeGestures: esCompactoInicial,
      locale: LOCALE_GESTOS_ES,
    })
    mapRef.current = map

    const sincronizarTamano = () => {
      if (
        mapRef.current &&
        contenedorRef.current &&
        contenedor.clientWidth > 0 &&
        contenedor.clientHeight > 0
      ) {
        mapRef.current.resize()
        programarColisiones()
      }
    }

    const observador = new ResizeObserver(sincronizarTamano)
    observador.observe(contenedor)
    const timer100 = window.setTimeout(sincronizarTamano, 100)
    const timer350 = window.setTimeout(sincronizarTamano, 350)

    const alCargarEstilo = () => {
      if (cargadoRef.current && map.isStyleLoaded()) {
        registrarCapasGeo(map, datosRef.current, anillosVisiblesRef.current)
      }
    }
    const alInteractuar = () => detenerOrbita()
    const alCambiarPitch = () => setModo3d(map.getPitch() > 1)

    map.on('style.load', alCargarEstilo)
    map.on('pitchend', alCambiarPitch)
    map.on('mousedown', alInteractuar)
    map.on('touchstart', alInteractuar)
    map.on('wheel', alInteractuar)
    map.on('move', programarColisiones)
    map.on('zoom', programarColisiones)
    map.on('resize', programarColisiones)

    const alCargar = () => {
      cargadoRef.current = true
      if (map.isStyleLoaded()) {
        registrarCapasGeo(map, datosRef.current, anillosVisiblesRef.current)
      }
      if (contenedor.clientWidth > 0 && contenedor.clientHeight > 0) {
        map.resize()
      }
      setMapaListo(true)
      if (fincaInicial) {
        volarAFinca(fincaInicial)
      }
      programarColisiones()
    }
    map.on('load', alCargar)

    const elementoTaller = crearElementoMarcador({
      color: COLORES_ASR.marino,
      titulo: TALLER.nombre,
      etiqueta: TALLER.nombre,
      base: true,
      pulso: true,
    })
    agregarNombre(elementoTaller, TALLER)
    elementoTaller.addEventListener('click', (evento) => {
      evento.stopPropagation()
      if (manejarSeleccionRef.current) {
        manejarSeleccionRef.current(TALLER)
      }
    })
    tallerElRef.current = elementoTaller
    const marcadorTaller = crearMarcador(elementoTaller, [TALLER.lng, TALLER.lat]).addTo(
      map
    )
    const marcadorIngenio = crearMarcadorIngenio(map, INGENIO_SAN_NICOLAS, () => {
      if (contenedor.clientWidth > 0 && contenedor.clientHeight > 0) {
        map.flyTo({
          center: [INGENIO_SAN_NICOLAS.lng, INGENIO_SAN_NICOLAS.lat],
          zoom: 13,
          essential: true,
        })
      }
    })

    const etiquetasAnillos = RADIOS_ANILLOS_KM.map((radio) => {
      const elemento = document.createElement('div')
      elemento.className = 'upcj-anillo-etiqueta'
      elemento.textContent = `${radio} km`
      elemento.style.display = anillosVisiblesRef.current ? 'block' : 'none'
      return crearMarcador(elemento, [
        TALLER.lng,
        TALLER.lat + radio / KM_POR_GRADO_LAT,
      ]).addTo(map)
    })
    etiquetasAnillosRef.current = etiquetasAnillos

    return () => {
      window.clearTimeout(timer100)
      window.clearTimeout(timer350)
      observador.disconnect()
      map.off('style.load', alCargarEstilo)
      map.off('pitchend', alCambiarPitch)
      map.off('mousedown', alInteractuar)
      map.off('touchstart', alInteractuar)
      map.off('wheel', alInteractuar)
      map.off('move', programarColisiones)
      map.off('zoom', programarColisiones)
      map.off('resize', programarColisiones)
      map.off('load', alCargar)
      window.clearTimeout(orbita.espera)
      window.cancelAnimationFrame(orbita.frame)
      window.cancelAnimationFrame(colisiones.frame)
      colisiones.frame = 0
      solicitudUbicacion.id += 1
      orbita.activa = false
      window.clearTimeout(copiaTimerRef.current)
      marcadores.forEach(({ marcador }) => marcador.remove())
      marcadores.clear()
      etiquetasAnillos.forEach((marcador) => marcador.remove())
      etiquetasAnillosRef.current = []
      marcadorTaller.remove()
      marcadorIngenio.remove()
      tallerElRef.current = null
      map.remove()
      mapRef.current = null
      cargadoRef.current = false
      setMapaListo(false)
    }
  }, [detenerOrbita, programarColisiones, volarAFinca])

  useEffect(() => {
    const map = mapRef.current
    const contenedor = contenedorRef.current
    if (!map) {
      return undefined
    }
    if (map.cooperativeGestures) {
      if (esTactilOCompacto) {
        map.cooperativeGestures.enable()
      } else {
        map.cooperativeGestures.disable()
      }
    }
    const ajustar = () => {
      if (
        mapRef.current &&
        contenedor &&
        contenedor.clientWidth > 0 &&
        contenedor.clientHeight > 0
      ) {
        mapRef.current.resize()
        programarColisiones()
      }
    }
    ajustar()
    const timer = window.setTimeout(ajustar, 120)
    return () => window.clearTimeout(timer)
  }, [esTactilOCompacto, programarColisiones])

  useEffect(() => {
    const map = mapRef.current
    if (!map) {
      return undefined
    }

    const marcadores = marcadoresRef.current

    fincasFiltradas
      .filter((finca) => finca.id !== TALLER.id)
      .forEach((finca) => {
        const { fillColor } = obtenerEstiloMarcador(finca)
        const elemento = crearElementoMarcador({
          color: fillColor,
          titulo: finca.nombre,
          etiqueta: `${finca.nombre} · ${finca.distanciaTallerKm} km`,
        })
        agregarNombre(elemento, finca)
        elemento.addEventListener('click', (evento) => {
          evento.stopPropagation()
          if (manejarSeleccionRef.current) {
            manejarSeleccionRef.current(finca)
          }
        })
        const marcador = crearMarcador(elemento, [finca.lng, finca.lat]).addTo(map)
        marcadores.set(finca.id, { marcador, elemento })
      })
    programarColisiones()

    return () => {
      marcadores.forEach(({ marcador }) => marcador.remove())
      marcadores.clear()
    }
  }, [fincasFiltradas, programarColisiones])

  useEffect(() => {
    const segundaId = medicion.destinoId
    prioridadRef.current = { seleccionId: fincaSeleccionadaId, segundaId }
    marcadoresRef.current.forEach(({ elemento }, id) => {
      const activo = id === fincaSeleccionadaId
      elemento.classList.toggle('upcj-activo', activo)
      elemento.classList.toggle('upcj-pulso', activo)
      elemento.classList.toggle('upcj-segundo', id === segundaId)
    })
    if (tallerElRef.current) {
      tallerElRef.current.classList.toggle('upcj-activo', fincaSeleccionadaId === TALLER.id)
      tallerElRef.current.classList.toggle('upcj-segundo', segundaId === TALLER.id)
    }
    programarColisiones()
  }, [fincaSeleccionadaId, fincasFiltradas, mapaListo, medicion.destinoId, programarColisiones])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ubicacion) {
      return undefined
    }
    const elemento = crearElementoMarcador({
      color: COLOR_OPERADOR,
      titulo: 'Tu ubicación',
      etiqueta: 'Tu ubicación',
      pulso: true,
      clase: 'upcj-operador',
    })
    const marcador = crearMarcador(elemento, [ubicacion.lng, ubicacion.lat]).addTo(map)
    return () => marcador.remove()
  }, [ubicacion, mapaListo])

  useEffect(() => {
    if (!ubicacion || !fincaSeleccionada) {
      return undefined
    }
    const fincaDestino = fincaSeleccionada
    const clave = `${fincaDestino.id}:${ubicacion.lng},${ubicacion.lat}`
    const controlador = new AbortController()
    obtenerRutaSugerida(
      ubicacion.lng,
      ubicacion.lat,
      fincaDestino.lng,
      fincaDestino.lat,
      controlador.signal
    )
      .then((resultado) => {
        if (!controlador.signal.aborted) {
          setRutaGps({ clave, ...resultado })
        }
      })
      .catch(() => undefined)
    return () => controlador.abort()
  }, [ubicacion, fincaSeleccionada])

  useEffect(() => {
    const origen = FINCAS_POR_ID.get(medicion.origenId)
    const destino = FINCAS_POR_ID.get(medicion.destinoId)
    if (!origen || !destino) {
      return undefined
    }
    const clave = `${origen.id}:${destino.id}`
    const controlador = new AbortController()
    const ajustarVista = (extra) => {
      const map = mapRef.current
      const contenedor = contenedorRef.current
      if (!map || !contenedor || contenedor.clientWidth <= 0 || contenedor.clientHeight <= 0) {
        return
      }
      detenerOrbita()
      map.fitBounds(
        calcularLimites([[origen.lng, origen.lat], [destino.lng, destino.lat], ...extra]),
        {
          padding: obtenerPaddingVista(contenedor, esTactilOCompactoRef.current),
          duration: 1100,
          pitch: 0,
          bearing: 0,
          maxZoom: 15,
        }
      )
    }
    ajustarVista([])
    obtenerRutaSugerida(origen.lng, origen.lat, destino.lng, destino.lat, controlador.signal)
      .then((resultado) => {
        if (controlador.signal.aborted) {
          return
        }
        setResultadoMedicion({ clave, ...resultado })
        ajustarVista(resultado.geometry.coordinates)
      })
      .catch(() => undefined)
    return () => controlador.abort()
  }, [medicion.origenId, medicion.destinoId, detenerOrbita])

  useEffect(() => {
    const finca = FINCAS_POR_ID.get(rutaIngenioId)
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
        setRutaIngenio({ clave: finca.id, ...resultado })
        const map = mapRef.current
        const contenedor = contenedorRef.current
        if (
          map &&
          contenedor &&
          contenedor.clientWidth > 0 &&
          contenedor.clientHeight > 0
        ) {
          detenerOrbita()
          map.fitBounds(
            calcularLimites([
              [finca.lng, finca.lat],
              [INGENIO_SAN_NICOLAS.lng, INGENIO_SAN_NICOLAS.lat],
              ...resultado.geometry.coordinates,
            ]),
            {
              padding: obtenerPaddingVista(contenedor, esTactilOCompactoRef.current),
              duration: 1100,
              pitch: 0,
              bearing: 0,
              maxZoom: 15,
            }
          )
        }
      })
      .catch(() => undefined)
    return () => controlador.abort()
  }, [rutaIngenioId, detenerOrbita])

  useEffect(() => {
    const map = mapRef.current
    anillosVisiblesRef.current = anillosVisibles
    if (!map) {
      return
    }
    const visibilidad = anillosVisibles ? 'visible' : 'none'
    if (cargadoRef.current && map.isStyleLoaded()) {
      try {
        ;['anillos-relleno', 'anillos-linea'].forEach((id) => {
          if (map.getLayer(id)) {
            map.setLayoutProperty(id, 'visibility', visibilidad)
          }
        })
      } catch {
        return
      }
    }
    etiquetasAnillosRef.current.forEach((marcador) => {
      marcador.getElement().style.display = anillosVisibles ? 'block' : 'none'
    })
  }, [anillosVisibles, mapaListo])

  useEffect(() => {
    datosRef.current = {
      ruta: lineaReferencia,
      rutaGps: lineaGps,
      medicion: lineaMedicion,
      rutaIngenio: lineaIngenio,
    }
    const map = mapRef.current
    if (!mapaListo || !cargadoRef.current || !map || !map.isStyleLoaded()) {
      return
    }
    try {
      registrarCapasGeo(map, datosRef.current, anillosVisiblesRef.current)
      ;[
        ['ruta', lineaReferencia],
        ['ruta-gps', lineaGps],
        ['medicion', lineaMedicion],
        ['ruta-ingenio', lineaIngenio],
      ].forEach(([id, datos]) => {
        const fuente = map.getSource(id)
        if (fuente) {
          fuente.setData(datos)
        }
      })
    } catch {
      return
    }
  }, [lineaReferencia, lineaGps, lineaMedicion, lineaIngenio, mapaListo])

  useEffect(() => {
    if (!mapaListo || !mostrarReferencia) {
      return undefined
    }
    let frame = 0
    let pasoActual = -1
    const animar = (ahora) => {
      const map = mapRef.current
      if (map && cargadoRef.current && map.isStyleLoaded() && map.getLayer('ruta')) {
        const paso = Math.floor((ahora / 60) % SECUENCIA_TRAZO.length)
        if (paso !== pasoActual) {
          pasoActual = paso
          try {
            map.setPaintProperty('ruta', 'line-dasharray', SECUENCIA_TRAZO[paso])
          } catch {
            return
          }
        }
      }
      frame = window.requestAnimationFrame(animar)
    }
    frame = window.requestAnimationFrame(animar)
    return () => window.cancelAnimationFrame(frame)
  }, [mapaListo, mostrarReferencia])

  useEffect(() => {
    const url = new URL(window.location.href)
    const finca = FINCAS.find((f) => f.id === fincaSeleccionadaId)
    if (finca) {
      url.searchParams.set('finca', finca.slug)
    } else {
      url.searchParams.delete('finca')
    }
    window.history.replaceState(null, '', url)
  }, [fincaSeleccionadaId])

  const iniciarBucleOrbita = useCallback(() => {
    const estado = orbitaRef.current
    if (!estado.activa || !mapRef.current) {
      return
    }
    window.cancelAnimationFrame(estado.frame)
    let previo = performance.now()
    const paso = (ahora) => {
      const map = mapRef.current
      if (!estado.activa || !map) {
        return
      }
      const delta = ahora - previo
      previo = ahora
      map.setBearing((map.getBearing() + delta * 0.008) % 360)
      estado.frame = window.requestAnimationFrame(paso)
    }
    estado.frame = window.requestAnimationFrame(paso)
  }, [])

  const alternarOrbita = () => {
    const map = mapRef.current
    const contenedor = contenedorRef.current
    if (!map || !contenedor || contenedor.clientWidth <= 0 || contenedor.clientHeight <= 0) {
      return
    }
    if (orbitaRef.current.activa) {
      detenerOrbita()
      return
    }
    const objetivo = fincaSeleccionada || TALLER
    orbitaRef.current.activa = true
    setOrbitando(true)
    map.stop()
    map.easeTo({
      center: [objetivo.lng, objetivo.lat],
      zoom: Math.max(map.getZoom(), 14),
      pitch: map.getPitch() < 20 ? VUELO_FINCA.pitch : map.getPitch(),
      duration: 900,
    })
    orbitaRef.current.espera = window.setTimeout(iniciarBucleOrbita, 950)
  }

  const alternar3d = () => {
    const map = mapRef.current
    const contenedor = contenedorRef.current
    if (!map || !contenedor || contenedor.clientWidth <= 0 || contenedor.clientHeight <= 0) {
      return
    }
    map.easeTo({ pitch: map.getPitch() > 1 ? 0 : VUELO_FINCA.pitch, duration: 900 })
  }

  const centrarEnTaller = () => {
    const map = mapRef.current
    const contenedor = contenedorRef.current
    if (!map || !contenedor || contenedor.clientWidth <= 0 || contenedor.clientHeight <= 0) {
      return
    }
    detenerOrbita()
    map.flyTo({
      center: [TALLER.lng, TALLER.lat],
      zoom: esTactilOCompactoRef.current ? 9.2 : 10,
      pitch: 0,
      bearing: 0,
      speed: VUELO_FINCA.speed,
      curve: VUELO_FINCA.curve,
      essential: true,
    })
  }

  const cerrarFicha = () => {
    setFincaSeleccionadaId(null)
    setRutaIngenioId(null)
    setErrorReporte('')
    setMedicion(MEDICION_INICIAL)
    detenerOrbita()
  }

  const manejarSeleccionFinca = useCallback(
    (finca) => {
      if (!medicion.activa) {
        seleccionarFinca(finca)
        return
      }
      if (!medicion.origenId) {
        setMedicion({ activa: true, origenId: finca.id, destinoId: null })
        seleccionarFinca(finca)
        return
      }
      if (finca.id !== medicion.origenId) {
        setMedicion((previo) => ({ ...previo, destinoId: finca.id }))
      }
    },
    [medicion.activa, medicion.origenId, seleccionarFinca]
  )

  useEffect(() => {
    manejarSeleccionRef.current = manejarSeleccionFinca
  }, [manejarSeleccionFinca])

  const iniciarMedicion = (origenId) => {
    detenerOrbita()
    setRutaIngenioId(null)
    setMedicion({ activa: true, origenId, destinoId: null })
  }

  const cerrarMedicion = () => setMedicion(MEDICION_INICIAL)

  const alternarMedicion = () => {
    if (medicion.activa) {
      cerrarMedicion()
      return
    }
    iniciarMedicion(fincaSeleccionada ? fincaSeleccionada.id : null)
  }

  const solicitarUbicacion = () => {
    if (!navigator.geolocation) {
      setErrorUbicacion('Este dispositivo no permite geolocalización.')
      return
    }
    const solicitud = solicitudUbicacionRef.current
    solicitud.id += 1
    const idActual = solicitud.id
    setUbicando(true)
    setErrorUbicacion('')
    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        if (solicitud.id !== idActual) {
          return
        }
        const nueva = { lng: posicion.coords.longitude, lat: posicion.coords.latitude }
        setUbicando(false)
        setUbicacion(nueva)
        const map = mapRef.current
        const contenedor = contenedorRef.current
        if (
          map &&
          contenedor &&
          contenedor.clientWidth > 0 &&
          contenedor.clientHeight > 0 &&
          !prioridadRef.current.seleccionId
        ) {
          detenerOrbita()
          map.easeTo({ center: [nueva.lng, nueva.lat], zoom: Math.max(map.getZoom(), 12) })
        }
      },
      (error) => {
        if (solicitud.id !== idActual) {
          return
        }
        setUbicando(false)
        setErrorUbicacion(
          error.code === error.PERMISSION_DENIED
            ? 'Permiso de ubicación denegado. Actívalo para ver tu ruta.'
            : 'No se pudo obtener tu ubicación. Intenta de nuevo.'
        )
      },
      OPCIONES_GPS
    )
  }

  const quitarUbicacion = () => {
    solicitudUbicacionRef.current.id += 1
    setUbicando(false)
    setUbicacion(null)
    setRutaGps(null)
    setErrorUbicacion('')
  }

  const alternarUbicacion = () => {
    const map = mapRef.current
    const contenedor = contenedorRef.current
    if (
      ubicacion &&
      map &&
      contenedor &&
      contenedor.clientWidth > 0 &&
      contenedor.clientHeight > 0
    ) {
      detenerOrbita()
      map.flyTo({
        center: [ubicacion.lng, ubicacion.lat],
        zoom: Math.max(map.getZoom(), 13),
        essential: true,
      })
      return
    }
    if (!ubicando) {
      solicitarUbicacion()
    }
  }

  const copiarEnlace = async () => {
    if (!fincaSeleccionada) {
      return
    }
    const enlace = construirEnlaceDirecto(fincaSeleccionada)
    try {
      await navigator.clipboard.writeText(enlace)
    } catch {
      const area = document.createElement('textarea')
      area.value = enlace
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      document.execCommand('copy')
      document.body.removeChild(area)
    }
    setEnlaceCopiado(true)
    window.clearTimeout(copiaTimerRef.current)
    copiaTimerRef.current = window.setTimeout(() => setEnlaceCopiado(false), 2200)
  }

  const reportarPinExacto = () => {
    if (!fincaSeleccionada) {
      return
    }
    if (!navigator.geolocation) {
      setErrorReporte('Este dispositivo no permite geolocalización.')
      return
    }
    setReportando(true)
    setErrorReporte('')
    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        const lat = posicion.coords.latitude.toFixed(6)
        const lng = posicion.coords.longitude.toFixed(6)
        const texto = [
          '*Reporte de pin exacto - UPCJ*',
          `Finca: ${fincaSeleccionada.nombre}`,
          `Coordenadas exactas: ${lat}, ${lng}`,
          `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
        ].join('\n')
        const url = `https://wa.me/?text=${encodeURIComponent(texto)}`
        const ventana = window.open(url, '_blank')
        if (ventana) {
          ventana.opener = null
        } else {
          window.location.href = url
        }
        setReportando(false)
      },
      (error) => {
        setReportando(false)
        setErrorReporte(
          error.code === error.PERMISSION_DENIED
            ? 'Permiso de ubicación denegado. Actívalo para reportar el pin.'
            : 'No se pudo obtener tu ubicación. Intenta de nuevo en el punto exacto.'
        )
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    )
  }

  const limpiarFiltros = () => {
    setBusqueda('')
    setZona('Todas')
    setSoloAproximadas(false)
  }

  const hayFiltrosActivos = busqueda.trim() !== '' || zona !== 'Todas' || soloAproximadas

  const tiempoEstimado = fincaSeleccionada
    ? formatearTiempo(estimarTiempoMinutos(fincaSeleccionada.distanciaTallerKm))
    : ''

  const mostrarAvisos = (medicion.activa && !midiendoEntreFincas) || Boolean(errorUbicacion)

  const renderizarBuscadorYFiltros = (idPrefijo) => (
    <div className="space-y-2.5">
      <div className="relative">
        <label htmlFor={`${idPrefijo}-buscador`} className="sr-only">
          Buscar finca por nombre
        </label>
        <Search
          className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-asr-gris-claro"
          aria-hidden="true"
        />
        <input
          id={`${idPrefijo}-buscador`}
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar finca por nombre..."
          className="w-full rounded-xl border border-[#E2E8F0] bg-white py-2 pr-3 pl-9 text-sm text-slate-800 placeholder:text-asr-gris-claro focus:border-asr-verde focus:ring-2 focus:ring-asr-verde/20 focus:outline-none"
        />
      </div>

      <div className="flex items-center gap-2">
        <label htmlFor={`${idPrefijo}-zona`} className="sr-only">
          Zona
        </label>
        <select
          id={`${idPrefijo}-zona`}
          value={zona}
          onChange={(e) => setZona(e.target.value)}
          className="min-w-0 flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-800 focus:border-asr-verde focus:ring-2 focus:ring-asr-verde/20 focus:outline-none"
        >
          {ZONAS_FILTRO.map((opcion) => (
            <option key={opcion} value={opcion}>
              {opcion === 'Todas' ? 'Zona: Todas' : opcion}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-pressed={soloAproximadas}
          onClick={() => setSoloAproximadas((previo) => !previo)}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
            soloAproximadas
              ? 'border-[#e5c700] bg-asr-amarillo text-slate-900'
              : 'border-asr-verde/30 bg-white text-asr-gris hover:border-asr-verde/60 hover:text-asr-marino'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              soloAproximadas ? 'bg-slate-900' : 'bg-asr-amarillo'
            }`}
          />
          Aproximadas
        </button>
      </div>
    </div>
  )

  return (
    <section
      className={
        esTactilOCompacto
          ? 'flex w-full flex-col gap-3'
          : 'relative h-[calc(100vh-92px)] min-h-[580px] w-full'
      }
    >
      {esTactilOCompacto && (
        <div key="filtros-compactos" className="asr-card rounded-2xl p-3 sm:p-3.5">
          {renderizarBuscadorYFiltros('movil')}
        </div>
      )}

      <div
        key="mapa-operativo-lienzo"
        className={
          esTactilOCompacto
            ? 'relative h-[340px] w-full overflow-hidden rounded-2xl border border-[#E2E8F0] bg-slate-200 shadow-[0_10px_28px_-14px_rgba(0,58,112,0.28)] sm:h-[400px]'
            : 'absolute inset-0 h-full w-full overflow-hidden rounded-2xl border border-[#E2E8F0] bg-slate-200 shadow-[0_14px_38px_-16px_rgba(0,58,112,0.3)]'
        }
      >
        <div ref={contenedorRef} className="absolute inset-0 h-full w-full" />

        {esTactilOCompacto ? (
          <div className="absolute top-2.5 right-2.5 z-10 flex max-w-[224px] flex-wrap justify-end gap-1">
            <BotonControl
              compacto
              activo={modo3d}
              onClick={alternar3d}
              icono={Box}
              titulo="Alternar vista 3D / 2D"
            >
              {modo3d ? '3D' : '2D'}
            </BotonControl>
            <BotonControl
              compacto
              activo={orbitando}
              onClick={alternarOrbita}
              icono={Orbit}
              titulo="Rotación suave alrededor de la finca"
            >
              360°
            </BotonControl>
            <BotonControl
              compacto
              activo={anillosVisibles}
              onClick={() => setAnillosVisibles((previo) => !previo)}
              icono={Route}
              titulo="Anillos de 10 a 50 km desde el Taller"
            >
              KM
            </BotonControl>
            <BotonControl
              compacto
              activo={Boolean(ubicacion)}
              onClick={alternarUbicacion}
              icono={ubicando ? Loader2 : LocateFixed}
              girando={ubicando}
              titulo="Mostrar mi ubicación en el mapa"
            >
              GPS
            </BotonControl>
            {ubicacion && (
              <>
                <BotonIcono
                  compacto
                  onClick={solicitarUbicacion}
                  icono={RefreshCw}
                  titulo="Actualizar mi ubicación"
                />
                <BotonIcono
                  compacto
                  onClick={quitarUbicacion}
                  icono={X}
                  titulo="Quitar mi ubicación"
                />
              </>
            )}
            <BotonControl
              compacto
              activo={medicion.activa}
              onClick={alternarMedicion}
              icono={Ruler}
              titulo="Medir distancia y ruta entre dos fincas"
            >
              Medir
            </BotonControl>
            <BotonControl
              compacto
              activo={false}
              onClick={centrarEnTaller}
              icono={Crosshair}
              titulo="Volver a la vista general del Taller"
            >
              Taller
            </BotonControl>
          </div>
        ) : (
          <div className="absolute top-4 right-4 z-10 flex flex-col items-end gap-2">
            <BotonControl
              activo={modo3d}
              onClick={alternar3d}
              icono={Box}
              titulo="Alternar vista 3D / 2D"
            >
              {modo3d ? '3D' : '2D'}
            </BotonControl>
            <BotonControl
              activo={orbitando}
              onClick={alternarOrbita}
              icono={Orbit}
              titulo="Rotación suave alrededor de la finca"
            >
              Órbita 360°
            </BotonControl>
            <BotonControl
              activo={anillosVisibles}
              onClick={() => setAnillosVisibles((previo) => !previo)}
              icono={Route}
              titulo="Anillos de 10 a 50 km desde el Taller"
            >
              Anillos KM
            </BotonControl>
            <div className="flex shrink-0 items-center gap-1.5">
              <BotonControl
                activo={Boolean(ubicacion)}
                onClick={alternarUbicacion}
                icono={ubicando ? Loader2 : LocateFixed}
                girando={ubicando}
                titulo="Mostrar mi ubicación en el mapa"
              >
                {ubicando ? 'Ubicando...' : 'Mi ubicación'}
              </BotonControl>
              {ubicacion && (
                <>
                  <BotonIcono
                    onClick={solicitarUbicacion}
                    icono={RefreshCw}
                    titulo="Actualizar mi ubicación"
                  />
                  <BotonIcono
                    onClick={quitarUbicacion}
                    icono={X}
                    titulo="Quitar mi ubicación"
                  />
                </>
              )}
            </div>
            <BotonControl
              activo={medicion.activa}
              onClick={alternarMedicion}
              icono={Ruler}
              titulo="Medir distancia y ruta entre dos fincas"
            >
              Entre fincas
            </BotonControl>
            <BotonControl
              activo={false}
              onClick={centrarEnTaller}
              icono={Crosshair}
              titulo="Volver a la vista general del Taller"
            >
              Centrar Taller
            </BotonControl>
          </div>
        )}
      </div>

      {mostrarAvisos && (
        <div
          key="avisos-operativos"
          className={
            esTactilOCompacto
              ? 'flex flex-col gap-2'
              : 'absolute top-4 left-[22.5rem] z-20 flex w-[26rem] flex-col gap-2'
          }
        >
          {medicion.activa && !midiendoEntreFincas && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-xl border border-[#e5c700] bg-asr-amarillo px-3 py-2 text-xs font-semibold text-slate-900 shadow-sm"
            >
              <span className="flex items-center gap-1.5">
                <Ruler className="h-4 w-4 shrink-0" aria-hidden="true" />
                {fincaOrigenMedicion
                  ? 'Selecciona la finca destino en el mapa o listado'
                  : 'Selecciona la finca origen en el mapa o listado'}
              </span>
              <button
                type="button"
                onClick={cerrarMedicion}
                aria-label="Cancelar medición"
                className="shrink-0 rounded-lg p-1 hover:bg-black/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          {errorUbicacion && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-xl border border-asr-naranja/50 bg-white px-3 py-2 text-xs font-semibold text-[#a8501f] shadow-sm"
            >
              <span>{errorUbicacion}</span>
              <button
                type="button"
                onClick={() => setErrorUbicacion('')}
                aria-label="Cerrar aviso"
                className="shrink-0 rounded-lg p-1 hover:bg-asr-naranja/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {midiendoEntreFincas ? (
        <div
          key="tarjeta-detalle"
          className={
            esTactilOCompacto
              ? 'asr-card rounded-2xl p-3.5 sm:p-4'
              : 'glass-strong absolute bottom-4 left-[22.5rem] z-10 max-h-[calc(100%-2rem)] w-[24rem] overflow-y-auto rounded-2xl p-3.5'
          }
        >
          <span className="text-[11px] font-semibold tracking-wider text-asr-verde uppercase">
            Medición entre fincas
          </span>
          <div className="mt-1 flex items-center gap-2 text-sm font-bold text-asr-marino">
            <span className="min-w-0 truncate">{fincaOrigenMedicion.nombre}</span>
            <ArrowRight className="h-4 w-4 shrink-0 text-asr-verde" aria-hidden="true" />
            <span className="min-w-0 truncate">{fincaDestinoMedicion.nombre}</span>
          </div>

          {calculandoMedicion ? (
            <p className="mt-3 flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-slate-50/90 p-2.5 text-xs font-medium text-asr-gris">
              <Loader2 className="h-4 w-4 animate-spin text-asr-verde" aria-hidden="true" />
              Calculando ruta sugerida...
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/90 p-2.5">
                <p className="flex items-center gap-1 font-medium text-asr-gris">
                  <Route className="h-3 w-3 text-asr-verde" aria-hidden="true" />
                  Distancia sugerida
                </p>
                <p className="mt-0.5 font-semibold text-asr-marino">
                  {medicionActual.distanciaKm} km
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/90 p-2.5">
                <p className="flex items-center gap-1 font-medium text-asr-gris">
                  <Clock className="h-3 w-3 text-asr-verde" aria-hidden="true" />
                  Tiempo aprox.
                </p>
                <p className="mt-0.5 font-semibold text-asr-marino">
                  {formatearTiempo(medicionActual.duracionMin)}
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/90 p-2.5">
                <p className="font-medium text-asr-gris">Tipo</p>
                <p
                  className={`mt-0.5 inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    medicionActual.esCarretera
                      ? 'border-asr-verde/30 bg-asr-verde/10 text-asr-verde'
                      : 'border-[#e5c700] bg-asr-amarillo text-slate-900'
                  }`}
                >
                  {medicionActual.esCarretera ? 'Por carretera' : 'Línea directa'}
                </p>
              </div>
            </div>
          )}

          <div className="mt-3 flex flex-col gap-2">
            <a
              href={`https://www.google.com/maps/dir/?api=1&origin=${fincaOrigenMedicion.lat},${fincaOrigenMedicion.lng}&destination=${fincaDestinoMedicion.lat},${fincaDestinoMedicion.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-asr-verde px-3.5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#00733d]"
            >
              <Navigation className="h-4 w-4" aria-hidden="true" />
              Ver ruta en Google Maps
            </a>
            <button
              type="button"
              onClick={cerrarMedicion}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-semibold text-asr-gris transition-colors hover:bg-slate-50 hover:text-asr-marino"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Cerrar medición
            </button>
          </div>
        </div>
      ) : fincaSeleccionada ? (
        <div
          key="tarjeta-detalle"
          className={
            esTactilOCompacto
              ? 'asr-card rounded-2xl p-3.5 sm:p-4'
              : 'glass-strong absolute bottom-4 left-[22.5rem] z-10 max-h-[calc(100%-2rem)] w-[24rem] overflow-y-auto rounded-2xl p-3.5'
          }
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[11px] font-semibold tracking-wider text-asr-verde uppercase">
                Ficha de ubicación
              </span>
              <h2 className="truncate text-lg font-bold text-asr-marino">
                {fincaSeleccionada.nombre}
              </h2>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${claseEstatus(fincaSeleccionada)}`}
              >
                {etiquetaEstatus(fincaSeleccionada)}
              </span>
              <button
                type="button"
                onClick={cerrarFicha}
                aria-label="Cerrar ficha"
                className="rounded-lg p-1 text-asr-gris-claro transition-colors hover:bg-slate-100 hover:text-asr-gris"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/90 p-2.5">
              <dt className="flex items-center gap-1 font-medium text-asr-gris">
                <MapPin className="h-3 w-3 text-asr-verde" aria-hidden="true" />
                Zona
              </dt>
              <dd className="mt-0.5 font-semibold text-asr-marino">
                {fincaSeleccionada.zona}
              </dd>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/90 p-2.5">
              <dt className="flex items-center gap-1 font-medium text-asr-gris">
                <Route className="h-3 w-3 text-asr-verde" aria-hidden="true" />
                Distancia
              </dt>
              <dd className="mt-0.5 font-semibold text-asr-marino">
                {fincaSeleccionada.distanciaTallerKm} km
              </dd>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/90 p-2.5">
              <dt className="flex items-center gap-1 font-medium text-asr-gris">
                <Clock className="h-3 w-3 text-asr-verde" aria-hidden="true" />
                Tiempo aprox.
              </dt>
              <dd className="mt-0.5 font-semibold text-asr-marino">{tiempoEstimado}</dd>
            </div>
          </dl>

          {ubicacion && (
            <div className="mt-2 rounded-xl border border-asr-verde/40 bg-asr-verde/10 p-2.5 text-xs">
              {calculandoRutaGps ? (
                <p className="flex items-center gap-1.5 font-semibold text-asr-verde">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Calculando ruta desde tu ubicación...
                </p>
              ) : (
                <p className="flex flex-wrap items-center gap-x-1.5 font-bold text-asr-verde">
                  <LocateFixed className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Desde tu ubicación: {rutaGpsActual.distanciaKm} km · ~
                  {formatearTiempo(rutaGpsActual.duracionMin)} (ruta sugerida)
                  {!rutaGpsActual.esCarretera && (
                    <span className="rounded-full border border-[#e5c700] bg-asr-amarillo px-2 py-0.5 text-[10px] font-semibold text-slate-900">
                      Línea directa
                    </span>
                  )}
                </p>
              )}
              <p className="mt-1 text-[11px] text-asr-gris">
                Referencia visual · Usa Google Maps para navegación precisa
              </p>
            </div>
          )}

          {(calculandoRutaIngenio || rutaIngenioActual) && (
            <div className="mt-2 rounded-xl border border-[#e5c700] bg-asr-amarillo/25 p-2.5 text-xs">
              {calculandoRutaIngenio ? (
                <p className="flex items-center gap-1.5 font-semibold text-asr-marino">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Calculando ruta al Ingenio San Nicolás...
                </p>
              ) : (
                <>
                  <p className="flex flex-wrap items-center gap-x-1.5 font-bold text-asr-marino">
                    <Route className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Al Ingenio San Nicolás: {rutaIngenioActual.distanciaKm} km · ~
                    {formatearTiempo(rutaIngenioActual.duracionMin)}
                    {!rutaIngenioActual.esCarretera && (
                      <span className="rounded-full border border-[#e5c700] bg-asr-amarillo px-2 py-0.5 text-[10px] font-semibold text-slate-900">
                        Línea directa
                      </span>
                    )}
                  </p>
                  <a
                    href={construirUrlRutaGoogle(fincaSeleccionada, INGENIO_SAN_NICOLAS)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 font-semibold text-asr-marino underline"
                  >
                    <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                    Abrir ruta completa en Google Maps
                  </a>
                </>
              )}
            </div>
          )}

          <div className="mt-3 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                setMedicion(MEDICION_INICIAL)
                setRutaIngenioId(fincaSeleccionada.id)
                const map = mapRef.current
                const contenedor = contenedorRef.current
                if (
                  rutaIngenioActual &&
                  map &&
                  contenedor &&
                  contenedor.clientWidth > 0 &&
                  contenedor.clientHeight > 0
                ) {
                  detenerOrbita()
                  map.fitBounds(
                    calcularLimites([
                      [fincaSeleccionada.lng, fincaSeleccionada.lat],
                      [INGENIO_SAN_NICOLAS.lng, INGENIO_SAN_NICOLAS.lat],
                      ...rutaIngenioActual.geometry.coordinates,
                    ]),
                    {
                      padding: obtenerPaddingVista(contenedor, esTactilOCompactoRef.current),
                      duration: 1100,
                      pitch: 0,
                      bearing: 0,
                      maxZoom: 15,
                    }
                  )
                }
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#e5c700] bg-asr-marino px-3.5 py-2.5 text-sm font-semibold text-asr-amarillo shadow-xs transition-colors hover:bg-[#002a52]"
            >
              <Route className="h-4 w-4" aria-hidden="true" />
              Ver ruta al Ingenio San Nicolás
            </button>
            <a
              href={fincaSeleccionada.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-asr-verde px-3.5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#00733d]"
            >
              <Navigation className="h-4 w-4" aria-hidden="true" />
              Cómo llegar en Google Maps
            </a>
            <button
              type="button"
              onClick={() =>
                medicion.activa ? cerrarMedicion() : iniciarMedicion(fincaSeleccionada.id)
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#e5c700] bg-asr-amarillo/30 px-3.5 py-2 text-sm font-semibold text-slate-900 transition-colors hover:bg-asr-amarillo/60"
            >
              <Ruler className="h-4 w-4" aria-hidden="true" />
              {medicion.activa ? 'Cancelar medición' : 'Medir a otra finca'}
            </button>
            <button
              type="button"
              onClick={copiarEnlace}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-asr-verde/35 bg-white px-3.5 py-2 text-sm font-semibold text-asr-verde transition-colors hover:bg-asr-verde/5"
            >
              {enlaceCopiado ? (
                <Check className="h-4 w-4 text-asr-verde" aria-hidden="true" />
              ) : (
                <Link2 className="h-4 w-4" aria-hidden="true" />
              )}
              {enlaceCopiado ? 'Enlace copiado' : 'Copiar enlace directo'}
            </button>
            {!fincaSeleccionada.verificada && (
              <button
                type="button"
                onClick={reportarPinExacto}
                disabled={reportando}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-asr-naranja/50 bg-asr-naranja/10 px-3.5 py-2 text-sm font-semibold text-[#a8501f] transition-colors hover:bg-asr-naranja/20 disabled:opacity-60"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                {reportando ? 'Obteniendo ubicación...' : 'Reportar pin exacto (Supervisor)'}
              </button>
            )}
            {errorReporte && (
              <p className="rounded-lg bg-asr-naranja/10 px-3 py-2 text-xs font-medium text-[#a8501f]">
                {errorReporte}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div
          key="tarjeta-detalle"
          className={
            esTactilOCompacto
              ? 'asr-card rounded-xl px-3.5 py-2.5 text-xs text-asr-gris sm:text-sm'
              : 'glass absolute bottom-4 left-[22.5rem] z-10 rounded-2xl px-4 py-2.5 text-xs text-asr-gris'
          }
        >
          {esTactilOCompacto
            ? 'Selecciona una finca en el mapa o en el listado inferior para ver su ficha y rutas.'
            : 'Selecciona una finca en el mapa o en la lista para volar hasta ella.'}
        </div>
      )}

      <aside
        key="panel-listado"
        className={
          esTactilOCompacto
            ? 'asr-card flex flex-col overflow-hidden rounded-2xl'
            : 'glass-strong absolute top-4 bottom-4 left-4 z-10 flex w-80 flex-col overflow-hidden rounded-2xl'
        }
      >
        {!esTactilOCompacto && (
          <div className="border-b border-[#E2E8F0] p-3.5">
            {renderizarBuscadorYFiltros('escritorio')}
          </div>
        )}

        <div className="flex items-center justify-between border-b border-[#E2E8F0]/70 px-4 py-2.5">
          <h3 className="text-xs font-bold tracking-wider text-asr-marino uppercase">
            Ubicaciones ({fincasFiltradas.length} de {FINCAS.length})
          </h3>
          {hayFiltrosActivos && (
            <button
              type="button"
              onClick={limpiarFiltros}
              className="text-xs font-semibold text-asr-verde hover:underline"
            >
              Limpiar
            </button>
          )}
        </div>

        {fincasFiltradas.length === 0 ? (
          <div className="p-6 text-center text-sm text-asr-gris-claro">
            No se encontraron fincas con los filtros actuales.
          </div>
        ) : (
          <ul
            className={`divide-y divide-slate-200/60 overflow-y-auto ${
              esTactilOCompacto ? 'max-h-80' : 'min-h-0 flex-1'
            }`}
          >
            {fincasFiltradas.map((finca) => {
              const activa = fincaSeleccionada?.id === finca.id
              const estilo = obtenerEstiloMarcador(finca)
              return (
                <li
                  key={finca.id}
                  ref={(el) => {
                    tarjetasRef.current[finca.id] = el
                  }}
                >
                  <button
                    type="button"
                    onClick={() => manejarSeleccionFinca(finca)}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                      activa
                        ? 'bg-asr-verde/10'
                        : medicion.destinoId === finca.id
                          ? 'bg-asr-amarillo/25'
                          : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white ${estilo.dotClass}`}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800">
                          {finca.nombre}
                        </p>
                        <p className="truncate text-xs text-asr-gris-claro">
                          {finca.zona} · {finca.distanciaTallerKm} km
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${claseEstatus(finca)}`}
                    >
                      {etiquetaEstatus(finca)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-t border-[#E2E8F0] bg-slate-50/70 px-4 py-2.5 text-[11px] font-medium text-asr-gris">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-asr-marino" />
            Taller
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-asr-verde" />
            Exacta
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-asr-amarillo" />
            Aproximada
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3 bg-asr-naranja" />
            Traslado
          </span>
        </div>
      </aside>
    </section>
  )
}
