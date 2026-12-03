import React from "react";
import { CalendarDays, Music, PlusCircle } from "lucide-react";

export function ClassicWelcome({
  songCount,
  explore,
  services,
  create,
}: {
  songCount: number;
  explore: () => void;
  services: () => void;
  create?: () => void;
}) {
  return (
    <section className="classicSurface relative overflow-hidden rounded-3xl border border-slate-800 bg-linear-to-br from-slate-900 via-[#0f172a] to-[#020617] p-6 text-white shadow-xl sm:p-10">
      <div
        className="pointer-events-none absolute inset-y-0 right-0 flex w-full items-center justify-end overflow-hidden pr-4 opacity-30 sm:w-1/2 sm:pr-12 sm:opacity-75"
        aria-hidden="true"
      >
        <div className="relative flex h-72 w-72 items-center justify-center sm:h-96 sm:w-96">
          <div className="absolute inset-0 rounded-full bg-indigo-500/15 blur-3xl" />
          <span className="rotate-[-12deg] text-8xl font-serif text-indigo-300/40 sm:text-9xl">
            𝄞
          </span>
          <span className="absolute right-10 top-10 text-3xl text-indigo-200/50">
            ♫
          </span>
          <span className="absolute bottom-12 right-20 text-4xl text-indigo-300/50">
            ♪
          </span>
        </div>
      </div>
      <div className="relative z-10 max-w-2xl space-y-4">
        <span className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800/90 px-3 py-1 text-2xs font-extrabold tracking-wider text-indigo-300">
          <span className="h-2 w-2 rounded-full bg-indigo-400" /> SONORAMA ·
          CANCIONERO DIGITAL
        </span>
        <h2 className="text-3xl leading-tight font-black tracking-tight text-white sm:text-5xl">
          Todo para tu alabanza,
          <br />
          <span className="text-indigo-300">en la tonalidad perfecta.</span>
        </h2>
        <p className="max-w-lg text-xs leading-relaxed font-medium text-slate-300 sm:text-sm">
          Acordes cifrados, transposición y repertorios de cultos con proyección
          y seguimiento en vivo.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            className="flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3 text-xs font-bold text-white hover:bg-indigo-700 sm:text-sm"
            onClick={explore}
          >
            <Music className="h-4 w-4" /> Explorar{" "}
            {songCount === 1 ? "1 canción" : songCount + " canciones"}
          </button>
          <button
            className="flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-800/90 px-4 py-3 text-xs font-bold text-white hover:bg-slate-750 sm:text-sm"
            onClick={services}
          >
            <CalendarDays className="h-4 w-4 text-indigo-300" /> Ver cultos
          </button>
          {create && (
            <button
              className="flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-800/60 px-4 py-3 text-xs font-bold text-white hover:bg-slate-750 sm:text-sm"
              onClick={create}
            >
              <PlusCircle className="h-4 w-4 text-indigo-300" /> Nueva canción
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
