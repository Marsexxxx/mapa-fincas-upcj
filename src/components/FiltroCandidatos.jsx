import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  Copy,
  Loader2,
  LocateFixed,
  MapPin,
  MessageCircle,
  Search,
  X,
} from 'lucide-react'
import { FINCAS, WHATSAPP_RECLUTAMIENTO_NUMERO } from '../data/fincas'
import {
  calcularDistanciaKm,
  estimarTiempoMinutos,
  evaluarViabilidad,
  formatearTiempo,
  generarLineaGeodesica,
} from '../utils/geo'
import {
  asegurarFuente,
  COLORES_ASR,
  crearElementoMarcador,
  crearMapa,
  crearMarcador,
  obtenerEstiloMarcador,
} from '../utils/mapa'

const URL_PHOTON = 'https://photon.komoot.io/api/'
const BBOX_MEXICO = '-118.5,14.5,-86.5,32.8'
const LOCALE_GESTOS_ES = {
  'CooperativeGesturesHandler.MobileHelpText': 'Usa dos dedos para mover el mapa',
  'CooperativeGesturesHandler.WindowsHelpText': 'Usa Ctrl + rueda para acercar el mapa',
  'CooperativeGesturesHandler.MacHelpText': 'Usa ⌘ + rueda para acercar el mapa',
}
const RUTAS_VACIAS = { type: 'FeatureCollection', features: [] }
const ALTO_ETIQUETA_PX = 20
const SEPARACION_ETIQUETA_PX = 4
const ANCHO_PUNTO_PX = 16
const ANCHO_PUNTO_CANDIDATO_PX = 26
const ETIQUETA_CANDIDATO = 'Residencia marcada'
const FINCAS_POR_ID = new Map(FINCAS.map((finca) => [finca.id, finca]))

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
    izquierda: punto.x + 8 - SEPARACION_ETIQUETA_PX,
    derecha: punto.x + 8 + ancho + SEPARACION_ETIQUETA_PX,
    arriba: punto.y - ALTO_ETIQUETA_PX / 2 - SEPARACION_ETIQUETA_PX,
    abajo: punto.y + ALTO_ETIQUETA_PX / 2 + SEPARACION_ETIQUETA_PX,
  }
}

const estimarRectanguloCandidatoEtiqueta = (punto) => {
  const ancho = ETIQUETA_CANDIDATO.length * 6.6 + 20
  return {
    izquierda: punto.x - ancho / 2 - SEPARACION_ETIQUETA_PX,
    derecha: punto.x + ancho / 2 + SEPARACION_ETIQUETA_PX,
    arriba: punto.y - 44 - SEPARACION_ETIQUETA_PX,
    abajo: punto.y - 16 + SEPARACION_ETIQUETA_PX,
  }
}

const rectangulosSeCruzan = (a, b) =>
  a.izquierda < b.derecha &&
  a.derecha > b.izquierda &&
  a.arriba < b.abajo &&
  a.abajo > b.arriba

const calcularLimitesFincas = () => {
  let minLng = Infinity
  let minLat = Infinity
  let maxLng = -Infinity
  let maxLat = -Infinity
  FINCAS.forEach(({ lng, lat }) => {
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

const LIMITES_FINCAS = calcularLimitesFincas()

const CLASE_CAMPO =
  'w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-asr-gris-claro focus:border-asr-verde focus:ring-2 focus:ring-asr-verde/20 focus:outline-none'

const ORIGENES = { gps: 'GPS', mapa: 'Mapa', busqueda: 'Búsqueda' }

function registrarRutas(map, rutas) {
  if (!map || !map.getStyle()) {
    return
  }

  try {
    asegurarFuente(map, 'rutas-candidato', rutas)

    if (!map.getLayer('rutas-candidato-borde')) {
      map.addLayer({
        id: 'rutas-candidato-borde',
        type: 'line',
        source: 'rutas-candidato',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#ffffff', 'line-width': 5, 'line-opacity': 0.6 },
      })
    }

    if (!map.getLayer('rutas-candidato')) {
      map.addLayer({
        id: 'rutas-candidato',
        type: 'line',
        source: 'rutas-candidato',
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 2.6,
          'line-dasharray': [2, 1.6],
        },
      })
    }
  } catch {
    return
  }
}

const deduplicarPartes = (partes) => {
  const vistos = new Set()
  return partes.filter((parte) => {
    const limpia = typeof parte === 'string' ? parte.trim() : ''
    if (!limpia) {
      return false
    }
    const clave = limpia
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
    if (vistos.has(clave)) {
      return false
    }
    vistos.add(clave)
    return true
  })
}

const construirEtiquetaLugar = (propiedades) =>
  deduplicarPartes([
    propiedades.name || propiedades.street,
    propiedades.city || propiedades.county,
    propiedades.state,
  ]).join(', ')

const formatearBigDataCloud = (datos) => {
  const municipioAdmin = datos?.localityInfo?.administrative?.find(
    (item) => item.adminLevel === 6 || item.adminLevel === 8
  )?.name
  return deduplicarPartes([
    datos?.locality,
    datos?.city || municipioAdmin,
    datos?.principalSubdivision,
  ]).join(', ')
}

async function obtenerLocalidadInversa(lat, lng, signal) {
  try {
    const respuesta = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=es`,
      { signal }
    )
    if (respuesta.ok) {
      const datos = await respuesta.json()
      const etiqueta = formatearBigDataCloud(datos)
      if (etiqueta) {
        return etiqueta
      }
    }
  } catch (error) {
    if (error.name === 'AbortError') {
      throw error
    }
  }

  const respaldo = await fetch(
    `https://photon.komoot.io/reverse?lon=${lng}&lat=${lat}`,
    { signal }
  )
  if (!respaldo.ok) {
    return ''
  }
  const datosRespaldo = await respaldo.json()
  const propiedades = datosRespaldo?.features?.[0]?.properties
  return propiedades ? construirEtiquetaLugar(propiedades) : ''
}

async function copiarTextoPortapapeles(texto) {
  try {
    await navigator.clipboard.writeText(texto)
  } catch {
    const textarea = document.createElement('textarea')
    textarea.value = texto
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
  }
}

export default function FiltroCandidatos({ modoEmbebido = false }) {
  const tallerBase = useMemo(
    () => FINCAS.find((f) => f.id === 'taller-agricola-asr') || FINCAS[0],
    []
  )
  const soloFincas = useMemo(
    () => FINCAS.filter((f) => f.id !== 'taller-agricola-asr'),
    []
  )

  const [nombreCompleto, setNombreCompleto] = useState('')
  const [localidad, setLocalidad] = useState('')
  const [medioTransporte, setMedioTransporte] = useState('')
  const [disponibleRotar, setDisponibleRotar] = useState(false)
  const [ubicacion, setUbicacion] = useState(null)
  const [cargandoGps, setCargandoGps] = useState(false)
  const [errorGps, setErrorGps] = useState('')
  const [detectandoLocalidad, setDetectandoLocalidad] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const [errorValidacion, setErrorValidacion] = useState('')
  const [mapaListo, setMapaListo] = useState(false)
  const [consulta, setConsulta] = useState('')
  const [resultados, setResultados] = useState([])
  const [buscando, setBuscando] = useState(false)
  const [errorBusqueda, setErrorBusqueda] = useState('')
  const [listaAbierta, setListaAbierta] = useState(false)

  const contenedorRef = useRef(null)
  const mapRef = useRef(null)
  const rutasRef = useRef(RUTAS_VACIAS)
  const marcadoresFincasRef = useRef(new Map())
  const marcadorCandidatoRef = useRef(null)
  const prioridadRef = useRef({ candidato: null, top3Ids: [] })
  const colisionesRef = useRef({ frame: 0 })
  const reverseAbortRef = useRef(null)
  const copyTimerRef = useRef(0)
  const cargadoRef = useRef(false)
  const vistaInicialAjustadaRef = useRef(false)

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
    const viabilidad = evaluarViabilidad(top5[0].distanciaCandidatoKm, medioTransporte)

    return { distanciaTaller, top5, top3, viabilidad }
  }, [ubicacion, tallerBase, soloFincas, medioTransporte])

  const resolverLocalidadDesdeCoordenadas = useCallback(async (lat, lng) => {
    if (reverseAbortRef.current) {
      reverseAbortRef.current.abort()
    }
    const controlador = new AbortController()
    reverseAbortRef.current = controlador
    setDetectandoLocalidad(true)
    try {
      const detectada = await obtenerLocalidadInversa(lat, lng, controlador.signal)
      if (!controlador.signal.aborted && detectada) {
        setLocalidad(detectada)
      }
    } catch {
      return
    } finally {
      if (!controlador.signal.aborted) {
        setDetectandoLocalidad(false)
      }
    }
  }, [])

  const ubicarCandidato = useCallback(
    (lat, lng, origen) => {
      setUbicacion({ lat, lng, origen })
      setErrorGps('')
      setErrorValidacion('')
      setCopiado(false)
      const map = mapRef.current
      const contenedor = contenedorRef.current
      if (map && contenedor && contenedor.clientWidth > 0 && contenedor.clientHeight > 0) {
        map.flyTo({
          center: [lng, lat],
          zoom: origen === 'mapa' ? Math.max(map.getZoom(), 9.5) : 11.5,
          speed: 1.2,
          curve: 1.6,
          essential: true,
        })
      }
      if (origen === 'gps' || origen === 'mapa') {
        resolverLocalidadDesdeCoordenadas(lat, lng)
      }
    },
    [resolverLocalidadDesdeCoordenadas]
  )

  const resolverColisiones = useCallback(() => {
    const map = mapRef.current
    const contenedor = contenedorRef.current
    if (!map || !contenedor || contenedor.clientWidth <= 0 || contenedor.clientHeight <= 0) {
      return
    }
    const { candidato, top3Ids } = prioridadRef.current
    const lienzo = map.getCanvas()
    const ancho = lienzo.clientWidth
    const alto = lienzo.clientHeight
    if (ancho <= 0 || alto <= 0) {
      return
    }

    const entradas = []
    marcadoresFincasRef.current.forEach(({ elemento }, id) =>
      entradas.push({ id, elemento })
    )

    const datos = entradas.map((entrada) => {
      const finca = FINCAS_POR_ID.get(entrada.id)
      return { ...entrada, finca, punto: map.project([finca.lng, finca.lat]) }
    })

    const obtenerRango = (id) => {
      const indiceTop3 = top3Ids.indexOf(id)
      if (indiceTop3 !== -1) {
        return indiceTop3 + 1
      }
      return id === tallerBase.id ? 4 : 5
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
    if (candidato) {
      const puntoCandidato = map.project([candidato.lng, candidato.lat])
      if (enVista(puntoCandidato)) {
        ocupados.push({
          izquierda: puntoCandidato.x - ANCHO_PUNTO_CANDIDATO_PX / 2 - SEPARACION_ETIQUETA_PX,
          derecha: puntoCandidato.x + ANCHO_PUNTO_CANDIDATO_PX / 2 + SEPARACION_ETIQUETA_PX,
          arriba: puntoCandidato.y - ANCHO_PUNTO_CANDIDATO_PX / 2 - SEPARACION_ETIQUETA_PX,
          abajo: puntoCandidato.y + ANCHO_PUNTO_CANDIDATO_PX / 2 + SEPARACION_ETIQUETA_PX,
        })
        ocupados.push(estimarRectanguloCandidatoEtiqueta(puntoCandidato))
        puntos.push({
          id: '__candidato__',
          rect: {
            izquierda: puntoCandidato.x - ANCHO_PUNTO_CANDIDATO_PX / 2,
            derecha: puntoCandidato.x + ANCHO_PUNTO_CANDIDATO_PX / 2,
            arriba: puntoCandidato.y - ANCHO_PUNTO_CANDIDATO_PX / 2,
            abajo: puntoCandidato.y + ANCHO_PUNTO_CANDIDATO_PX / 2,
          },
        })
      }
    }

    const mostrar = new Set()
    visibles
      .slice()
      .sort((a, b) => obtenerRango(a.id) - obtenerRango(b.id))
      .forEach((dato) => {
        const rect = estimarRectanguloEtiqueta(dato.punto, nombreCorto(dato.finca).length)
        const choca =
          ocupados.some((ocupado) => rectangulosSeCruzan(rect, ocupado)) ||
          puntos.some((punto) => punto.id !== dato.id && rectangulosSeCruzan(rect, punto.rect))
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
  }, [tallerBase.id])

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
    const marcadoresFincas = marcadoresFincasRef.current
    const contenedor = contenedorRef.current
    cargadoRef.current = false
    vistaInicialAjustadaRef.current = false

    const map = crearMapa(contenedor, {
      centro: [tallerBase.lng, tallerBase.lat],
      zoom: 8.6,
      cooperativeGestures: true,
      locale: LOCALE_GESTOS_ES,
    })
    mapRef.current = map

    const ajustarVistaInicial = () => {
      if (
        !cargadoRef.current ||
        vistaInicialAjustadaRef.current ||
        prioridadRef.current.candidato ||
        contenedor.clientWidth <= 0 ||
        contenedor.clientHeight <= 0
      ) {
        return
      }
      vistaInicialAjustadaRef.current = true
      const pad = Math.min(
        28,
        Math.max(12, Math.floor(Math.min(contenedor.clientWidth, contenedor.clientHeight) * 0.14))
      )
      map.fitBounds(LIMITES_FINCAS, { padding: pad, duration: 0, maxZoom: 9.4 })
    }

    const sincronizarTamano = () => {
      if (
        mapRef.current &&
        contenedorRef.current &&
        contenedor.clientWidth > 0 &&
        contenedor.clientHeight > 0
      ) {
        mapRef.current.resize()
        ajustarVistaInicial()
        programarColisiones()
      }
    }

    const observador = new ResizeObserver(sincronizarTamano)
    observador.observe(contenedor)
    const timer100 = window.setTimeout(sincronizarTamano, 100)
    const timer350 = window.setTimeout(sincronizarTamano, 350)

    const alCargarEstilo = () => {
      if (cargadoRef.current && map.isStyleLoaded()) {
        registrarRutas(map, rutasRef.current)
      }
    }
    const alCargar = () => {
      cargadoRef.current = true
      if (map.isStyleLoaded()) {
        registrarRutas(map, rutasRef.current)
      }
      if (contenedor.clientWidth > 0 && contenedor.clientHeight > 0) {
        map.resize()
        ajustarVistaInicial()
      }
      setMapaListo(true)
      programarColisiones()
    }
    const alClic = (evento) => {
      ubicarCandidato(
        Number(evento.lngLat.lat.toFixed(6)),
        Number(evento.lngLat.lng.toFixed(6)),
        'mapa'
      )
    }

    map.on('style.load', alCargarEstilo)
    map.on('load', alCargar)
    map.on('click', alClic)
    map.on('move', programarColisiones)
    map.on('zoom', programarColisiones)
    map.on('resize', programarColisiones)

    FINCAS.forEach((finca) => {
      const { fillColor } = obtenerEstiloMarcador(finca)
      const elemento = crearElementoMarcador({
        color: fillColor,
        titulo: finca.nombre,
        base: finca.id === tallerBase.id,
        clase: 'upcj-mini',
      })
      agregarNombre(elemento, finca)
      const marcador = crearMarcador(elemento, [finca.lng, finca.lat]).addTo(map)
      marcadoresFincas.set(finca.id, { marcador, elemento })
    })
    programarColisiones()

    return () => {
      window.clearTimeout(timer100)
      window.clearTimeout(timer350)
      observador.disconnect()
      map.off('style.load', alCargarEstilo)
      map.off('load', alCargar)
      map.off('click', alClic)
      map.off('move', programarColisiones)
      map.off('zoom', programarColisiones)
      map.off('resize', programarColisiones)
      window.cancelAnimationFrame(colisiones.frame)
      colisiones.frame = 0
      if (reverseAbortRef.current) {
        reverseAbortRef.current.abort()
      }
      window.clearTimeout(copyTimerRef.current)
      marcadoresFincas.forEach(({ marcador }) => marcador.remove())
      marcadoresFincas.clear()
      if (marcadorCandidatoRef.current) {
        marcadorCandidatoRef.current.remove()
        marcadorCandidatoRef.current = null
      }
      map.remove()
      mapRef.current = null
      cargadoRef.current = false
      setMapaListo(false)
    }
  }, [tallerBase.id, tallerBase.lat, tallerBase.lng, ubicarCandidato, programarColisiones])

  useEffect(() => {
    const map = mapRef.current
    if (!map) {
      return
    }

    if (marcadorCandidatoRef.current) {
      marcadorCandidatoRef.current.remove()
      marcadorCandidatoRef.current = null
    }

    prioridadRef.current = {
      candidato: ubicacion,
      top3Ids: calculo ? calculo.top3.map((finca) => finca.id) : [],
    }

    if (!ubicacion || !calculo) {
      rutasRef.current = RUTAS_VACIAS
    } else {
      const origen = [ubicacion.lng, ubicacion.lat]
      const lineaTaller = generarLineaGeodesica(
        origen[0],
        origen[1],
        tallerBase.lng,
        tallerBase.lat
      )
      lineaTaller.properties = { color: COLORES_ASR.marino }

      const lineasFincas = calculo.top3.map((finca) => {
        const linea = generarLineaGeodesica(origen[0], origen[1], finca.lng, finca.lat)
        linea.properties = { color: COLORES_ASR.verde }
        return linea
      })

      rutasRef.current = {
        type: 'FeatureCollection',
        features: [lineaTaller, ...lineasFincas],
      }

      const elemento = crearElementoMarcador({
        color: COLORES_ASR.gris,
        titulo: ETIQUETA_CANDIDATO,
        etiqueta: ETIQUETA_CANDIDATO,
        clase: 'upcj-candidato',
        pulso: true,
        activo: true,
      })
      marcadorCandidatoRef.current = crearMarcador(elemento, origen).addTo(map)
    }

    programarColisiones()

    if (!map.isStyleLoaded()) {
      return
    }
    try {
      const fuente = map.getSource('rutas-candidato')
      if (fuente) {
        fuente.setData(rutasRef.current)
      }
    } catch {
      return
    }
  }, [ubicacion, calculo, tallerBase.lat, tallerBase.lng, mapaListo, programarColisiones])

  useEffect(() => {
    const termino = consulta.trim()
    if (termino.length < 3) {
      return undefined
    }

    const controlador = new AbortController()
    const temporizador = window.setTimeout(async () => {
      setBuscando(true)
      setErrorBusqueda('')
      try {
        const parametros = new URLSearchParams({
          q: termino,
          limit: '8',
          lat: String(tallerBase.lat),
          lon: String(tallerBase.lng),
          bbox: BBOX_MEXICO,
        })
        const respuesta = await fetch(`${URL_PHOTON}?${parametros.toString()}`, {
          signal: controlador.signal,
        })
        if (!respuesta.ok) {
          throw new Error('busqueda')
        }
        const datos = await respuesta.json()
        const lugares = (datos.features || [])
          .filter((f) => f.properties?.countrycode === 'MX')
          .map((f) => ({
            id: `${f.properties.osm_type}${f.properties.osm_id}`,
            nombre: f.properties.name || f.properties.street || termino,
            etiqueta: construirEtiquetaLugar(f.properties),
            lng: f.geometry.coordinates[0],
            lat: f.geometry.coordinates[1],
          }))
        setResultados(lugares)
        setListaAbierta(true)
        if (lugares.length === 0) {
          setErrorBusqueda('Sin resultados en México. Prueba con otro nombre o marca el mapa.')
        }
      } catch (error) {
        if (error.name !== 'AbortError') {
          setErrorBusqueda('No se pudo consultar el buscador. Marca tu pueblo en el mapa.')
        }
      } finally {
        if (!controlador.signal.aborted) {
          setBuscando(false)
        }
      }
    }, 450)

    return () => {
      window.clearTimeout(temporizador)
      controlador.abort()
    }
  }, [consulta, tallerBase.lat, tallerBase.lng])

  const cambiarConsulta = (valor) => {
    setConsulta(valor)
    setErrorBusqueda('')
    if (valor.trim().length < 3) {
      setResultados([])
      setListaAbierta(false)
      setBuscando(false)
    }
  }

  const elegirLugar = (lugar) => {
    ubicarCandidato(Number(lugar.lat.toFixed(6)), Number(lugar.lng.toFixed(6)), 'busqueda')
    setLocalidad(lugar.etiqueta || lugar.nombre)
    setConsulta(lugar.etiqueta || lugar.nombre)
    setResultados([])
    setListaAbierta(false)
  }

  const enviarBusqueda = (evento) => {
    evento.preventDefault()
    if (resultados[0]) {
      elegirLugar(resultados[0])
    }
  }

  const limpiarBusqueda = () => {
    setConsulta('')
    setResultados([])
    setListaAbierta(false)
    setErrorBusqueda('')
    setBuscando(false)
  }

  const usarUbicacionActual = () => {
    if (!navigator.geolocation) {
      setErrorGps(
        'Tu navegador no permite geolocalización. Busca tu localidad o haz clic en el mapa.'
      )
      return
    }

    setCargandoGps(true)
    setErrorGps('')

    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        setCargandoGps(false)
        ubicarCandidato(
          Number(posicion.coords.latitude.toFixed(6)),
          Number(posicion.coords.longitude.toFixed(6)),
          'gps'
        )
      },
      (error) => {
        setCargandoGps(false)
        setErrorGps(
          error.code === error.PERMISSION_DENIED
            ? 'Permiso de ubicación denegado. Busca tu localidad o marca tu pueblo en el mapa.'
            : 'No se pudo obtener tu ubicación actual. Busca tu localidad o marca tu pueblo en el mapa.'
        )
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
          `${indice + 1}. ${finca.nombre} · ${finca.zona} · ${finca.distanciaCandidatoKm} km`
      )
      .join('\n')

    return [
      '*Pre-filtro Candidato - UPCJ*',
      `Nombre completo: ${nombreCompleto.trim() || 'No especificado'}`,
      `Localidad / Municipio: ${localidad.trim() || 'No especificada'}`,
      `Medio de transporte: ${medioTransporte.trim() || 'No especificado'}`,
      `Disponibilidad para rotar fincas: ${disponibleRotar ? 'Sí' : 'No'}`,
      `Distancia al Taller Agrícola: ${calculo.distanciaTaller} km`,
      `Semáforo de viabilidad: ${calculo.viabilidad.nivel}`,
      'Top 3 fincas más cercanas:',
      fincasTexto,
    ].join('\n')
  }, [calculo, nombreCompleto, localidad, medioTransporte, disponibleRotar])

  const validarFormulario = () => {
    const faltantes = []
    if (!nombreCompleto.trim()) {
      faltantes.push('Nombre completo')
    }
    if (!medioTransporte.trim()) {
      faltantes.push('Medio de transporte')
    }
    if (!ubicacion || !calculo) {
      faltantes.push('Ubicación seleccionada')
    }
    if (faltantes.length > 0) {
      setErrorValidacion(
        `Completa los campos obligatorios antes de continuar: ${faltantes.join(', ')}.`
      )
      return false
    }
    setErrorValidacion('')
    return true
  }

  const copiarResumenRh = async () => {
    if (!validarFormulario() || !textoResumenRh) {
      return
    }

    await copiarTextoPortapapeles(textoResumenRh)
    setCopiado(true)

    window.clearTimeout(copyTimerRef.current)
    copyTimerRef.current = window.setTimeout(() => setCopiado(false), 2500)
  }

  const enviarPorWhatsApp = () => {
    if (!validarFormulario() || !textoResumenRh) {
      return
    }

    const url = `https://wa.me/${WHATSAPP_RECLUTAMIENTO_NUMERO}?text=${encodeURIComponent(textoResumenRh)}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const tiempoAlTaller = calculo
    ? formatearTiempo(estimarTiempoMinutos(calculo.distanciaTaller))
    : ''

  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-7">
        {!modoEmbebido && (
          <div className="asr-card rounded-2xl p-4 sm:p-5">
            <div className="border-b border-[#E2E8F0] pb-3">
              <h2 className="text-base font-bold text-asr-marino sm:text-lg">
                1. Datos del candidato
              </h2>
              <p className="mt-0.5 text-xs text-asr-gris sm:text-sm">
                Completa los datos de traslado para evaluar cercanía con las fincas.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="candidato-nombre"
                  className="mb-1 block text-xs font-semibold text-asr-gris sm:text-sm"
                >
                  Nombre completo <span className="text-red-600">*</span>
                </label>
                <input
                  id="candidato-nombre"
                  type="text"
                  required
                  value={nombreCompleto}
                  onChange={(e) => {
                    setNombreCompleto(e.target.value)
                    setErrorValidacion('')
                    setCopiado(false)
                  }}
                  placeholder="Ingresa nombre completo"
                  className={CLASE_CAMPO}
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label
                    htmlFor="candidato-localidad"
                    className="block text-xs font-semibold text-asr-gris sm:text-sm"
                  >
                    Localidad / Municipio
                  </label>
                  {detectandoLocalidad && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-asr-verde">
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      Detectando...
                    </span>
                  )}
                </div>
                <input
                  id="candidato-localidad"
                  type="text"
                  value={localidad}
                  onChange={(e) => {
                    setLocalidad(e.target.value)
                    setCopiado(false)
                  }}
                  placeholder="Ingresa localidad o municipio"
                  className={CLASE_CAMPO}
                />
              </div>

              <div>
                <label
                  htmlFor="candidato-transporte"
                  className="mb-1 block text-xs font-semibold text-asr-gris sm:text-sm"
                >
                  Medio de transporte <span className="text-red-600">*</span>
                </label>
                <input
                  id="candidato-transporte"
                  type="text"
                  required
                  value={medioTransporte}
                  onChange={(e) => {
                    setMedioTransporte(e.target.value)
                    setErrorValidacion('')
                    setCopiado(false)
                  }}
                  placeholder="Ej. Moto propia, transporte público, auto, requiero transporte"
                  className={CLASE_CAMPO}
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 self-end rounded-xl border border-[#E2E8F0] bg-slate-50/70 px-3 py-2.5 text-sm text-slate-800 transition-colors hover:border-asr-verde/40">
                <input
                  type="checkbox"
                  checked={disponibleRotar}
                  onChange={(e) => {
                    setDisponibleRotar(e.target.checked)
                    setCopiado(false)
                  }}
                  className="h-4 w-4 rounded border-asr-gris-claro text-asr-verde accent-asr-verde focus:ring-asr-verde"
                />
                <span className="font-medium">Disponibilidad para rotar fincas</span>
              </label>
            </div>
          </div>
        )}

        <div className="asr-card rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-asr-marino sm:text-lg">
                {modoEmbebido ? 'Ubicación de residencia' : '2. Ubicación de residencia'}
              </h2>
              <p className="mt-0.5 text-xs text-asr-gris">
                Busca tu localidad, usa tu GPS o haz clic directamente en el mapa.
              </p>
            </div>

            <button
              type="button"
              onClick={usarUbicacionActual}
              disabled={cargandoGps}
              className="inline-flex items-center gap-2 rounded-xl bg-asr-verde px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#00733d] disabled:opacity-60 sm:text-sm"
            >
              {cargandoGps ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <LocateFixed className="h-4 w-4" aria-hidden="true" />
              )}
              {cargandoGps ? 'Localizando...' : 'Usar mi ubicación actual'}
            </button>
          </div>

          <form onSubmit={enviarBusqueda} className="relative mt-3">
            <label htmlFor="buscador-localidad" className="sr-only">
              Buscar localidad o municipio
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-asr-gris-claro"
              aria-hidden="true"
            />
            <input
              id="buscador-localidad"
              type="search"
              autoComplete="off"
              value={consulta}
              onChange={(e) => cambiarConsulta(e.target.value)}
              onFocus={() => resultados.length > 0 && setListaAbierta(true)}
              placeholder="Buscar localidad o municipio (Veracruz, México)..."
              className={`${CLASE_CAMPO} pr-16 pl-9`}
            />
            <div className="absolute top-1/2 right-2.5 flex -translate-y-1/2 items-center gap-1.5">
              {buscando && (
                <Loader2 className="h-4 w-4 animate-spin text-asr-verde" aria-hidden="true" />
              )}
              {consulta && (
                <button
                  type="button"
                  onClick={limpiarBusqueda}
                  aria-label="Limpiar búsqueda"
                  className="rounded-md p-0.5 text-asr-gris-claro hover:text-asr-gris"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {listaAbierta && resultados.length > 0 && (
              <ul className="glass-strong absolute top-full right-0 left-0 z-20 mt-1.5 max-h-64 overflow-y-auto rounded-xl py-1">
                {resultados.map((lugar) => (
                  <li key={lugar.id}>
                    <button
                      type="button"
                      onClick={() => elegirLugar(lugar)}
                      className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-asr-verde/10"
                    >
                      <MapPin
                        className="mt-0.5 h-4 w-4 shrink-0 text-asr-verde"
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-slate-800">
                          {lugar.nombre}
                        </span>
                        <span className="block truncate text-xs text-asr-gris">
                          {lugar.etiqueta}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </form>

          {(errorGps || errorBusqueda) && (
            <p className="mt-2.5 rounded-xl border border-[#e5c700] bg-asr-amarillo/30 px-3 py-2 text-xs font-semibold text-slate-900">
              {errorGps || errorBusqueda}
            </p>
          )}

          <div className="relative mt-3 h-[260px] w-full overflow-hidden rounded-2xl border border-[#E2E8F0] bg-slate-200 shadow-[0_10px_28px_-14px_rgba(0,58,112,0.28)] sm:h-[320px] lg:h-[380px]">
            <div ref={contenedorRef} className="absolute inset-0 h-full w-full cursor-crosshair" />
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-asr-gris">
            {ubicacion ? (
              <>
                <span>
                  Punto marcado ({ORIGENES[ubicacion.origen]}):{' '}
                  {modoEmbebido && localidad && (
                    <strong className="text-asr-marino">{localidad} · </strong>
                  )}
                  <strong className="font-mono text-slate-800">
                    {ubicacion.lat}, {ubicacion.lng}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setUbicacion(null)
                    if (modoEmbebido) {
                      setLocalidad('')
                    }
                    setCopiado(false)
                  }}
                  className="font-semibold text-asr-gris hover:text-slate-900"
                >
                  Limpiar punto
                </button>
              </>
            ) : (
              <span>Haz clic en el mapa para fijar el punto de salida.</span>
            )}
          </div>
        </div>
      </div>

      <div className="lg:col-span-5">
        <div
          className={`asr-card rounded-2xl p-4 sm:p-5 lg:sticky ${
            modoEmbebido ? 'lg:top-3' : 'lg:top-20'
          }`}
        >
          <h2 className="text-base font-bold text-asr-marino sm:text-lg">
            {modoEmbebido
              ? 'Distancia al Taller y fincas cercanas'
              : '3. Análisis de viabilidad y fincas cercanas'}
          </h2>

          {!calculo ? (
            <div className="mt-4 rounded-xl border border-dashed border-[#CBD5E1] bg-slate-50/80 p-6 text-center text-sm text-asr-gris">
              Busca tu localidad, marca tu residencia en el mapa o utiliza{' '}
              <strong className="text-asr-marino">Usar mi ubicación actual</strong> para calcular
              la distancia al Taller Agrícola ASR
              {modoEmbebido
                ? ' y las 5 fincas más cercanas.'
                : ', las 5 fincas más cercanas y el semáforo de viabilidad.'}
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {!modoEmbebido && (
                <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-semibold tracking-wide text-asr-gris uppercase">
                        Semáforo de viabilidad
                      </span>
                      <div className="mt-1.5">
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
                      className="flex items-center gap-1.5 rounded-full border border-white bg-white/80 px-2.5 py-1.5 shadow-xs"
                      aria-label={`Semáforo: ${calculo.viabilidad.nivel}`}
                    >
                      <span
                        className={`h-3.5 w-3.5 rounded-full ${
                          calculo.viabilidad.nivel === 'Revisar traslado'
                            ? 'bg-asr-naranja ring-2 ring-asr-naranja/30'
                            : 'bg-slate-200'
                        }`}
                      />
                      <span
                        className={`h-3.5 w-3.5 rounded-full ${
                          calculo.viabilidad.nivel === 'Media'
                            ? 'bg-asr-amarillo ring-2 ring-asr-amarillo/40'
                            : 'bg-slate-200'
                        }`}
                      />
                      <span
                        className={`h-3.5 w-3.5 rounded-full ${
                          calculo.viabilidad.nivel === 'Alta'
                            ? 'bg-asr-verde ring-2 ring-asr-verde/30'
                            : 'bg-slate-200'
                        }`}
                      />
                    </div>
                  </div>

                  <p className="mt-2 text-xs text-asr-gris sm:text-sm">
                    {calculo.viabilidad.descripcion}
                  </p>

                  {!medioTransporte.trim() && (
                    <p className="mt-1.5 text-xs font-medium text-[#a8501f]">
                      Escribe tu medio de transporte para ajustar la evaluación.
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/70 p-3.5">
                  <span className="text-xs font-medium text-asr-gris">
                    Distancia al Taller Agrícola ASR
                  </span>
                  <p className="mt-1 text-2xl font-bold text-asr-marino">
                    {calculo.distanciaTaller} km
                  </p>
                  <p className="text-xs font-semibold text-asr-gris">
                    ≈ {tiempoAlTaller} en vehículo
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/70 p-3.5">
                  <span className="text-xs font-medium text-asr-gris">Finca más cercana</span>
                  <p className="mt-1 truncate text-base font-bold text-asr-verde">
                    {calculo.top5[0].nombre}
                  </p>
                  <p className="text-xs font-semibold text-asr-gris">
                    {calculo.top5[0].zona} · {calculo.top5[0].distanciaCandidatoKm} km
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-bold text-asr-marino">
                  5 fincas más cercanas desde tu punto
                </h3>
                <ul className="mt-2 divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
                  {calculo.top5.map((finca, indice) => (
                    <li
                      key={finca.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            indice < 3
                              ? 'bg-asr-verde text-white'
                              : 'bg-slate-100 text-asr-gris'
                          }`}
                        >
                          {indice + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-800">{finca.nombre}</p>
                          <p className="text-xs text-asr-gris">
                            {finca.zona} · {finca.verificada ? 'Exacta' : 'Aproximada'}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-lg bg-asr-verde/10 px-2.5 py-1 text-xs font-bold text-asr-verde">
                        {finca.distanciaCandidatoKm} km
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {!modoEmbebido && (
              <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-asr-marino">
                    Vista previa para WhatsApp / RH
                  </span>
                  {copiado && (
                    <span className="text-xs font-bold text-asr-verde">
                      Resumen copiado al portapapeles
                    </span>
                  )}
                </div>
                <pre className="mt-2 max-h-44 overflow-auto rounded-lg border border-[#E2E8F0] bg-white p-3 font-sans text-xs whitespace-pre-wrap text-asr-gris">
                  {textoResumenRh}
                </pre>
              </div>
              )}
            </div>
          )}

          {!modoEmbebido && errorValidacion && (
            <p
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
            >
              {errorValidacion}
            </p>
          )}

          {!modoEmbebido && (
          <div className="mt-4 grid grid-cols-1 gap-2 border-t border-[#E2E8F0] pt-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={copiarResumenRh}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-asr-verde px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#00733d]"
            >
              {copiado ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              {copiado ? 'Resumen copiado' : 'Copiar resumen para RH'}
            </button>

            <button
              type="button"
              onClick={enviarPorWhatsApp}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-asr-verde/35 bg-white px-4 py-2.5 text-sm font-semibold text-asr-verde transition-colors hover:bg-asr-verde/5"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              Enviar por WhatsApp
            </button>
          </div>
          )}
        </div>
      </div>

    </section>
  )
}
