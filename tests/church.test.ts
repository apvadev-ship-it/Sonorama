import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync } from "node:fs";
import { resolve, join } from "node:path";
import { openChurchDatabase } from "../server/church/schema";
import { startChurchServer } from "../server/church/http";
import { newService, seed, uid, type Desk } from "../src/workstation/model";
import type { Account, ChurchView } from "../src/workstation/church-model";

const password = "Sonorama integration credential";
const root = resolve("build/church-tests");
mkdirSync(root, { recursive: true });
const fixture = mkdtempSync(join(root, "case-"));
await Bun.write(
  join(fixture, "index.html"),
  "<!doctype html><html lang=es><title>Sonorama</title></html>",
);
const dbPath = join(fixture, "store.sqlite");
const db = openChurchDatabase(dbPath);
let providerCalls = 0;
const googleFetch = (async (
  target: string | Request | URL,
  options?: RequestInit,
) => {
  providerCalls++;
  const url = new URL(String(target));
  if (url.hostname === "oauth2.googleapis.com") {
    const form = options?.body as URLSearchParams;
    expect(form.get("code_verifier")).toMatch(/^[a-z0-9_-]{43}$/i);
    return Response.json({
      access_token:
        form.get("code") === "primera-vez"
          ? "cuenta-nueva"
          : "sesion-de-prueba-de-google",
    });
  }
  if (url.hostname === "openidconnect.googleapis.com")
    return Response.json(
      new Headers(options?.headers).get("Authorization") ===
        "Bearer cuenta-nueva"
        ? { sub: "google-usuario-nuevo", name: "Gabriela García" }
        : { sub: "google-identidad-externa-de-prueba" },
    );
  if (url.hostname === "generativelanguage.googleapis.com") {
    const body = JSON.parse(String(options?.body));
    expect(body.store).toBe(false);
    if (
      typeof body.input === "string" &&
      body.input.includes("Tato de Samu Robles")
    )
      return new Response(null, { status: 429 });
    if (Array.isArray(body.input)) {
      if (body.input[0].text.startsWith("Identifica una ficha")) {
        expect(body.tools).toBeUndefined();
        expect(body.input[0].text).toContain("Trato");
        return Response.json({
          steps: [
            { type: "model_output", content: [{ type: "text", text: "1" }] },
          ],
        });
      }
      if (body.input[0].text.startsWith("Detecta canciones separadas")) {
        expect(body.input[1].type).toBe("text");
        expect(body.input[1].text).toContain("Cantos propios");
        expect(body.input[2].mime_type).toBe("image/png");
        return Response.json({
          steps: [
            {
              type: "model_output",
              content: [
                {
                  type: "text",
                  text: JSON.stringify([
                    "{title: Canto del equipo}\n{key: Gm}\n{tempo: 92}\n{time: 6/8}\n[Gm]Texto propio",
                    "{title: Segundo canto}\n[C]Otra línea propia",
                    "[Verso]\nSin título",
                  ]),
                },
              ],
            },
          ],
        });
      }
      expect(body.input[1].type).toBe("image");
      expect(body.input[1].mime_type).toBe("image/png");
      return Response.json({
        steps: [
          {
            type: "model_output",
            content: [
              {
                type: "text",
                text: "{title: Ensayo propio}\n{tempo: 72}\n[C]Vamos juntos",
              },
            ],
          },
        ],
      });
    }
    expect(body.tools).toEqual([{ type: "google_search" }]);
    return Response.json({
      steps: [
        {
          type: "google_search_result",
          result: [
            {
              search_suggestions:
                '<a href="https://www.google.com/search?q=ensayo">Buscar ensayo</a><a href="https://example.org/">Otro sitio</a>',
            },
          ],
        },
        {
          type: "model_output",
          content: [
            {
              type: "text",
              text: JSON.stringify({
                summary: "Canción encontrada.",
                title: "Ensayo propio",
                artist: "Autora",
                key: "Gm",
                keySource: "https://example.org/cancion",
              }),
              annotations: [
                {
                  type: "url_citation",
                  url: "https://example.org/cancion",
                  title: "Catálogo de prueba",
                },
                {
                  type: "url_citation",
                  url: "javascript:void(0)",
                  title: "Descartar",
                },
              ],
            },
          ],
        },
      ],
    });
  }
  throw Error("Proveedor inesperado");
}) as typeof fetch;
const app = startChurchServer({
  db,
  root: fixture,
  hostname: "127.0.0.1",
  port: 0,
  google: { clientId: "cliente-simulado", clientSecret: "secreto-simulado" },
  songSearch: { model: "modelo-simulado", key: "clave-simulada" },
  googleFetch,
});
const origin = app.server.url.origin;
type Actor = { cookie: string; account: Account; recovery: string };
let owner: Actor,
  director: Actor,
  musician: Actor,
  operator: Actor,
  outsider: Actor,
  first: string,
  second: string;
let setupDesk: Desk, draftId: string, publishedId: string, entryId: string;
afterAll(() => app.stop());
async function call(
  route: string,
  method = "GET",
  body?: unknown,
  cookie?: string,
  expected = origin,
) {
  return fetch(origin + "/api/church/" + route, {
    method,
    headers: {
      Origin: expected,
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
const resource = (id: string, part?: string) =>
  "churches/" + id + (part ? "/" + part : "");

test("búsqueda con IA autenticada presenta citas y sugerencias de Google como enlaces seguros", async () => {
  const query = { query: "ensayo de alabanza" };
  expect((await call("song-search", "POST", query)).status).toBe(401);
  const actor = await auth("bustqueda");
  const response = await call("song-search", "POST", query, actor.cookie);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({
    text: "Canción encontrada.",
    match: {
      title: "Ensayo propio",
      artist: "Autora",
      source: "https://example.org/cancion",
      key: "Gm",
      keySource: "https://example.org/cancion",
    },
    sources: [
      { title: "Catálogo de prueba", url: "https://example.org/cancion" },
    ],
    suggestions: [
      { title: "Buscar ensayo", url: "https://www.google.com/search?q=ensayo" },
    ],
  });
});

test("si Google limita la búsqueda web, Gemini identifica Trato a partir de su ficha", async () => {
  const actor = await auth("busqueda.catalogo");
  const response = await call(
    "song-search",
    "POST",
    { query: "Tato de Samu Robles" },
    actor.cookie,
  );
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(result.mode).toBe("catalog-ai");
  expect(result.match.title).toBe("Trato");
  expect(result.match.artist).toBe("Samu Robles");
  expect(result.sources[0].url).toContain("press.heavenmusicgroup.com");
});

test("la foto de un arreglo se transcribe solo para una cuenta autorizada", async () => {
  const binary = Buffer.from(
    await Bun.file("public/icon-192.png").arrayBuffer(),
  );
  const payload = {
    image: "data:image/png;base64," + binary.toString("base64"),
    rights: true,
  };
  const calls = providerCalls;
  expect((await call("song-transcribe", "POST", payload)).status).toBe(401);
  expect(
    (
      await call(
        "song-transcribe",
        "POST",
        { ...payload, rights: false },
        owner.cookie,
      )
    ).status,
  ).toBe(422);
  expect(
    (
      await call(
        "song-transcribe",
        "POST",
        { ...payload, churchId: first },
        outsider.cookie,
      )
    ).status,
  ).toBe(404);
  expect(
    (
      await call(
        "song-transcribe",
        "POST",
        { ...payload, image: "data:image/png;base64,SG9sYQ==" },
        owner.cookie,
      )
    ).status,
  ).toBe(400);
  expect(providerCalls).toBe(calls);
  const reply = await call("song-transcribe", "POST", payload, owner.cookie);
  expect(reply.status).toBe(200);
  expect(reply.headers.get("cache-control")).toBe("no-store");
  expect(await reply.json()).toEqual({
    chart: "{title: Ensayo propio}\n{tempo: 72}\n[C]Vamos juntos",
  });
});

test("el cancionero detecta varias canciones, preserva el cifrado y descarta fragmentos inválidos", async () => {
  const importer = await auth("importador.cancionero");
  const binary = Buffer.from(
    await Bun.file("public/icon-192.png").arrayBuffer(),
  );
  const payload = {
    book: true,
    rights: true,
    text: "Cantos propios",
    images: ["data:image/png;base64," + binary.toString("base64")],
  };
  const calls = providerCalls;
  expect(
    (
      await call(
        "song-transcribe",
        "POST",
        { ...payload, images: Array(4).fill(payload.images[0]) },
        importer.cookie,
      )
    ).status,
  ).toBe(400);
  expect(providerCalls).toBe(calls);
  const reply = await call("song-transcribe", "POST", payload, importer.cookie);
  expect(reply.status).toBe(200);
  const result = await reply.json();
  expect(result.skipped).toBe(1);
  expect(result.charts).toHaveLength(2);
  expect(result.charts[0]).toContain("{key: Gm}\n{tempo: 92}\n{time: 6/8}");
});

test("Google se vincula por identidad y sesión, con estado de un solo uso", async () => {
  const actor = await auth("cuenta.google");
  expect((await call("google/start", "POST", { intent: "link" })).status).toBe(
    401,
  );
  async function begin(
    intent: "link" | "login",
    cookie?: string,
    code = "aprobado",
  ) {
    const started = await call("google/start", "POST", { intent }, cookie);
    expect(started.status).toBe(200);
    const { url: target } = await started.json();
    const url = new URL(target);
    expect(url.hostname).toBe("accounts.google.com");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    const proof = started.headers.get("set-cookie")!.split(";")[0];
    const targetCallback =
      origin +
      "/api/church/google/callback?code=" +
      code +
      "&state=" +
      url.searchParams.get("state");
    return async (withProof = true) =>
      fetch(targetCallback, {
        redirect: "manual",
        headers: withProof ? { Cookie: proof } : {},
      });
  }
  const finish = await begin("link", actor.cookie);
  const calls = providerCalls;
  expect((await finish(false)).headers.get("location")).toBe("/?google=error");
  expect(providerCalls).toBe(calls);
  expect((await finish()).headers.get("location")).toBe("/?google=vinculado");
  expect((await finish()).headers.get("location")).toBe("/?google=error");
  const other = await auth("otra.google");
  expect(
    (await (await begin("link", other.cookie))()).headers.get("location"),
  ).toBe("/?google=ya-vinculado");
  const login = await (await begin("login"))();
  expect(login.headers.get("location")).toBe("/?google=sesion");
  const cookie = login.headers
    .getSetCookie()
    .find((value) => value.startsWith("sonorama_session="))!
    .split(";")[0];
  const account = await (
    await call("account", "GET", undefined, cookie)
  ).json();
  expect(account.user.id).toBe(actor.account.user.id);
  async function newGoogleLogin() {
    const logged = await (await begin("login", undefined, "primera-vez"))();
    expect(logged.headers.get("location")).toBe("/?google=sesion");
    const session = logged.headers
      .getSetCookie()
      .find((value) => value.startsWith("sonorama_session="))!
      .split(";")[0];
    return (await (await call("account", "GET", undefined, session)).json())
      .user;
  }
  const fresh = await newGoogleLogin();
  expect(fresh.name).toBe("Gabriela García");
  expect(fresh.id).not.toBe(actor.account.user.id);
  expect((await newGoogleLogin()).id).toBe(fresh.id);
});
const auth = async (username: string) => {
  const r = await call("register", "POST", {
    username,
    name: username,
    password,
  });
  expect(r.status).toBe(201);
  const cookie = r.headers.get("set-cookie")!.split(";")[0];
  expect(r.headers.get("set-cookie")).toContain("HttpOnly");
  expect(r.headers.get("set-cookie")).toContain("SameSite=Strict");
  const { recovery } = await r.json();
  const account = await (
    await call("account", "GET", undefined, cookie)
  ).json();
  return { cookie, account, recovery };
};
async function invite(actor: Actor, id: string, role: string) {
  const r = await call(resource(id, "invites"), "POST", { role }, actor.cookie);
  expect(r.status).toBe(201);
  return (await r.json()) as { id: string; code: string; expires: number };
}
async function view(id: string, actor: Actor): Promise<ChurchView> {
  const r = await call(resource(id), "GET", undefined, actor.cookie);
  expect(r.status).toBe(200);
  expect(r.headers.get("cache-control")).toBe("no-store");
  return await r.json();
}
beforeAll(async () => {
  [owner, director, musician, operator, outsider] = [
    await auth("propietaria"),
    await auth("director"),
    await auth("musico"),
    await auth("operacion"),
    await auth("externa"),
  ];
  first = (
    await (
      await call("churches", "POST", { name: "Iglesia Norte" }, owner.cookie)
    ).json()
  ).id;
  second = (
    await (
      await call("churches", "POST", { name: "Iglesia Sur" }, outsider.cookie)
    ).json()
  ).id;
  for (const [actor, role] of [
    [director, "director"],
    [musician, "musician"],
    [operator, "operator"],
  ] as const) {
    const code = (await invite(owner, first, role)).code;
    expect((await call("join", "POST", { code }, actor.cookie)).status).toBe(
      200,
    );
    expect((await call("join", "POST", { code }, outsider.cookie)).status).toBe(
      404,
    );
  }
  const original = (await view(first, owner)).desk;
  const s = seed(true).songs[0];
  s.notes = "Anotación reservada de dirección";
  const published = {
    ...newService("Culto compartido", "2030-01-06"),
    published: true,
    entries: [{ id: uid(), score: s, key: "D", practiced: false }],
    team: [
      { memberId: musician.account.user.id, status: "Pendiente" as const },
    ],
  };
  const alternate = seed(true).songs[1];
  alternate.title = "Canción del borrador";
  const draft = {
    ...newService("Culto en borrador", "2030-01-13"),
    entries: [{ id: uid(), score: alternate, key: "G", practiced: false }],
  };
  publishedId = published.id;
  draftId = draft.id;
  entryId = published.entries[0].id;
  setupDesk = {
    ...original,
    songs: [s, alternate],
    services: [published, draft],
  };
  expect(
    (await call(resource(first, "desk"), "PUT", setupDesk, owner.cookie))
      .status,
  ).toBe(200);
});
describe("Sonorama Web · cuentas, iglesias y sincronización", () => {
  test("el catálogo comparte aportes autorizados entre cuentas y descarta notas privadas", async () => {
    const score = {
      ...seed(true).songs[0],
      title: "Arreglo original de integración",
      artist: "Autora de prueba",
      source: "https://example.org/licencia",
      notes: "Contenido privado de dirección",
    };
    const path = "shared-catalog";
    const submission = {
      score,
      license: "CC0",
      church: first,
      confirmed: true,
    };
    expect(
      (
        await call(
          path,
          "POST",
          { ...submission, confirmed: false },
          owner.cookie,
        )
      ).status,
    ).toBe(422);
    expect((await call(path, "POST", submission, musician.cookie)).status).toBe(
      403,
    );
    expect((await call(path, "POST", submission, owner.cookie)).status).toBe(
      201,
    );
    expect((await call(path, "POST", submission, owner.cookie)).status).toBe(
      409,
    );
    const shared = await (
      await call(path + "?q=original", "GET", undefined, outsider.cookie)
    ).json();
    expect(shared).toHaveLength(1);
    expect(shared[0]).toMatchObject({
      title: score.title,
      rights: "CC0",
      notes: "",
    });
    const byTitleAndArtist = await (
      await call(
        path + "?q=" + encodeURIComponent(`${score.title}, de ${score.artist}`),
        "GET",
        undefined,
        outsider.cookie,
      )
    ).json();
    expect(byTitleAndArtist).toEqual(shared);
  });
  test("comunidad, perfiles y notas respetan el alcance de la iglesia y de la cuenta", async () => {
    const base = resource(first, "messages"),
      feed = resource(first, "community");
    expect((await call(feed, "GET", undefined, outsider.cookie)).status).toBe(
      404,
    );
    expect(
      (
        await call(
          base,
          "POST",
          { body: "Anuncio sin autorización", kind: "announcement" },
          musician.cookie,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await call(
          base,
          "POST",
          { body: "Culto en borrador", kind: "message", serviceId: draftId },
          musician.cookie,
        )
      ).status,
    ).toBe(404);
    const announcement = await call(
      base,
      "POST",
      {
        body: "Ensayo antes del culto",
        kind: "announcement",
        serviceId: publishedId,
      },
      director.cookie,
    );
    expect(announcement.status).toBe(201);
    const { id } = await announcement.json();
    expect(
      (await call(base + "/" + id, "PATCH", { liked: true }, musician.cookie))
        .status,
    ).toBe(200);
    expect(
      (await call(base + "/" + id, "PATCH", { liked: true }, musician.cookie))
        .status,
    ).toBe(200);
    expect(
      (await call(base + "/" + id, "DELETE", undefined, musician.cookie))
        .status,
    ).toBe(403);
    const room = await (
      await call(feed, "GET", undefined, musician.cookie)
    ).json();
    expect(room.messages[0]).toMatchObject({
      liked: true,
      likes: 1,
      authorName: "director",
      serviceId: publishedId,
    });
    expect(room.unread).toBe(1);
    expect(
      (
        await call(
          feed + "/seen",
          "POST",
          { sequence: room.messages[0].sequence },
          musician.cookie,
        )
      ).status,
    ).toBe(200);
    expect(
      (await (await call(feed, "GET", undefined, musician.cookie)).json())
        .unread,
    ).toBe(0);
    expect(
      (
        await call(
          "profile",
          "PATCH",
          { name: "Musico de la iglesia", instrument: "Guitarra" },
          musician.cookie,
        )
      ).status,
    ).toBe(200);
    expect(
      (await (await call(feed, "GET", undefined, director.cookie)).json())
        .members,
    ).toContainEqual(
      expect.objectContaining({
        name: "Musico de la iglesia",
        instrument: "Guitarra",
        role: "musician",
      }),
    );
    const create = await call(
      "notes",
      "POST",
      { title: "Apuntes", body: "Solo mi cuenta", pinned: true },
      musician.cookie,
    );
    expect(create.status).toBe(201);
    const note = await create.json();
    expect(
      (await (await call("notes", "GET", undefined, owner.cookie)).json())
        .length,
    ).toBe(0);
    expect(
      (
        await call(
          "notes/" + note.id,
          "PATCH",
          { title: "Otro", body: "Cambios" },
          owner.cookie,
        )
      ).status,
    ).toBe(404);
    expect(
      await (await call("notes", "GET", undefined, musician.cookie)).json(),
    ).toContainEqual(note);
  });
  test("las sesiones identifican a la persona y las iglesias se aíslan en servidor", async () => {
    expect(await (await call("account")).json()).toBeNull();
    expect((await call(resource(first))).status).toBe(401);
    expect(
      (await call(resource(first), "GET", undefined, outsider.cookie)).status,
    ).toBe(404);
    expect(
      (await call(resource(second), "GET", undefined, owner.cookie)).status,
    ).toBe(404);
    expect(
      (await call(resource(second, "desk"), "PUT", setupDesk, owner.cookie))
        .status,
    ).toBe(404);
    expect(
      (
        await call(
          "churches",
          "POST",
          { name: "Iglesia externa" },
          owner.cookie,
          "https://other.invalid",
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await call("login", "POST", {
          username: "propietaria",
          password: "contraseña incorrecta",
        })
      ).status,
    ).toBe(401);
  });
  test("la vista publicada evita borradores, catálogo sin publicar y notas de dirección", async () => {
    for (const reader of [musician, operator]) {
      const v = await view(first, reader);
      expect(v.desk.services.map((s) => s.id)).toEqual([publishedId]);
      expect(v.desk.songs.map((s) => s.title)).toEqual(["Luz del alba"]);
      expect(v.desk.services[0].entries[0].score.notes).toBe("");
      expect(v.desk.members.map((m) => m.id)).toEqual([reader.account.user.id]);
      expect(
        (
          await call(
            resource(first, "desk"),
            "PUT",
            { ...v.desk, role: "Administrador" },
            reader.cookie,
          )
        ).status,
      ).toBe(403);
      expect(
        (await call(resource(first, "access"), "GET", undefined, reader.cookie))
          .status,
      ).toBe(403);
    }
    const full = await view(first, director);
    expect(full.desk.services.map((s) => s.id)).toEqual([publishedId, draftId]);
    expect(full.offlineDesk.services.map((s) => s.id)).toEqual([publishedId]);
    expect(full.offlineDesk.songs[0].notes).toBe("");
    expect(
      (
        await call(
          resource(first, "invites"),
          "POST",
          { role: "director" },
          director.cookie,
        )
      ).status,
    ).toBe(403);
  });
  test("invitaciones canceladas, caducadas y roles limitados", async () => {
    const cancelled = await invite(owner, first, "operator");
    expect(
      (
        await call(
          resource(first, "invites/" + cancelled.id),
          "DELETE",
          undefined,
          owner.cookie,
        )
      ).status,
    ).toBe(200);
    expect(
      (await call("join", "POST", cancelled, outsider.cookie)).status,
    ).toBe(404);
    const expired = await invite(owner, first, "musician");
    db.query("UPDATE invitations SET expires=1 WHERE id=?").run(expired.id);
    expect((await call("join", "POST", expired, outsider.cookie)).status).toBe(
      404,
    );
    expect(
      (
        await call(
          resource(first, "invites"),
          "POST",
          { role: "owner" },
          owner.cookie,
        )
      ).status,
    ).toBe(422);
  });
  test("el pastor consulta la actividad de su iglesia sin editar ni invadir notas personales", async () => {
    const pastor = await auth("pastor-iglesia");
    const { code } = await invite(owner, first, "pastor");
    expect((await call("join", "POST", { code }, pastor.cookie)).status).toBe(200);
    const snapshot = await view(first, pastor);
    expect(snapshot.church.role).toBe("pastor");
    expect(snapshot.desk.services.map((item) => item.id)).toContain(draftId);
    expect(snapshot.offlineDesk.services.map((item) => item.id)).not.toContain(draftId);
    expect((await call(resource(first, "community"), "GET", undefined, pastor.cookie)).status).toBe(200);
    expect((await call(resource(second, "community"), "GET", undefined, pastor.cookie)).status).toBe(404);
    expect((await call(resource(first, "desk"), "PUT", snapshot.desk, pastor.cookie)).status).toBe(403);
    expect((await call("projection", "POST", { church: first }, pastor.cookie)).status).toBe(403);
    expect(await (await call("notes", "GET", undefined, pastor.cookie)).json()).toEqual([]);
  });
  test("práctica individual, asistencia y conflictos por revisión", async () => {
    const initial = await view(first, director);
    expect(
      (
        await call(
          resource(first, "practice"),
          "PUT",
          { serviceId: publishedId, entryId, done: true },
          musician.cookie,
        )
      ).status,
    ).toBe(200);
    expect(
      (await view(first, musician)).desk.services[0].entries[0].practiced,
    ).toBe(true);
    expect(
      (await view(first, operator)).desk.services[0].entries[0].practiced,
    ).toBe(false);
    expect(
      (
        await call(
          resource(first, "attendance"),
          "PUT",
          { serviceId: publishedId, status: "Confirmado" },
          operator.cookie,
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await call(
          resource(first, "attendance"),
          "PUT",
          { serviceId: publishedId, status: "Confirmado" },
          musician.cookie,
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await call(
          resource(first, "desk"),
          "PUT",
          initial.desk,
          director.cookie,
        )
      ).status,
    ).toBe(409);
    const ready = await view(first, director);
    expect(ready.desk.services[0].team[0].status).toBe("Confirmado");
    ready.desk.services[0].entries[0].key = "Eb";
    expect(
      (await call(resource(first, "desk"), "PUT", ready.desk, director.cookie))
        .status,
    ).toBe(200);
    const reader = await view(first, musician);
    expect(reader.desk.services[0].entries[0].key).toBe("Eb");
    expect(reader.desk.services[0].entries[0].practiced).toBe(false);
  });
  test("solo dirección envía fragmentos publicados al equipo", async () => {
    const target = { serviceId: publishedId, entryId, fragment: 0 };
    expect(
      (await call(resource(first, "live"), "PUT", target, musician.cookie))
        .status,
    ).toBe(403);
    expect(
      (await call(resource(first, "live"), "PUT", target, operator.cookie))
        .status,
    ).toBe(403);
    expect(
      (
        await call(
          resource(first, "live"),
          "PUT",
          { ...target, serviceId: draftId },
          director.cookie,
        )
      ).status,
    ).toBe(422);
    expect(
      (await call(resource(first, "live"), "PUT", target, director.cookie))
        .status,
    ).toBe(200);
    expect((await view(first, operator)).live?.entryId).toBe(entryId);
    expect(
      (await call(resource(second, "live"), "PUT", target, outsider.cookie))
        .status,
    ).toBe(422);
    expect((await view(second, outsider)).live).toBeNull();
    expect(
      (
        await call(
          resource(first, "live"),
          "DELETE",
          undefined,
          director.cookie,
        )
      ).status,
    ).toBe(200);
    expect((await view(first, musician)).live).toBeNull();
  });
  test("cambio y revocación de membresía se aplican a sesiones abiertas", async () => {
    const events = await call(
      resource(first, "events"),
      "GET",
      undefined,
      operator.cookie,
    );
    expect(events.status).toBe(200);
    const reader = events.body!.getReader();
    const decoder = new TextDecoder();
    async function until(text: string) {
      let bytes = "";
      while (!bytes.includes(text)) {
        const chunk = await reader.read();
        if (chunk.done) throw Error(bytes);
        bytes += decoder.decode(chunk.value);
      }
    }
    try {
      await until("event: refresh");
      const route = resource(first, "members/" + operator.account.user.id);
      expect(
        (await call(route, "PATCH", { role: "director" }, owner.cookie)).status,
      ).toBe(200);
      await until("event: refresh");
      expect((await view(first, operator)).church.role).toBe("director");
      expect(
        (await call(route, "DELETE", undefined, owner.cookie)).status,
      ).toBe(200);
      await until("event: access-end");
      expect(
        (await call(resource(first), "GET", undefined, operator.cookie)).status,
      ).toBe(404);
      expect(
        (
          await call(
            resource(first, "members/" + owner.account.user.id),
            "DELETE",
            undefined,
            owner.cookie,
          )
        ).status,
      ).toBe(403);
    } finally {
      await reader.cancel();
    }
  });
  test("recuperación revoca las sesiones previas y conserva la membresía", async () => {
    const recovered = await call("recover", "POST", {
      username: "propietaria",
      code: owner.recovery,
      password: "Updated Sonorama test credential",
    });
    expect(recovered.status).toBe(200);
    const cookie = recovered.headers.get("set-cookie")!.split(";")[0];
    expect(
      (await call(resource(first), "GET", undefined, owner.cookie)).status,
    ).toBe(401);
    expect((await call(resource(first), "GET", undefined, cookie)).status).toBe(
      200,
    );
    expect(
      (
        await call("recover", "POST", {
          username: "propietaria",
          code: owner.recovery,
          password,
        })
      ).status,
    ).toBe(401);
    const onDisk = openChurchDatabase(dbPath);
    try {
      expect(
        onDisk.query("SELECT name FROM churches WHERE id=?").get(first),
      ).toEqual({ name: "Iglesia Norte" });
    } finally {
      onDisk.close();
    }
  });
});
