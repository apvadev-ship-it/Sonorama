import { readFile, writeFile } from "node:fs/promises";
let notices =
  "Sonorama · Avisos de terceros\n\nReina-Valera 1909, dominio público. Fuente: https://ebible.org/bible/details.php?id=spaRV1909\n\n";
notices +=
  "Biblia en Español Sencillo 2026. Dominio público. Traducción y edición de Irma Flores / AudioBiblia.org. Fuente: https://ebible.org/find/details.php?id=spabes\n\n";
notices +=
  "Versión Biblia Libre, © 2025 Jonathan Gallagher. Traducción: Jonathan Gallagher y Shelly Barrios de Avila. Colaboración: Gustavo Sanabria y Rebekah Põldaas. Fuente: https://ebible.org/find/details.php?id=spavbl\nCC BY-SA 4.0: https://creativecommons.org/licenses/by-sa/4.0/\nConversión de formato VPL a JSON; texto de los versículos sin cambios.\n\n";
for (const pkg of ["react", "react-dom", "scheduler", "lucide-react"]) {
  const meta = JSON.parse(
    await readFile("node_modules/" + pkg + "/package.json"),
  );
  notices +=
    pkg +
    " " +
    meta.version +
    "\n" +
    (await readFile("node_modules/" + pkg + "/LICENSE", "utf8")) +
    "\n\n";
}
await writeFile("dist/AVISOS.txt", notices);
