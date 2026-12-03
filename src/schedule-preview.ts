export function usesSchedulePreview(
  location: Pick<Location, "hostname" | "pathname" | "search" | "hash">,
) {
  const studio = /^ais-dev-[a-z0-9-]+\.[a-z0-9-]+\.run\.app$/.test(location.hostname);
  if (studio && location.pathname === "/" && !location.search && !location.hash) {
    return true;
  }
  const local = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  return (studio || local) && new URLSearchParams(location.search).get("muestra") === "cultos";
}
