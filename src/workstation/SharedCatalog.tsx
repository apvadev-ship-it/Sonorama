import React, { useEffect, useState } from "react";
import { BookOpen, Plus, Upload } from "lucide-react";
import { Dialog } from "./dialog";
import { fold, type Score } from "./model";
import { churchApi, ChurchError } from "./church-client";
import { useHymnbooks } from "./hymnbooks";

export function SharedCatalog({
  close,
  songs,
  church,
  add,
}: {
  close: () => void;
  songs: Score[];
  church?: string;
  add?: (songs: Score[]) => Promise<void>;
}) {
  const { books: spanish, partial } = useHymnbooks(true);
  const [category, setCategory] = useState("");
  const [shared, setShared] = useState<Score[]>([]);
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(20);
  const [id, setId] = useState("");
  const [license, setLicense] = useState("CC0");
  const [checked, setChecked] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      churchApi
        .account()
        .then((account) => (account ? churchApi.sharedCatalog(query) : []))
        .then((data) => {
          if (active) setShared(data);
        })
        .catch((e) => {
          if (
            active &&
            e instanceof ChurchError &&
            e.status !== 401 &&
            e.status !== 503
          )
            setStatus(e.message);
        });
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);
  const saved = new Set(songs.map((song) => song.id));
  const canContribute = (song: Score) =>
    !["openhymnal-", "himnario-es-", "worshipcommons-es-"].some((prefix) =>
      song.id.startsWith(prefix),
    );
  const items = [...spanish, ...shared].filter(
    (song) =>
      (!category || song.category === category) &&
      fold(song.title + " " + song.artist + " " + song.key).includes(
        fold(query),
      ),
  );
  async function addSongs(selected: Score[], message: string) {
    if (!add) return;
    setBusy(true);
    try {
      await add(selected);
      setStatus(message);
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title="Catálogo compartido" close={close} wide>
      <label>
        Buscar en el catálogo compartido
        <input
          autoFocus
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setVisible(20);
          }}
        />
      </label>
      <label>
        Categoría del catálogo
        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setVisible(20);
          }}
        >
          <option value="">Todas las categorías</option>
          {["Coros", "Alabanza", "Adoración", "Himnos", "Jóvenes"].map(
            (name) => (
              <option key={name}>{name}</option>
            ),
          )}
        </select>
      </label>
      <p>
        {items.length} resultados · {spanish.length} himnos en español ·{" "}
        {shared.length} aportes
      </p>
      {partial && (
        <p role="status">Algunos cancioneros no pudieron cargarse.</p>
      )}
      <div className="sharedEntries">
        {items.slice(0, visible).map((song) => {
          const exists = saved.has(song.id);
          return (
            <section className="catalogPanel" key={song.id}>
              <div className="sectionHead">
                <strong>{song.title}</strong>
                <span className="pill">
                  {song.textOnly
                    ? "Datos musicales por confirmar"
                    : `${song.key} · ${song.meterSuggested ? "Compás por confirmar" : song.meter} · ${song.bpm} BPM`}
                </span>
              </div>
              <p>{song.artist}</p>
              <small>
                {song.category && song.category + " · "}
                {song.rights}
              </small>
              <div className="row">
                {song.source.startsWith("https://") && (
                  <a
                    className="button"
                    href={song.source}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <BookOpen /> Fuente
                  </a>
                )}
                {add && (
                  <button
                    disabled={exists || busy}
                    onClick={() =>
                      void addSongs([song], "Añadida a tu biblioteca.")
                    }
                  >
                    <Plus />{" "}
                    {exists ? "En tu biblioteca" : "Añadir a mi biblioteca"}
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>
      {items.length > visible && (
        <button onClick={() => setVisible(visible + 20)}>Ver más</button>
      )}
      {add && songs.some(canContribute) && (
        <details className="tool">
          <summary>Aportar un arreglo al catálogo</summary>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const score = songs.find((song) => song.id === id);
              if (!score || !checked) return;
              setBusy(true);
              try {
                const result = await churchApi.shareSong(
                  score,
                  license,
                  church,
                );
                setShared((rows) => [result, ...rows]);
                setId("");
                setChecked(false);
                setStatus(
                  "El aporte quedó disponible en el catálogo compartido.",
                );
              } catch (e) {
                setStatus((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Arreglo
              <select
                required
                value={id}
                onChange={(e) => setId(e.target.value)}
              >
                <option value="">Selecciona un arreglo</option>
                {songs.filter(canContribute).map((song) => (
                  <option key={song.id} value={song.id}>
                    {song.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Permiso de redistribución
              <select
                value={license}
                onChange={(e) => setLicense(e.target.value)}
              >
                {["CC0", "CC BY 4.0", "Dominio público"].map((license) => (
                  <option key={license}>{license}</option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                required
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
              />{" "}
              Tengo permiso para compartir la letra y el arreglo bajo esta
              licencia.
            </label>
            <button className="primary" disabled={busy || !id}>
              <Upload /> Compartir con todos
            </button>
          </form>
        </details>
      )}
      {status && (
        <p className="message" role="status">
          {status}
        </p>
      )}
    </Dialog>
  );
}
