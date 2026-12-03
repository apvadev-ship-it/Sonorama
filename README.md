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

En **Build → + → Import from GitHub**, importa `apvadev-ship-it/Sonorama` desde `main`. En la barra del preview abre `/?muestra=cultos`. La muestra abre con **Jueves de Estudio Bíblico** seleccionado y guarda sus cambios por separado en el navegador.

Para traer una revisión nueva, vuelve a importar `main` desde **Build**. AI Studio crea un proyecto de preview nuevo por importación. El repositorio de GitHub es la fuente de los cambios.

## Pruebas y despliegue

- `bun run lint` comprueba los tipos.
- `bun test tests` verifica la música, la API de iglesias, los permisos y la facturación con datos de prueba.
- `bun run test:browser` y `bun run test:church-browser` comprueban la aplicación en Chromium. Puedes indicar la ruta del navegador con `CHROME_PATH`.
- La [guía de despliegue](WEB_DEPLOY.md) cubre HTTPS, Google, OBS y respaldos. Los [avisos de terceros](LICENSES.md) documentan los textos y recursos incluidos.
