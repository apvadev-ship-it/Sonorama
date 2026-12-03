# Sonorama Web

El paquete de servidor incluye la interfaz, la PWA, las Biblias Reina-Valera 1909, Biblia en Español Sencillo y Versión Biblia Libre y la API de iglesias. La edición compartida necesita Bun 1.4.2 o una versión compatible. Usa el sitio web desde el teléfono, una tableta o un computador.

## Arranque local

Desde el repositorio, instala con `bun install --frozen-lockfile`, genera el sitio con `bun run build` e inicia con `bun run start`. Si usas el ZIP de distribución, extráelo y ejecuta `bun run start` directamente.

Abre `http://127.0.0.1:4173`. En **Iglesias**, crea una cuenta y conserva el código de recuperación. Crea la iglesia y abre **Gestionar acceso** para invitar a cada persona. Cada enlace dura 24 horas y admite un solo uso. Crea un culto y marca **Publicado para los miembros de la iglesia** cuando el orden esté listo.

## Funciones del equipo

| Función | Capacidades |
|---|---|
| Administrador | Bibliotecas, borradores, publicación, dirección en vivo, invitaciones y gestión de funciones |
| Director | Biblioteca, borradores, publicación y dirección en vivo |
| Músico | Cultos publicados, tono personal, práctica, disponibilidad y seguimiento en vivo |
| Audiovisual | Cultos publicados, Biblia y cabina de proyección |
| Pastor | Consulta de cultos, borradores, avisos y conversaciones de su iglesia |

El administrador o director puede copiar la biblioteca y los cultos desde su espacio personal en **Configuración**. Los cultos importados quedan como borradores. La copia omite asignaciones, notas privadas y audio.

En **Proyección**, dirección puede preparar un fragmento y elegir **Enviar al equipo**. Cada músico decide si quiere **Seguir culto en vivo**. La salida de congregación se controla desde el navegador del operador.

Para ensayar sin red, prepara el repertorio desde un dispositivo de confianza. La PWA conserva durante 48 horas el repertorio publicado disponible para esa cuenta. El navegador actualiza la copia mientras tiene acceso. Requiere conexión para guardar cambios de un culto o sincronizar el seguimiento en vivo.

## Alojamiento para una iglesia

Usa un dominio HTTPS con sitio y API bajo el mismo origen. El arranque guarda las cuentas y repertorios en un volumen SQLite. Opera una instancia por base de datos y monta almacenamiento persistente. La configuración incluida en `deploy/web` publica solo el proxy. Para usarla, configura `SONORAMA_DOMAIN` con el dominio asignado y ejecuta `docker compose -f deploy/web/compose.yaml up -d --build`. Apunta el DNS a ese servidor y abre los puertos 80 y 443 para el proxy. [HTTPS automático de Caddy](https://caddyserver.com/docs/automatic-https)

En una instalación directa, configura `SONORAMA_ORIGIN` con el origen público completo, `SONORAMA_DB` con la ubicación persistente y `SONORAMA_PORT` si necesitas cambiar 4173. Deja Bun en loopback detrás del proxy. Habilita `SONORAMA_TRUST_PROXY=1` solo cuando únicamente el proxy pueda llegar a Bun y el proxy sobrescriba `X-Real-IP` con la dirección del cliente. El proxy debe permitir los eventos de servidor y evitar almacenarlos o retenerlos en un búfer. [Proxy inverso de Caddy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)

## Google

Configura `SONORAMA_GOOGLE_CLIENT_ID` y `SONORAMA_GOOGLE_CLIENT_SECRET` en el servidor y registra `SONORAMA_ORIGIN/api/church/google/callback` como URI de redirección del cliente OAuth. El primer ingreso con Google crea una cuenta de Sonorama. Para usar Google con una cuenta anterior, vincúlalo desde el perfil de esa cuenta. En Windows, el script `scripts/configurar-google.ps1` guarda el cliente OAuth de tipo web en `.env.local`. Para la vista local registra `http://127.0.0.1:4173/api/church/google/callback` como URI autorizado. [OpenID Connect de Google](https://developers.google.com/identity/openid-connect/openid-connect)

La búsqueda con IA usa `SONORAMA_GEMINI_API_KEY`. En Windows, desde la carpeta raíz ejecuta `powershell -NoProfile -File .\scripts\configurar-gemini.ps1` y pega el valor únicamente en la solicitud enmascarada. Bun carga el archivo local ignorado `.env.local` al iniciar. El modelo predeterminado es `gemini-3.1-flash-lite`. `SONORAMA_GEMINI_MODEL` permite elegir otro modelo que admita Google Search e imágenes. También se admite `GEMINI_API_KEY` en una instalación directa. La búsqueda envía el texto que escribió el usuario y devuelve referencias citadas. El importador puede enviar texto propio o hasta tres páginas de un cancionero a Gemini para separar canciones con título, letra, acordes escritos y datos musicales legibles. El usuario revisa y guarda en su biblioteca. Difundir un arreglo en el catálogo compartido requiere declarar un permiso de redistribución. Google Search puede requerir facturación habilitada en el proyecto de Google correspondiente. Los archivos ChordPro, los cancioneros y los enlaces a Google funcionan sin credenciales de Gemini. [Búsqueda de Google en Gemini](https://ai.google.dev/gemini-api/docs/google-search)

## OBS y pantallas

En **Proyección → Diseño y salidas**, crea la pareja de enlaces. Añade el transparente como Fuente de navegador de OBS a 1920 × 1080 y abre el otro en la pantalla con fondo. Ambos reflejan la letra, el anuncio o la imagen enviada desde cabina. Elige un estilo para pantalla de iglesia o letras para streaming, revisa la vista previa y pulsa el botón de proyección. La imagen de fondo se aplica a la salida para pantallas. Para un gráfico estático, descarga el PNG en el modo de vista seleccionado. La rejilla es una guía de edición. Las salidas web se cierran desde cabina, caducan tras cuatro horas de inactividad y se generan de nuevo si se reinicia el servidor. Comparte los enlaces solo con el equipo audiovisual. [Fuente de navegador de OBS](https://obsproject.com/kb/Browser-Source)

Los enlaces requieren el servidor de Sonorama en el mismo origen. La vista previa estática o un servidor de otro proyecto que no atienda `/api/church/projection` puede mostrar la cabina, pero no puede crear un enlace para OBS. Tras un corte breve, la cabina reintenta el último contenido. Si el canal caduca o el servidor reinicia, crea un enlace nuevo y actualiza la Fuente de navegador de OBS.

`bun scripts/verify-church-capacity.ts` verifica 100 sesiones en una base SQLite desechable y registra la latencia de las consultas y la recepción de eventos. Repite la prueba sobre el equipo de despliegue para validar su capacidad efectiva.

## Respaldo y restauración

Ejecuta `bun server/church/backup.ts ruta/a/copia.sqlite` con el mismo `SONORAMA_DB` del servidor. SQLite crea un snapshot consistente y el comando comprueba su integridad. Para restaurar, detén el servidor, conserva la ubicación previa y el WAL en una carpeta de respaldo, apunta `SONORAMA_DB` a una copia nueva del snapshot y valida las cuentas en un entorno de ensayo. Un snapshot de base de datos incluye información de autenticación. Guárdalo cifrado y limita el acceso. [SQLite VACUUM INTO](https://sqlite.org/lang_vacuum.html)

## Activación pública pendiente

La validación disponible fue local. El despliegue público requiere definir dominio y alojamiento, verificar HTTPS y eventos detrás del proxy, probar restauración con los datos del piloto y acordar políticas de privacidad, retención y soporte. Ejecuta las pruebas del repositorio antes de habilitar el acceso.
