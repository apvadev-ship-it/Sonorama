# Sonorama Web

Biblioteca y repertorio para músicos e iglesias, con cultos semanales, ensayos, Biblia y cabina de proyección para pantalla y OBS.

## Arranque local

Requiere Bun 1.4.2 o compatible.

```sh
bun install --frozen-lockfile
bun run build
bun run start
```

Abre la [portada pública](http://127.0.0.1:4173/) o entra directamente al [panel](http://127.0.0.1:4173/?panel=1). Desde el menú de cuenta puedes crear tu iglesia e invitar a integrantes con un código. En **Cultos → Configurar horarios** elige los turnos de mañana y tarde de cada día.

Para activar Gemini, Google o Mercado Pago, copia `.env.example` a `.env.local` y configura las credenciales en el servidor. Cada instalación crea su propia biblioteca y sus propias cuentas.

## Preview de Cultos en AI Studio

El [preview de Cultos en AI Studio](https://aistudio.google.com/apps/82d108cd-1995-423c-8cc0-45d92252e7af?showPreview=true&showAssistant=true) abre con **Jueves de Estudio Bíblico** seleccionado. La muestra guarda sus cambios por separado en el navegador. También puedes abrirla en local con `/?muestra=cultos`.

Ese proyecto de AI Studio comprueba `apvadev-ship-it/Sonorama` en `main` cada dos minutos mientras el servidor está activo. Cuando una revisión nueva compila correctamente, la vista abierta de Cultos se recarga sola y vuelve a seleccionar el jueves. Si una compilación falla, el servidor sigue mostrando la última que tuvo éxito. La configuración de lectura y recarga vive en ese proyecto de AI Studio y GitHub sigue siendo la fuente del código.

## Pruebas y despliegue

- `bun run lint` comprueba los tipos.
- `bun test tests` verifica la música, la API de iglesias, los permisos y la facturación con datos de prueba.
- `bun run test:browser` y `bun run test:church-browser` comprueban la aplicación en Chromium. Puedes indicar la ruta del navegador con `CHROME_PATH`.
- La [guía de despliegue](WEB_DEPLOY.md) cubre HTTPS, Google, OBS y respaldos. Los [avisos de terceros](LICENSES.md) documentan los textos y recursos incluidos.
