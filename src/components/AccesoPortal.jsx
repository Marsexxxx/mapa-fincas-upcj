import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Eye,
  EyeOff,
  HardHat,
  Lock,
  MapPin,
  ShieldAlert,
} from 'lucide-react'

const CLAVE_OPERADOR = 'Welcome5%'

export default function AccesoPortal({
  onEntrarCandidato,
  onEntrarOperador,
  tieneFincaEnUrl = false,
}) {
  const [formularioAbierto, setFormularioAbierto] = useState(tieneFincaEnUrl)
  const [clave, setClave] = useState('')
  const [mostrarClave, setMostrarClave] = useState(false)
  const [errorClave, setErrorClave] = useState('')
  const inputClaveRef = useRef(null)

  useEffect(() => {
    if (formularioAbierto && inputClaveRef.current) {
      inputClaveRef.current.focus()
    }
  }, [formularioAbierto])

  const abrirFormularioOperador = () => {
    setFormularioAbierto(true)
    setErrorClave('')
  }

  const enviarAccesoOperador = (evento) => {
    evento.preventDefault()
    if (clave === CLAVE_OPERADOR) {
      setErrorClave('')
      onEntrarOperador()
      return
    }
    setErrorClave('Contraseña incorrecta. Verifica la clave e intenta de nuevo.')
    if (inputClaveRef.current) {
      inputClaveRef.current.focus()
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center py-4 sm:py-8">
      <div className="mb-6 flex flex-col items-center text-center sm:mb-8">
        <div className="flex items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white px-5 py-3 shadow-[0_8px_24px_-12px_rgba(0,58,112,0.2)]">
          <img
            src="/logoasr.png"
            alt="Logo ASR Group"
            className="h-11 w-auto object-contain sm:h-12"
          />
        </div>
        <div className="mt-4 flex items-center gap-2 text-2xl tracking-tight sm:text-3xl">
          <span className="font-bold text-asr-verde">UPCJ</span>
          <span className="font-light text-slate-300" aria-hidden="true">
            |
          </span>
          <span className="font-semibold text-asr-acento">ASR Group</span>
        </div>
        <p className="mt-1 text-xs font-semibold tracking-[0.12em] text-asr-marino uppercase sm:text-sm">
          MAPA OPERATIVO DE FINCAS
        </p>
        <p className="mt-2 max-w-xl text-sm text-asr-gris">
          Selecciona tu perfil para ingresar a la plataforma de ubicación y cobertura operativa.
        </p>
      </div>

      <div className="grid w-full grid-cols-1 items-stretch gap-5 md:grid-cols-12">
        <article className="relative flex flex-col justify-between rounded-2xl border-2 border-asr-verde bg-white p-6 shadow-[0_14px_34px_-16px_rgba(0,143,76,0.32)] md:col-span-7 sm:p-7">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center rounded-full bg-asr-amarillo px-3 py-1 text-xs font-bold tracking-wide text-slate-900">
                Postulantes
              </span>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-asr-verde/10 text-asr-verde">
                <MapPin className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>

            <h1 className="mt-4 text-2xl font-bold text-asr-marino sm:text-[1.65rem]">
              Soy Candidato
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-asr-gris sm:text-[15px]">
              Ubica tu domicilio en el mapa para conocer qué fincas de operación te quedan más
              cerca, verificar tu viabilidad de traslado y enviar tu resumen a Reclutamiento por
              WhatsApp.
            </p>
          </div>

          <div className="mt-6">
            <button
              type="button"
              onClick={onEntrarCandidato}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-asr-verde px-5 py-3.5 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#00733d] focus:ring-2 focus:ring-asr-verde/40 focus:outline-none"
            >
              Entrar al Pre-filtro
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </article>

        <article
          className={`flex flex-col justify-between rounded-2xl border bg-white p-6 shadow-[0_6px_22px_-12px_rgba(0,58,112,0.16)] transition-all md:col-span-5 sm:p-6 ${
            tieneFincaEnUrl || formularioAbierto
              ? 'border-asr-marino/40 ring-2 ring-asr-marino/10'
              : 'border-[#E2E8F0]'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-asr-gris">
                <Lock className="h-3 w-3 text-asr-marino" aria-hidden="true" />
                Acceso restringido
              </span>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-asr-marino">
                <HardHat className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>

            <h2 className="mt-4 text-lg font-bold text-asr-marino">
              Personal Contratado / Operador
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-asr-gris sm:text-sm">
              Acceso exclusivo para personal activo de UPCJ a la Guía de Fincas, rutas y
              ubicaciones.
            </p>

            {tieneFincaEnUrl && (
              <div
                role="status"
                className="mt-3.5 flex items-start gap-2 rounded-xl border border-[#e5c700] bg-asr-amarillo/25 px-3 py-2.5 text-xs font-semibold text-slate-900"
              >
                <ShieldAlert
                  className="mt-0.5 h-4 w-4 shrink-0 text-asr-marino"
                  aria-hidden="true"
                />
                <span>Ingresa la clave de personal para ver la ubicación de la finca</span>
              </div>
            )}
          </div>

          <div className="mt-5">
            {!formularioAbierto ? (
              <button
                type="button"
                onClick={abrirFormularioOperador}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-asr-marino transition-colors hover:border-asr-marino/50 hover:bg-slate-100"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                Ingresar con clave
              </button>
            ) : (
              <form onSubmit={enviarAccesoOperador} className="space-y-3" noValidate>
                <div>
                  <label
                    htmlFor="clave-operador"
                    className="mb-1 block text-xs font-semibold text-asr-gris"
                  >
                    Contraseña de personal
                  </label>
                  <div className="relative">
                    <input
                      ref={inputClaveRef}
                      id="clave-operador"
                      type={mostrarClave ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={clave}
                      onChange={(e) => {
                        setClave(e.target.value)
                        if (errorClave) {
                          setErrorClave('')
                        }
                      }}
                      placeholder="Ingresa la contraseña"
                      className="w-full rounded-xl border border-[#E2E8F0] bg-white py-2.5 pr-10 pl-3 text-sm text-slate-800 placeholder:text-asr-gris-claro focus:border-asr-marino focus:ring-2 focus:ring-asr-marino/20 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setMostrarClave((previo) => !previo)}
                      aria-label={mostrarClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-asr-gris-claro transition-colors hover:bg-slate-100 hover:text-asr-marino"
                    >
                      {mostrarClave ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {errorClave && (
                  <p
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
                  >
                    {errorClave}
                  </p>
                )}

                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-asr-marino px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#002a52] focus:ring-2 focus:ring-asr-marino/35 focus:outline-none"
                >
                  Ingresar
                </button>
              </form>
            )}
          </div>
        </article>
      </div>
    </section>
  )
}
