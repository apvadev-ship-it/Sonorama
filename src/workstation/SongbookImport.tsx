import React, { useEffect, useState } from "react";
import { Camera, Check, FileText, Sparkles } from "lucide-react";
import { churchApi, ChurchError } from "./church-client";
import { readChart } from "./chart";
import { Dialog } from "./dialog";
import { fold, keys, uid, validDesk, seed, type Score } from "./model";

type Draft = {
  id: string;
  raw: string;
  title: string;
  artist: string;
  key: string;
  bpm: number | "";
  meter: string;
  selected: boolean;
};

const signature = (title: string, artist: string) =>
  JSON.stringify([fold(title), fold(artist)]);
const titleMarker = String.raw`^\{(?:title|t)\s*:`;
function fromChart(raw: string): Draft {
  const chart = readChart(raw);
  if (!chart.title.trim() || !chart.sections.length)
    throw Error("Cada canción necesita título y contenido.");
  return {
    id: uid(),
    raw,
    title: chart.title.trim(),
    artist: chart.artist.trim(),
    key: keys.includes(chart.key) ? chart.key : "",
    bpm: chart.tempo ?? "",
    meter: chart.meter ?? "",
    selected: true,
  };
}
export function splitSongbook(raw: string) {
  const text = raw.trim();
  if (!new RegExp(titleMarker, "i").test(text)) return [];
  const charts = text.split(new RegExp("(?=" + titleMarker + ")", "im"));
  if (charts.length > 25) throw Error("Importa hasta 25 canciones por lote.");
  return charts.map(fromChart);
}
async function fileData(file: File) {
  if (file.size > 1_000_000) {
    const image = await createImageBitmap(file);
    try {
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 2000 / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw Error("No se pudo preparar la foto.");
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.87, 0.72, 0.58]) {
        const data = canvas.toDataURL("image/jpeg", quality);
        if (data.length < 1_333_350) return data;
      }
      throw Error(
        "La foto es demasiado grande. Recorta la página e intenta de nuevo.",
      );
    } finally {
      image.close();
    }
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error("No se pudo leer " + file.name));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

function validPhotos(files: File[]) {
  return (
    files.length <= 3 &&
    files.every(
      (file) =>
        file.size <= 15_000_000 &&
        ["image/jpeg", "image/png"].includes(file.type),
    )
  );
}
const photoError =
  "Elige hasta tres fotos JPEG o PNG de máximo 15 MB cada una.";

export function SongbookImport({
  initialFiles,
  churchId,
  songs,
  add,
  close,
  openCenter,
  openCatalog,
}: {
  initialFiles: File[];
  churchId?: string;
  songs: Score[];
  add: (songs: Score[]) => Promise<void>;
  close: () => void;
  openCenter: () => void;
  openCatalog: () => void;
}) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>(() =>
    validPhotos(initialFiles) ? initialFiles : [],
  );
  const [source, setSource] = useState("");
  const [rights, setRights] = useState(false);
  const [available, setAvailable] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Draft[]>([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState(() =>
    validPhotos(initialFiles) ? "" : photoError,
  );
  const [login, setLogin] = useState(false);
  useEffect(() => {
    let active = true;
    void churchApi
      .features()
      .then((features) => {
        if (active) setAvailable(features.songSearch);
      })
      .catch(() => {
        if (active) setAvailable(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function scan(withAI: boolean) {
    if ((!text.trim() && !files.length) || !rights || busy) return;
    setBusy(true);
    setError("");
    setLogin(false);
    setStatus("");
    setResults([]);
    try {
      let draft: Draft[];
      let skipped = 0;
      if (withAI) {
        const result = await churchApi.transcribeSongbook(
          {
            text: text.trim() || undefined,
            images: files.length
              ? await Promise.all(files.map(fileData))
              : undefined,
          },
          churchId,
        );
        draft = result.charts.map(fromChart);
        skipped = result.skipped;
      } else {
        draft = splitSongbook(text);
        if (!draft.length || files.length)
          throw Error(
            "El lector local necesita texto ChordPro con un {title: …} por canción.",
          );
      }
      setResults(draft);
      setStatus(
        draft.length +
          (draft.length === 1
            ? " canción detectada."
            : " canciones detectadas.") +
          (skipped ? " Algunas entradas ilegibles quedaron fuera." : ""),
      );
    } catch (error) {
      setError((error as Error).message);
      setLogin(error instanceof ChurchError && error.status === 401);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      const known = new Set(
        songs.map((song) => signature(song.title, song.artist)),
      );
      const saved: Score[] = [];
      let duplicates = 0;
      for (const draft of results.filter((item) => item.selected)) {
        const title = draft.title.trim();
        const artist = draft.artist.trim();
        if (!title)
          throw Error("Escribe un título para cada canción seleccionada.");
        if (
          draft.bpm !== "" &&
          (!Number.isInteger(draft.bpm) || draft.bpm < 30 || draft.bpm > 300)
        )
          throw Error("El tempo debe estar entre 30 y 300 BPM.");
        if (draft.meter && !/^\d{1,2}\/(2|4|8|16)$/.test(draft.meter))
          throw Error("Escribe un compás como 4/4 o 6/8.");
        const sections = readChart(draft.raw).sections;
        if (!sections.length)
          throw Error("Revisa la letra y los acordes de " + title + ".");
        const id = signature(title, artist);
        if (known.has(id)) {
          duplicates++;
          continue;
        }
        known.add(id);
        const unconfirmed = [
          !draft.key && "tonalidad",
          !draft.bpm && "tempo",
          !draft.meter && "compás",
        ].filter(Boolean);
        saved.push({
          id: draft.id,
          title,
          artist,
          key: draft.key || "C",
          bpm: draft.bpm || 84,
          meter: draft.meter || "4/4",
          textOnly: Boolean(unconfirmed.length),
          sections,
          version: 1,
          category: "Coros",
          notes: unconfirmed.length
            ? "Valores iniciales por confirmar: " + unconfirmed.join(", ") + "."
            : "",
          rights:
            "Permiso de uso declarado por quien importó. Verifica la licencia antes de compartir.",
          source:
            source.trim() ||
            files.map((file) => file.name).join(", ") ||
            "Cancionero aportado",
        });
      }
      if (!saved.length)
        throw Error("Las canciones seleccionadas ya están en tu biblioteca.");
      if (!validDesk({ ...seed(false), songs: saved }))
        throw Error("Una canción contiene datos inválidos.");
      await add(saved);
      setResults([]);
      setText("");
      setFiles([]);
      setSource("");
      setRights(false);
      setStatus(
        saved.length +
          (saved.length === 1 ? " canción añadida." : " canciones añadidas.") +
          (duplicates ? " Se omitieron los duplicados." : ""),
      );
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const update = (id: string, patch: Partial<Draft>) =>
    setResults((items) =>
      items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  return (
    <Dialog title="Importar cancionero" close={close} wide>
      <fieldset disabled={busy}>
        <legend>Texto o páginas del cancionero</legend>
        <label>
          <Camera /> Subir fotos del cancionero
          <input
            type="file"
            accept="image/jpeg,image/png"
            multiple
            onChange={(event) => {
              const picked = Array.from(event.currentTarget.files ?? []);
              event.currentTarget.value = "";
              if (!validPhotos(picked)) {
                setError(photoError);
                return;
              }
              setFiles(picked);
              setError("");
            }}
          />
        </label>
        {files.length > 0 && (
          <p>
            {files.map((file) => file.name).join(", ")}{" "}
            <button onClick={() => setFiles([])}>Quitar fotos</button>
          </p>
        )}
        <label>
          <FileText /> Pegar texto o ChordPro
          <textarea
            rows={6}
            maxLength={35000}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <label>
          Nombre o enlace de la fuente
          <input
            maxLength={300}
            value={source}
            onChange={(event) => setSource(event.target.value)}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={rights}
            onChange={(event) => setRights(event.target.checked)}
          />
          Tengo permiso para usar este material. Al elegir IA, autorizo enviar
          el material a Gemini.
        </label>
        <div className="row">
          <button
            className="primary"
            disabled={!available || !rights || (!text.trim() && !files.length)}
            onClick={() => void scan(true)}
          >
            <Sparkles /> Detectar canciones con IA
          </button>
          <button
            disabled={!text.trim() || !rights || Boolean(files.length)}
            onClick={() => void scan(false)}
          >
            Leer ChordPro
          </button>
        </div>
        {available === false && (
          <small>
            Gemini requiere configuración del servidor. Puedes importar ChordPro
            en este equipo.
          </small>
        )}
      </fieldset>
      {busy && <p role="status">Procesando cancionero…</p>}
      {error && (
        <p role="alert" className="message">
          {error}
        </p>
      )}
      {login && (
        <button
          onClick={() => {
            close();
            openCenter();
          }}
        >
          Iniciar sesión en Sonorama
        </button>
      )}
      {status && <p role="status">{status}</p>}
      {status.includes("añadida") && (
        <button onClick={openCatalog}>
          Abrir catálogo para aportar un arreglo
        </button>
      )}
      {results.map((draft) => (
        <fieldset disabled={busy} key={draft.id}>
          <legend>
            <label>
              <input
                type="checkbox"
                checked={draft.selected}
                onChange={(event) =>
                  update(draft.id, { selected: event.target.checked })
                }
              />{" "}
              {draft.title}
            </label>
          </legend>
          <div className="formGrid">
            <label>
              Título
              <input
                maxLength={180}
                value={draft.title}
                onChange={(event) =>
                  update(draft.id, { title: event.target.value })
                }
              />
            </label>
            <label>
              Intérprete
              <input
                maxLength={180}
                value={draft.artist}
                onChange={(event) =>
                  update(draft.id, { artist: event.target.value })
                }
              />
            </label>
            <label>
              Tonalidad
              <select
                value={draft.key}
                onChange={(event) =>
                  update(draft.id, { key: event.target.value })
                }
              >
                <option value="">Por confirmar</option>
                {keys.map((key) => (
                  <option key={key}>{key}</option>
                ))}
              </select>
            </label>
            <label>
              Tempo
              <input
                type="number"
                min={30}
                max={300}
                value={draft.bpm}
                onChange={(event) =>
                  update(draft.id, {
                    bpm:
                      event.target.value === ""
                        ? ""
                        : event.target.valueAsNumber,
                  })
                }
              />
            </label>
            <label>
              Compás
              <input
                maxLength={5}
                value={draft.meter}
                onChange={(event) =>
                  update(draft.id, { meter: event.target.value })
                }
              />
            </label>
          </div>
          <details>
            <summary>Revisar letra y acordes</summary>
            <textarea
              rows={8}
              maxLength={18000}
              aria-label={"Letra y acordes de " + draft.title}
              value={draft.raw}
              onChange={(event) =>
                update(draft.id, { raw: event.target.value })
              }
            />
          </details>
        </fieldset>
      ))}
      {results.length > 0 && (
        <footer>
          <button
            className="primary"
            disabled={busy || !rights || !results.some((item) => item.selected)}
            onClick={() => void save()}
          >
            <Check /> Añadir canciones seleccionadas
          </button>
        </footer>
      )}
    </Dialog>
  );
}
