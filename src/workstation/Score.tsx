import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Eye,
  Music2,
  Monitor,
  Minus,
  Plus,
  Maximize2,
  Download,
  Upload,
} from "lucide-react";
import { MidiPanel } from "./midi";
import { Dialog } from "./dialog";
import {
  fold,
  keys,
  songCategory,
  songCategories,
  uid,
  type Score,
} from "./model";
import { readChart, writeChart, publicSlides, type Section } from "./chart";
import { displayChord, pitchOf, type Notation } from "./harmony";
import { getSemitoneDifference, transposeChord } from "../utils/transposer";
import { Metronome, Player } from "./transport";
import { download } from "./storage";
import type { Frame } from "./output";
import { churchApi } from "./church-client";
import { SectionHeading } from "./SectionHeading";
export function Sheet({
  sections,
  delta = 0,
  musicalKey = "C",
  notation = "Americana",
  flat = false,
  lyrics = false,
}: {
  sections: Section[];
  delta?: number;
  musicalKey?: string;
  notation?: Notation;
  flat?: boolean;
  lyrics?: boolean;
}) {
  return (
    <div className="sheet">
      {sections.map((s, i) => (
        <section key={i} id={"section-" + i}>
          <h3>{s.name}</h3>
          {s.lines.map((line, j) => (
            <div className="lyricLine" key={j}>
              {line.map((t, k) => (
                <span className="syllable" key={k}>
                  {!lyrics && (
                    <b>
                      {t.chord
                        ? displayChord(
                            t.chord,
                            delta,
                            musicalKey,
                            notation,
                            flat,
                          )
                        : "\u00a0"}
                    </b>
                  )}
                  <span>{t.text || "\u00a0"}</span>
                </span>
              ))}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
export function Editor({
  song,
  churchId,
  space,
  songs,
  save,
  close,
  shared = false,
}: {
  song?: Score;
  churchId?: string;
  space: string;
  songs: Score[];
  save: (s: Score) => Promise<void>;
  close: () => void;
  shared?: boolean;
}) {
  const id = "sonorama.draft." + space + "." + (song?.id || "new");
  const base = {
    title: song?.title || "",
    artist: song?.artist || "",
    category: song?.category || "",
    key: song?.key || "C",
    bpm: song?.bpm || 84,
    meter: song?.meter || "4/4",
    source: song?.source || "",
    rights: song?.rights || "",
    notes: song?.notes || "",
    raw: song ? writeChart(song.sections) : "",
  };
  const [draft, set] = useState(() => {
      if (shared) return base;
      try {
        const d = JSON.parse(localStorage.getItem(id) || "null");
        return d?.version === (song?.version || 0)
          ? { ...base, ...d.value }
          : base;
      } catch {
        return base;
      }
    }),
    [error, setError] = useState(""),
    [chord, setChord] = useState("G"),
    [section, setSection] = useState("Coro");
  const field = useRef<HTMLTextAreaElement>(null);
  const [ai, setAI] = useState<boolean>();
  const [permission, setPermission] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [transcribed, setTranscribed] = useState(false);
  useEffect(() => {
    let active = true;
    void churchApi
      .features()
      .then((features) => {
        if (active) setAI(features.songSearch);
      })
      .catch(() => {
        if (active) setAI(false);
      });
    return () => {
      active = false;
    };
  }, []);
  function importChart(raw: string, filename: string) {
    const parsed = readChart(raw);
    set((draft) => ({
      ...draft,
      raw,
      title: parsed.title || draft.title || filename.replace(/\.[^.]+$/, ""),
      artist: parsed.artist || draft.artist,
      key: pitchOf(parsed.key.replace(/m$/, "")) >= 0 ? parsed.key : draft.key,
      bpm: parsed.tempo ?? draft.bpm,
      meter: parsed.meter ?? draft.meter,
      source: draft.source || filename,
    }));
    setError("");
  }
  useEffect(() => {
    if (shared) return;
    try {
      localStorage.setItem(
        id,
        JSON.stringify({ version: song?.version || 0, value: draft }),
      );
    } catch {
      setError(
        "El borrador no cabe en el almacenamiento. Guarda la canción antes de salir.",
      );
    }
  }, [draft, id, shared]);
  const duplicates = songs.filter(
    (x) => x.id !== song?.id && fold(x.title) === fold(draft.title),
  );
  let parsed: ReturnType<typeof readChart> | undefined,
    syntax = "";
  try {
    parsed = readChart(draft.raw);
  } catch (e) {
    syntax = (e as Error).message;
  }
  function update(k: keyof typeof base, v: string | number) {
    set((d) => ({ ...d, [k]: v }));
  }
  function insert(text: string) {
    const el = field.current!;
    const at = el.selectionStart;
    update(
      "raw",
      draft.raw.slice(0, at) + text + draft.raw.slice(el.selectionEnd),
    );
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(at + text.length, at + text.length);
    });
  }
  return (
    <Dialog
      title={song ? "Editar canción" : "Nueva canción"}
      close={close}
      wide
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!parsed?.sections.length) {
            setError(syntax || "Escribe al menos una línea.");
            return;
          }
          try {
            await save({
              id: song?.id || uid(),
              title: draft.title.trim(),
              artist: draft.artist.trim(),
              category: songCategory(draft.category),
              key: draft.key,
              bpm: +draft.bpm,
              meter: draft.meter,
              meterSuggested:
                song?.meterSuggested && song.meter === draft.meter
                  ? true
                  : undefined,
              source: draft.source.trim(),
              rights: draft.rights.trim(),
              notes: [draft.notes, ...parsed.comments]
                .filter(Boolean)
                .join("\n"),
              sections: parsed.sections,
              version: (song?.version || 0) + 1,
            });
            if (!shared) {
              try {
                localStorage.removeItem(id);
              } catch {}
            }
            close();
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        <div className="formGrid">
          <label>
            Título
            <input
              required
              autoFocus
              maxLength={160}
              value={draft.title}
              onChange={(e) => update("title", e.target.value)}
            />
          </label>
          <label>
            Autor o intérprete
            <input
              value={draft.artist}
              onChange={(e) => update("artist", e.target.value)}
            />
          </label>
        </div>
        {duplicates.length > 0 && (
          <p className="message" role="status">
            Ya existe una canción con este título. Puedes guardar una versión
            independiente.
          </p>
        )}
        <div className="row">
          <label>
            Categoría
            <select
              value={draft.category}
              onChange={(e) => update("category", e.target.value)}
            >
              <option value="">Sin categoría</option>
              {songCategories.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </label>
          <label>
            Tonalidad original
            <select
              value={draft.key}
              onChange={(e) => update("key", e.target.value)}
            >
              {Array.from(new Set([...keys, draft.key])).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            BPM
            <input
              type="number"
              required
              min="30"
              max="300"
              value={draft.bpm}
              onChange={(e) => update("bpm", e.target.value)}
            />
          </label>
          <label>
            Compás
            <select
              value={draft.meter}
              onChange={(e) => update("meter", e.target.value)}
            >
              {["2/4", "3/4", "4/4", "5/4", "6/8", "7/8", "9/8", "12/8"].map(
                (m) => (
                  <option key={m}>{m}</option>
                ),
              )}
            </select>
          </label>
        </div>
        <div className="row">
          <label>
            Acorde
            <input
              value={chord}
              maxLength={20}
              onChange={(e) => setChord(e.target.value)}
            />
          </label>
          <button type="button" onClick={() => insert("[" + chord + "]")}>
            <Plus /> Acorde
          </button>
          <label>
            Sección
            <select
              value={section}
              onChange={(e) => setSection(e.target.value)}
            >
              {["Verso", "Coro", "Pre-coro", "Puente", "Intro", "Final"].map(
                (s) => (
                  <option key={s}>{s}</option>
                ),
              )}
            </select>
          </label>
          <button type="button" onClick={() => insert("\n[" + section + "]\n")}>
            <Plus /> Sección
          </button>
        </div>
        <label>
          Letra y acordes
          <textarea
            ref={field}
            rows={7}
            required
            placeholder="Escribe la letra. Coloca el cursor sobre una palabra para insertar su acorde."
            value={draft.raw}
            onChange={(e) => update("raw", e.target.value)}
          />
        </label>
        <label className="fileButton">
          <Upload />
          Importar ChordPro o texto
          <input
            type="file"
            accept=".cho,.chopro,.pro,.txt,.chordpro"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                if (f.size > 1000000) throw Error("El archivo supera 1 MB.");
                importChart(await f.text(), f.name);
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          />
        </label>
        <details>
          <summary>Transcribir foto con IA</summary>
          <p>
            Gemini recibe la foto y extrae la letra y los símbolos de acordes
            visibles al editor.
          </p>
          {ai === false && (
            <p>La transcripción necesita Gemini configurado en el servidor.</p>
          )}
          <label>
            <input
              type="checkbox"
              checked={permission}
              onChange={(e) => setPermission(e.target.checked)}
            />
            Tengo permiso para utilizar y enviar este arreglo.
          </label>
          <label>
            Foto del arreglo (JPEG o PNG, máximo 1 MB)
            <input
              type="file"
              accept="image/jpeg,image/png"
              disabled={!ai || !permission || transcribing}
              onChange={async (event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (!file) return;
                setTranscribed(false);
                if (file.size > 1_000_000) {
                  setError("La foto supera 1 MB.");
                  return;
                }
                setTranscribing(true);
                setError("");
                try {
                  const image = await new Promise<string>((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onerror = () =>
                      reject(Error("No se pudo leer la foto."));
                    reader.onload = () => resolve(String(reader.result));
                    reader.readAsDataURL(file);
                  });
                  const result = await churchApi.transcribeSong(
                    image,
                    churchId,
                  );
                  importChart(result.chart, file.name);
                  setTranscribed(true);
                } catch (error) {
                  setError((error as Error).message);
                } finally {
                  setTranscribing(false);
                }
              }}
            />
          </label>
          {transcribing && <p role="status">Transcribiendo imagen…</p>}
          {transcribed && (
            <p role="status">
              Revisa la letra y los acordes extraídos antes de guardar.
            </p>
          )}
        </details>
        {syntax && <p role="alert">{syntax}</p>}
        {parsed && (
          <details>
            <summary>Vista previa del atril</summary>
            <Sheet sections={parsed.sections} />
          </details>
        )}
        <div className="formGrid">
          <label>
            Procedencia
            <input
              value={draft.source}
              onChange={(e) => update("source", e.target.value)}
              placeholder="Archivo propio o fuente"
            />
          </label>
          <label>
            Derechos de uso
            <input
              required
              value={draft.rights}
              onChange={(e) => update("rights", e.target.value)}
              placeholder="Ej. Composición propia"
            />
          </label>
        </div>
        <label>
          {shared ? "Notas privadas de dirección" : "Notas privadas"}
          <textarea
            rows={2}
            value={draft.notes}
            onChange={(e) => update("notes", e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" onClick={close}>
            {shared ? "Cerrar editor" : "Cerrar con borrador"}
          </button>
          <button className="primary">Guardar canción</button>
        </footer>
      </form>
    </Dialog>
  );
}
type ReaderProps = {
  song: Score;
  sounding: string;
  space: string;
  instrument: string;
  back: () => void;
  next?: () => void;
  prev?: () => void;
  project?: (f: Frame) => void;
  practice?: () => void;
  practiced?: boolean;
  liveFragment?: number;
  favorite?: boolean;
  toggleFavorite?: () => void;
  cueSequence?: number;
};
export function Reader({
  song,
  sounding,
  space,
  instrument,
  back,
  next,
  prev,
  project,
  practice,
  practiced,
  liveFragment,
  favorite,
  toggleFavorite,
  cueSequence,
}: ReaderProps) {
  const [prefs] = useState(() => {
    try {
      const p = JSON.parse(
        localStorage.getItem("sonorama.reader." + space) || "{}",
      );
      return {
        size:
          Number.isInteger(p.size) && p.size >= 16 && p.size <= 40
            ? p.size
            : 23,
        chSize:
          Number.isInteger(p.chSize) && p.chSize >= 60 && p.chSize <= 115
            ? p.chSize
            : 70,
        notation: ["Americana", "Latina", "Nashville", "Romana"].includes(
          p.notation,
        )
          ? (p.notation as Notation)
          : ("Americana" as Notation),
        cols: p.cols === 2 ? 2 : 1,
      };
    } catch {
      return {
        size: 23,
        chSize: 70,
        notation: "Americana" as Notation,
        cols: 1,
      };
    }
  });
  const [personalOverride, setPersonal] = useState<string>(),
    [capo, setCapo] = useState(0),
    [size, setSize] = useState(prefs.size),
    [chSize, setChSize] = useState(prefs.chSize),
    [notation, setNotation] = useState<Notation>(prefs.notation),
    [flats, setFlats] = useState(sounding.includes("b")),
    [focus, setFocus] = useState(false),
    [lyrics, setLyrics] = useState(/voz|cantante|corista/i.test(instrument)),
    [slide, setSlide] = useState(0),
    [speed, setSpeed] = useState(0),
    [cols, setCols] = useState(prefs.cols),
    [msg, setMsg] = useState("");
  const area = useRef<HTMLDivElement>(null),
    wake = useRef<WakeLockSentinel | null>(null);
  useEffect(() => {
    try {
      localStorage.setItem(
        "sonorama.reader." + space,
        JSON.stringify({ size, chSize, notation, cols }),
      );
    } catch {}
  }, [space, size, chSize, notation, cols]);
  const personal = personalOverride ?? sounding;
  const slideList = publicSlides(song.sections);
  const activeSlide = Math.min(slide, Math.max(0, slideList.length - 1));
  const liveSection =
    liveFragment === undefined ? undefined : slideList[liveFragment]?.section;
  useEffect(() => {
    if (!liveSection) return;
    const index = song.sections.findIndex(
      (section) => section.name === liveSection,
    );
    if (index >= 0)
      document
        .getElementById("section-" + index)
        ?.scrollIntoView({ block: "nearest" });
  }, [cueSequence, liveSection]);
  const delta = getSemitoneDifference(song.key, personal) - capo;
  const shape = transposeChord(personal, -capo, flats);
  useEffect(() => {
    if (!speed) return;
    const id = setInterval(() => area.current?.scrollBy(0, speed), 60);
    return () => clearInterval(id);
  }, [speed]);
  useEffect(
    () => () => {
      void wake.current?.release();
    },
    [],
  );
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if (
        (e.target as HTMLElement)?.closest(
          "input,select,textarea,button,dialog",
        )
      )
        return;
      if (e.key === "ArrowRight" && next) {
        e.preventDefault();
        next();
      }
      if (e.key === "ArrowLeft" && prev) {
        e.preventDefault();
        prev();
      }
      if (e.key === "Escape") setFocus(false);
      if (e.key === "PageDown" || e.key === "PageUp") {
        e.preventDefault();
        area.current?.scrollBy(
          0,
          (e.key === "PageUp" ? -1 : 1) * area.current.clientHeight * 0.8,
        );
      }
    }
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [next, prev]);
  return (
    <article className={"reader" + (focus ? " focused" : "")}>
      <div className="sectionHead">
        <button onClick={back}>
          <ArrowLeft /> Volver
        </button>
        <button onClick={() => setFocus(!focus)}>
          <Maximize2 />
          {focus ? "Salir del atril" : "Lectura sin distracciones"}
        </button>
        {toggleFavorite && (
          <button aria-pressed={favorite} onClick={toggleFavorite}>
            {favorite ? "Quitar de favoritos" : "Guardar en favoritos"}
          </button>
        )}
      </div>
      <SectionHeading
        icon={Music2}
        title={song.title}
        description={
          <>
            {song.artist && song.artist + " · "}Tono del repertorio{" "}
            <strong>{sounding}</strong> · {song.bpm} BPM · {song.meter}
          </>
        }
      />
      {liveSection && (
        <p className="message" role="status">
          Indicación de dirección · {liveSection}
        </p>
      )}
      <div className="controls">
        <button
          aria-label="Bajar medio tono"
          onClick={() => setPersonal(transposeChord(personal, -1, flats))}
        >
          <Minus />
        </button>
        <label>
          Tono personal
          <select
            value={personal}
            onChange={(e) => setPersonal(e.target.value)}
          >
            {Array.from(new Set([...keys, personal])).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <button
          aria-label="Subir medio tono"
          onClick={() => setPersonal(transposeChord(personal, 1, flats))}
        >
          <Plus />
        </button>
        <button
          onClick={() => {
            setPersonal(song.key);
            setCapo(0);
          }}
        >
          Tono original
        </button>
        {personal !== sounding && (
          <button onClick={() => setPersonal(undefined)}>
            Seguir tono del repertorio
          </button>
        )}
        <button onClick={() => setLyrics(!lyrics)}>
          <Eye />
          {lyrics ? "Ver acordes" : "Solo letra"}
        </button>
      </div>
      <details>
        <summary>Ajustes de lectura</summary>
        <div className="row">
          <label>
            Letra
            <input
              type="range"
              min="16"
              max="40"
              value={size}
              onChange={(e) => setSize(+e.target.value)}
            />
          </label>
          <label>
            Acordes
            <input
              type="range"
              min="60"
              max="115"
              value={chSize}
              onChange={(e) => setChSize(+e.target.value)}
            />
          </label>
          <label>
            Cejilla
            <select value={capo} onChange={(e) => setCapo(+e.target.value)}>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i}>{i}</option>
              ))}
            </select>
          </label>
          <label>
            Notación
            <select
              value={notation}
              onChange={(e) => setNotation(e.target.value as Notation)}
            >
              {["Americana", "Latina", "Nashville", "Romana"].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            Columnas
            <select value={cols} onChange={(e) => setCols(+e.target.value)}>
              <option>1</option>
              <option>2</option>
            </select>
          </label>
          <label>
            Desplazamiento (0 = pausa)
            <input
              type="range"
              min="0"
              max="8"
              value={speed}
              onChange={(e) => setSpeed(+e.target.value)}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={flats}
              onChange={(e) => setFlats(e.target.checked)}
            />{" "}
            Preferir bemoles
          </label>
          {"wakeLock" in navigator && (
            <button
              onClick={async () => {
                try {
                  wake.current = await navigator.wakeLock.request("screen");
                  setMsg("Pantalla encendida durante la lectura.");
                } catch {
                  setMsg(
                    "El dispositivo no permitió mantener la pantalla encendida.",
                  );
                }
              }}
            >
              Mantener pantalla encendida
            </button>
          )}
        </div>
      </details>
      <details>
        <summary>Ir a sección</summary>
        <div className="row">
          {song.sections.map((section, i) => (
            <button
              key={i}
              onClick={() =>
                document
                  .getElementById("section-" + i)
                  ?.scrollIntoView({ block: "nearest" })
              }
            >
              {section.name}
            </button>
          ))}
        </div>
      </details>
      {capo > 0 && (
        <small>
          Posiciones de {shape} · Cejilla en {capo}
        </small>
      )}
      <div
        className="paper"
        ref={area}
        style={
          {
            fontSize: size,
            "--chord-size": chSize + "%",
            columnCount: cols,
          } as React.CSSProperties
        }
      >
        <Sheet
          sections={song.sections}
          delta={delta}
          musicalKey={shape}
          notation={notation}
          flat={flats}
          lyrics={lyrics}
        />
      </div>
      <div className="sectionHead">
        <div className="row">
          <button aria-label="Canción anterior" disabled={!prev} onClick={prev}>
            <ChevronLeft />
          </button>
          <button
            aria-label="Siguiente canción"
            disabled={!next}
            onClick={next}
          >
            <ChevronRight />
          </button>
        </div>
        {practice && (
          <button onClick={practice}>
            {practiced ? "Practicada ✓" : "Marcar como practicada"}
          </button>
        )}
      </div>
      {!focus && (
        <>
          {project && (
            <div className="tool">
              <h3>
                <Monitor /> Proyección de letra
              </h3>
              {slideList.length > 0 ? (
                <>
                  <label>
                    Fragmento público
                    <select
                      value={activeSlide}
                      onChange={(e) => setSlide(+e.target.value)}
                    >
                      {slideList.map((s, i) => (
                        <option key={i} value={i}>
                          {i + 1} · {s.section} · {s.lines[0]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <blockquote>
                    {slideList[activeSlide].lines.join("\n")}
                  </blockquote>
                  <button
                    onClick={() =>
                      project({ lines: slideList[activeSlide].lines })
                    }
                  >
                    <Monitor /> Proyectar fragmento
                  </button>
                </>
              ) : (
                <p>Esta canción solo tiene acordes.</p>
              )}
            </div>
          )}
          <details>
            <summary>Control por pedal o MIDI</summary>
            <MidiPanel
              onAction={(action) => {
                if (action === "next") next?.();
                else if (action === "prev") prev?.();
                else if (area.current)
                  area.current.scrollBy(
                    0,
                    (action === "down" ? 1 : -1) *
                      area.current.clientHeight *
                      0.8,
                  );
              }}
            />
          </details>
          <div className="toolGrid">
            <Metronome initial={song.bpm} meter={song.meter} />
            <Player storageKey={space + ":" + song.id} />
          </div>
          {song.notes && (
            <div className="tool">
              <h3>Notas privadas</h3>
              <p>{song.notes}</p>
            </div>
          )}
          <button
            onClick={() =>
              download(
                song.title + ".cho",
                "{title: " +
                  song.title +
                  "}\n{artist: " +
                  song.artist +
                  "}\n{key: " +
                  song.key +
                  "}\n" +
                  writeChart(song.sections),
              )
            }
          >
            <Download /> Exportar ChordPro
          </button>
        </>
      )}
      {msg && <p role="status">{msg}</p>}
    </article>
  );
}
