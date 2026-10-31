/**
 * Isometric glass blocks drawn as plain SVG, used for the brand mark and the landing illustrations.
 * A block is [x, y, z, width, depth, height] in grid units; `hot` blocks are filled solid violet.
 */
type Block = { at: [number, number, number]; size: [number, number, number]; hot?: boolean };

const C = Math.cos(Math.PI / 6);
const S = Math.sin(Math.PI / 6);

function pt(x: number, y: number, z: number, u: number): [number, number] {
  return [(x - y) * C * u, (x + y) * S * u - z * u];
}
const path = (ps: [number, number][]) => "M" + ps.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join("L") + "Z";

function faces(b: Block, u: number) {
  const [x, y, z] = b.at;
  const [w, d, h] = b.size;
  const top = [pt(x, y, z + h, u), pt(x + w, y, z + h, u), pt(x + w, y + d, z + h, u), pt(x, y + d, z + h, u)];
  const left = [pt(x, y + d, z, u), pt(x + w, y + d, z, u), pt(x + w, y + d, z + h, u), pt(x, y + d, z + h, u)];
  const right = [pt(x + w, y, z, u), pt(x + w, y + d, z, u), pt(x + w, y + d, z + h, u), pt(x + w, y, z + h, u)];
  return { top: path(top), left: path(left), right: path(right) };
}

/** Painter's order: blocks further back (smaller x + y, lower z) first. */
function sorted(blocks: Block[]) {
  return [...blocks].sort((a, b) => a.at[0] + a.at[1] + a.at[2] * 0.5 - (b.at[0] + b.at[1] + b.at[2] * 0.5));
}

export function IsoScene({ blocks, unit = 24, className, label, style }: { blocks: Block[]; unit?: number; className?: string; label?: string; style?: React.CSSProperties }) {
  const pts = blocks.flatMap((b) => {
    const [x, y, z] = b.at;
    const [w, d, h] = b.size;
    return [pt(x, y, z + h, unit), pt(x + w, y, z, unit), pt(x, y + d, z, unit), pt(x + w, y + d, z, unit), pt(x + w, y + d, z + h, unit)];
  });
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const pad = unit * 0.6;
  const vb = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + pad * 2, Math.max(...ys) - Math.min(...ys) + pad * 2];
  return (
    <svg className={className} style={style} viewBox={vb.map((n) => n.toFixed(1)).join(" ")} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <filter id={`iso-glow-${unit}`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={unit * 0.5} />
        </filter>
      </defs>
      {sorted(blocks).filter((b) => b.hot).map((b, i) => (
        <path key={`g${i}`} d={faces(b, unit).top} fill="#8b5cf6" opacity="0.55" filter={`url(#iso-glow-${unit})`} />
      ))}
      {sorted(blocks).map((b, i) => {
        const f = faces(b, unit);
        return (
          <g key={i} strokeWidth={1.1} strokeLinejoin="round" stroke={b.hot ? "#c4b5fd" : "rgba(196,181,253,0.55)"}>
            <path d={f.left} fill={b.hot ? "#6d3fe0" : "rgba(76,52,130,0.42)"} />
            <path d={f.right} fill={b.hot ? "#5a2fc4" : "rgba(52,36,92,0.5)"} />
            <path d={f.top} fill={b.hot ? "#8b5cf6" : "rgba(124,92,210,0.32)"} />
          </g>
        );
      })}
    </svg>
  );
}

/** The crafting table itself: a slab with a 3x3 grid, a few blocks placed, one lit. */
export const HERO_BLOCKS: Block[] = [
  { at: [0, 0, 0], size: [6.6, 6.6, 0.7] },
  ...[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => ({ at: [0.3 + c * 2.05, 0.3 + r * 2.05, 0.7] as [number, number, number], size: [1.9, 1.9, 0.12] as [number, number, number] }))),
  { at: [0.3, 0.3, 0.82], size: [1.9, 1.9, 1.9] },
  { at: [2.35, 2.35, 0.82], size: [1.9, 1.9, 1.9], hot: true },
  { at: [4.4, 0.3, 0.82], size: [1.9, 1.9, 1.9] },
  { at: [2.35, 2.35, 2.72], size: [1.9, 1.9, 1.9] },
  { at: [0.3, 4.4, 0.82], size: [1.9, 1.9, 0.95] },
];

/** 01 Describe: layered sheets, the top one lit, like a prompt becoming a spec. */
export const DESCRIBE_BLOCKS: Block[] = [
  { at: [0, 0, 0], size: [5, 4, 0.35] },
  { at: [0, 0, 1.1], size: [5, 4, 0.35] },
  { at: [0, 0, 2.2], size: [5, 4, 0.35] },
  { at: [0.6, 0.5, 2.55], size: [2.2, 1.6, 0.35], hot: true },
  { at: [3.1, 0.5, 2.55], size: [1.4, 3, 0.35] },
];

/** 02 Refine: one block being reshaped, small pieces around it. */
export const REFINE_BLOCKS: Block[] = [
  { at: [0, 0, 0], size: [6, 6, 0.35] },
  { at: [1.8, 1.8, 0.35], size: [2.4, 2.4, 2.4], hot: true },
  { at: [2.5, 2.5, 2.75], size: [1, 1, 1] },
  { at: [0.4, 3.8, 0.35], size: [1, 1, 1] },
  { at: [4.4, 0.6, 0.35], size: [1, 1, 1] },
  { at: [3.9, 4.3, 0.35], size: [1.2, 1.2, 1.2] },
];

/** 03 Ship: blocks stepping down to the lit one at the front, the finished piece. */
export const SHIP_BLOCKS: Block[] = [
  { at: [0, 0, 0], size: [6, 6, 0.35] },
  { at: [0.4, 0.4, 0.35], size: [1.6, 1.6, 3] },
  { at: [2.2, 0.4, 0.35], size: [1.6, 1.6, 2] },
  { at: [0.4, 2.2, 0.35], size: [1.6, 1.6, 2] },
  { at: [4, 0.4, 0.35], size: [1.6, 1.6, 1] },
  { at: [0.4, 4, 0.35], size: [1.6, 1.6, 1] },
  { at: [2.2, 2.2, 0.35], size: [1.6, 1.6, 1.2], hot: true },
];

/** Brand mark: a small table with a lit 2x2 top. */
export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <span style={{ display: "inline-grid", placeItems: "center", width: size, height: size, borderRadius: "50%", border: "1px solid rgba(255,255,255,0.18)" }}>
      <IsoScene
        unit={6}
        style={{ width: size * 0.66, height: size * 0.66, overflow: "visible" }}
        blocks={[
          { at: [0, 0, 0], size: [2.2, 2.2, 1.1] },
          { at: [0.15, 0.15, 1.1], size: [0.9, 0.9, 0.12], hot: true },
          { at: [1.15, 1.15, 1.1], size: [0.9, 0.9, 0.12], hot: true },
        ]}
      />
    </span>
  );
}
