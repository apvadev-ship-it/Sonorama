import { seed, seedSchedulePreview, validDesk, type Desk } from "./model";
import type { Selection } from "./church-client";
import type { ChurchView } from "./church-model";
export type Space = "demo" | "personal" | "schedule-preview";
let opening: Promise<IDBDatabase>;
function database() {
  if (!opening)
    opening = new Promise((resolve, reject) => {
      const request = indexedDB.open("sonorama.workspace", 2);
      request.onupgradeneeded = (event) => {
        if (event.oldVersion === 0) {
          request.result.createObjectStore("spaces");
          request.result.createObjectStore("audio");
        }
        request.result.createObjectStore("churchCache");
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          opening = undefined;
        };
        resolve(db);
      };
      request.onerror = () => {
        opening = undefined;
        reject(request.error);
      };
    });
  return opening;
}
export async function loadDesk(space: Space): Promise<Desk> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("spaces", "readwrite"),
      table = tx.objectStore("spaces"),
      req = table.get(space);
    let result: Desk;
    req.onsuccess = () => {
      result = req.result;
      if (result === undefined) {
        result = space === "schedule-preview"
          ? seedSchedulePreview()
          : seed(space === "demo");
        table.add(result, space);
      } else if (!validDesk(result)) tx.abort();
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () =>
      reject(Error("El espacio no se pudo leer. Los datos se conservaron."));
  });
}
export async function commit(
  space: Space,
  rev: number,
  proposed: Desk,
): Promise<Desk> {
  const next = { ...proposed, rev: rev + 1 };
  if (!validDesk(next))
    throw Error("Revisa el formato de los datos antes de guardar.");
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("spaces", "readwrite"),
      store = tx.objectStore("spaces"),
      req = store.get(space);
    let conflict = false;
    req.onsuccess = () => {
      if (req.result?.rev !== rev) {
        conflict = true;
        tx.abort();
      } else store.put(next, space);
    };
    tx.oncomplete = () => resolve(next);
    tx.onabort = () =>
      reject(
        Error(
          conflict
            ? "El espacio cambió en otra ventana. Vuelve a abrirlo antes de guardar."
            : "El dispositivo no pudo guardar. Revisa el espacio disponible.",
        ),
      );
  });
}
export async function audioFile(
  key: string,
  file?: Blob,
): Promise<Blob | undefined> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("audio", file ? "readwrite" : "readonly"),
      table = tx.objectStore("audio");
    const req = file ? table.put(file, key) : table.get(key);
    tx.oncomplete = () => resolve(file || req.result);
    tx.onabort = () => reject(Error("No se pudo acceder al audio local."));
  });
}
export function download(name: string, text: string, type = "text/plain") {
  if (
    location.hostname === "appassets.androidplatform.net" &&
    window.SonoramaLocal
  ) {
    window.SonoramaLocal.saveText(name, text, type);
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

type ChurchCache = { view: ChurchView; expires: number };
function churchKey({ id, userId }: Selection) {
  return userId + ":" + id;
}
async function churchCache<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("churchCache", mode),
      req = operation(tx.objectStore("churchCache"));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () =>
      reject(Error("No se pudo acceder al repertorio sin conexión."));
  });
}
export function cacheChurch(
  selection: Selection,
  view: ChurchView,
  expires: number,
) {
  const copy: ChurchCache = {
    view: {
      church: view.church,
      desk: view.offlineDesk,
      offlineDesk: view.offlineDesk,
      live: null,
    },
    expires,
  };
  return churchCache("readwrite", (store) =>
    store.put(copy, churchKey(selection)),
  );
}
export async function readChurchCache(selection: Selection) {
  const copy = await churchCache<ChurchCache | undefined>("readonly", (store) =>
    store.get(churchKey(selection)),
  );
  if (!copy) return undefined;
  if (copy.expires > Date.now()) return copy;
  await deleteChurchCache(selection);
}
export function deleteChurchCache(selection: Selection) {
  return churchCache("readwrite", (store) =>
    store.delete(churchKey(selection)),
  );
}
export function clearChurchCache() {
  return churchCache("readwrite", (store) => store.clear());
}
