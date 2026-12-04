import express from "express";
import { projectionRooms } from "./projection";
import { HttpError } from "./store";

export function createProjectionPreview() {
  const app = express();
  const rooms = projectionRooms();
  const owner = "ai-studio-preview";
  function personalOnly() {
    throw new HttpError(403, "Usa un espacio de muestra para esta salida.");
  }

  app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.set("X-Content-Type-Options", "nosniff");
    if (req.method !== "GET" && req.get("Sec-Fetch-Site") === "cross-site") {
      res.status(403).json({ error: "Abre la cabina de Sonorama para proyectar." });
      return;
    }
    next();
  });
  app.use(express.json({ limit: 1_450_000 }));
  app.post("/", (req, res) => {
    if (req.body?.church !== undefined) personalOnly();
    res.status(201).json(rooms.create(owner));
  });
  app.use("/:id([\\w-]{32})", async (req, res, next) => {
    const { id } = req.params;
    const key = req.get("Authorization")?.match(/^Bearer ([\w-]{32})$/)?.[1] ?? "";
    if (req.path !== "/") return next();
    try {
      if (req.method === "GET") {
        const since = typeof req.query.since === "string" ? req.query.since : null;
        const result = rooms.read(id, key, since);
        res.status(result.status);
        if (result.status === 200) res.json(await result.json());
        else res.end();
        return;
      }
      if (req.method === "PUT" || req.method === "DELETE") {
        rooms.write(id, key, owner, personalOnly, req.method === "PUT" ? req.body ?? {} : undefined);
        res.status(204).end();
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  });
  app.use((_req, res) => { res.status(404).json({ error: "Ruta no encontrada." }); });
  app.use((error: Error & { status?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status = error instanceof HttpError ? error.status : error.status === 413 ? 413 : 400;
    res.status(status).json({ error: error instanceof HttpError ? error.message : "Revisa el contenido antes de proyectar." });
  });
  return app;
}
