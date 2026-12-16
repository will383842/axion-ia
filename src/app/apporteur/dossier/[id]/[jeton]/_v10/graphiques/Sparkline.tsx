// Mini-courbe d'une carte chiffre : décorative (le chiffre est dit par la carte). SERVEUR, aucun JavaScript.
import { cheminLisse, couleurGraphique, type Point } from "./echelle";

const W = 120;
const H = 44;

export function Sparkline({
  id,
  valeurs,
}: {
  id: string;
  valeurs: readonly number[];
}): React.JSX.Element {
  const max = Math.max(...valeurs, 1);
  const n = valeurs.length;
  const pts: Point[] = valeurs.map((v, i) => [
    n > 1 ? 3 + ((W - 6) * i) / (n - 1) : W / 2,
    H - 6 - (Math.max(v, 0) / max) * (H - 14),
  ]);
  const d = cheminLisse(pts);
  const c = couleurGraphique(1);
  const fin = pts[n - 1];
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      aria-hidden="true"
      focusable="false"
      className="block h-auto w-full max-w-32"
    >
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: c }} stopOpacity=".5" />
          <stop offset="1" style={{ stopColor: c }} stopOpacity="0" />
        </linearGradient>
      </defs>
      {n > 1 && <path d={`${d} V${H} H3 Z`} fill={`url(#${id}-g)`} />}
      <path d={d} fill="none" style={{ stroke: c }} strokeWidth={2.5} strokeLinecap="round" />
      {fin && (
        <circle
          cx={fin[0].toFixed(1)}
          cy={fin[1].toFixed(1)}
          r={3.5}
          style={{ fill: "var(--color-paper)", stroke: c }}
          strokeWidth={2.5}
        />
      )}
    </svg>
  );
}
