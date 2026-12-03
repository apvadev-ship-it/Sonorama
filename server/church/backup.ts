import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Database } from "bun:sqlite";

const source = resolve(process.env.SONORAMA_DB || "web-data/churches.sqlite");
const date = new Date().toISOString().replace(/[:.]/g, "-");
const target = resolve(
  process.argv[2] || "web-data/backups/sonorama-" + date + ".sqlite",
);
if (!existsSync(source)) throw Error("La base de datos no existe.");
if (existsSync(target))
  throw Error("El archivo de destino ya existe. Usa un nombre diferente.");
mkdirSync(dirname(target), { recursive: true });
const db = new Database(source, { readonly: true });
try {
  db.exec("PRAGMA busy_timeout=5000");
  db.query("VACUUM INTO ?").run(target);
} finally {
  db.close();
}
const copy = new Database(target, { readonly: true });
try {
  if (
    copy.query<{ quick_check: string }, []>("PRAGMA quick_check").get()
      ?.quick_check !== "ok"
  )
    throw Error("SQLite encontró un problema en la copia.");
  console.log("Copia SQLite verificada:", target);
} finally {
  copy.close();
}
