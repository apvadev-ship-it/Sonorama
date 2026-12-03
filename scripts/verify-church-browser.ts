import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium, type Page } from "playwright-core";
import { openChurchDatabase } from "../server/church/schema";
import { startChurchServer } from "../server/church/http";

const fixtures = resolve("build/church-browser");
mkdirSync(fixtures, { recursive: true });
mkdirSync("docs/capturas", { recursive: true });
const dir = mkdtempSync(join(fixtures, "run-")),
  db = openChurchDatabase(join(dir, "test.sqlite"));
const app = startChurchServer({
  db,
  root: resolve("dist"),
  hostname: "127.0.0.1",
  port: 0,
});
const origin = app.server.url.origin;
const executablePath =
  process.env.CHROME_PATH ||
  [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true });
const directorContext = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  locale: "es-CO",
});
const musicianContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  locale: "es-CO",
  isMobile: true,
  hasTouch: true,
});
const director = await directorContext.newPage(),
  musician = await musicianContext.newPage();
const passed: string[] = [],
  errors: string[] = [];
for (const page of [director, musician]) {
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message));
}
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).filter({ visible: true });
const heading = (p: Page, name: string) =>
  p.getByRole("heading", { name, exact: true }).waitFor();
const password = "Credencial para pruebas de Sonorama";
async function check(name: string, step: () => Promise<void>) {
  await step();
  passed.push(name);
  console.log("OK", name);
}
async function register(p: Page, name: string, user: string) {
  await button(p, "Crear una cuenta").click();
  await p.getByLabel("Nombre visible").fill(name);
  await p.getByLabel("Usuario", { exact: true }).fill(user);
  await p.getByLabel("Contraseña", { exact: true }).fill(password);
  await button(p, "Crear cuenta").click();
  await p.getByRole("heading", { name: "Código de recuperación" }).waitFor();
  assert.equal(
    (await p.getByLabel("Código", { exact: true }).inputValue()).length,
    43,
  );
  await button(p, "Ya guardé el código").click();
}
async function editPlan(p: Page) {
  await button(p, "Editar culto").click();
  return p.getByRole("dialog");
}
let memberPhoto = "";
try {
  await check(
    "Administrador crea una iglesia e invita a una cuenta móvil",
    async () => {
      await director.goto(origin);
      await director.getByRole("link", { name: "Iniciar sesión", exact: true }).click();
      await director.getByRole("dialog", { name: "Iglesias", exact: true }).waitFor();
      assert.equal(new URL(director.url()).search, "?panel=1");
      assert.equal(
        await director.getByLabel("Código de invitación de tu iglesia").count(),
        0,
      );
      await register(director, "Eva", "eva");
      assert.equal(
        await director.getByLabel("Enlace o código de invitación").count(),
        0,
      );
      await director
        .getByLabel("Nombre de la iglesia")
        .fill("Iglesia Horizonte");
      await button(director, "Crear iglesia").click();
      await heading(director, "Iglesia Horizonte");
      await director.locator(".headerAccount").getByText("Eva", { exact: true }).waitFor();
      await director.locator(".headerAccount").getByText("Administrador", { exact: true }).waitFor();
      await director.getByRole("button", { name: "Cambiar iglesia. Iglesia Horizonte", exact: true }).waitFor();
      assert.equal(await director.getByText("Sincronizado", { exact: true }).count(), 0);
      const desktopSize = director.viewportSize()!;
      await director.setViewportSize({ width: desktopSize.width, height: 580 });
      const fixedSidebar = await director.locator(".sidebarNavigation").evaluate((nav) => {
        const church = nav.previousElementSibling!;
        const footer = nav.nextElementSibling!;
        const top = church.getBoundingClientRect().top;
        const bottom = footer.getBoundingClientRect().bottom;
        nav.scrollTop = nav.scrollHeight;
        return nav.scrollTop > 0 && church.getBoundingClientRect().top === top && footer.getBoundingClientRect().bottom === bottom;
      });
      assert.equal(fixedSidebar, true);
      await director.setViewportSize(desktopSize);
      await button(director, "Iglesias").click();
      await button(director, "Gestionar acceso").click();
      await button(director, "Crear invitación").click();
      const link = director.getByLabel("Enlace de invitación", { exact: true });
      await link.waitFor();
      const musicLink = await link.inputValue();
      assert(musicLink.startsWith(origin + "/#invitacion="));
      const code = await director
        .getByLabel("Código de la familia", { exact: true })
        .inputValue();
      assert.match(code, /^[A-F0-9]{5}(-[A-F0-9]{5}){3}$/);
      await director.screenshot({
        path: "docs/capturas/iglesia-invitacion-escritorio.png",
      });
      await button(director, "Cerrar").click();
      await musician.goto(musicLink);
      assert.equal(await musician.getByLabel("Código de invitación de tu iglesia").inputValue(), code.replaceAll("-", ""));
      await musician.goto(origin + "/?panel=1");
      await button(musician, "Equipo").click();
      await button(musician, "Unirme con un código").click();
      await musician
        .getByLabel("Código de invitación de tu iglesia")
        .fill(code.toLowerCase());
      await register(musician, "Mila", "mila");
      await button(musician, "Unirme").click();
      await heading(musician, "Iglesia Horizonte");
      assert.equal(new URL(musician.url()).hash, "");
      await heading(musician, "Aún no hay un culto publicado");
    },
  );
  await check(
    "El borrador queda con dirección y la publicación llega sin recargar",
    async () => {
      await button(director, "Canciones").click();
      await button(director, "Nueva canción").click();
      const dialog = director.getByRole("dialog");
      await dialog
        .getByLabel("Título", { exact: true })
        .fill("Una voz en equipo");
      await dialog
        .getByLabel("Letra y acordes")
        .fill("[Verso 1]\n[C]Una voz en equipo\n[Coro]\n[G]Cantamos juntos");
      await dialog
        .getByLabel("Derechos de uso")
        .fill("Ejercicio original de prueba");
      await dialog
        .getByLabel("Notas privadas de dirección")
        .fill("Solo para dirección");
      await button(director, "Guardar canción").click();
      await dialog.waitFor({ state: "hidden" });
      await button(director, "Cultos de la Iglesia").click();
      await button(director, "Nuevo culto").click();
      await dialog
        .getByLabel("Nombre del culto")
        .fill("Culto compartido del domingo");
      await button(director, "Añadir canción").click();
      await dialog.getByLabel("Mila · Músico").check();
      await button(director, "Guardar culto").click();
      await dialog.waitFor({ state: "hidden" });
      await heading(musician, "Aún no hay un culto publicado");
      await button(director, "Mi repertorio").click();
      await editPlan(director);
      await dialog
        .getByLabel("Publicado para los miembros de la iglesia")
        .check();
      await button(director, "Guardar culto").click();
      await dialog.waitFor({ state: "hidden" });
      await heading(musician, "Culto compartido del domingo");
      assert.equal(await button(musician, "Editar próximo culto").count(), 0);
      await musician.screenshot({
        path: "docs/capturas/iglesia-repertorio-movil.png",
      });
      await button(musician, "Ver repertorio").click();
      await button(musician, "Confirmar asistencia").click();
      await musician.getByText("Confirmado", { exact: true }).waitFor();
      await editPlan(director);
      await director.waitForFunction(() =>
        [...document.querySelectorAll("select")].some(
          (s) =>
            s.getAttribute("aria-label") === "Confirmación de Mila" &&
            s.value === "Confirmado",
        ),
      );
      await button(director, "Cancelar").click();
    },
  );
  await check(
    "La música sigue el tono nuevo y conserva un ajuste personal",
    async () => {
      await button(musician, "Abrir Una voz en equipo").click();
      assert.equal(
        await musician.getByLabel("Tono personal").inputValue(),
        "C",
      );
      async function tone(next: string) {
        const dialog = await editPlan(director);
        await dialog
          .getByLabel("Tonalidad de Una voz en equipo")
          .selectOption(next);
        await button(director, "Guardar culto").click();
        await dialog.waitFor({ state: "hidden" });
      }
      await tone("D");
      await musician.getByText(/Tono del repertorio D ·/).waitFor();
      assert.equal(
        await musician.getByLabel("Tono personal").inputValue(),
        "D",
      );
      await button(musician, "Subir medio tono").click();
      await tone("G");
      await musician.getByText(/Tono del repertorio G ·/).waitFor();
      assert.equal(
        await musician.getByLabel("Tono personal").inputValue(),
        "D#",
      );
      await button(musician, "Seguir tono del repertorio").click();
      assert.equal(
        await musician.getByLabel("Tono personal").inputValue(),
        "G",
      );
      assert.equal(await musician.getByText("Solo para dirección").count(), 0);
      await button(musician, "Marcar como practicada").click();
      await button(musician, "Practicada ✓").waitFor();
    },
  );
  await check(
    "OBS y pantalla reciben letra e imágenes independientes y exportan PNG",
    async () => {
      await button(director, "Proyección").click();
      await button(director, "Crear enlace para OBS y pantallas").click();
      const url = await director
        .getByLabel("Enlace para OBS (transparente)", { exact: true })
        .inputValue();
      const screenUrl = await director
        .getByLabel("Enlace para pantalla (con fondo)", { exact: true })
        .inputValue();
      const external = await browser.newContext({
        viewport: { width: 1920, height: 1080 },
      });
      try {
        const overlay = await external.newPage(),
          screen = await external.newPage();
        await Promise.all([overlay.goto(url), screen.goto(screenUrl)]);
        await director.getByText("Diseño y ajustes de proyección", { exact: true }).click();
        await director
          .getByRole("combobox", { name: /^Tipografía/ })
          .selectOption("Montserrat");
        await director.getByRole("combobox", { name: "Transición", exact: true }).selectOption("fade");
        await director.getByLabel("Duración de transición (ms)").fill("1200");
        await director
          .getByLabel("Imagen de fondo", { exact: true })
          .setInputFiles("public/icon-192.png");
        await director
          .getByText("Fondo listo en la vista previa.", { exact: true })
          .waitFor();
        assert.equal(
          await screen.locator(".projectionSurface").evaluate((node) => getComputedStyle(node).backgroundImage),
          "none",
        );
        await director.getByText("Temas de proyección", { exact: true }).click();
        await director.getByLabel("Nombre del tema").fill("Domingo");
        await button(director, "Guardar tema").click();
        await button(director, "Descartar cambios").click();
        await button(director, "Domingo").click();
        await button(director, "Aplicar diseño").click();
        await button(director, "Proyectar fragmento").click();
        await overlay
          .locator(".projectionText")
          .getByText("Una voz en equipo", { exact: true })
          .waitFor();
        await screen
          .locator(".projectionText")
          .getByText("Una voz en equipo", { exact: true })
          .waitFor();
        await screen.waitForFunction(() => document.querySelector(".projectionText")?.getAnimations().some(animation => animation.effect?.getTiming().duration === 1200));
        assert.equal(
          await overlay
            .locator(".projectionSurface")
            .evaluate((node) => getComputedStyle(node).backgroundColor),
          "rgba(0, 0, 0, 0)",
        );
        assert.match(
          await screen
            .locator(".projectionSurface")
            .evaluate((node) => getComputedStyle(node).backgroundImage),
          /data:image\/(jpeg|png)/,
        );
        await director
          .getByLabel("Vista transparente", { exact: true })
          .check();
        const downloading = director.waitForEvent("download");
        await button(director, "Descargar PNG transparente").click();
        const file = await downloading;
        assert.equal(file.suggestedFilename(), "sonorama-transparente.png");
        const bytes = Buffer.from(
          await Bun.file((await file.path())!).arrayBuffer(),
        );
        assert.equal(bytes.readUInt32BE(16), 1920);
        assert.equal(bytes.readUInt32BE(20), 1080);
        assert.equal(bytes[25], 6);
        await director
          .getByLabel("Imagen de diapositiva", { exact: true })
          .setInputFiles("public/icon-192.png");
        await director
          .getByRole("combobox", { name: "Encuadre" })
          .selectOption("cover");
        await button(director, "Proyectar imagen").click();
        await overlay.locator(".projectionSlide").waitFor();
        await screen.locator(".projectionSlide").waitFor();
        assert.equal(
          await overlay
            .locator(".projectionSlide")
            .evaluate((node) => getComputedStyle(node).objectFit),
          "cover",
        );
        assert.match(
          (await overlay.locator(".projectionSlide").getAttribute("src")) ?? "",
          /^data:image\/png/,
        );
        await button(director, "Pantalla negra").click();
        await overlay.locator(".projectionSlide").waitFor({ state: "hidden" });
        await button(director, "Restaurar letra").click();
        await director
          .getByText("Preparar un anuncio", { exact: true })
          .click();
        await director
          .getByLabel("Texto para proyectar")
          .fill("Bienvenidos al culto");
        await director.getByLabel("Título del anuncio").fill("Avisos");
        await button(director, "Proyectar anuncio").click();
        await overlay
          .getByText("Bienvenidos al culto", { exact: true })
          .waitFor();
        await screen.getByText("Avisos", { exact: true }).waitFor();

        const writePath = "**/api/church/projection/*";
        await director.route(writePath, async (route) => {
          if (route.request().method() === "PUT") await route.abort();
          else await route.continue();
        });
        await director.getByLabel("Texto para proyectar").fill("Aviso recuperado");
        await button(director, "Proyectar anuncio").click();
        await director.getByText(/La salida web perdió la conexión/).waitFor();
        await director.unroute(writePath);
        await overlay.getByText("Aviso recuperado", { exact: true }).waitFor();
        await director.getByText(/La salida web perdió la conexión/).waitFor({ state: "hidden" });
        assert.equal(await director.getByLabel("Enlace para OBS (transparente)").inputValue(), url);

        await director.route(writePath, async (route) => {
          if (route.request().method() === "PUT") await route.fulfill({ status: 404, json: {} });
          else await route.continue();
        });
        await director.getByLabel("Texto para proyectar").fill("Aviso en un enlace nuevo");
        await button(director, "Proyectar anuncio").click();
        await director.getByText(/El enlace anterior se cerró/).waitFor();
        await director.unroute(writePath);
        await button(director, "Crear enlace para OBS y pantallas").click();
        const replacement = await director.getByLabel("Enlace para OBS (transparente)").inputValue();
        assert.notEqual(replacement, url);
        await overlay.goto(replacement);
        await overlay.getByText("Aviso en un enlace nuevo", { exact: true }).waitFor();
        await button(director, "Cerrar salida").click();
      } finally {
        await external.close();
      }
    },
  );
  await check(
    "Dirección envía el coro y el móvil puede dejar de seguirlo",
    async () => {
      await button(director, "Proyección").click();
      await button(director, "Siguiente fragmento").click();
      await button(director, "Enviar al equipo").click();
      await button(musician, "Seguir culto en vivo").click();
      await musician
        .getByText("Indicación de dirección · Coro", { exact: true })
        .waitFor();
      await musician.screenshot({
        path: "docs/capturas/iglesia-atril-en-vivo.png",
      });
      await button(musician, "Dejar de seguir").click();
      await button(director, "Cerrar seguimiento en vivo").click();
      await musician
        .getByText("Indicación de dirección · Coro", { exact: true })
        .waitFor({ state: "hidden" });
    },
  );
  await check(
    "La copia autorizada se abre sin internet y el navegador recupera el cambio",
    async () => {
      await button(musician, "Volver").click();
      await button(
        musician,
        "Preparar este culto para usar sin internet",
      ).click();
      await musician
        .getByText(/queda en este dispositivo durante 48 horas/)
        .waitFor();
      await musicianContext.setOffline(true);
      await musician.reload();
      await heading(musician, "Iglesia Horizonte");
      await musician
        .getByText(/Sin conexión · Repertorio disponible/)
        .waitFor();
      await button(musician, "Ver repertorio").click();
      await button(musician, "Abrir Una voz en equipo").click();
      assert.equal(
        await musician.getByLabel("Tono personal").inputValue(),
        "G",
      );
      assert.equal(await button(musician, "Marcar como practicada").count(), 0);
      await musicianContext.setOffline(false);
      await musician
        .getByText(/Sin conexión · Repertorio disponible/)
        .waitFor({ state: "hidden" });
    },
  );
  await check(
    "La misma cuenta recupera la práctica desde otro navegador",
    async () => {
      const session = await browser.newContext({
        viewport: { width: 768, height: 1024 },
        locale: "es-CO",
      });
      try {
        const alternate = await session.newPage();
        await alternate.goto(origin + "/?panel=1&acceso=1");
        await alternate.getByLabel("Usuario", { exact: true }).fill("mila");
        await alternate
          .getByLabel("Contraseña", { exact: true })
          .fill(password);
        await button(alternate, "Iniciar sesión").click();
        await alternate
          .getByRole("button", { name: /^Iglesia Horizonte.*Músico/ })
          .click();
        await button(alternate, "Comenzar ensayo").click();
        await button(alternate, "Practicada ✓").waitFor();
        assert.equal(
          await alternate.getByLabel("Tono personal").inputValue(),
          "G",
        );
      } finally {
        await session.close();
      }
    },
  );
  await check(
    "La familia comparte anuncios, reacciones y notas privadas desde dos dispositivos",
    async () => {
      await button(director, "Mi equipo").click();
      await director
        .getByRole("heading", {
          name: "Integrantes de Iglesia Horizonte",
          exact: true,
        })
        .waitFor();
      await director.getByText("Mila", { exact: true }).waitFor();
      await director.screenshot({
        path: "docs/capturas/familia-iglesia-escritorio.png",
      });
      await button(director, "Chat y anuncios").click();
      await director
        .getByLabel("Tipo de mensaje", { exact: true })
        .selectOption("announcement");
      await director
        .getByLabel("Escribe un anuncio")
        .fill("Ensayo general el sábado a las cinco.");
      await director
        .getByLabel("Enlazar culto")
        .selectOption({ label: "Culto compartido del domingo" });
      await button(director, "Enviar").click();
      await director
        .getByText("Ensayo general el sábado a las cinco.", { exact: true })
        .waitFor();
      const mobileNav = musician.getByRole("navigation", {
        name: "Navegación principal",
      });
      const familyLink = mobileNav.getByRole("button", {
        name: "Equipo",
        exact: true,
      });
      await familyLink.click();
      assert.equal(await familyLink.getAttribute("aria-current"), "page");
      await musician
        .getByRole("heading", {
          name: "Integrantes de Iglesia Horizonte",
          exact: true,
        })
        .waitFor();
      await musician.getByText("Editar perfil y foto", { exact: true }).click();
      await musician
        .getByLabel("Instrumento o función", { exact: true })
        .fill("Guitarra");
      await musician
        .getByLabel("Foto de perfil", { exact: true })
        .setInputFiles("public/icon-192.png");
      await musician
        .getByText("Foto lista para guardar.", { exact: true })
        .waitFor();
      await button(musician, "Guardar perfil").click();
      await musician
        .getByText("Perfil actualizado.", { exact: true })
        .waitFor();
      await musician
        .getByRole("img", { name: "Tu foto de perfil", exact: true })
        .waitFor();
      const directoryPhoto = musician.locator(".familyMember img");
      await directoryPhoto.waitFor();
      memberPhoto = (await directoryPhoto.getAttribute("src"))!;
      const photo = await director.request.get(origin + memberPhoto);
      assert.equal(photo.status(), 200);
      assert.equal(photo.headers()["content-type"], "image/jpeg");
      await button(musician, "Mis turnos").click();
      await musician.getByText("Confirmado", { exact: true }).waitFor();
      await button(musician, "No estoy disponible").click();
      await musician
        .locator(".pill")
        .getByText("No disponible", { exact: true })
        .waitFor();
      await button(musician, "Confirmar asistencia").click();
      await musician
        .locator(".pill")
        .getByText("Confirmado", { exact: true })
        .waitFor();
      await musician.screenshot({ path: "docs/capturas/mis-turnos-movil.png" });
      await button(musician, "Avisos de la iglesia").click();
      await musician
        .getByText("Ensayo general el sábado a las cinco.", { exact: true })
        .waitFor();
      await button(musician, "Me gusta").click();
      await button(musician, "Quitar me gusta").waitFor();
      await musician.screenshot({
        path: "docs/capturas/familia-iglesia-movil.png",
      });
      await musician.setViewportSize({ width: 360, height: 800 });
      assert(
        await musician.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await button(musician, "Mis notas").click();
      await button(musician, "Nueva nota").click();
      await musician
        .getByRole("dialog")
        .getByLabel("Título", { exact: true })
        .fill("Entradas de ensayo");
      await musician
        .getByRole("dialog")
        .getByLabel("Nota", { exact: true })
        .fill("Tomar aire antes del coro.");
      await button(musician, "Guardar nota").click();
      await musician.getByText("Entradas de ensayo", { exact: true }).waitFor();
      await musician.setViewportSize({ width: 390, height: 844 });
      await button(director, "Mis notas").click();
      await director
        .getByText("Guarda aquí tus acordes, entradas y recordatorios.")
        .waitFor();
      assert.equal(
        await director.getByText("Entradas de ensayo", { exact: true }).count(),
        0,
      );
      await button(director, "Plan Sonorama").click();
      await director
        .getByRole("heading", { name: "Sonorama Completo", exact: true })
        .waitFor();
      await director.getByText("$10.000", { exact: true }).waitFor();
      assert.match(
        await director.locator(".billingPrice").innerText(),
        /COP al año/,
      );
      await director
        .getByText("El cobro en línea aún no está habilitado.", { exact: true })
        .waitFor();
      const planBox = await director
        .getByRole("dialog", { name: "Plan Sonorama" })
        .boundingBox();
      assert(planBox && planBox.x > 100 && planBox.y > 60);
      await director.screenshot({ path: "docs/capturas/plan-sonorama.png" });
      await button(director, "Cerrar").click();
      await button(musician, "Abrir menú").click();
      await button(musician, "Mi repertorio").click();
      await button(musician, "Abrir Una voz en equipo").click();
    },
  );
  await check(
    "Una revocación cierra el repertorio abierto y elimina su copia local",
    async () => {
      await button(director, "Iglesias").click();
      await button(director, "Gestionar acceso").click();
      await director.getByLabel("Función de Mila").selectOption("operator");
      await musician
        .getByRole("button", { name: "Proyectar fragmento", exact: true })
        .waitFor();
      await button(director, "Revocar acceso de Mila").click();
      await button(director, "Confirmar revocación").click();
      await musician.getByText(/Tu acceso a esta iglesia/).waitFor();
      assert.equal(
        (await musician.request.get(origin + memberPhoto)).status(),
        404,
      );
      assert.equal(
        await musician
          .getByRole("heading", { name: "Una voz en equipo", exact: true })
          .count(),
        0,
      );
      await musicianContext.setOffline(true);
      await musician.reload();
      await musician
        .getByText(/Sin conexión\. Abre tu espacio local/)
        .waitFor();
      await musicianContext.setOffline(false);
    },
  );
  await check(
    "La migración preserva la canción local y omite sus notas privadas",
    async () => {
      await button(director, "Volver a mis iglesias").click();
      await button(director, "Volver a mi espacio local").click();
      await button(director, "Canciones").click();
      await button(director, "Nueva canción").click();
      const dialog = director.getByRole("dialog");
      await dialog
        .getByLabel("Título", { exact: true })
        .fill("Arreglo de la biblioteca personal");
      await dialog
        .getByLabel("Letra y acordes")
        .fill("[C]Una frase de práctica");
      await dialog
        .getByLabel("Derechos de uso")
        .fill("Ejercicio original de prueba");
      await dialog
        .getByLabel("Notas privadas", { exact: true })
        .fill("Nota que queda en el dispositivo");
      await button(director, "Guardar canción").click();
      await dialog.waitFor({ state: "hidden" });
      await button(director, "Iglesias").click();
      await director
        .getByRole("button", { name: /^Iglesia Horizonte.*Administrador/ })
        .click();
      await button(director, "Configuración").click();
      await button(director, "Copiar mi repertorio local").click();
      await button(director, "Copiar a la iglesia").click();
      await director
        .getByText("1 canciones y 0 cultos añadidos.", { exact: true })
        .waitFor();
      await button(director, "Canciones").click();
      await button(
        director,
        "Editar Arreglo de la biblioteca personal",
      ).click();
      assert.equal(
        await director.getByLabel("Notas privadas de dirección").inputValue(),
        "",
      );
    },
  );
  await check(
    "Agenda de cultos con horarios, repertorio y turnos en escritorio y móvil",
    async () => {
      await button(director, "Cerrar").click();
      await button(director, "Cultos de la Iglesia").click();
      await heading(director, "Cultos de la Iglesia");
      await button(director, "Usar horario sugerido").click();
      const suggestions = director.getByRole("dialog", { name: "Configurar horarios" });
      for (const name of ["Jueves · tarde", "Sábado · tarde", "Domingo · mañana"]) {
        assert(await suggestions.getByRole("checkbox", { name, exact: true }).isChecked());
      }
      await suggestions.getByRole("button", { name: "Cancelar", exact: true }).click();
      await button(director, "Configurar horarios").click();
      const schedule = director.getByRole("dialog", { name: "Configurar horarios" });
      assert.deepEqual(await schedule.getByRole("rowheader").allTextContents(), [
        "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo",
      ]);
      for (const [label, time] of [
        ["Martes · tarde", "19:00"], ["Jueves · tarde", "19:30"],
        ["Sábado · tarde", "18:00"], ["Domingo · mañana", "09:00"],
        ["Domingo · tarde", "17:30"],
      ]) {
        await schedule.getByRole("checkbox", { name: label, exact: true }).check();
        await schedule.getByLabel(`Hora del ${label}`, { exact: true }).fill(time);
      }
      await button(director, "Guardar horarios").click();
      await button(director, "Culto del martes · Tarde").waitFor();
      await button(director, "Configurar horarios").click();
      assert.equal(await schedule.getByLabel("Hora del Domingo · mañana", { exact: true }).inputValue(), "09:00");
      assert.equal(await schedule.getByLabel("Hora del Domingo · tarde", { exact: true }).inputValue(), "17:30");
      await schedule.getByRole("button", { name: "Cerrar", exact: true }).click();
      await button(director, "Culto compartido del domingo").click();
      await heading(director, "Culto compartido del domingo");
      const scheduleShape = await director.locator(".schedule-grid").evaluate((grid) => {
        const bounds = (selector: string) => grid.querySelector(selector)!.getBoundingClientRect();
        return {
          agendaOnLeft: bounds(".schedule-agenda").right < bounds(".schedule-banner").left,
          aligned: Math.abs(bounds(".schedule-agenda").top - bounds(".schedule-banner").top) < 2,
          repertoireFullWidth: Math.abs(bounds(".schedule-columns > .schedule-panel").width - bounds(".schedule-banner").width) < 2,
          teamBelow: bounds(".schedule-side").top > bounds(".schedule-columns > .schedule-panel").bottom,
        };
      });
      assert.deepEqual(scheduleShape, { agendaOnLeft: true, aligned: true, repertoireFullWidth: true, teamBelow: true });
      await button(director, "Turnos y asistencia").click();
      const editor = director.getByRole("dialog", { name: "Editar culto" });
      await editor
        .getByRole("heading", { name: "Músicos asignados", exact: true })
        .waitFor();
      await editor.getByRole("checkbox", { name: /^Eva ·/ }).check();
      await editor.getByLabel("Confirmación de Eva").selectOption("Confirmado");
      const serviceDate = await editor
        .getByLabel("Fecha", { exact: true })
        .inputValue();
      const rehearsal = new Date(serviceDate + "T00:00:00Z");
      rehearsal.setUTCDate(rehearsal.getUTCDate() - 1);
      await editor
        .getByLabel("Ensayo", { exact: true })
        .fill(rehearsal.toISOString().slice(0, 10) + "T17:00");
      await editor
        .getByText("Horario y datos del culto", { exact: true })
        .click();
      await editor.getByLabel("Categoría", { exact: true }).fill("Dominical");
      await editor.getByLabel("Líder de alabanza").fill("Eva");
      await editor
        .getByLabel("Notas del director")
        .fill("Repasar entradas y tonalidades en el ensayo.");
      await button(director, "Guardar culto").click();
      await editor.waitFor({ state: "hidden" });
      await director
        .locator(".schedule-person")
        .getByText("Confirmado", { exact: true })
        .waitFor();
      await director
        .getByText("Repasar entradas y tonalidades en el ensayo.", {
          exact: true,
        })
        .waitFor();
      const songs = director.locator(".schedule-songs");
      await button(director, "Añadir").click();
      const picker = director.getByRole("dialog", {
        name: "Añadir al repertorio",
      });
      await picker
        .getByLabel("Buscar canción")
        .fill("Arreglo de la biblioteca personal");
      await picker
        .getByRole("button", { name: /^Arreglo de la biblioteca personal/ })
        .click();
      await picker.waitFor({ state: "hidden" });
      await songs
        .getByText("Arreglo de la biblioteca personal", { exact: true })
        .waitFor();
      await songs
        .getByLabel("Opciones de Arreglo de la biblioteca personal")
        .click();
      await button(director, "Subir en el orden").click();
      await songs
        .getByRole("listitem")
        .first()
        .getByText("Arreglo de la biblioteca personal", { exact: true })
        .waitFor();
      await director.getByText("Orden actualizado.", { exact: true }).waitFor();
      await button(director, "Culto del sábado · Tarde").click();
      await button(director, "Culto compartido del domingo").click();
      await director.screenshot({
        path: "docs/capturas/cultos-agenda-escritorio.png",
      });
      await director.setViewportSize({ width: 390, height: 844 });
      await director.screenshot({
        path: "docs/capturas/cultos-agenda-movil.png",
      });
      assert(
        await director.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await button(director, "Configurar horarios").click();
      assert.equal(await schedule.getByRole("checkbox", { name: "Domingo · tarde", exact: true }).isChecked(), true);
      assert(await schedule.evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth + 1));
      await schedule.getByRole("button", { name: "Cerrar", exact: true }).click();
      const repertoire = director.getByRole("button", {
        name: /^Repertorio \(/,
      });
      assert.equal(await repertoire.getAttribute("aria-expanded"), "false");
      await repertoire.click();
      await songs
        .getByText("Arreglo de la biblioteca personal", { exact: true })
        .waitFor();
      await button(director, "Cambiar culto").click();
      await button(director, "Culto del sábado · Tarde").click();
      await heading(director, "Culto del sábado · Tarde");
      assert.equal(await button(director, "Culto del sábado · Tarde").count(), 0);
      await director.setViewportSize({ width: 1440, height: 900 });
      await button(director, "Mi repertorio").click();
      const week = director.locator(".weeklyCards");
      const order = await week
        .locator("button .schedule-agenda-title strong")
        .allTextContents();
      assert.deepEqual(order.slice(0, 2), [
        "Culto del martes · Tarde",
        "Culto del jueves · Tarde",
      ]);
      await week
        .getByRole("button", { name: /Culto compartido del domingo/ })
        .click();
      await director.getByText("Líder de alabanza", { exact: true }).waitFor();
      await director
        .locator(".serviceCredits")
        .getByText("Eva", { exact: true })
        .nth(1)
        .waitFor();
      await director.screenshot({
        path: "docs/capturas/repertorio-semanal-escritorio.png",
      });
      await director.setViewportSize({ width: 390, height: 844 });
      assert(
        await director.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await director.screenshot({
        path: "docs/capturas/repertorio-semanal-movil.png",
      });
    },
  );
  assert.deepEqual(errors, []);
  await Bun.write(
    "docs/church-browser-results.json",
    JSON.stringify({ browser: browser.version(), passed, errors }, null, 2),
  );
} catch (e) {
  console.error(
    "Acompañamiento",
    await director
      .locator("body")
      .innerText()
      .catch(() => ""),
    await musician
      .locator("body")
      .innerText()
      .catch(() => ""),
    errors,
  );
  throw e;
} finally {
  await browser.close();
  app.stop();
}
