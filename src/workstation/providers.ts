export interface Provider {
  name: string;
  search: (q: string) => string;
  capability: string;
  authentication: string;
  limits: string;
  storage: string;
  redistribution: string;
  connection: string;
}
const linkOnly = {
  capability: "Consulta en el sitio oficial",
  authentication: "Según el proveedor",
  limits: "Sin solicitudes API",
  storage: "Solo referencia introducida por el usuario",
  redistribution: "Requiere autorización del titular",
  connection: "Enlace externo",
};
export const providers: Provider[] = [
  {
    ...linkOnly,
    name: "YouTube",
    search: (q) =>
      "https://www.youtube.com/results?search_query=" + encodeURIComponent(q),
  },
  {
    ...linkOnly,
    name: "PraiseCharts",
    search: () => "https://www.praisecharts.com/",
  },
  {
    ...linkOnly,
    name: "SongSelect",
    search: () =>
      "https://songselect.ccli.com/Search/Results?CurrentPage=1&List=top100&PageSize=20&lang=en",
  },
];
