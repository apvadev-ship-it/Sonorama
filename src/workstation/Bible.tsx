import React, { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Monitor,
  Search,
} from "lucide-react";
import { fold } from "./model";
import type { Frame } from "./output";
import { SectionHeading } from "./SectionHeading";
type Book = Record<string, Record<string, string>>;
const editions = {
  RV1909: {
    name: "Reina-Valera 1909",
    folder: "",
    source: "https://ebible.org/bible/details.php?id=spaRV1909",
    credit: "Dominio público",
  },
  BES: {
    name: "Biblia en Español Sencillo",
    folder: "bes/",
    source: "https://ebible.org/find/details.php?id=spabes",
    credit: "Irma Flores / AudioBiblia.org · dominio público (edición de 2026)",
  },
  VBL: {
    name: "Versión Biblia Libre",
    folder: "vbl/",
    source: "https://ebible.org/find/details.php?id=spavbl",
    credit:
      "© 2025 Jonathan Gallagher · traducción de Jonathan Gallagher y Shelly Barrios de Avila, con Gustavo Sanabria y Rebekah Põldaas · CC BY-SA 4.0",
  },
} as const;
type Edition = keyof typeof editions;
type VerseHit = { book: number; chapter: string; verse: string; text: string };
type Testament = "all" | "old" | "new";
const cache = new Map<string, Promise<Book>>();
const aliases: Record<string, string> = {
  gn: "genesis",
  ex: "exodo",
  sal: "salmos",
  pr: "proverbios",
  is: "isaias",
  jer: "jeremias",
  mt: "mateo",
  mc: "marcos",
  mr: "marcos",
  lc: "lucas",
  jn: "juan",
  hch: "hechos",
  ro: "romanos",
  rom: "romanos",
  co: "corintios",
  cor: "corintios",
  gal: "galatas",
  ef: "efesios",
  fil: "filipenses",
  heb: "hebreos",
  stg: "santiago",
  pe: "pedro",
  ap: "apocalipsis",
};
function bookName(value: string) {
  const [, number = "", word = ""] =
    /^(?:([1-3])\s*)?(.+)$/.exec(fold(value).replaceAll(".", "")) ?? [];
  return (number ? number + " " : "") + (aliases[word] ?? word);
}
function getBook(edition: Edition, i: number) {
  const key = edition + ":" + i;
  if (!cache.has(key))
    cache.set(
      key,
      fetch("./biblia/" + editions[edition].folder + (i + 1) + ".json")
        .then((r) => {
          if (!r.ok) throw Error();
          return r.json();
        })
        .catch((e) => {
          cache.delete(key);
          throw e;
        }),
    );
  return cache.get(key)!;
}

function verseSlides(passage: [string, string][], perSlide: number) {
  const slides: {
    first: string;
    last: string;
    lines: string[];
    split?: boolean;
  }[] = [];
  for (const [number, text] of passage) {
    const previous = slides.at(-1);
    if (
      text.length <= 350 &&
      previous &&
      previous.lines.length < perSlide &&
      !previous.split
    ) {
      previous.lines.push(text);
      previous.last = number;
      continue;
    }
    let remaining = text;
    while (remaining.length > 350) {
      const space = remaining.lastIndexOf(" ", 350);
      const cut = space > 0 ? space : 350;
      slides.push({
        first: number,
        last: number,
        lines: [remaining.slice(0, cut)],
        split: true,
      });
      remaining = remaining.slice(cut).trimStart();
    }
    if (remaining)
      slides.push({
        first: number,
        last: number,
        lines: [remaining],
        split: text.length > 350,
      });
  }
  return slides;
}
export function Bible({
  project,
  prepareScreen,
  initial = "",
  space,
}: {
  project?: (f: Frame) => void;
  prepareScreen?: () => void;
  initial?: string;
  space: string;
}) {
  const [edition, setEdition] = useState<Edition>(() => {
    try {
      const value = localStorage.getItem("sonorama.bible.edition");
      if (value === "BES" || value === "VBL") return value;
    } catch {
      /* The selector remains usable without storage. */
    }
    return "RV1909";
  });
  const [names, setNames] = useState<string[]>([]);
  const [book, setBook] = useState(42);
  const [chapter, setChapter] = useState("3");
  const [verse, setVerse] = useState("16");
  const [endVerse, setEndVerse] = useState<string>();
  const [perSlide, setPerSlide] = useState(2);
  const [previewPage, setPreviewPage] = useState<{
    passage: string;
    index: number;
  }>();
  const [loaded, setLoaded] = useState<{
    edition: Edition;
    book: number;
    data: Book;
  }>();
  const data =
    loaded?.edition === edition && loaded.book === book
      ? loaded.data
      : undefined;
  const [query, setQuery] = useState(initial);
  const searchInput = useRef<HTMLInputElement>(null);
  const [testament, setTestament] = useState<Testament>("all");
  const [results, setResults] = useState<VerseHit[]>();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const request = useRef(0);
  const selectedVerse = useRef<HTMLButtonElement>(null);
  const favoriteKey = "sonorama.bible." + space;
  const [fav, setFav] = useState<string[]>(() => {
    try {
      const items: unknown = JSON.parse(
        localStorage.getItem(favoriteKey) || "[]",
      );
      return Array.isArray(items)
        ? items.filter((item) => typeof item === "string")
        : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let active = true;
    fetch("./biblia/libros.json")
      .then(async (response) => {
        if (!response.ok) throw Error();
        return response.json() as Promise<string[]>;
      })
      .then((items) => {
        if (active) setNames(items);
      })
      .catch(() => {
        if (active) setError("No se pudo leer el índice bíblico.");
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    getBook(edition, book)
      .then((data) => {
        if (active) setLoaded({ edition, book, data });
      })
      .catch(() => {
        if (active) setError("No se pudo abrir este libro.");
      });
    return () => {
      active = false;
    };
  }, [edition, book]);

  function select(b: number, c: string, v: string, end?: string) {
    request.current++;
    setBook(b);
    setChapter(c);
    setVerse(v);
    setEndVerse(end);
    setPreviewPage(undefined);
    setResults(undefined);
    setError("");
    setStatus("");
  }

  async function search(q: string, send = false) {
    const job = ++request.current;
    const s = fold(q);
    const ref =
      /^(.+?)\s*(\d+)(?:(?:\s*[:.]\s*|\s+)(\d+)(?:\s*[-–]\s*(\d+))?)?$/.exec(s);
    setError("");
    setResults(undefined);
    setStatus("Buscando…");
    try {
      if (ref) {
        const requested = bookName(ref[1].trim());
        const ix = names.findIndex((name) => fold(name) === requested);
        if (ix >= 0) {
          if (send) prepareScreen?.();
          const selected = await getBook(edition, ix);
          if (job !== request.current) return;
          const verses = selected[ref[2]];
          const start = ref[3] || Object.keys(verses ?? {})[0];
          const end = ref[4];
          if (verses?.[start] && (!end || (verses[end] && +end >= +start))) {
            select(ix, ref[2], start, end && end !== start ? end : undefined);
            if (send && project) {
              const first = verseSlides(
                Object.entries(verses).filter(
                  ([n]) => +n >= +start && +n <= +(end ?? start),
                ),
                perSlide,
              )[0];
              if (first)
                project({
                  lines: first.lines,
                  reference: `${names[ix]} ${ref[2]}:${first.first}${first.first === first.last ? "" : "–" + first.last} · ${edition}`,
                });
            }
            return;
          }
        }
        setStatus("Referencia no encontrada en " + edition + ".");
        return;
      }
      if (send) {
        setStatus("Escribe una cita como Jn 3:16 para proyectarla.");
        return;
      }
      const exactBook = names.findIndex((name) => fold(name) === bookName(s));
      if (exactBook >= 0) {
        select(exactBook, "1", "1");
        return;
      }
      if (s.length < 3) {
        setStatus("Escribe al menos tres letras o una referencia.");
        return;
      }
      const hits: VerseHit[] = [];
      const end = testament === "old" ? 39 : names.length;
      let unavailable = 0;
      for (
        let start = testament === "new" ? 39 : 0;
        start < end && hits.length < 40;
        start += 8
      ) {
        const batch = await Promise.allSettled(
          Array.from({ length: Math.min(8, end - start) }, (_, offset) =>
            getBook(edition, start + offset),
          ),
        );
        if (job !== request.current) return;
        for (const [offset, result] of batch.entries()) {
          if (result.status === "rejected") {
            unavailable++;
            continue;
          }
          for (const [c, verses] of Object.entries(result.value)) {
            for (const [v, text] of Object.entries(verses)) {
              if (hits.length < 40 && fold(text).includes(s))
                hits.push({ book: start + offset, chapter: c, verse: v, text });
            }
          }
        }
      }
      if (job !== request.current) return;
      setResults(hits);
      setStatus(
        (hits.length === 40
          ? "Primeros 40 resultados"
          : hits.length === 1
            ? "1 resultado"
            : hits.length + " resultados") +
          (unavailable ? " · Hay libros todavía sin descargar." : ""),
      );
    } catch {
      if (job === request.current) {
        setStatus("");
        setError("No se pudo leer el texto de esta versión. Intenta de nuevo.");
      }
    }
  }
  useEffect(() => {
    if (names.length && initial) void search(initial);
    return () => {
      request.current++;
    };
  }, [names, initial]);
  useEffect(() => {
    const quickFind = (event: KeyboardEvent) => {
      if (
        event.key !== "/" ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        (event.target instanceof HTMLElement &&
          event.target.closest(
            "input, textarea, select, button, dialog, [contenteditable]",
          ))
      )
        return;
      if (document.querySelector("dialog[open]")) return;
      event.preventDefault();
      searchInput.current?.focus();
      searchInput.current?.select();
    };
    window.addEventListener("keydown", quickFind);
    return () => window.removeEventListener("keydown", quickFind);
  }, []);
  const bookSuggestions =
    !results &&
    /^[1-3]?[a-z áéíóúüñ.]+$/i.test(query.trim()) &&
    bookName(query).length >= 2
      ? names
          .map((name, index) => ({ name, index }))
          .filter(({ name }) => fold(name).startsWith(bookName(query)))
          .slice(0, 5)
      : [];

  const verseList = Object.entries(data?.[chapter] ?? {});
  const verseNumber = verseList.findIndex(([number]) => number === verse);
  const passage = verseList.filter(
    ([number]) => +number >= +verse && +number <= +(endVerse ?? verse),
  );
  const reference =
    names[book] +
    " " +
    chapter +
    ":" +
    verse +
    (endVerse ? "–" + endVerse : "");
  useEffect(() => {
    const selected = selectedVerse.current;
    const list = selected?.parentElement;
    if (!list || !selected) return;
    const position = selected.getBoundingClientRect();
    const area = list.getBoundingClientRect();
    if (position.top < area.top) list.scrollTop += position.top - area.top;
    if (position.bottom > area.bottom)
      list.scrollTop += position.bottom - area.bottom;
  }, [data, chapter, verse]);
  const slides = verseSlides(passage, perSlide);
  const slideKey = `${edition}:${reference}:${perSlide}`;
  const slideIndex = previewPage?.passage === slideKey ? previewPage.index : 0;
  const slide = slides[slideIndex];
  const slideReference =
    slide &&
    `${names[book]} ${chapter}:${slide.first}${slide.first === slide.last ? "" : "–" + slide.last} · ${edition}`;
  function moveSlide(index: number) {
    setPreviewPage({ passage: slideKey, index });
  }
  function step(offset: number) {
    const next = verseList[verseNumber + offset]?.[0];
    if (next) select(book, chapter, next);
  }
  function changeEdition(value: Edition) {
    request.current++;
    setEdition(value);
    setResults(undefined);
    setStatus("");
    setError("");
    try {
      localStorage.setItem("sonorama.bible.edition", value);
    } catch {
      /* Keep the current choice. */
    }
  }
  function markFavorite() {
    const updated = fav.includes(reference)
      ? fav.filter((item) => item !== reference)
      : [...fav, reference];
    try {
      localStorage.setItem(favoriteKey, JSON.stringify(updated));
      setFav(updated);
    } catch {
      setError("No se pudo guardar el favorito.");
    }
  }

  return (
    <div className="bibleDesk">
      <SectionHeading
        icon={BookOpen}
        title="Biblia"
        description="Busca un pasaje, selecciónalo y proyéctalo."
      />
      <div className="bibleToolbar">
        <form
          className="searchRow"
          onSubmit={(event) => {
            event.preventDefault();
            void search(query);
          }}
        >
          <Search />
          <input
            ref={searchInput}
            aria-label="Referencia o palabras"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                (event.ctrlKey || event.metaKey) &&
                project &&
                names.length
              ) {
                event.preventDefault();
                void search(query, true);
              }
            }}
            placeholder="Jn 3:16, Salmos 23 o palabras del texto"
            autoComplete="off"
          />
          <button disabled={!names.length}>Buscar</button>
        </form>
        <label>
          Versión bíblica
          <select
            value={edition}
            onChange={(event) => changeEdition(event.target.value as Edition)}
          >
            {Object.entries(editions).map(([code, item]) => (
              <option key={code} value={code}>
                {item.name} ({code})
              </option>
            ))}
          </select>
        </label>
      </div>
      {bookSuggestions.length > 0 && (
        <div className="row bibleShortcuts" aria-label="Libros sugeridos">
          {bookSuggestions.map(({ name, index }) => (
            <button
              key={name}
              onClick={() => {
                select(index, "1", "1");
                setQuery(`${name} `);
                searchInput.current?.focus();
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="row bibleShortcuts">
        {project && (
          <button
            type="button"
            disabled={!names.length || !/\d\s*[:. ]\s*\d/.test(query)}
            onClick={() => void search(query, true)}
          >
            <Monitor /> Buscar y proyectar
          </button>
        )}
        <label>
          Buscar palabras en
          <select
            value={testament}
            onChange={(event) => setTestament(event.target.value as Testament)}
          >
            <option value="all">Toda la Biblia</option>
            <option value="old">Antiguo Testamento</option>
            <option value="new">Nuevo Testamento</option>
          </select>
        </label>
        {["Juan 3:16", "Salmos 23", "Romanos 8:28"].map((item) => (
          <button
            key={item}
            disabled={!names.length}
            onClick={() => {
              setQuery(item);
              void search(item);
            }}
          >
            {item}
          </button>
        ))}
      </div>
      {(status || error) && <p role="status">{error || status}</p>}
      {results && results.length > 0 && (
        <section
          className="bibleSearchResults"
          aria-label="Resultados bíblicos"
        >
          {results.map((hit) => (
            <button
              className="result"
              key={hit.book + ":" + hit.chapter + ":" + hit.verse}
              onClick={() => select(hit.book, hit.chapter, hit.verse)}
            >
              <strong>
                {names[hit.book]} {hit.chapter}:{hit.verse}
              </strong>
              <span>{hit.text}</span>
            </button>
          ))}
        </section>
      )}
      <section className="bibleNavigator" aria-label="Elegir pasaje">
        <label>
          Libro
          <select
            value={book}
            disabled={!names.length}
            onChange={(event) => select(+event.target.value, "1", "1")}
          >
            <optgroup label="Antiguo Testamento">
              {names.slice(0, 39).map((name, i) => (
                <option key={name} value={i}>
                  {name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Nuevo Testamento">
              {names.slice(39).map((name, i) => (
                <option key={name} value={i + 39}>
                  {name}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <label>
          Capítulo
          <select
            value={chapter}
            disabled={!data}
            onChange={(event) => {
              const c = event.target.value;
              select(book, c, Object.keys(data?.[c] ?? {})[0] ?? "1");
            }}
          >
            {Object.keys(data ?? {}).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Versículo
          <select
            value={verse}
            disabled={!verseList.length}
            onChange={(event) => select(book, chapter, event.target.value)}
          >
            {verseNumber < 0 && (
              <option value={verse}>{verse} · Sin texto</option>
            )}
            {verseList.map(([number]) => (
              <option key={number}>{number}</option>
            ))}
          </select>
        </label>
      </section>
      <div className="bibleWorkspace">
        <section className="bibleChapter" aria-label="Versículos del capítulo">
          <h3>{names[book] ? names[book] + " " + chapter : "Capítulo"}</h3>
          {verseList.length ? (
            <div
              className="bibleVerses"
              onKeyDown={(event) => {
                if (event.key !== "ArrowUp" && event.key !== "ArrowDown")
                  return;
                event.preventDefault();
                step(event.key === "ArrowUp" ? -1 : 1);
                requestAnimationFrame(() => selectedVerse.current?.focus());
              }}
            >
              {verseList.map(([number, text]) => (
                <button
                  key={number}
                  ref={number === verse ? selectedVerse : undefined}
                  aria-pressed={
                    +number >= +verse && +number <= +(endVerse ?? verse)
                  }
                  onClick={() => select(book, chapter, number)}
                >
                  <strong>{number}</strong>
                  <span>{text}</span>
                </button>
              ))}
            </div>
          ) : (
            <p>{error || "Cargando capítulo…"}</p>
          )}
        </section>
        <section
          className="bibleText biblePreview"
          aria-label="Pasaje seleccionado"
        >
          <div className="sectionHead">
            <h3>Vista previa</h3>
            <span className="pill">{edition}</span>
          </div>
          <span className="eyebrow">{names[book] && reference}</span>
          {passage.length ? (
            <blockquote>
              {(slide?.lines ?? []).map((text, index) => (
                <div key={index}>{text}</div>
              ))}
            </blockquote>
          ) : (
            <p>
              {data
                ? "Este versículo no tiene texto en la versión seleccionada. Elige otro versículo."
                : "Cargando pasaje…"}
            </p>
          )}
          <div className="row">
            <button
              disabled={verseNumber <= 0}
              onClick={() => step(-1)}
              aria-label="Versículo anterior"
            >
              <ChevronLeft />
            </button>
            <button
              disabled={!verseList[verseNumber + 1]}
              onClick={() => step(1)}
              aria-label="Versículo siguiente"
            >
              <ChevronRight />
            </button>
            {project && (
              <button
                className="primary"
                disabled={!slide}
                onClick={() =>
                  slide &&
                  project({ lines: slide.lines, reference: slideReference })
                }
              >
                <Monitor />{" "}
                {endVerse ? "Proyectar pasaje" : "Proyectar versículo"}
              </button>
            )}
          </div>
          {slide && slides.length > 1 && (
            <div
              className="row bibleSlides"
              aria-label="Diapositivas del pasaje"
            >
              <button
                disabled={slideIndex === 0}
                onClick={() => moveSlide(slideIndex - 1)}
                aria-label="Diapositiva bíblica anterior"
              >
                <ChevronLeft />
              </button>
              <span role="status">
                Diapositiva {slideIndex + 1} de {slides.length}
              </span>
              <button
                disabled={slideIndex + 1 >= slides.length}
                onClick={() => moveSlide(slideIndex + 1)}
                aria-label="Siguiente diapositiva bíblica"
              >
                <ChevronRight />
              </button>
            </div>
          )}
          <div className="row bibleSelection">
            {verseNumber >= 0 && (
              <label>
                Hasta el versículo
                <select
                  value={endVerse ?? verse}
                  onChange={(event) =>
                    setEndVerse(
                      event.target.value === verse
                        ? undefined
                        : event.target.value,
                    )
                  }
                >
                  {verseList.slice(verseNumber).map(([number]) => (
                    <option key={number}>{number}</option>
                  ))}
                </select>
              </label>
            )}
            {verseNumber >= 0 && (
              <button
                onClick={() =>
                  select(book, chapter, verseList[0][0], verseList.at(-1)?.[0])
                }
              >
                Seleccionar capítulo
              </button>
            )}
            {passage.length > 1 && (
              <label>
                Versículos por diapositiva
                <select
                  value={perSlide}
                  onChange={(event) => setPerSlide(+event.target.value)}
                >
                  {[1, 2, 3].map((size) => (
                    <option key={size}>{size}</option>
                  ))}
                </select>
              </label>
            )}
            <button disabled={!passage.length} onClick={markFavorite}>
              <Bookmark />{" "}
              {fav.includes(reference) ? "Quitar favorito" : "Guardar favorito"}
            </button>
          </div>
        </section>
      </div>
      {fav.length > 0 && (
        <section className="tool">
          <h3>Lecturas favoritas</h3>
          <div className="row">
            {fav.map((item) => (
              <button
                key={item}
                onClick={() => {
                  setQuery(item);
                  void search(item);
                }}
              >
                {item}
              </button>
            ))}
          </div>
        </section>
      )}
      <details className="bibleCredit">
        <summary>Consultar otras versiones en línea</summary>
        <div className="row">
          <a
            className="button"
            href="https://www.biblegateway.com/versions/reina-valera-1960-rvr1960-biblia"
            target="_blank"
            rel="noreferrer"
          >
            Reina-Valera 1960
          </a>
          <a
            className="button"
            href="https://www.biblegateway.com/versions/Reina-Valera-1995-RVR1995-Biblia/"
            target="_blank"
            rel="noreferrer"
          >
            Reina-Valera 1995
          </a>
        </div>
      </details>
      <p className="bibleCredit">
        {editions[edition].credit} ·{" "}
        <a href={editions[edition].source} target="_blank" rel="noreferrer">
          Fuente de la edición
        </a>
        {edition === "VBL" && (
          <>
            {" "}
            ·{" "}
            <a
              href="https://creativecommons.org/licenses/by-sa/4.0/"
              target="_blank"
              rel="noreferrer"
            >
              CC BY-SA 4.0
            </a>
          </>
        )}
      </p>
    </div>
  );
}
