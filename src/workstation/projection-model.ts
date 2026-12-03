export type Frame = {
  lines: string[];
  reference?: string;
  image?: string;
  imageFit?: "contain" | "cover";
};
export function projectionImage(value: unknown) {
  return typeof value === "string" &&
    value.length < 700_000 &&
    /^data:image\/(?:jpeg|png);base64,[a-z0-9+/]+={0,2}$/i.test(value)
    ? value
    : undefined;
}
export const projectionFonts = [
  "Atkinson Hyperlegible Next",
  "Montserrat",
  "Arial",
  "Georgia",
] as const;
export const projectionDefaults = {
  font: projectionFonts[0] as (typeof projectionFonts)[number],
  color: "#ffffff",
  background: "#000000",
  outline: "#000000",
  shadow: "#000000",
  size: 64,
  weight: 700,
  stroke: 0,
  shadowBlur: 0,
  margin: 8,
  lineHeight: 1.3,
  position: "center",
  align: "center",
  image: "",
  transition: "none",
  transitionMs: 300,
};
export type ProjectionStyle = typeof projectionDefaults;
export type ProjectionState = {
  frame: Frame;
  style: ProjectionStyle;
  blank: boolean;
};
export function projectionStyle(input: unknown): ProjectionStyle {
  const data =
    input && typeof input === "object"
      ? (input as Record<string, unknown>)
      : {};
  const result = { ...projectionDefaults };
  if (projectionFonts.includes(data.font as ProjectionStyle["font"]))
    result.font = data.font as ProjectionStyle["font"];
  for (const key of ["color", "background", "outline", "shadow"] as const)
    if (typeof data[key] === "string" && /^#[a-f0-9]{6}$/i.test(data[key]))
      result[key] = data[key];
  for (const [key, min, max] of [
    ["size", 24, 150],
    ["weight", 400, 900],
    ["stroke", 0, 10],
    ["shadowBlur", 0, 40],
    ["margin", 2, 22],
    ["lineHeight", 1, 2],
    ["transitionMs", 100, 1200],
  ] as const) {
    const value = data[key];
    if (typeof value === "number" && Number.isFinite(value))
      result[key] = Math.max(min, Math.min(max, value));
  }
  if (data.position === "bottom" || data.position === "top")
    result.position = data.position;
  if (data.align === "left" || data.align === "right")
    result.align = data.align;
  if (
    data.transition === "fade" ||
    data.transition === "rise" ||
    data.transition === "zoom"
  )
    result.transition = data.transition;
  result.image = projectionImage(data.image) ?? "";
  return result;
}
export function projectionState(input: unknown): ProjectionState {
  const value = input as Partial<ProjectionState> | null;
  const frame = value?.frame;
  return {
    frame: {
      ...(projectionImage(frame?.image) && {
        image: projectionImage(frame?.image),
        imageFit: frame?.imageFit === "cover" ? "cover" : "contain",
      }),
      lines: Array.isArray(frame?.lines)
        ? frame.lines
            .slice(0, 18)
            .flatMap((line) =>
              typeof line === "string" ? [line.slice(0, 350)] : [],
            )
        : [],
      reference:
        typeof frame?.reference === "string"
          ? frame.reference.slice(0, 160)
          : undefined,
    },
    style: projectionStyle(value?.style),
    blank: value?.blank === true,
  };
}
