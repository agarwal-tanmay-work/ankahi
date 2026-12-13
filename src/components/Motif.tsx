// Layered Indian motifs: a scalloped flower, an arch, a jharokha diamond and a temple, each in soft
// gradient layers stacked inward. Drawn as SVG from polar curves, so they scale to any size.
import { useId } from "react";

export type MotifShape = "flower" | "arch" | "diamond" | "temple";
export type MotifColor = "blue" | "green" | "pink" | "orange";

export const PALETTE: Record<MotifColor, { light: string; mid: string; deep: string; edge: string }> = {
  blue: { light: "#f1f2ff", mid: "#b9c2ff", deep: "#7f8cff", edge: "#6574ff" },
  green: { light: "#eef8e3", mid: "#b5dc8f", deep: "#7cbd4b", edge: "#9aa6ff" },
  pink: { light: "#fdeef5", mid: "#f3a9cd", deep: "#e46ba8", edge: "#8c97ff" },
  orange: { light: "#ffeacb", mid: "#ffbf6b", deep: "#f08a24", edge: "#e07b16" },
};

/** Radius of each shape at angle t (0..2π), around 1. */
function radius(shape: MotifShape, t: number): number {
  const lobes = (n: number, depth: number, sharp: number) => 1 - depth * (1 - Math.pow(Math.abs(Math.cos((n * t) / 2)), sharp));
  switch (shape) {
    case "flower": // 12 round scallops with small points between them
      return 0.92 * lobes(12, 0.12, 0.55) + 0.05 * Math.pow(Math.abs(Math.sin(6 * t)), 24);
    case "arch": // a cusped ogee arch: wide top and bottom points, 8 scallops
      return 0.86 * lobes(8, 0.1, 0.6) * (1 + 0.16 * Math.pow(Math.abs(Math.sin(t)), 10));
    case "diamond": { // a jharokha diamond: four cusped points
      const d = 1 / Math.pow(Math.pow(Math.abs(Math.cos(t)), 1.25) + Math.pow(Math.abs(Math.sin(t)), 1.25), 1 / 1.25);
      return 0.97 * d * lobes(12, 0.07, 0.6) + 0.06 * Math.pow(Math.abs(Math.cos(2 * t)), 40);
    }
    case "temple": // a temple outline: tall top and bottom spires, 14 scallops
      return 0.8 * lobes(14, 0.11, 0.55) * (1 + 0.25 * Math.pow(Math.abs(Math.sin(t)), 14));
  }
}

/** The shape's outline as an SVG path in a box from 0 to `size`. */
export function motifPath(shape: MotifShape, size = 1, scale = 1): string {
  const c = size / 2;
  const pts: string[] = [];
  for (let i = 0; i <= 360; i++) {
    const t = (i / 360) * Math.PI * 2;
    const r = radius(shape, t) * c * scale;
    pts.push(`${(c + r * Math.cos(t - Math.PI / 2)).toFixed(4)} ${(c + r * Math.sin(t - Math.PI / 2)).toFixed(4)}`);
  }
  return `M${pts.join(" L")}Z`;
}

/** A layered motif. `layers` stack inward; more layers look like the shape "under load". */
export function Motif({
  shape = "flower",
  color = "blue",
  layers = 4,
  className = "",
  style,
}: {
  shape?: MotifShape;
  color?: MotifColor;
  layers?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const id = useId().replace(/:/g, "");
  const p = PALETTE[color];
  const steps = Array.from({ length: layers }, (_, i) => 1 - i * (0.62 / Math.max(1, layers)));
  return (
    <svg className={`motif ${className}`} viewBox="0 0 100 100" style={style} aria-hidden="true">
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.light} />
          <stop offset="55%" stopColor={p.mid} />
          <stop offset="100%" stopColor={p.deep} />
        </linearGradient>
        <linearGradient id={`h${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.deep} stopOpacity="0.9" />
          <stop offset="100%" stopColor={p.light} />
        </linearGradient>
        <filter id={`s${id}`} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="1.2" stdDeviation="1.1" floodColor={p.edge} floodOpacity="0.45" />
        </filter>
      </defs>
      {steps.map((s, i) => (
        <path key={i} d={motifPath(shape, 100, s)} fill={`url(#${i % 2 ? `h${id}` : `g${id}`})`} filter={`url(#s${id})`} />
      ))}
    </svg>
  );
}

/** An SVG clip path (0..1 box) to frame anything, such as the camera, in a motif shape. */
export function MotifClip({ id, shape }: { id: string; shape: MotifShape }) {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <clipPath id={id} clipPathUnits="objectBoundingBox">
        <path d={motifPath(shape, 1, 1)} />
      </clipPath>
    </svg>
  );
}
