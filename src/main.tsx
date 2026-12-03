import React from "react";
import { createRoot } from "react-dom/client";
import { Workspace } from "./workstation/Workspace";
import { Audience } from "./workstation/output";
import { Landing } from "./Landing";
import { usesSchedulePreview } from "./schedule-preview";
import "./workstation/classic-utilities.css";
import "./workstation/style.css";
import "./workstation/schedule.css";
import "./workstation/pages.css";
import "./workstation/projection.css";
import "./workstation/bible.css";
import "./landing.css";

const params = new URLSearchParams(location.search);
const audience =
  ["publico", "obs", "pantalla"].includes(params.get("salida") || "") ||
  params.get("view") === "projection";
const panel =
  usesSchedulePreview(location) ||
  ["panel", "muestra", "vista", "google", "suscripcion"].some((key) =>
    params.has(key),
  ) ||
  new URLSearchParams(location.hash.slice(1)).has("invitacion") ||
  location.hostname === "appassets.androidplatform.net";
createRoot(document.getElementById("root")!).render(
  audience ? <Audience /> : panel ? <Workspace /> : <Landing />,
);
if (
  import.meta.env.PROD &&
  location.hostname !== "appassets.androidplatform.net" &&
  "serviceWorker" in navigator
) {
  window.addEventListener("load", () =>
    navigator.serviceWorker.register("./sw.js").catch(() => {}),
  );
}
