import { mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { openChurchDatabase } from "./schema";
import { startChurchServer } from "./http";
import { billingEnvironment } from "./billing";

const dbFile = resolve(process.env.SONORAMA_DB || "web-data/churches.sqlite");
const origin = process.env.SONORAMA_ORIGIN;
if (origin) {
  const normalized = new URL(origin);
  if (
    normalized.origin !== origin ||
    (normalized.protocol !== "https:" &&
      !["127.0.0.1", "localhost"].includes(normalized.hostname))
  )
    throw Error("SONORAMA_ORIGIN debe ser un origen HTTPS completo sin ruta.");
}
const port = Number(process.env.SONORAMA_PORT || 4173);
const hostname = process.env.SONORAMA_HOST || "127.0.0.1";
if (hostname !== "127.0.0.1" && hostname !== "::1" && !origin)
  throw Error("Configura SONORAMA_ORIGIN antes de usar una interfaz externa.");
mkdirSync(dirname(dbFile), { recursive: true });
const db = openChurchDatabase(dbFile);
const google =
  process.env.SONORAMA_GOOGLE_CLIENT_ID &&
  process.env.SONORAMA_GOOGLE_CLIENT_SECRET
    ? {
        clientId: process.env.SONORAMA_GOOGLE_CLIENT_ID,
        clientSecret: process.env.SONORAMA_GOOGLE_CLIENT_SECRET,
      }
    : undefined;
const geminiKey =
  process.env.SONORAMA_GEMINI_API_KEY || process.env.GEMINI_API_KEY;
const songSearch = geminiKey
  ? {
      key: geminiKey,
      model: process.env.SONORAMA_GEMINI_MODEL || "gemini-3.1-flash-lite",
    }
  : undefined;
const { server } = startChurchServer({
  db,
  root: resolve("dist"),
  port,
  hostname,
  origin,
  trustProxy: process.env.SONORAMA_TRUST_PROXY === "1",
  billing: billingEnvironment(process.env),
  google,
  songSearch,
});
console.log("Sonorama Web · " + (origin || server.url.origin));
