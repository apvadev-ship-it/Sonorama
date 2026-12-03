import React, { useEffect, useRef, useState } from "react";
import { Play, Pause, Headphones, Upload, Timer } from "lucide-react";
import { audioFile } from "./storage";
export function Metronome({
  initial = 84,
  meter = "4/4",
}: {
  initial?: number;
  meter?: string;
}) {
  const [bpm, setBpm] = useState(initial),
    [count, setCount] = useState(Number(meter.split("/")[0]) || 4),
    [playing, setPlaying] = useState(false),
    [beat, setBeat] = useState(-1),
    [volume, setVolume] = useState(0.45),
    [error, setError] = useState(""),
    [sub, setSub] = useState(1),
    [sound, setSound] = useState("Suave");
  const config = useRef({ bpm, count, volume, sub, sound });
  config.current = { bpm, count, volume, sub, sound };
  const taps = useRef<number[]>([]);
  const context = useRef<AudioContext | null>(null);
  useEffect(
    () => () => {
      void context.current?.close();
    },
    [],
  );
  useEffect(() => {
    const ctx = context.current;
    if (!playing || !ctx) return;
    let next = ctx.currentTime + 0.06,
      step = 0;
    const timers = new Set<number>();
    const sounds = new Set<OscillatorNode>();
    function schedule() {
      while (next < ctx!.currentTime + 0.14) {
        if (next < ctx!.currentTime) next = ctx!.currentTime + 0.02;
        const { bpm, count, volume, sub, sound } = config.current;
        const current = Math.floor(step / sub) % count,
          accent = step % sub === 0,
          osc = ctx!.createOscillator(),
          gain = ctx!.createGain();
        osc.type = sound === "Marcado" ? "triangle" : "sine";
        osc.frequency.value =
          accent && current === 0 ? 1320 : accent ? 860 : 650;
        gain.gain.setValueAtTime(
          Math.max(0.0002, volume * (accent ? 0.25 : 0.1)),
          next,
        );
        gain.gain.exponentialRampToValueAtTime(0.0001, next + 0.04);
        osc.connect(gain).connect(ctx!.destination);
        sounds.add(osc);
        osc.onended = () => {
          osc.disconnect();
          gain.disconnect();
          sounds.delete(osc);
        };
        osc.start(next);
        osc.stop(next + 0.05);
        const id = window.setTimeout(
          () => {
            timers.delete(id);
            setBeat(current);
          },
          Math.max(0, (next - ctx!.currentTime) * 1000),
        );
        timers.add(id);
        next += 60 / bpm / sub;
        step++;
      }
    }
    schedule();
    const interval = setInterval(schedule, 25);
    return () => {
      clearInterval(interval);
      timers.forEach(clearTimeout);
      sounds.forEach((s) => s.stop());
      setBeat(-1);
    };
  }, [playing]);
  async function toggle() {
    try {
      if (playing) {
        setPlaying(false);
        return;
      }
      context.current ??= new AudioContext();
      await context.current.resume();
      setError("");
      setPlaying(true);
    } catch {
      setError(
        "El dispositivo no pudo iniciar el audio. Comprueba la salida de sonido.",
      );
    }
  }
  function tap() {
    const t = performance.now();
    if (t - (taps.current.at(-1) || 0) > 2000) taps.current = [];
    taps.current = [...taps.current, t].slice(-6);
    if (taps.current.length > 1)
      setBpm(
        Math.max(
          30,
          Math.min(
            300,
            Math.round(
              (60000 * (taps.current.length - 1)) / (t - taps.current[0]),
            ),
          ),
        ),
      );
  }
  return (
    <section className="tool">
      <h3>
        <Timer /> Metrónomo
      </h3>
      <div className="row">
        <button
          onClick={toggle}
          aria-label={playing ? "Detener metrónomo" : "Iniciar metrónomo"}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <label>
          BPM
          <input
            type="number"
            min="30"
            max="300"
            value={bpm}
            onChange={(e) =>
              setBpm(Math.max(30, Math.min(300, +e.target.value || 30)))
            }
          />
        </label>
        <label>
          Pulsos
          <select value={count} onChange={(e) => setCount(+e.target.value)}>
            {[2, 3, 4, 5, 6, 7, 8, 9, 12].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <button onClick={tap}>Marcar tempo</button>
      </div>
      <div className="beats" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => (
          <i key={i} className={beat === i ? "on" : ""} />
        ))}
      </div>
      <details>
        <summary>Sonido y subdivisión</summary>
        <div className="row">
          <label>
            Subdivisión
            <select value={sub} onChange={(e) => setSub(+e.target.value)}>
              <option value="1">Pulso</option>
              <option value="2">Corcheas</option>
              <option value="3">Tresillos</option>
              <option value="4">Semicorcheas</option>
            </select>
          </label>
          <label>
            Sonido
            <select value={sound} onChange={(e) => setSound(e.target.value)}>
              <option>Suave</option>
              <option>Marcado</option>
            </select>
          </label>
        </div>
      </details>
      <label>
        Volumen
        <input
          type="range"
          min="0"
          max="1"
          step=".01"
          value={volume}
          onChange={(e) => setVolume(+e.target.value)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
export function Player({ storageKey }: { storageKey: string }) {
  const [url, setUrl] = useState(""),
    [error, setError] = useState(""),
    [rate, setRate] = useState(1),
    [a, setA] = useState<number | null>(null),
    [b, setB] = useState<number | null>(null),
    [version, setVersion] = useState(0);
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    let active = true,
      src = "";
    setUrl("");
    setA(null);
    setB(null);
    audioFile(storageKey)
      .then((blob) => {
        if (active && blob) {
          src = URL.createObjectURL(blob);
          setUrl(src);
        }
      })
      .catch(() => setError("No se pudo abrir el audio."));
    return () => {
      active = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [storageKey, version]);
  return (
    <section className="tool">
      <h3>
        <Headphones /> Audio de ensayo
      </h3>
      {url && (
        <>
          <audio
            aria-label="Audio de ensayo"
            controls
            src={url}
            ref={audio}
            onLoadedMetadata={() => {
              if (audio.current) audio.current.playbackRate = rate;
            }}
            onError={() =>
              setError(
                "El reproductor no reconoce este formato. Prueba un MP3.",
              )
            }
            onTimeUpdate={() => {
              if (
                audio.current &&
                a !== null &&
                b !== null &&
                audio.current.currentTime >= b
              )
                audio.current.currentTime = a;
            }}
          />
          <div className="row">
            <label>
              Velocidad
              <select
                value={rate}
                onChange={(e) => {
                  setRate(+e.target.value);
                  if (audio.current)
                    audio.current.playbackRate = +e.target.value;
                }}
              >
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((v) => (
                  <option key={v} value={v}>
                    {v}×
                  </option>
                ))}
              </select>
            </label>
            <button
              onClick={() => {
                setA(audio.current?.currentTime || 0);
                setB(null);
              }}
            >
              Inicio A {a?.toFixed(1)}
            </button>
            <button
              disabled={a === null}
              onClick={() => {
                const now = audio.current?.currentTime || 0;
                if (now > (a ?? 0)) setB(now);
                else setError("Marca el final después del inicio.");
              }}
            >
              Fin B {b?.toFixed(1)}
            </button>
            {a !== null && (
              <button
                onClick={() => {
                  setA(null);
                  setB(null);
                }}
              >
                Quitar bucle
              </button>
            )}
          </div>
        </>
      )}
      <label className="fileButton">
        <Upload />
        {url ? "Cambiar audio autorizado" : "Adjuntar audio autorizado"}
        <input
          type="file"
          accept="audio/*"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              await audioFile(storageKey, f);
              setError("");
              setVersion((n) => n + 1);
            } catch {
              setError("No se pudo guardar el audio en este dispositivo.");
            }
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
