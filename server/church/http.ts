import { readdirSync } from "node:fs";
import { join } from "node:path";
import { isIP } from "node:net";
import type { Database } from "bun:sqlite";
import {
  canEdit,
  canProject,
  invitationCode,
  roles,
  type Role,
} from "../../src/workstation/church-model";
import { churchStore, cleanScore, HttpError, sessionAge } from "./store";
import {
  fold,
  seed,
  songSearchWords,
  validDesk,
  type Score,
} from "../../src/workstation/model";
import { communityStore } from "./community";
import { billingStore, type BillingConfig } from "./billing";
import { googleAccounts, type GoogleConfig } from "./google";
import { lookupSong, transcribeChart, transcribeSongbook } from "./song-search";
import { projectionRooms } from "./projection";

type Options = {
  db: Database;
  root: string;
  port: number;
  hostname: string;
  origin?: string;
  trustProxy?: boolean;
  billing?: BillingConfig;
  paymentFetch?: typeof fetch;
  google?: GoogleConfig;
  songSearch?: { key: string; model: string };
  googleFetch?: typeof fetch;
};
const signedCookie = "sonorama_session";
const jsonHeaders = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
const response = (
  data: unknown,
  status = 200,
  headers: Record<string, string> = {},
) => Response.json(data, { status, headers: { ...jsonHeaders, ...headers } });
const guard = (value: unknown, length: number, label: string, minimum = 1) => {
  if (
    typeof value !== "string" ||
    value.length > length ||
    value.length < minimum
  )
    throw new HttpError(422, "Revisa " + label + ".");
  return value;
};
const label = (v: unknown, len: number, label: string) =>
  guard(typeof v === "string" ? v.trim() : v, len, label);
const recordId = (v: unknown) => guard(v, 128, "el identificador");
const asRole = (v: unknown) => {
  if (v === "owner" || !roles.includes(v as Role))
    throw new HttpError(422, "Selecciona una función válida.");
  return v as Exclude<Role, "owner">;
};
const username = (v: unknown) => {
  const name = label(v, 40, "el nombre de usuario").toLowerCase();
  if (!/^[a-z0-9][a-z0-9_.-]{2,39}$/.test(name))
    throw new HttpError(
      422,
      "Usa entre 3 y 40 letras, números, puntos, guiones o guiones bajos.",
    );
  return name;
};
async function input(request: Request, max = 8192) {
  if (
    !/^application\/json(?:;|$)/i.test(
      request.headers.get("content-type") || "",
    )
  )
    throw new HttpError(415, "Envía los datos en formato JSON.");
  const body = request.body?.getReader();
  if (!body) throw new HttpError(400, "Faltan los datos de la solicitud.");
  const pieces: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await body.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await body.cancel();
      throw new HttpError(413, "Los datos superan el límite permitido.");
    }
    pieces.push(value);
  }
  try {
    const value = JSON.parse(Buffer.concat(pieces).toString("utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw Error();
    return value as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "Los datos no tienen un formato válido.");
  }
}

export function startChurchServer({
  db,
  root,
  port,
  hostname,
  origin,
  trustProxy = false,
  billing: billingConfig,
  paymentFetch,
  google,
  songSearch,
  googleFetch,
}: Options) {
  const store = churchStore(db);
  const community = communityStore(db, store.access);
  const billing = billingStore(db, billingConfig, paymentFetch);
  const googleAccount = googleAccounts(google, googleFetch);
  const outputs = projectionRooms();
  function sendPhoto(id: string) {
    const photo = community.photo(id);
    if (!photo) throw new HttpError(404, "No hay foto para este perfil.");
    return new Response(new Uint8Array(Buffer.from(photo, "base64")), {
      headers: {
        ...jsonHeaders,
        "Cache-Control": "private, no-store",
        "Content-Type": "image/jpeg",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  }
  function webView(view: ReturnType<typeof store.getView>, userId: string) {
    return {
      ...view,
      planAllowsWrites: billing.churchAccess(view.church.id),
      unreadMessages: community.unread(view.church.id, userId),
    };
  }
  const assets = new Map<string, string>();
  function index(dir: string, prefix = "") {
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, item.name),
        route = prefix + "/" + item.name;
      if (item.isDirectory()) index(file, route);
      else if (item.isFile()) assets.set(route, file);
    }
  }
  index(root);
  assets.set("/", assets.get("/index.html")!);
  const sessions = new Map<
    () => void,
    { church: string; user: string; session: string }
  >();
  const attempts = new Map<string, { until: number; count: number }>();
  let activeAuth = 0;
  function limit(key: string, max: number) {
    const now = Date.now();
    if (attempts.size >= 4096)
      for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
    const previous = attempts.get(key);
    if (previous && previous.until > now) {
      if (++previous.count > max)
        throw new HttpError(
          429,
          "Espera un momento antes de volver a intentarlo.",
        );
      return;
    }
    if (attempts.size >= 8192)
      throw new HttpError(429, "Hay demasiadas solicitudes.");
    attempts.set(key, { count: 1, until: now + 60_000 });
  }
  function broadcast(church?: string, user?: string) {
    for (const [listener, entry] of sessions)
      if (
        (!church || entry.church === church) &&
        (!user || entry.user === user)
      )
        listener();
  }
  const server = Bun.serve({
    hostname,
    port,
    maxRequestBodySize: 8 * 1024 * 1024,
    idleTimeout: 25,
    async fetch(req, server) {
      const url = new URL(req.url),
        pathname = url.pathname,
        method = req.method;
      if (pathname === "/api/health") return response({ ok: true });
      if (!pathname.startsWith("/api/")) {
        const file = assets.get(pathname);
        if (!file || !(method === "GET" || method === "HEAD"))
          return new Response("No encontrado", { status: 404 });
        const asset = Bun.file(file);
        return new Response(method === "HEAD" ? null : asset, {
          headers: {
            "Content-Type": asset.type || "application/octet-stream",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "X-Frame-Options": "DENY",
            "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
            "Cache-Control": pathname.startsWith("/assets/")
              ? "public, max-age=31536000, immutable"
              : "no-cache",
            ...(origin?.startsWith("https:")
              ? { "Strict-Transport-Security": "max-age=31536000" }
              : {}),
          },
        });
      }
      try {
        if (pathname === "/api/billing/webhook" && method === "POST") {
          await billing.webhook(req, url, () => input(req, 16_000));
          broadcast();
          return response({ ok: true });
        }
        if (!pathname.startsWith("/api/church/"))
          throw new HttpError(404, "Ruta no encontrada.");
        const expected = origin || url.origin;
        if (
          !["GET", "HEAD"].includes(method) &&
          req.headers.get("origin") !== expected
        )
          throw new HttpError(
            403,
            "Abre Sonorama desde su dirección habitual.",
          );
        const secure = expected.startsWith("https:") ? "; Secure" : "";
        const cookie = (value: string, maxAge: number) =>
          signedCookie +
          "=" +
          value +
          "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
          maxAge +
          secure;
        const rawCookie =
          req.headers
            .get("cookie")
            ?.match(
              /(?:^|;\s*)sonorama_session=([A-Za-z0-9_-]{43})(?:;|$)/,
            )?.[1] || "";
        const user = store.authenticate(rawCookie);
        const route = pathname.slice("/api/church/".length);
        if (route === "projection" || /^projection\/[\w-]{32}$/.test(route)) {
          const key =
            req.headers.get("authorization")?.replace(/^Bearer /, "") || "";
          const id = route.split("/")[1];
          if (id && method === "GET")
            return outputs.read(id, key, url.searchParams.get("since"));
          const local = ["127.0.0.1", "localhost", "[::1]"].includes(
            new URL(expected).hostname,
          );
          if (!user && !local)
            throw new HttpError(
              401,
              "Inicia sesión para abrir una salida web.",
            );
          const owner = user?.id || "local";
          function authorizeProjection(church: string) {
            if (!user || !canProject(store.access(church, user.id)))
              throw new HttpError(
                403,
                "La salida está reservada al equipo de proyección.",
              );
          }
          if (!id && method === "POST") {
            limit("projection:" + owner, 12);
            const form = await input(req);
            const church =
              form.church === undefined ? undefined : recordId(form.church);
            if (church) authorizeProjection(church);
            return response(outputs.create(owner, church), 201);
          }
          if (id && (method === "PUT" || method === "DELETE")) {
            if (method === "PUT") limit("projection-write:" + id, 240);
            outputs.write(
              id,
              key,
              owner,
              authorizeProjection,
              method === "PUT" ? await input(req, 1_450_000) : undefined,
            );
            return new Response(null, { status: 204, headers: jsonHeaders });
          }
          throw new HttpError(404, "Ruta no encontrada.");
        }
        if (route === "features" && method === "GET")
          return response({
            google: Boolean(google),
            songSearch: Boolean(songSearch),
          });
        if (route === "google/start" && method === "POST") {
          limit(
            "google:" + (user?.id || server.requestIP(req)?.address || "local"),
            8,
          );
          const form = await input(req);
          if (form.intent !== "link" && form.intent !== "login")
            throw new HttpError(422, "Selecciona vincular o iniciar sesión.");
          if (form.intent === "link" && !user)
            throw new HttpError(401, "Inicia sesión para vincular Google.");
          const invite =
            typeof form.invite === "string" ? invitationCode(form.invite) : "";
          const target = invite
            ? "#invitacion=" + encodeURIComponent(invite)
            : "";
          const started = googleAccount.begin(
            expected,
            target,
            form.intent === "link" ? rawCookie : undefined,
          );
          return response({ url: started.url }, 200, {
            "Set-Cookie":
              "sonorama_google=" +
              started.browser +
              "; HttpOnly; SameSite=Lax; Path=/api/church/google/callback; Max-Age=600" +
              secure,
          });
        }
        if (route === "google/callback" && method === "GET") {
          const browser =
            req.headers
              .get("cookie")
              ?.match(
                /(?:^|;\s*)sonorama_google=([A-Za-z0-9_-]{43})(?:;|$)/,
              )?.[1] || "";
          const headers = new Headers({
            ...jsonHeaders,
            "Referrer-Policy": "no-referrer",
          });
          headers.append(
            "Set-Cookie",
            "sonorama_google=; HttpOnly; SameSite=Lax; Path=/api/church/google/callback; Max-Age=0" +
              secure,
          );
          let result = "error",
            target = "";
          try {
            const attempt = googleAccount.consume(
              url.searchParams.get("state") || "",
              browser,
            );
            target = attempt.returnTo;
            const code = guard(
              url.searchParams.get("code"),
              2048,
              "la autorización de Google",
            );
            const { subject, name } = await googleAccount.identity(
              expected,
              code,
              attempt.verifier,
            );
            if (attempt.linkSession) {
              const original = store.authenticate(attempt.linkSession);
              if (!original)
                throw new HttpError(
                  401,
                  "Vuelve a iniciar sesión para vincular Google.",
                );
              store.linkGoogle(original, subject);
              result = "vinculado";
            } else {
              const newSession = store.loginGoogle(subject, name);
              if (user) {
                store.signout(user);
                broadcast(undefined, user.id);
              }
              headers.append(
                "Set-Cookie",
                cookie(newSession, sessionAge / 1000),
              );
              result = "sesion";
            }
          } catch (failure) {
            if (failure instanceof HttpError && failure.status === 404)
              result = "no-vinculado";
            if (failure instanceof HttpError && failure.status === 409)
              result = "ya-vinculado";
          }
          headers.set("Location", "/?google=" + result + target);
          return new Response(null, { status: 303, headers });
        }
        if (route === "account" && method === "GET")
          return response(user ? store.account(user) : null);
        if (
          ["register", "login", "recover"].includes(route) &&
          method === "POST"
        ) {
          const forwarded = trustProxy
            ? req.headers.get("x-real-ip") || ""
            : "";
          const address = isIP(forwarded)
            ? forwarded
            : server.requestIP(req)?.address || "unknown";
          limit("auth:" + address, 30);
          const form = await input(req);
          const loginName = username(form.username);
          limit("account:" + address + ":" + loginName, 10);
          const password = guard(
            form.password,
            128,
            "la contraseña",
            route === "login" ? 1 : 12,
          );
          let result: { session: string; recovery?: string };
          if (activeAuth >= 4)
            throw new HttpError(
              429,
              "Hay varias sesiones iniciando. Vuelve a intentarlo en un momento.",
            );
          activeAuth++;
          try {
            if (route === "login")
              result = { session: await store.login(loginName, password) };
            else if (route === "register")
              result = await store.register(
                loginName,
                label(form.name, 80, "el nombre"),
                password,
              );
            else {
              result = await store.recover(
                loginName,
                guard(form.code, 43, "el código", 43),
                password,
              );
              broadcast();
            }
          } finally {
            activeAuth--;
          }
          if (user) {
            store.signout(user);
            broadcast(undefined, user.id);
          }
          return response(
            { recovery: result.recovery },
            { login: 200, register: 201, recover: 200 }[route],
            { "Set-Cookie": cookie(result.session, sessionAge / 1000) },
          );
        }
        if (!user)
          throw new HttpError(401, "Inicia sesión para abrir tu iglesia.");
        if (route === "shared-catalog" && method === "GET") {
          const search = songSearchWords(
            (url.searchParams.get("q") || "").slice(0, 160),
          );
          return response(
            db
              .query<{ score: string }, [string]>(
                `SELECT score FROM shared_catalog
                 WHERE NOT EXISTS (SELECT 1 FROM json_each(?) WHERE instr(fingerprint, value) = 0)
                 ORDER BY created DESC LIMIT 60`,
              )
              .all(JSON.stringify(search))
              .map((row) => JSON.parse(row.score)),
          );
        }
        if (route === "shared-catalog" && method === "POST") {
          limit("catalog:" + user.id, 8);
          const form = await input(req, 45_000);
          if (form.church !== undefined) {
            const church = recordId(form.church);
            if (!canEdit(store.access(church, user.id)))
              throw new HttpError(
                403,
                "Solicita el aporte al administrador o al director.",
              );
            billing.checkChurch(church);
          } else billing.checkPersonal(user.id);
          if (
            form.confirmed !== true ||
            !["CC0", "CC BY 4.0", "Dominio público"].includes(
              String(form.license),
            )
          )
            throw new HttpError(
              422,
              "Confirma el permiso de redistribución de letra y arreglo.",
            );
          const score = form.score as Score;
          if (
            !validDesk({ ...seed(false), songs: [score] }) ||
            !score.artist.trim()
          )
            throw new HttpError(
              422,
              "Revisa el formato y la autoría del arreglo.",
            );
          if (!/^https:\/\/[^\s]+$/.test(score.source))
            throw new HttpError(
              422,
              "Añade un enlace HTTPS a la procedencia o licencia.",
            );
          const item = {
            ...cleanScore(score, false),
            id: crypto.randomUUID(),
            rights: String(form.license),
          };
          const result = db
            .query("INSERT OR IGNORE INTO shared_catalog VALUES (?,?,?,?,?)")
            .run(
              item.id,
              fold(item.title) + "|" + fold(item.artist),
              user.id,
              JSON.stringify(item),
              Date.now(),
            );
          if (!result.changes)
            throw new HttpError(
              409,
              "Ya existe un título de ese autor en el catálogo compartido.",
            );
          return response(item, 201);
        }
        if (route === "billing" && method === "GET")
          return response(billing.status(user.id));
        if (route === "billing/start" && method === "POST") {
          limit("billing:" + user.id, 8);
          const form = await input(req);
          const email = label(form.email, 254, "el correo de pago");
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
            throw new HttpError(422, "Escribe el correo que usas para pagar.");
          return response(await billing.start(user.id, email), 201);
        }
        if (route === "billing/cancel" && method === "POST")
          return response(await billing.cancel(user.id));
        if (route === "profile" && method === "GET")
          return response(community.profile(user.id));
        if (route === "profile/photo" && method === "GET")
          return sendPhoto(user.id);
        if (route === "profile" && method === "PATCH") {
          limit("profile:" + user.id, 15);
          const form = await input(req, 136_000);
          const instrument =
            typeof form.instrument === "string" && form.instrument.length <= 80
              ? form.instrument.trim()
              : "";
          let photo: string | null | undefined;
          if (form.photo === null) photo = null;
          else if (form.photo !== undefined) {
            photo = guard(form.photo, 128_000, "la foto de perfil");
            const bytes = Buffer.from(photo, "base64");
            if (
              bytes.toString("base64") !== photo ||
              bytes.length < 32 ||
              bytes[0] !== 0xff ||
              bytes[1] !== 0xd8 ||
              bytes[2] !== 0xff ||
              bytes.at(-2) !== 0xff ||
              bytes.at(-1) !== 0xd9
            )
              throw new HttpError(422, "Sube una foto válida.");
          }
          community.saveProfile(
            user.id,
            label(form.name, 80, "el nombre"),
            instrument,
            photo,
          );
          for (const church of store.account(user).churches)
            broadcast(church.id);
          return response(community.profile(user.id));
        }
        if (route === "song-search" && method === "POST") {
          if (!songSearch)
            throw new HttpError(
              503,
              "La búsqueda con IA aún no está configurada.",
            );
          limit("song-search:" + user.id, 6);
          const form = await input(req);
          if (form.churchId !== undefined) {
            const id = recordId(form.churchId);
            store.access(id, user.id);
            billing.checkChurch(id);
          } else {
            billing.checkPersonal(user.id);
          }
          return response(
            await lookupSong(
              label(form.query, 180, "el título o intérprete"),
              songSearch,
              googleFetch,
            ),
          );
        }
        if (route === "song-transcribe" && method === "POST") {
          if (!songSearch)
            throw new HttpError(
              503,
              "La transcripción con IA aún no está configurada.",
            );
          limit("song-transcribe:" + user.id, 4);
          const form = await input(req, 4_160_000);
          if (form.rights !== true)
            throw new HttpError(422, "Confirma que puedes usar la partitura.");
          if (form.churchId !== undefined) {
            const id = recordId(form.churchId);
            if (!canEdit(store.access(id, user.id)))
              throw new HttpError(
                403,
                "Solo dirección puede preparar arreglos para esta iglesia.",
              );
            billing.checkChurch(id);
          } else billing.checkPersonal(user.id);
          return response(
            form.book === true
              ? await transcribeSongbook(form, songSearch, googleFetch)
              : await transcribeChart(form.image, songSearch, googleFetch),
          );
        }
        if (route === "notes" && method === "GET")
          return response(community.notes(user.id));
        if (route === "notes" && method === "POST") {
          billing.checkPersonal(user.id);
          const form = await input(req, 30_000);
          return response(
            community.writeNote(
              user.id,
              label(form.title, 140, "el título"),
              label(form.body, 12000, "la nota"),
              form.pinned === true,
            ),
            201,
          );
        }
        if (/^notes\/[a-f0-9-]{36}$/i.test(route)) {
          const id = route.slice(6);
          if (method === "PATCH") {
            billing.checkPersonal(user.id);
            const form = await input(req, 30_000);
            return response(
              community.writeNote(
                user.id,
                label(form.title, 140, "el título"),
                label(form.body, 12000, "la nota"),
                form.pinned === true,
                id,
              ),
            );
          }
          if (method === "DELETE") {
            community.removeNote(user.id, id);
            return response({ ok: true });
          }
        }
        if (route === "logout" && method === "POST") {
          store.signout(user);
          broadcast(undefined, user.id);
          return response({ ok: true }, 200, { "Set-Cookie": cookie("", 0) });
        }
        if (route === "churches" && method === "POST") {
          billing.checkPersonal(user.id);
          const form = await input(req);
          return response(
            {
              id: store.create(
                user,
                label(form.name, 90, "el nombre de la iglesia"),
              ),
            },
            201,
          );
        }
        if (route === "join" && method === "POST") {
          limit("join:" + user.id, 20);
          const form = await input(req);
          const id = store.join(
            user,
            guard(form.code, 62, "el código de invitación"),
          );
          broadcast(id);
          return response({ id });
        }
        const [group, id, resource, child, extra] = route.split("/");
        if (
          group !== "churches" ||
          !/^[a-f0-9-]{36}$/.test(id || "") ||
          extra !== undefined
        )
          throw new HttpError(404, "Ruta no encontrada.");
        store.access(id, user.id);
        if (
          resource === "photos" &&
          /^[a-f0-9-]{36}$/.test(child || "") &&
          method === "GET"
        ) {
          store.access(id, child);
          return sendPhoto(child);
        }
        if (
          (["desk", "practice", "attendance", "live", "invites"].includes(
            resource,
          ) &&
            ["POST", "PUT"].includes(method)) ||
          (resource === "messages" && ["POST", "PATCH"].includes(method))
        )
          billing.checkChurch(id);
        if (resource === "community" && !child && method === "GET") {
          const before = Number(
            url.searchParams.get("before") || Number.MAX_SAFE_INTEGER,
          );
          if (!Number.isSafeInteger(before) || before < 1)
            throw new HttpError(422, "El cursor de mensajes no es válido.");
          return response(community.feed(id, user, before));
        }
        if (resource === "community" && child === "seen" && method === "POST") {
          const form = await input(req);
          if (
            typeof form.sequence !== "number" ||
            !Number.isSafeInteger(form.sequence) ||
            form.sequence < 0
          )
            throw new HttpError(422, "El mensaje leído no es válido.");
          community.seen(id, user, form.sequence);
          broadcast(id, user.id);
          return response({ ok: true });
        }
        if (resource === "messages" && !child && method === "POST") {
          limit("messages:" + user.id, 35);
          const form = await input(req, 18_000);
          if (form.kind !== "message" && form.kind !== "announcement")
            throw new HttpError(422, "Elige mensaje o anuncio.");
          const messageId = community.post(
            id,
            user,
            label(form.body, 3000, "el mensaje"),
            form.kind,
            form.serviceId ? recordId(form.serviceId) : null,
          );
          broadcast(id);
          return response({ id: messageId }, 201);
        }
        if (resource === "messages" && child && method === "PATCH") {
          const form = await input(req);
          if (typeof form.liked !== "boolean")
            throw new HttpError(
              422,
              "La reacción debe estar activa o inactiva.",
            );
          community.react(id, user, child, form.liked);
          broadcast(id);
          return response({ ok: true });
        }
        if (resource === "messages" && child && method === "DELETE") {
          community.remove(id, user, child);
          broadcast(id);
          return response({ ok: true });
        }
        if (!resource && method === "GET")
          return response(webView(store.getView(id, user), user.id));
        if (resource === "desk" && !child && method === "PUT") {
          const desk = await input(req, 8 * 1024 * 1024);
          const saved = store.save(id, user, desk);
          broadcast(id);
          return response(webView(saved, user.id));
        }
        if (resource === "practice" && !child && method === "PUT") {
          const form = await input(req);
          if (typeof form.done !== "boolean")
            throw new HttpError(422, "El estado de práctica no es válido.");
          const saved = store.mark(
            id,
            user,
            recordId(form.serviceId),
            recordId(form.entryId),
            form.done,
          );
          broadcast(id, user.id);
          return response(webView(saved, user.id));
        }
        if (resource === "attendance" && !child && method === "PUT") {
          const form = await input(req);
          if (form.status !== "Confirmado" && form.status !== "No disponible")
            throw new HttpError(422, "Elige tu disponibilidad.");
          const saved = store.attendance(
            id,
            user,
            recordId(form.serviceId),
            form.status,
          );
          broadcast(id);
          return response(webView(saved, user.id));
        }
        if (resource === "live" && !child && method === "PUT") {
          const form = await input(req),
            fragment = form.fragment;
          if (
            typeof fragment !== "number" ||
            !Number.isInteger(fragment) ||
            fragment < 0
          )
            throw new HttpError(422, "Elige un fragmento válido.");
          const saved = store.cue(
            id,
            user,
            recordId(form.serviceId),
            recordId(form.entryId),
            fragment,
          );
          broadcast(id);
          return response(webView(saved, user.id));
        }
        if (resource === "live" && !child && method === "DELETE") {
          const saved = store.endLive(id, user);
          broadcast(id);
          return response(webView(saved, user.id));
        }
        if (resource === "access" && !child && method === "GET")
          return response(store.administration(id, user));
        if (resource === "invites" && !child && method === "POST") {
          const form = await input(req);
          return response(store.invite(id, user, asRole(form.role)), 201);
        }
        if (resource === "invites" && child && method === "DELETE") {
          store.cancel(id, user, child);
          return response({ ok: true });
        }
        if (
          resource === "members" &&
          child &&
          (method === "PATCH" || method === "DELETE")
        ) {
          const role =
            method === "PATCH" ? asRole((await input(req)).role) : null;
          store.changeMember(id, user, child, role);
          broadcast(id);
          return response({ ok: true });
        }
        if (resource === "events" && !child && method === "GET") {
          if (req.headers.get("sec-fetch-site") === "cross-site")
            throw new HttpError(403, "Abre la sesión desde Sonorama.");
          if (
            sessions.size >= 256 ||
            [...sessions.values()].filter((s) => s.session === user.session)
              .length >= 8
          )
            throw new HttpError(
              429,
              "Hay demasiadas ventanas de sincronización abiertas.",
            );
          server.timeout(req, 0);
          let stop: () => void = () => {};
          const encoder = new TextEncoder();
          const stream = new ReadableStream<Uint8Array>({
            start(controller) {
              const write = (payload: string) =>
                controller.enqueue(encoder.encode(payload));
              const check = (refresh: boolean) => {
                try {
                  if (!store.authenticate(rawCookie)) {
                    write("event: access-end\ndata: session\n\n");
                    stop();
                    return;
                  }
                  store.access(id, user.id);
                  write(
                    refresh ? "event: refresh\ndata: 1\n\n" : ": heartbeat\n\n",
                  );
                } catch {
                  try {
                    write("event: access-end\ndata: membership\n\n");
                  } finally {
                    stop();
                  }
                }
              };
              const update = () => check(true);
              const timer = setInterval(() => check(false), 18000);
              stop = () => {
                clearInterval(timer);
                sessions.delete(update);
                req.signal.removeEventListener("abort", stop);
                try {
                  controller.close();
                } catch {}
              };
              req.signal.addEventListener("abort", stop, { once: true });
              sessions.set(update, {
                church: id,
                user: user.id,
                session: user.session,
              });
              write("retry: 2500\n\n");
              update();
            },
            cancel() {
              stop();
            },
          });
          return new Response(stream, {
            headers: {
              ...jsonHeaders,
              "Content-Type": "text/event-stream; charset=utf-8",
              "X-Accel-Buffering": "no",
            },
          });
        }
        throw new HttpError(404, "Ruta no encontrada.");
      } catch (error) {
        if (error instanceof HttpError)
          return response({ error: error.message }, error.status);
        console.error(
          "Error interno de la API de Sonorama",
          error instanceof Error ? error.name : "unknown",
        );
        return response(
          { error: "No se pudo completar la operación. Intenta de nuevo." },
          500,
        );
      }
    },
  });
  return {
    server,
    stop: () => {
      server.stop(true);
      db.close();
    },
  };
}
