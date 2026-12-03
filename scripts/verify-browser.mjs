import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
const dir = path.resolve("docs/capturas");
await mkdir(dir, { recursive: true });
let previewRevision = "initial";
const server = await preview({
  preview: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
  plugins: [
    {
      name: "verify-preview-freshness",
      configurePreviewServer(server) {
        server.middlewares.use((_request, response, next) => {
          response.setHeader("X-Preview-Revision", previewRevision);
          next();
        });
      },
    },
  ],
});
const url = "http://127.0.0.1:" + server.httpServer.address().port;
const executablePath =
  process.env.CHROME_PATH ||
  [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  locale: "es-CO",
});
const page = await context.newPage();
page.setDefaultTimeout(6500);
const passed = [],
  errors = [],
  network = [];
page.on("requestfailed", (r) => network.push([r.url(), r.failure()]));
page.on("response", (r) =>
  network.push([
    r.url(),
    r.status(),
    r.headers()["content-type"],
    r.fromServiceWorker(),
  ]),
);
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
page.on("pageerror", (e) => errors.push(e.message));
const by = (name) => page.getByRole("button", { name, exact: true });
const visible = async (locator) => locator.waitFor({ state: "visible" });
async function check(name, fn) {
  await fn();
  passed.push(name);
  console.log("OK", name);
}
try {
  await check("Portada pública y acceso al panel en escritorio y celular", async () => {
    await page.goto(url);
    await visible(page.getByRole("heading", { name: /Prepara el culto/ }));
    await page.screenshot({ path: path.join(dir, "portada-escritorio.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await visible(page.getByRole("link", { name: "Iniciar sesión" }));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: path.join(dir, "portada-celular.png"), fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("link", { name: "Abrir el panel" }).click();
    await visible(page.getByRole("heading", { name: "Mi espacio musical" }));
  });
  await check("El preview de Cultos abre el jueves en un espacio separado", async () => {
    await page.goto(url + "/?muestra=cultos");
    const thursday = page.getByRole("heading", { name: "Jueves de Estudio Bíblico", exact: true });
    await visible(thursday);
    await visible(by("Modo en vivo"));
    await page.getByRole("button", { name: /Martes de Oración y Doctrina/ }).click();
    await visible(page.getByRole("heading", { name: "Martes de Oración y Doctrina", exact: true }));
    await page.reload();
    await visible(thursday);
    await page.goto(url + "/?vista=cultos");
    await visible(page.getByText("Aún no hay cultos", { exact: true }));
  });
  await page.goto(url + "/?muestra=1");
  await visible(page.getByRole("heading", { name: "Mi espacio musical" }));
  await check(
    "La vista previa descarga el HTML vigente y abre sin conexión",
    async () => {
      await page.waitForFunction(() =>
        Boolean(navigator.serviceWorker.controller),
      );
      previewRevision = "updated";
      const current = await page.reload();
      assert.equal(await current.headerValue("x-preview-revision"), "updated");
      await context.setOffline(true);
      try {
        const saved = await page.reload();
        assert.equal(await saved.headerValue("x-preview-revision"), "initial");
        await visible(
          page.getByRole("heading", {
            name: "Mi espacio musical",
            exact: true,
          }),
        );
      } finally {
        await context.setOffline(false);
      }
    },
  );
  await check("Inicio y navegación en seis resoluciones", async () => {
    assert.equal(
      await page.locator("html").getAttribute("data-theme"),
      "light",
    );
    for (const [width, height] of [
      [360, 800],
      [390, 844],
      [768, 1024],
      [1366, 768],
      [1440, 900],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height });
      await page.screenshot({
        path: path.join(dir, "inicio-" + width + "x" + height + ".png"),
      });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await by("Ver repertorio").click();
      await visible(
        page.getByRole("heading", { name: "Mi repertorio", exact: true }),
      );
      await by("Inicio").filter({ visible: true }).click();
      if (width <= 850) {
        const mobile = page.getByRole("navigation", {
          name: "Navegación principal",
        });
        await mobile
          .getByRole("button", { name: "Cultos", exact: true })
          .click();
        await visible(
          page.getByRole("heading", {
            name: "Cultos de la Iglesia",
            exact: true,
          }),
        );
        assert.equal(
          await mobile
            .getByRole("button", { name: "Cultos", exact: true })
            .getAttribute("aria-current"),
          "page",
        );
        await mobile
          .getByRole("button", { name: "Inicio", exact: true })
          .click();
      }
    }
  });
  await check(
    "Cultos y Canciones comparten menú y tipografía en escritorio y móvil",
    async () => {
      for (const [width, height] of [
        [1440, 900],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height });
        await by(width > 850 ? "Cultos de la Iglesia" : "Cultos").click();
        const layout = () =>
          page.evaluate(() => {
            const headline = getComputedStyle(
              document.querySelector("main h1"),
            );
            const menu = (selector) =>
              Array.from(document.querySelectorAll(selector), (button) =>
                button.textContent.trim(),
              );
            return {
              desktop: menu(".sidebar nav button"),
              mobile: menu(".bottomNav button"),
              brand: document.querySelector(".headerBrand").textContent,
              type: [
                headline.fontFamily,
                headline.fontSize,
                headline.fontWeight,
                headline.color,
              ],
            };
          });
        const schedule = await layout();
        await by("Canciones").click();
        await visible(
          page.getByRole("heading", { name: "Canciones", exact: true }),
        );
        assert.deepEqual(await layout(), schedule);
        assert.deepEqual(schedule.mobile, [
          "Inicio",
          "Cultos",
          "Repertorio",
          "Canciones",
          "Equipo",
        ]);
        assert.equal(
          await by("Canciones").getAttribute("aria-current"),
          "page",
        );
        await page.screenshot({
          path: path.join(dir, "coros-" + width + "x" + height + ".png"),
        });
        await by("Inicio").click();
      }
    },
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await check(
    "Atril, cejilla, práctica, metrónomo y proyección pública",
    async () => {
      await by("Comenzar ensayo").click();
      assert.equal(await page.getByLabel("Tono personal").inputValue(), "D");
      await by("Subir medio tono").click();
      assert.equal(await page.getByLabel("Tono personal").inputValue(), "D#");
      await page.getByText("Ajustes de lectura", { exact: true }).click();
      await page.getByLabel("Cejilla").selectOption("2");
      await by("Tono original").click();
      await by("Marcar como practicada").click();
      await visible(by("Practicada ✓"));
      await by("Iniciar metrónomo").click();
      await by("Detener metrónomo").click();
      await page.getByText("Ajustes de lectura", { exact: true }).click();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: path.join(dir, "atril-1440.png") });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => window.scrollTo(0, 0));
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.screenshot({ path: path.join(dir, "atril-movil.png") });
      await page.setViewportSize({ width: 1440, height: 900 });
      const popup = context.waitForEvent("page");
      await by("Proyectar fragmento").click();
      const audience = await popup;
      await visible(
        audience.getByText("Abre la ventana, entra el sol,", { exact: true }),
      );
      assert(!(await audience.locator("body").innerText()).includes("Verso"));
      await by("Pantalla negra").click();
      await audience.waitForFunction(
        () => document.body.innerText.trim() === "",
      );
      await by("Restaurar letra").click();
      await visible(
        audience.getByText("Abre la ventana, entra el sol,", { exact: true }),
      );
      await audience.screenshot({
        path: path.join(dir, "salida-congregacion.png"),
      });
      await by("Cerrar salida").click();
    },
  );
  await check("Audio local persistente, velocidad y bucle A–B", async () => {
    const sampleRate = 8000;
    const samples = sampleRate * 4;
    const wave = Buffer.alloc(44 + samples * 2);
    wave.write("RIFF", 0);
    wave.writeUInt32LE(wave.length - 8, 4);
    wave.write("WAVEfmt ", 8);
    wave.writeUInt32LE(16, 16);
    wave.writeUInt16LE(1, 20);
    wave.writeUInt16LE(1, 22);
    wave.writeUInt32LE(sampleRate, 24);
    wave.writeUInt32LE(sampleRate * 2, 28);
    wave.writeUInt16LE(2, 32);
    wave.writeUInt16LE(16, 34);
    wave.write("data", 36);
    wave.writeUInt32LE(samples * 2, 40);
    await page.locator('input[type="file"]').setInputFiles({
      name: "ensayo.wav",
      mimeType: "audio/wav",
      buffer: wave,
    });
    await page.waitForFunction(
      () => document.querySelector("audio")?.duration === 4,
    );
    await page.getByLabel("Velocidad").selectOption("0.75");
    assert.equal(
      await page.locator("audio").evaluate((a) => a.playbackRate),
      0.75,
    );
    await by("Inicio A").click();
    await page.locator("audio").evaluate((a) => (a.currentTime = 2));
    await by("Fin B").click();
    await page.locator("audio").evaluate((a) => (a.currentTime = 3));
    await page.waitForFunction(
      () => document.querySelector("audio")?.currentTime === 0,
    );
    await page.reload();
    await by("Comenzar ensayo").click();
    await page.waitForFunction(
      () => document.querySelector("audio")?.duration === 4,
    );
  });
  await check(
    "Cabina con vista previa y cambios detrás de pantalla negra",
    async () => {
      await by("Proyección").click();
      const popup = context.waitForEvent("page");
      await by("Proyectar fragmento").click();
      const audience = await popup;
      await visible(
        audience.getByText("Abre la ventana, entra el sol,", { exact: true }),
      );
      await by("Pantalla negra").click();
      await by("Siguiente fragmento").click();
      await by("Proyectar fragmento").click();
      await audience.waitForFunction(
        () => document.body.innerText.trim() === "",
      );
      await by("Restaurar letra").click();
      await visible(
        audience.getByText("Luz del alba, voz de paz,", { exact: true }),
      );
      await page.screenshot({ path: path.join(dir, "cabina-1440.png") });
      await by("Cerrar salida").click();
    },
  );
  await check(
    "Consulta de Juan 3:16, referencia pública y búsqueda fuera de línea",
    async () => {
      await page.keyboard.press("Control+k");
      await page.getByLabel("Búsqueda universal").fill("Juan 3:16");
      await page.getByRole("button", { name: /en la Biblia/ }).click();
      await visible(
        page.locator("blockquote").filter({ hasText: "Porque de tal manera" }),
      );
      await by("Guardar favorito").click();
      const popup = context.waitForEvent("page");
      await by("Proyectar versículo").click();
      const audience = await popup;
      await visible(audience.getByText("Juan 3:16 · RV1909"));
      await by("Cerrar salida").click();
      await page.locator(".bibleDesk h1").click();
      await page.keyboard.press("/");
      const quick = page.getByLabel("Referencia o palabras");
      assert.equal(await quick.evaluate((input) => input === document.activeElement), true);
      await quick.fill("Jn 3 17");
      const quickOutput = context.waitForEvent("page");
      await by("Buscar y proyectar").click();
      await visible((await quickOutput).getByText("Juan 3:17 · RV1909", { exact: true }));
      await by("Cerrar salida").click();
      await by("Mi repertorio").click();
      await by("Preparar este culto para usar sin internet").click();
      await visible(page.getByText(/Disponible sin internet:/));
      await context.setOffline(true);
      await page.reload();
      await visible(by("Comenzar ensayo"));
      await by("Biblia").click();
      await page.getByLabel("Referencia o palabras").fill("Salmos 23:1");
      await by("Buscar").filter({ visible: true }).last().click();
      await visible(
        page.locator("blockquote").filter({ hasText: "mi pastor" }),
      );
      await context.setOffline(false);
    },
  );
  await check(
    "Espacio personal vacío, cinco canciones, músico y culto publicado",
    async () => {
      await by("Inicio").click();
      await by("Usar mi espacio").click();
      await visible(
        page.getByRole("heading", { name: "Prepara tu primer culto" }),
      );
      await by("Mi equipo").click();
      await page.getByLabel("Nombre", { exact: true }).fill("Sara");
      await by("Añadir integrante").click();
      await visible(page.getByText("Sara", { exact: true }));
      await by("Canciones").filter({ visible: true }).click();
      await visible(
        page.getByText("122 canciones disponibles", { exact: true }),
      );
      assert.equal(
        await page.getByText("Alabanza contemporánea", { exact: true }).count(),
        0,
      );
      const choosingPhoto = page.waitForEvent("filechooser");
      await by("Escanear foto con IA").click();
      await (await choosingPhoto).setFiles("public/icon-192.png");
      const photoImport = page.getByRole("dialog", {
        name: "Importar cancionero",
      });
      await visible(photoImport.getByText("icon-192.png", { exact: false }));
      await photoImport
        .getByRole("button", { name: "Cerrar", exact: true })
        .click();
      await visible(page.getByRole("button", { name: /^Firmes y adelante/ }));
      for (let i = 1; i <= 5; i++) {
        await by("Nueva canción").click();
        const dialog = page.getByRole("dialog");
        await dialog.getByLabel("Título", { exact: true }).fill("Ensayo " + i);
        await dialog
          .getByLabel("Letra y acordes")
          .fill("[Coro]\n[C]Cantamos [G]juntos");
        await dialog
          .getByLabel("Derechos de uso")
          .fill("Composición propia de prueba");
        await dialog.getByLabel("Notas privadas").fill("Solo para el músico");
        await by("Guardar canción").click();
        await dialog.waitFor({ state: "hidden" });
      }
      await by("Cultos de la Iglesia").click();
      await by("Nuevo culto").click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Nombre del culto").fill("Domingo de prueba");
      for (let i = 1; i <= 5; i++) {
        await dialog
          .getByLabel("Canción de la biblioteca")
          .selectOption({ label: "Ensayo " + i });
        await by("Añadir canción").click();
      }
      await dialog.getByLabel("Tonalidad de Ensayo 1").selectOption("Bb");
      await dialog.getByLabel("Sara · Guitarra").check();
      await dialog
        .getByLabel("Confirmación de Sara")
        .selectOption("Confirmado");
      await dialog.getByLabel("Publicado en este espacio local").check();
      await by("Guardar culto").click();
      await dialog.waitFor({ state: "hidden" });
      await by("Inicio").click();
      await visible(page.getByRole("heading", { name: "Domingo de prueba" }));
      await page.reload();
      await by("Comenzar ensayo").click();
      assert.equal(await page.getByLabel("Tono personal").inputValue(), "Bb");
      await by("Siguiente canción").click();
      await visible(page.getByRole("heading", { name: "Ensayo 2" }));
    },
  );
  await check(
    "Revisión congelada y reanudación con datos guardados",
    async () => {
      await by("Canciones").filter({ visible: true }).click();
      await by("Editar Ensayo 1").click();
      await page.getByLabel("Título", { exact: true }).fill("Nueva revisión");
      await by("Guardar canción").click();
      await by("Inicio").click();
      await by("Comenzar ensayo").click();
      await visible(page.getByRole("heading", { name: "Ensayo 1" }));
      const tab = await context.newPage();
      await tab.goto(url + "/?panel=1");
      await visible(tab.getByRole("heading", { name: "Domingo de prueba" }));
      await tab.close();
    },
  );
  await check("Tema oscuro y biblioteca móvil", async () => {
    if ((await page.locator("html").getAttribute("data-theme")) !== "dark")
      await by("Cambiar tema").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await by("Canciones").filter({ visible: true }).click();
    await page.getByLabel("Buscar canción").fill("revision");
    await visible(page.getByText("Nueva revisión", { exact: true }));
    await page.screenshot({
      path: path.join(dir, "biblioteca-movil-oscura.png"),
    });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await by("Cultos").click();
    assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
    await page.goto(url + "/?vista=cultos");
    await visible(
      page.getByRole("heading", { name: "Cultos de la Iglesia", exact: true }),
    );
    assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  });
  await check(
    "Escrituras simultáneas preservan el último cambio confirmado",
    async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await by("Mi equipo").click();
      const other = await context.newPage();
      await other.goto(url + "/?panel=1");
      await other
        .getByRole("button", { name: "Mi equipo", exact: true })
        .click();
      await other
        .getByLabel("Nombre", { exact: true })
        .fill("Cambio en otra pestaña");
      await other
        .getByRole("button", { name: "Añadir integrante", exact: true })
        .click();
      await visible(other.getByText("Cambio en otra pestaña", { exact: true }));
      await page
        .getByLabel("Nombre", { exact: true })
        .fill("Cambio con revisión anterior");
      await by("Añadir integrante").click();
      await visible(page.getByText(/El espacio cambió en otra ventana/));
      await page.reload();
      await by("Mi equipo").click();
      await visible(page.getByText("Cambio en otra pestaña", { exact: true }));
      assert.equal(
        await page
          .getByText("Cambio con revisión anterior", { exact: true })
          .count(),
        0,
      );
      await other.close();
    },
  );
  await check(
    "Himnario real, búsqueda por fuentes y Biblia abreviada",
    async () => {
      await by("Canciones").click();
      const library = page.getByRole("region", { name: "Biblioteca musical" });
      await visible(
        library.getByRole("button", { name: /^Firmes y adelante/ }),
      );
      await library.getByRole("button", { name: "Coros", exact: true }).click();
      await visible(
        library.getByRole("button", { name: /^Firmes y adelante/ }),
      );
      await library.getByRole("button", { name: "Todas", exact: true }).click();
      await by("Catálogo compartido").click();
      const catalog = page.getByRole("dialog", { name: "Catálogo compartido" });
      await visible(catalog.getByText(/122 himnos en español/));
      await catalog
        .getByRole("searchbox", { name: "Buscar en el catálogo compartido" })
        .fill("Yo te amo, ven, revela");
      await visible(
        catalog.getByText("Yo te amo, ven, revela", { exact: true }),
      );
      await catalog
        .getByRole("button", { name: "Añadir a mi biblioteca" })
        .click();
      await visible(catalog.getByText("Añadida a tu biblioteca."));
      await catalog
        .getByRole("button", { name: "Cerrar", exact: true })
        .click();
      await by("Buscar con IA").click();
      const finder = page.getByRole("dialog", { name: "Buscar canciones" });
      await finder.getByRole("searchbox").fill("Fieles todos");
      await finder.getByRole("button", { name: "Buscar en catálogo" }).click();
      await visible(
        finder.getByRole("link", { name: /Venid, fieles todos/ }).first(),
      );
      await finder.getByRole("button", { name: "Cerrar", exact: true }).click();
      await page.route("**/api/church/features", (route) =>
        route.fulfill({ json: { google: false, songSearch: true } }),
      );
      await by("Buscar con IA").click();
      await finder.getByRole("searchbox").fill("Grato Es Contar la Historia");
      await finder.getByRole("button", { name: "Buscar con IA" }).click();
      await visible(finder.getByText("Verso 4", { exact: true }));
      await finder
        .getByRole("button", { name: "Añadir canción", exact: true })
        .click();
      await visible(
        finder.getByText("Canción añadida a tu biblioteca.", { exact: true }),
      );
      await finder.getByRole("searchbox").fill("Oh Maestro y mi Señor de Enrique Someillan");
      await finder.getByRole("button", { name: "Buscar con IA" }).click();
      await visible(finder.getByLabel("Letra", { exact: true }));
      await finder.getByRole("button", { name: "Añadir canción", exact: true }).click();
      await visible(finder.getByText("Canción añadida a tu biblioteca.", { exact: true }));
      await finder.getByRole("button", { name: "Cerrar", exact: true }).click();
      await page.unroute("**/api/church/features");
      await library
        .getByRole("button", { name: /^Grato Es Contar la Historia/i })
        .click();
      await visible(
        page.getByRole("heading", { name: "Grato Es Contar la Historia" }),
      );
      await visible(page.getByRole("heading", { name: "Verso 4", exact: true }));
      await by("Biblia").click();
      await page.getByLabel("Referencia o palabras").fill("Jn 3:16-17");
      await page.locator(".bibleDesk").getByRole("button", { name: "Buscar", exact: true }).click();
      await visible(page.getByText("Juan 3:16–17", { exact: true }));
      await visible(by("Proyectar pasaje"));
      const preview = page.getByRole("region", { name: "Pasaje seleccionado" });
      const originalText = await preview.locator("blockquote").innerText();
      const version = page.getByRole("combobox", { name: "Versión bíblica" });
      await version.selectOption("BES");
      await visible(
        preview.locator("blockquote").filter({ hasText: "Hijo único" }),
      );
      assert.notEqual(
        await preview.locator("blockquote").innerText(),
        originalText,
      );
      await version.selectOption("VBL");
      await visible(preview.locator("blockquote"));
      const popup = context.waitForEvent("page");
      await by("Proyectar pasaje").click();
      const audience = await popup;
      await visible(audience.getByText("Juan 3:16–17 · VBL"));
      await page.getByRole("combobox", { name: "Versículos por diapositiva" }).selectOption("1");
      await visible(preview.getByText("Diapositiva 1 de 2"));
      await preview.getByRole("button", { name: "Siguiente diapositiva bíblica" }).click();
      await visible(preview.getByText("Diapositiva 2 de 2"));
      await visible(audience.getByText("Juan 3:16–17 · VBL"));
      await by("Proyectar pasaje").click();
      await visible(audience.getByText("Juan 3:17 · VBL", { exact: true }));
      await page.getByRole("combobox", { name: "Versículos por diapositiva" }).selectOption("2");
      await by("Cerrar salida").click();
      await context.setOffline(true);
      await version.selectOption("BES");
      await visible(
        preview.locator("blockquote").filter({ hasText: "Hijo único" }),
      );
      await context.setOffline(false);
      await version.selectOption("RV1909");
      const desktop = page.viewportSize();
      await page.setViewportSize({ width: 390, height: 844 });
      await visible(page.getByRole("region", { name: "Elegir pasaje" }));
      assert.equal(
        await page
          .locator(".bibleDesk")
          .evaluate((node) => node.scrollWidth <= node.clientWidth),
        true,
      );
      if (desktop) await page.setViewportSize(desktop);
    },
  );
  await check(
    "Importación de dos coros juntos y búsqueda de Trato con un error de escritura",
    async () => {
      await by("Canciones").click();
      await by("Importar cancionero").click();
      const book = page.getByRole("dialog", { name: "Importar cancionero" });
      await book
        .getByLabel(/Pegar texto o ChordPro/)
        .fill(
          "{title: Coral propio del primer día}\n{key: Gm}\n{time: 6/8}\n{tempo: 92}\n[Gm]Primera letra\n\n{title: Coral propio del segundo día}\n[C]Segunda letra",
        );
      await book.getByRole("checkbox", { name: /Tengo permiso/ }).check();
      await book.getByRole("button", { name: "Leer ChordPro" }).click();
      await visible(book.getByText("2 canciones detectadas.", { exact: true }));
      assert.equal(await book.getByRole("combobox").first().inputValue(), "Gm");
      await book
        .getByRole("button", { name: "Añadir canciones seleccionadas" })
        .click();
      await visible(book.getByText("2 canciones añadidas.", { exact: true }));
      await book.getByRole("button", { name: "Cerrar", exact: true }).click();
      const library = page.getByRole("region", { name: "Biblioteca musical" });
      await visible(
        library.getByRole("button", { name: /^Coral propio del primer día/ }),
      );
      await visible(
        library.getByRole("button", { name: /^Coral propio del segundo día/ }),
      );
      await by("Buscar con IA").click();
      const finder = page.getByRole("dialog", { name: "Buscar canciones" });
      await finder.getByRole("searchbox").fill("Tato de Samu Robles");
      await finder.getByRole("button", { name: "Buscar en catálogo" }).click();
      await visible(finder.getByRole("link", { name: /Trato.*Samu Robles/ }));
      await finder.getByRole("button", { name: "Cerrar", exact: true }).click();
    },
  );
  assert.deepEqual(errors, []);
  await writeFile(
    "docs/browser-results.json",
    JSON.stringify({ browser: browser.version(), passed, errors }, null, 2),
  );
} catch (error) {
  console.error(
    "Navegador:",
    await page
      .locator("body")
      .innerText()
      .catch(() => ""),
    errors,
    network.slice(-16),
    await page
      .evaluate(async () => ({
        url: location.href,
        sw: navigator.serviceWorker?.controller?.scriptURL,
        caches: await caches.keys(),
        root: document.querySelector("#root")?.innerHTML,
        scripts: [...document.scripts].map((x) => x.src),
      }))
      .catch(() => null),
  );
  throw error;
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
