import React, { useState } from "react";
import { Monitor, Link, Download } from "lucide-react";
import { ProjectionSurface, useOutput } from "./output";
import {
  projectionDefaults,
  projectionFonts,
  projectionImage,
  projectionStyle,
  type ProjectionState,
  type ProjectionStyle,
} from "./projection-model";

const themesKey = "sonorama.projection.themes";
type Theme = { name: string; style: ProjectionStyle };

function readThemes(): Theme[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(themesKey) || "[]");
    if (Array.isArray(value))
      return value
        .flatMap((item) =>
          typeof item?.name === "string" && item.name.trim()
            ? [
                {
                  name: item.name.slice(0, 48),
                  style: projectionStyle(item.style),
                },
              ]
            : [],
        )
        .slice(0, 6);
  } catch {}
  return [];
}

async function imageData(file: File) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 12_000_000)
    throw Error("Elige una imagen JPEG, PNG o WebP de hasta 12 MB.");
  const source = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1280 / source.width, 720 / source.height);
    canvas.width = Math.max(1, Math.round(source.width * scale));
    canvas.height = Math.max(1, Math.round(source.height * scale));
    canvas
      .getContext("2d")!
      .drawImage(source, 0, 0, canvas.width, canvas.height);
    if (file.type !== "image/jpeg") {
      const lossless = projectionImage(canvas.toDataURL("image/png"));
      if (lossless) return lossless;
    }
    const jpeg = projectionImage(canvas.toDataURL("image/jpeg", 0.72));
    if (!jpeg)
      throw Error("No se pudo reducir la imagen. Prueba con una más pequeña.");
    return jpeg;
  } finally {
    source.close();
  }
}

async function png(state: ProjectionState, transparent: boolean) {
  const { style, frame, blank } = state;
  const canvas = document.createElement("canvas");
  canvas.width = 1920;
  canvas.height = 1080;
  const ctx = canvas.getContext("2d")!;
  if (!transparent) {
    ctx.fillStyle = blank ? "#000" : style.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (style.image && !blank) {
      const image = new Image();
      image.src = style.image;
      await image.decode();
      const scale = Math.max(
        canvas.width / image.width,
        canvas.height / image.height,
      );
      const width = image.width * scale,
        height = image.height * scale;
      ctx.drawImage(
        image,
        (canvas.width - width) / 2,
        (canvas.height - height) / 2,
        width,
        height,
      );
    }
  }
  if (!blank && frame.image) {
    const image = new Image();
    image.src = frame.image;
    await image.decode();
    const scale = (frame.imageFit === "cover" ? Math.max : Math.min)(
      canvas.width / image.width,
      canvas.height / image.height,
    );
    const width = image.width * scale,
      height = image.height * scale;
    ctx.drawImage(
      image,
      (canvas.width - width) / 2,
      (canvas.height - height) / 2,
      width,
      height,
    );
  } else if (!blank) {
    const family = '"' + style.font + '", Arial';
    const font = style.weight + " " + style.size + "px " + family;
    await document.fonts.load(font);
    ctx.font = font;
    const inset = style.margin * 19.2;
    const step = style.size * style.lineHeight;
    const lines = frame.lines.flatMap((line) => {
      const result: string[] = [];
      let current = "";
      for (const word of line.split(/\s+/)) {
        const candidate = current ? current + " " + word : word;
        if (
          current &&
          ctx.measureText(candidate).width > canvas.width - 2 * inset
        ) {
          result.push(current);
          current = word;
        } else current = candidate;
      }
      return [...result, current];
    });
    if (frame.reference) lines.push(frame.reference);
    const block = step * lines.length;
    let y =
      style.position === "top"
        ? inset
        : style.position === "bottom"
          ? canvas.height - inset - block
          : (canvas.height - block) / 2;
    ctx.fillStyle = style.color;
    ctx.strokeStyle = style.outline;
    ctx.lineWidth = Math.max(1, style.stroke * 2);
    ctx.lineJoin = "round";
    ctx.textAlign = style.align as CanvasTextAlign;
    ctx.textBaseline = "middle";
    ctx.shadowColor = style.shadow;
    ctx.shadowBlur = style.shadowBlur;
    ctx.shadowOffsetY = style.shadowBlur ? 2 : 0;
    const x =
      style.align === "left"
        ? inset
        : style.align === "right"
          ? canvas.width - inset
          : canvas.width / 2;
    for (const line of lines) {
      if (style.stroke)
        ctx.strokeText(line, x, y + step / 2, canvas.width - 2 * inset);
      ctx.fillText(line, x, y + step / 2, canvas.width - 2 * inset);
      y += step;
    }
  }
  const image = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!image) throw Error("No se pudo generar el PNG.");
  const url = URL.createObjectURL(image);
  const link = document.createElement("a");
  link.href = url;
  link.download = transparent
    ? "sonorama-transparente.png"
    : "sonorama-pantalla.png";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ProjectionControls({
  output,
  openBible,
  openSongs,
}: {
  output: ReturnType<typeof useOutput>;
  openBible: () => void;
  openSongs: () => void;
}) {
  const [guides, setGuides] = useState(true);
  const [notice, setNotice] = useState("");
  const [reference, setReference] = useState("");
  const message = notice
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const noticeFrame = {
    lines: message.slice(0, 18).map((line) => line.slice(0, 350)),
    reference: reference.trim() || undefined,
  };
  const [slide, setSlide] = useState("");
  const [fit, setFit] = useState<"contain" | "cover">("contain");
  const [reading, setReading] = useState(false);
  const [alpha, setAlpha] = useState(false);
  const [status, setStatus] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [draft, setDraft] = useState<ProjectionStyle>();
  const [themes, setThemes] = useState(readThemes);
  const [themeName, setThemeName] = useState("");
  const style = draft ?? output.style;
  const update = <K extends keyof ProjectionStyle>(
    key: K,
    value: ProjectionStyle[K],
  ) =>
    setDraft((current) =>
      projectionStyle({ ...(current ?? output.style), [key]: value }),
    );
  function saveThemes(next: Theme[]) {
    try {
      localStorage.setItem(themesKey, JSON.stringify(next));
      setThemes(next);
      return true;
    } catch {
      setStatus(
        "El navegador no pudo guardar los temas. Prueba con un fondo más pequeño.",
      );
      return false;
    }
  }
  function saveTheme(name: string) {
    const duplicate = themes.some((theme) => theme.name === name);
    if (!duplicate && themes.length >= 6) {
      setStatus(
        "Puedes guardar hasta seis temas. Borra uno para guardar otro.",
      );
      return;
    }
    if (
      saveThemes(
        duplicate
          ? themes.map((theme) =>
              theme.name === name ? { name, style } : theme,
            )
          : [...themes, { name, style }],
      )
    ) {
      setThemeName("");
      setStatus("Tema guardado en este navegador.");
    }
  }
  function project(frame: ProjectionState["frame"]) {
    output.show(frame, draft);
    setDraft(undefined);
  }
  const state = output.snapshot();
  const hasContent = Boolean(state.frame.lines.length || state.frame.image);
  const preview: ProjectionState = {
    style,
    blank: false,
    frame: slide
      ? { lines: [], image: slide, imageFit: fit }
      : message.length
        ? noticeFrame
        : hasContent
          ? state.frame
          : { lines: ["Vista previa de la letra"] },
  };
  const webLink = (mode: string) =>
    output.link.replace("salida=obs", "salida=" + mode);
  return (
    <section className="tool projectionControls">
      <div className="sectionHead">
        <h3>
          <Monitor /> Diseño y salidas
        </h3>
        <span className="pill">
          {output.blank
            ? "Pantalla negra"
            : output.active
              ? "Salida abierta"
              : "Vista previa"}
        </span>
      </div>
      <div
        className="row projectionSources"
        role="group"
        aria-label="Contenido para proyectar"
      >
        <button onClick={openBible}>Abrir Biblia</button>
        <button onClick={openSongs}>Abrir canciones</button>
      </div>
      <div className="projectionStage">
        <div className="projectionMonitors">
          <section aria-label="Vista previa de proyección">
            <h4>Vista previa</h4>
            <div className="projectionPreview">
              <ProjectionSurface
                state={preview}
                transparent={alpha}
                guides={guides}
              />
            </div>
          </section>
          <section aria-label="Salida en vivo">
            <h4>
              {output.active
                ? output.blank
                  ? "Pantalla en negro"
                  : "En vivo"
                : "Salida cerrada"}
            </h4>
            <div className="projectionPreview">
              <ProjectionSurface
                state={output.active ? state : { ...state, blank: true }}
                transparent={alpha}
              />
            </div>
          </section>
        </div>
        <div className="row projectionActions">
          <button
            className="primary"
            disabled={!draft}
            onClick={() => {
              if (!draft) return;
              output.configure(draft);
              setDraft(undefined);
              setStatus(
                output.active
                  ? "Diseño aplicado a la salida."
                  : "Diseño aplicado para la próxima proyección.",
              );
            }}
          >
            Aplicar diseño
          </button>
          {draft && (
            <button onClick={() => setDraft(undefined)}>
              Descartar cambios
            </button>
          )}
          <button onClick={output.openScreen}>
            <Monitor /> Abrir pantalla local
          </button>
          {!hasContent && !slide && !message.length && (
            <button
              onClick={() =>
                project({ lines: ["Sonorama · Prueba de pantalla"] })
              }
            >
              Probar con texto
            </button>
          )}
          <button
            className="primary"
            disabled={connecting || Boolean(output.link)}
            onClick={async () => {
              setConnecting(true);
              await output.connect();
              setConnecting(false);
            }}
          >
            <Link /> Crear enlace para OBS y pantallas
          </button>
          <button
            disabled={!hasContent && !slide && !message.length}
            onClick={() =>
              void png(preview, alpha).catch((e) => setStatus(e.message))
            }
          >
            <Download /> Descargar PNG {alpha ? "transparente" : "con fondo"}
          </button>
        </div>
      </div>
      {output.link && (
        <div>
          <p>
            Pega el enlace transparente en una Fuente de navegador de OBS. Para
            pantallas usa el enlace con fondo.
          </p>
          {[
            ["obs", "Enlace para OBS (transparente)"],
            ["pantalla", "Enlace para pantalla (con fondo)"],
          ].map(([mode, label]) => (
            <div key={mode} className="projectionLink">
              <label>
                {label}
                <input
                  readOnly
                  value={webLink(mode)}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(webLink(mode));
                    setStatus("Enlace copiado.");
                  } catch {
                    setStatus("Selecciona el enlace y cópialo manualmente.");
                  }
                }}
              >
                Copiar enlace {mode === "obs" ? "para OBS" : "para pantalla"}
              </button>
              <a
                className="button"
                href={webLink(mode)}
                target="_blank"
                rel="noreferrer"
              >
                {mode === "obs"
                  ? "Probar salida de OBS"
                  : "Abrir pantalla con fondo"}
              </a>
            </div>
          ))}
        </div>
      )}
      <details className="tool">
        <summary>Temas de proyección</summary>
        <form
          className="row"
          onSubmit={(event) => {
            event.preventDefault();
            if (themeName.trim()) saveTheme(themeName.trim());
          }}
        >
          <label>
            Nombre del tema
            <input
              maxLength={48}
              value={themeName}
              onChange={(event) => setThemeName(event.target.value)}
            />
          </label>
          <button disabled={!themeName.trim()}>Guardar tema</button>
        </form>
        {themes.map((theme) => (
          <div className="row" key={theme.name}>
            <button onClick={() => setDraft(theme.style)}>{theme.name}</button>
            <button
              aria-label={`Quitar tema ${theme.name}`}
              onClick={() =>
                saveThemes(themes.filter((item) => item.name !== theme.name))
              }
            >
              Quitar
            </button>
          </div>
        ))}
      </details>
      <div className="row">
        <label>
          <input
            type="checkbox"
            checked={alpha}
            onChange={(e) => setAlpha(e.target.checked)}
          />{" "}
          Vista transparente
        </label>
        <label>
          <input
            type="checkbox"
            checked={guides}
            onChange={(e) => setGuides(e.target.checked)}
          />{" "}
          Rejilla de encuadre
        </label>
      </div>
      <details className="tool">
        <summary>Preparar un anuncio</summary>
        <label>
          Título del anuncio
          <input
            maxLength={160}
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
        </label>
        <label>
          Texto para proyectar
          <textarea
            rows={3}
            maxLength={1600}
            value={notice}
            onChange={(e) => {
              setSlide("");
              setNotice(e.target.value);
            }}
          />
        </label>
        <button
          disabled={!message.length}
          className="primary"
          onClick={() => {
            project(noticeFrame);
            setNotice("");
            setReference("");
            setStatus("Anuncio enviado a la proyección.");
          }}
        >
          <Monitor /> Proyectar anuncio
        </button>
      </details>
      <div className="tool">
        <label>
          Imagen de diapositiva
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={reading}
            onChange={async (e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (!file) return;
              setReading(true);
              try {
                setSlide(await imageData(file));
                setStatus("Imagen lista en la vista previa.");
              } catch (error) {
                setStatus((error as Error).message);
              } finally {
                setReading(false);
              }
            }}
          />
        </label>
        {slide && (
          <div className="row">
            <label>
              Encuadre
              <select
                value={fit}
                onChange={(e) =>
                  setFit(e.target.value === "cover" ? "cover" : "contain")
                }
              >
                <option value="contain">Mostrar completa</option>
                <option value="cover">Llenar la pantalla</option>
              </select>
            </label>
            <button
              className="primary"
              onClick={() => {
                project({ lines: [], image: slide, imageFit: fit });
                setSlide("");
                setStatus("Imagen enviada a la proyección.");
              }}
            >
              <Monitor /> Proyectar imagen
            </button>
            <button onClick={() => setSlide("")}>Cancelar vista previa</button>
          </div>
        )}
      </div>
      <details className="tool">
        <summary>Diseño y ajustes de proyección</summary>
        <div
          className="row projectionPresets"
          role="group"
          aria-label="Estilos rápidos"
        >
          <button
            onClick={() => {
              setDraft({ ...projectionDefaults });
              setAlpha(false);
            }}
          >
            Pantalla de iglesia
          </button>
          <button
            onClick={() => {
              setDraft({
                ...projectionDefaults,
                position: "bottom",
                size: 56,
                stroke: 2,
                shadowBlur: 10,
              });
              setAlpha(true);
            }}
          >
            Letras para streaming
          </button>
        </div>
        <div className="projectionFields">
          <label>
            Transición
            <select
              value={style.transition}
              onChange={(event) => update("transition", event.target.value)}
            >
              <option value="none">Sin transición</option>
              <option value="fade">Fundido</option>
              <option value="rise">Entrada desde abajo</option>
              <option value="zoom">Acercamiento</option>
            </select>
          </label>
          <label>
            Duración de transición (ms)
            <input
              type="number"
              min={100}
              max={1200}
              step={50}
              disabled={style.transition === "none"}
              value={style.transitionMs}
              onChange={(event) =>
                update("transitionMs", event.target.valueAsNumber)
              }
            />
          </label>
          <label>
            Tipografía
            <select
              value={style.font}
              onChange={(e) =>
                update("font", e.target.value as ProjectionStyle["font"])
              }
            >
              {projectionFonts.map((font) => (
                <option key={font}>{font}</option>
              ))}
            </select>
          </label>
          <label>
            Posición
            <select
              value={style.position}
              onChange={(e) => update("position", e.target.value)}
            >
              <option value="top">Arriba</option>
              <option value="center">Centro</option>
              <option value="bottom">Abajo</option>
            </select>
          </label>
          <label>
            Alineación
            <select
              value={style.align}
              onChange={(e) => update("align", e.target.value)}
            >
              <option value="left">Izquierda</option>
              <option value="center">Centro</option>
              <option value="right">Derecha</option>
            </select>
          </label>
          {(
            [
              ["size", "Tamaño", 24, 150, 1],
              ["weight", "Grosor", 400, 900, 100],
              ["margin", "Margen (%)", 2, 22, 1],
              ["lineHeight", "Interlineado", 1, 2, 0.1],
              ["stroke", "Borde", 0, 10, 1],
              ["shadowBlur", "Sombra", 0, 40, 1],
            ] as const
          ).map(([key, name, min, max, step]) => (
            <label key={key}>
              {name}
              <input
                type="number"
                min={min}
                max={max}
                step={step}
                value={style[key]}
                onChange={(e) => update(key, e.target.valueAsNumber)}
              />
            </label>
          ))}
          {(
            [
              ["color", "Letra"],
              ["background", "Fondo"],
              ["outline", "Color del borde"],
              ["shadow", "Color de sombra"],
            ] as const
          ).map(([key, name]) => (
            <label key={key}>
              {name}
              <input
                type="color"
                value={style[key]}
                onChange={(e) => update(key, e.target.value)}
              />
            </label>
          ))}
        </div>
        <label>
          Imagen de fondo
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file)
                try {
                  update("image", await imageData(file));
                  setStatus("Fondo listo en la vista previa.");
                } catch (error) {
                  setStatus((error as Error).message);
                }
            }}
          />
        </label>
        {style.image && (
          <button onClick={() => update("image", "")}>
            Quitar imagen de fondo
          </button>
        )}
      </details>
      {status && <p role="status">{status}</p>}
    </section>
  );
}
