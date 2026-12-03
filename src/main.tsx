import React from "react";
import { createRoot } from "react-dom/client";
import { Workspace } from "./workstation/Workspace";
import { Audience } from "./workstation/output";
import "./workstation/classic-utilities.css";
import "./workstation/style.css";
import "./workstation/schedule.css";
import "./workstation/pages.css";
import "./workstation/projection.css";
import "./workstation/bible.css";

const params = new URLSearchParams(location.search);
const audience =
  ["publico", "obs", "pantalla"].includes(params.get("salida") || "") ||
  params.get("view") === "projection";
createRoot(document.getElementById("root")!).render(
  audience ? <Audience /> : <Workspace />,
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
