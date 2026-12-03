import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Monitor, Music2 } from "lucide-react";
import { publicSlides } from "./chart";
import type { Service, Entry } from "./model";
import type { Frame } from "./output";

export function Live({
  service,
  open,
  project,
  cue,
  end,
}: {
  service: Service;
  open: (entry: Entry) => void;
  project: (frame: Frame) => void;
  cue?: (entry: Entry, fragment: number) => Promise<void>;
  end?: () => void;
}) {
  const [active, setActive] = useState(""),
    [index, setIndex] = useState(0);
  const entry =
    service.entries.find((item) => item.id === active) ?? service.entries[0];
  const slides = useMemo(
    () => (entry ? publicSlides(entry.score.sections) : []),
    [entry],
  );
  const position = Math.min(index, Math.max(0, slides.length - 1));
  const frame = slides[position];
  const nextSong = service.entries[service.entries.indexOf(entry) + 1];
  if (!entry) return null;
  return (
    <div className="toolGrid liveGrid">
      <section className="tool">
        <h3>
          <Music2 />
          Orden del culto
        </h3>
        {service.entries.map((item) => (
          <button
            className={"result " + (item === entry ? "selected" : "")}
            key={item.id}
            aria-pressed={item === entry}
            onClick={() => {
              setActive(item.id);
              setIndex(0);
            }}
          >
            <strong>{item.score.title}</strong>
            <small>
              {item.key} · {item.score.bpm} BPM
            </small>
          </button>
        ))}
        <p>
          {nextSong
            ? "Sigue " + nextSong.score.title
            : "Última canción del culto"}
        </p>
        <button onClick={() => open(entry)}>Abrir atril</button>
      </section>
      <section className="tool">
        <h3>
          <Monitor />
          Vista previa pública
        </h3>
        {frame ? (
          <>
            <label>
              Fragmento
              <select
                value={position}
                onChange={(e) => setIndex(+e.target.value)}
              >
                {slides.map((s, i) => (
                  <option key={i} value={i}>
                    {i + 1} · {s.section}
                  </option>
                ))}
              </select>
            </label>
            <blockquote>{frame.lines.join("\n")}</blockquote>
            <div className="row">
              <button
                aria-label="Fragmento anterior"
                disabled={position === 0}
                onClick={() => setIndex(position - 1)}
              >
                <ChevronLeft />
              </button>
              <button
                aria-label="Siguiente fragmento"
                disabled={position === slides.length - 1}
                onClick={() => setIndex(position + 1)}
              >
                <ChevronRight />
              </button>
              <button
                className="liveButton"
                onClick={() => project({ lines: frame.lines })}
              >
                Proyectar fragmento
              </button>
              {cue && (
                <button onClick={() => void cue(entry, position)}>
                  Enviar al equipo
                </button>
              )}
              {end && <button onClick={end}>Cerrar seguimiento en vivo</button>}
            </div>
          </>
        ) : (
          <p>Esta canción solo tiene acordes.</p>
        )}
      </section>
    </div>
  );
}
