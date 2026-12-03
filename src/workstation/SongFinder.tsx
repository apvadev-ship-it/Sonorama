import React, { useEffect, useState } from "react";
import { ExternalLink, Plus, Sparkles } from "lucide-react";
import { Dialog } from "./dialog";
import { Sheet } from "./Score";
import { hymnbookFiles, hymnbook } from "./hymnbooks";
import { churchApi, ChurchError } from "./church-client";
import type { SongReference, SongSearch } from "./church-model";
import { contemporary } from "./contemporary";
import {
  fold,
  matches as matchWord,
  songSearchWords,
  type Score,
} from "./model";

type ArchiveMatch = SongReference | Score;
const archiveFiles = [
  "indice-es.json",
  "indice-1893.json",
  "indice-1895.json",
  "indice-worshipcommons.json",
];
async function searchSongbooks(
  query: string,
  library: Score[],
): Promise<ArchiveMatch[]> {
  const words = songSearchWords(query);
  const indexes = await Promise.allSettled([
    churchApi.sharedCatalog(query),
    ...hymnbookFiles.map(hymnbook),
    ...archiveFiles.map(async (file) => {
      const response = await fetch("./catalogo/" + file);
      if (!response.ok) throw Error();
      return (await response.json()) as ArchiveMatch[];
    }),
  ]);
  const seen = new Set<string>();
  return [
    ...library,
    ...indexes.flatMap((index) =>
      index.status === "fulfilled" ? index.value : [],
    ),
    ...contemporary,
  ]
    .filter((row) => {
      const title = fold(row.title);
      const artist = fold(row.artist);
      const lines = ("sections" in row ? row.sections : [])
        .flatMap((section) =>
          section.lines.map((line) => line.map((token) => token.text).join("")),
        )
        .join(" ");
      const searchable = fold(title + " " + artist + " " + lines);
      const identity = title + "|" + artist;
      if (
        !words.length ||
        seen.has(identity) ||
        !words.every(
          (word) =>
            searchable.includes(word) ||
            matchWord(title + " " + artist, title + " " + artist, word),
        )
      )
        return false;
      seen.add(identity);
      return true;
    })
    .slice(0, 30);
}

const comparable = (value: string) =>
  fold(value)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

function matchesTitleAndArtist(
  song: Pick<Score, "title" | "artist">,
  query: string,
) {
  return (
    comparable(song.title) === comparable(query) ||
    (song.artist.trim() &&
      songSearchWords(`${song.title} ${song.artist}`).join(" ") ===
        songSearchWords(query).join(" "))
  );
}

function hasArrangement(song: ArchiveMatch): song is Score {
  return "sections" in song && song.sections.length > 0;
}

function isSameSong(score: Score, reference: SongReference) {
  if (comparable(score.title) !== comparable(reference.title)) return false;
  if (score.source === reference.source) return true;
  const artist = comparable(score.artist);
  const cited = comparable(reference.artist);
  return Boolean(
    artist &&
    cited &&
    (artist === cited || (" " + artist + " ").includes(" " + cited + " ")),
  );
}

export function SongFinder({
  initial,
  churchId,
  close,
  openCenter,
  add,
  library,
}: {
  initial: string;
  churchId?: string;
  close: () => void;
  openCenter: () => void;
  add?: (score: Score) => Promise<void>;
  library: Score[];
}) {
  const [query, setQuery] = useState(initial);
  const [available, setAvailable] = useState<boolean>();
  const [result, setResult] = useState<SongSearch>();
  const [matches, setMatches] = useState<ArchiveMatch[]>();
  const [error, setError] = useState("");
  const [signIn, setSignIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState("");
  const [added, setAdded] = useState("");
  useEffect(() => {
    let active = true;
    churchApi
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

  async function find(withAI: boolean) {
    const term = query.trim();
    if (!term || busy || saving) return;
    setBusy(true);
    setError("");
    setSignIn(false);
    setResult(undefined);
    setMatches(undefined);
    setAdded("");
    try {
      const hits = await searchSongbooks(term, library);
      const ready = hits.filter(hasArrangement);
      const exact = ready.filter((song) => matchesTitleAndArtist(song, term));
      const exactWithChords = exact.filter((song) =>
        song.sections.some((section) =>
          section.lines.some((line) => line.some((token) => token.chord)),
        ),
      );
      const preferred = exactWithChords.length === 1 ? exactWithChords : exact;
      if (!withAI || preferred.length === 1) {
        setMatches(preferred.length === 1 ? preferred : hits);
        return;
      }
      try {
        const answer = await churchApi.songSearch(term, churchId);
        const reference = answer.match;
        let matching = reference
          ? ready.filter((song) => isSameSong(song, reference))
          : ready;
        if (
          reference &&
          !matching.length &&
          !matchesTitleAndArtist(reference, term)
        ) {
          const resolved = await searchSongbooks(
            `${reference.title} ${reference.artist}`,
            library,
          );
          matching = resolved
            .filter(hasArrangement)
            .filter((song) => isSameSong(song, reference));
        }
        if (matching.length) setMatches(matching);
        else setResult(answer);
      } catch (failure) {
        if (
          failure instanceof ChurchError &&
          [404, 429, 502, 503].includes(failure.status) &&
          hits.length
        )
          setMatches(hits);
        else throw failure;
      }
    } catch (failure) {
      setError((failure as Error).message);
      setSignIn(failure instanceof ChurchError && failure.status === 401);
    } finally {
      setBusy(false);
    }
  }

  async function save(song: Score) {
    if (!add || saving) return;
    setSaving(song.id);
    setError("");
    try {
      await add(song);
      setAdded(song.id);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setSaving("");
    }
  }

  return (
    <Dialog title="Buscar canciones" close={close} wide>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void find(available === true);
        }}
      >
        <label>
          Título, intérprete o fragmento que recuerdas
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setMatches(undefined);
              setResult(undefined);
              setError("");
              setSignIn(false);
              setAdded("");
            }}
            autoFocus
            maxLength={180}
            required
            disabled={busy || Boolean(saving)}
          />
        </label>
        <div className="row">
          {available && (
            <button
              className="primary"
              disabled={!query.trim() || busy || Boolean(saving)}
            >
              <Sparkles /> {busy ? "Buscando…" : "Buscar con IA"}
            </button>
          )}
          <button
            type={available ? "button" : "submit"}
            className={available ? "" : "primary"}
            disabled={!query.trim() || busy || Boolean(saving)}
            onClick={available ? () => void find(false) : undefined}
          >
            Buscar en catálogo
          </button>
        </div>
      </form>
      {error && (
        <p role="alert" className="message">
          {error}
        </p>
      )}
      {signIn && (
        <button
          onClick={() => {
            close();
            openCenter();
          }}
        >
          Iniciar sesión en Sonorama
        </button>
      )}
      {matches && (
        <section className="tool" aria-label="Resultados en cancioneros">
          {!matches.length && <p>No hay coincidencias en el catálogo.</p>}
          {matches.map((song) => {
            const ready = "sections" in song && song.sections.length;
            const exists =
              "id" in song &&
              (added === song.id ||
                library.some((item) => item.id === song.id));
            return (
              <article
                className="catalogPanel"
                key={"id" in song ? song.id : song.title + ":" + song.artist}
              >
                <strong>{song.title}</strong>
                <p>{song.artist}</p>
                {ready ? (
                  <>
                    <small>
                      {song.textOnly
                        ? "Letra"
                        : song.key + " · " + song.bpm + " BPM"}
                    </small>
                    {matches.length === 1 && (
                      <div
                        className="songResultPreview"
                        tabIndex={0}
                        aria-label={song.textOnly ? "Letra" : "Letra y acordes"}
                      >
                        <Sheet
                          sections={song.sections}
                          musicalKey={song.key}
                          lyrics={Boolean(song.textOnly)}
                        />
                      </div>
                    )}
                    {add && (
                      <button
                        className="primary"
                        disabled={exists || Boolean(saving)}
                        onClick={() => void save(song)}
                      >
                        <Plus />{" "}
                        {exists
                          ? "En tu biblioteca"
                          : saving === song.id
                            ? "Añadiendo…"
                            : "Añadir canción"}
                      </button>
                    )}
                  </>
                ) : (
                  <small>Ficha de referencia</small>
                )}
                {song.source.startsWith("https://") && (
                  <p>
                    <a
                      href={song.source}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={ready ? "Fuente de " + song.title : undefined}
                    >
                      {ready ? "Fuente" : song.title + " · " + song.artist}{" "}
                      <ExternalLink size={14} />
                    </a>
                  </p>
                )}
              </article>
            );
          })}
        </section>
      )}
      {added && <p role="status">Canción añadida a tu biblioteca.</p>}
      {result && (
        <section className="tool songSearchResult">
          <h3>{result.match?.title || "Coincidencias"}</h3>
          <p>{result.match?.artist || result.text}</p>
          {result.match && (
            <small>
              La letra de esta canción aún no está disponible para añadir.
            </small>
          )}
          {result.match?.key && result.match.keySource && (
            <p>
              Tonalidad indicada: {result.match.key} ·{" "}
              <a href={result.match.keySource} target="_blank" rel="noreferrer">
                Fuente
              </a>
            </p>
          )}
          {result.sources.map((source) => (
            <p key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer">
                {source.title} <ExternalLink size={14} />
              </a>
            </p>
          ))}
          {result.suggestions.length > 0 && (
            <div className="row">
              {result.suggestions.map((source) => (
                <a
                  key={source.url}
                  href={source.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {source.title}
                </a>
              ))}
            </div>
          )}
        </section>
      )}
    </Dialog>
  );
}
