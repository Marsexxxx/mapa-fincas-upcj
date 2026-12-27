import { useState } from 'react'
import FiltroCandidatos from './components/FiltroCandidatos'
import MapaOperativo from './components/MapaOperativo'

const PESTANAS = [
  { id: 'guia', label: 'Guía de Fincas' },
  { id: 'candidatos', label: 'Pre-filtro Candidatos' },
]

export default function App() {
  const [pestanaActiva, setPestanaActiva] = useState('guia')

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 text-slate-900">
      <header className="border-b border-emerald-900 bg-emerald-950 text-white shadow-sm">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-700/80 bg-emerald-900 text-emerald-100">
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 21s-6-5.686-6-10a6 6 0 1112 0c0 4.314-6 10-6 10z"
                  />
                  <circle cx="12" cy="11" r="2.5" />
                </svg>
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-white sm:text-xl">
                  Mapa Operativo de Fincas - UPCJ
                </h1>
                <p className="text-xs text-emerald-200/90 sm:text-sm">
                  Consulta de corredores operativos y pre-filtro geográfico
                </p>
              </div>
            </div>

            <nav
              className="inline-flex w-full rounded-xl border border-emerald-800/80 bg-emerald-900/70 p-1 md:w-auto"
              role="tablist"
              aria-label="Secciones de la aplicación"
            >
              {PESTANAS.map((pestana) => {
                const activa = pestanaActiva === pestana.id
                return (
                  <button
                    key={pestana.id}
                    type="button"
                    role="tab"
                    aria-selected={activa}
                    onClick={() => setPestanaActiva(pestana.id)}
                    className={`flex-1 rounded-lg px-4 py-2 text-xs font-semibold transition-colors sm:text-sm md:flex-initial ${
                      activa
                        ? 'bg-white text-emerald-950 shadow-xs'
                        : 'text-emerald-100 hover:bg-emerald-800/60 hover:text-white'
                    }`}
                  >
                    {pestana.label}
                  </button>
                )
              })}
            </nav>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
        {pestanaActiva === 'guia' ? <MapaOperativo /> : <FiltroCandidatos />}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-3 text-xs text-slate-500 sm:flex-row sm:px-6">
          <span>UPCJ · Operaciones y Recursos Humanos</span>
          <span>Cartografía base OpenStreetMap y Esri World Imagery</span>
        </div>
      </footer>
    </div>
  )
}
