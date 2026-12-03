import type { SongReference } from "./church-model";

const elevation = (slug: string) =>
  "https://www.elevationworship.com/music/" + slug;
const album = "https://www.elevationworship.com/album/tumbas-a-jardines";

export const contemporary: SongReference[] = [
  {
    title: "Trato",
    artist: "Samu Robles",
    source:
      "https://press.heavenmusicgroup.com/samu-robles-presenta-trato-una-declaracion-de-entrega-total-a-dios-con-sabor-latino/",
  },
  {
    title: "Todo es tuyo",
    artist: "Athenas",
    source: "https://www.athenasmusica.com/",
  },
  {
    title: "Enciende una luz",
    artist: "Marcos Witt",
    source:
      "https://press.heavenmusicgroup.com/marcos-witt-recibe-su-septimo-latin-grammy-por-legado-como-mejor-album-cristiano-en-espanol/",
  },
  {
    title: "Renuévame",
    artist: "Marcos Witt",
    source:
      "https://press.heavenmusicgroup.com/marcos-witt-recibe-su-septimo-latin-grammy-por-legado-como-mejor-album-cristiano-en-espanol/",
  },
  {
    title: "Mil Gracias (Versión Mariachi)",
    artist: "Miel San Marcos",
    source: "https://www.multitracks.com/artists/Miel-San-Marcos/",
  },
  {
    title: "No Hay Lugar Más Alto",
    artist: "Miel San Marcos",
    source: "https://www.multitracks.com/artists/Miel-San-Marcos/",
  },
  {
    title: "Alaba",
    artist: "Elevation Worship, Elevation Español y Unified Sound",
    source: elevation("alaba"),
  },
  { title: "Tumbas a Jardines", artist: "Elevation Worship", source: album },
  { title: "¡Ruido!", artist: "Elevation Worship", source: elevation("ruido") },
  {
    title: "Como en el Cielo",
    artist: "Elevation Worship",
    source: "https://www.elevationworship.com/album/lo-haras-otra-vez",
  },
  {
    title: "Lo Harás Otra Vez",
    artist: "Elevation Worship",
    source: "https://www.elevationworship.com/album/lo-haras-otra-vez",
  },
  {
    title: "En el Nombre de Jesús",
    artist: "CTUE Adoración",
    source:
      "https://www.multitracks.com/songs/CTUE-Adoracion/Mi-Esperanza/En-El-Nombre-de-Jesus-%28In-Jesus-Name%29/overview/",
  },
  {
    title: "Jesús es el Nombre",
    artist: "Seth Jafet",
    source:
      "https://www.multitracks.com/songs/Seth-Jafet/Jesus-Es-El-Nombre/Jesus-Es-El-Nombre/overview/",
  },
];
