import { lazy, Suspense, useState } from 'react'
import { ArrowLeft, Briefcase, LogOut, MapPin, MessageCircle } from 'lucide-react'
import AccesoPortal from './components/AccesoPortal'
import { WHATSAPP_RECLUTAMIENTO_NUMERO } from './data/fincas'

const FiltroCandidatos = lazy(() => import('./components/FiltroCandidatos'))
const VisorRutasIngenio = lazy(() => import('./components/VisorRutasIngenio'))
const MapaOperativo = lazy(() => import('./components/MapaOperativo'))

const CLAVE_SESION_PERFIL = 'upcj_perfil_acceso'
const URL_WHATSAPP_RECLUTAMIENTO = `https://wa.me/${WHATSAPP_RECLUTAMIENTO_NUMERO}`
const URL_BOLSA_TRABAJO = 'https://vacantesupcjasrcotaxtla.netlify.app/'

const MODOS_EMBEBIDOS = ['bolsa', 'aptitud', 'rutas-ingenio']

const obtenerModoEmbebido = () => {
  const modo = new URLSearchParams(window.location.search).get('embed')
  return MODOS_EMBEBIDOS.includes(modo) ? modo : null
}

const tieneParametroFinca = () => {
  const slug = new URLSearchParams(window.location.search).get('finca')
  return Boolean(slug && slug.trim())
}

const obtenerPerfilInicial = () => {
  try {
    const guardado = window.sessionStorage.getItem(CLAVE_SESION_PERFIL)
    if (guardado === 'operador') {
      return 'operador'
    }
    if (tieneParametroFinca()) {
      return 'ninguno'
    }
    if (guardado === 'candidato') {
      return 'candidato'
    }
  } catch {
    return 'ninguno'
  }
  return 'ninguno'
}

function VistaEmbebida({ modo }) {
  return (
    <div className="min-h-screen bg-[#f7f9fb] text-asr-gris">
      <Suspense
        fallback={
          <div className="flex h-64 items-center justify-center text-sm font-medium text-asr-gris">
            Cargando mapa...
          </div>
        }
      >
        {modo === 'rutas-ingenio' ? (
          <VisorRutasIngenio />
        ) : (
          <main className="mx-auto w-full max-w-[1600px] px-2 py-2 sm:px-3">
            <FiltroCandidatos modoEmbebido={true} />
          </main>
        )}
      </Suspense>
    </div>
  )
}

export default function App() {
  const modoEmbebido = obtenerModoEmbebido()
  return modoEmbebido ? <VistaEmbebida modo={modoEmbebido} /> : <AppPrincipal />
}

function AppPrincipal() {
  const [perfil, setPerfil] = useState(obtenerPerfilInicial)

  const guardarPerfil = (nuevoPerfil) => {
    try {
      if (nuevoPerfil === 'ninguno') {
        window.sessionStorage.removeItem(CLAVE_SESION_PERFIL)
      } else {
        window.sessionStorage.setItem(CLAVE_SESION_PERFIL, nuevoPerfil)
      }
    } catch {
      return
    }
  }

  const entrarCandidato = () => {
    guardarPerfil('candidato')
    setPerfil('candidato')
  }

  const entrarOperador = () => {
    guardarPerfil('operador')
    setPerfil('operador')
  }

  const volverAlAcceso = () => {
    guardarPerfil('ninguno')
    setPerfil('ninguno')
  }

  const textoPie =
    perfil === 'candidato'
      ? 'Pre-filtro de reclutamiento'
      : perfil === 'operador'
        ? 'Cobertura operativa de fincas'
        : 'Cobertura operativa de fincas y pre-filtro de reclutamiento'

  const tieneFincaEnUrl = perfil === 'ninguno' && tieneParametroFinca()

  return (
    <div className="flex min-h-screen flex-col bg-[#f7f9fb] text-asr-gris">
      {perfil !== 'ninguno' && (
        <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white shadow-[0_2px_12px_-8px_rgba(0,58,112,0.18)]">
          <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 px-4 py-3 sm:px-6 md:h-[68px] md:py-0">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/logoasr.png"
                  alt="Logo ASR Group"
                  className="h-9 w-auto shrink-0 object-contain"
                />
                <div className="min-w-0 leading-none">
                  <div className="flex items-center gap-1.5 text-base tracking-tight sm:text-lg">
                    <span className="font-bold text-asr-verde">UPCJ</span>
                    <span className="font-light text-slate-300" aria-hidden="true">
                      |
                    </span>
                    <span className="font-semibold text-asr-acento">ASR Group</span>
                  </div>
                  <p className="mt-0.5 truncate text-[10px] font-semibold tracking-[0.08em] text-asr-gris uppercase sm:text-[11px]">
                    MAPA OPERATIVO DE FINCAS
                  </p>
                </div>
              </div>
            </div>

            {perfil === 'candidato' ? (
              <button
                type="button"
                onClick={volverAlAcceso}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-slate-50 px-3.5 py-2 text-xs font-semibold text-asr-gris transition-colors hover:border-asr-marino/40 hover:bg-white hover:text-asr-marino sm:text-sm"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Volver
              </button>
            ) : (
              <div className="flex shrink-0 items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-slate-50 px-3 py-1 text-[11px] font-semibold text-asr-gris sm:text-xs">
                  <MapPin className="h-3.5 w-3.5 text-asr-verde" aria-hidden="true" />
                  Guía de Fincas
                </span>
                <button
                  type="button"
                  onClick={volverAlAcceso}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-asr-gris transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 sm:text-sm"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Salir
                </button>
              </div>
            )}
          </div>
        </header>
      )}

      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col px-3 py-3 sm:px-6 sm:py-4">
        {perfil === 'ninguno' ? (
          <AccesoPortal
            onEntrarCandidato={entrarCandidato}
            onEntrarOperador={entrarOperador}
            tieneFincaEnUrl={tieneFincaEnUrl}
          />
        ) : (
          <Suspense
            fallback={
              <div className="asr-card flex h-64 items-center justify-center rounded-2xl text-sm font-medium text-asr-gris">
                Cargando mapa...
              </div>
            }
          >
            {perfil === 'candidato' ? <FiltroCandidatos /> : <MapaOperativo />}
          </Suspense>
        )}
      </main>

      <footer className="mt-4 border-t-[3px] border-asr-amarillo bg-asr-marino text-white">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
            <div className="flex items-center gap-3">
              <div className="flex shrink-0 items-center justify-center rounded-lg bg-white px-2.5 py-1.5 shadow-xs">
                <img
                  src="/logoasr.png"
                  alt="ASR Group"
                  className="h-7 w-auto object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm leading-tight font-bold sm:text-base">
                  <span className="text-white">UPCJ</span>
                  <span className="font-semibold text-asr-amarillo">| ASR Group</span>
                </div>
                <p className="mt-0.5 text-xs text-white/80">
                  {textoPie}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:pl-2">
              <a
                href={URL_WHATSAPP_RECLUTAMIENTO}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-asr-verde px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#00733d]"
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                WhatsApp Reclutamiento
              </a>
              <a
                href={URL_BOLSA_TRABAJO}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/35 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
              >
                <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                Bolsa de Trabajo
              </a>
            </div>
          </div>

          <p className="text-xs text-white/80 lg:text-right">
            © 2026 Unión de Productores de Caña de Joachín
          </p>
        </div>
      </footer>
    </div>
  )
}
