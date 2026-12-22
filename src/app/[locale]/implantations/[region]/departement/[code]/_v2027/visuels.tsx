/** Pictogrammes et tracés de la page département v2027 : SVG en ligne, décoratifs, couleurs par `currentColor`. */

const TRAIT = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

export function PictoEpingle() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" {...TRAIT}>
      <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.800 7 11 7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

/** Icône d'un nœud du parcours : appel, personne, locaux. */
export function IconeParcours({ rang }: { rang: number }) {
  return (
    <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true" focusable="false" {...TRAIT}>
      {rang === 0 ? (
        <>
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M8 3v4M16 3v4M3 10h18M9 15l2 2 4-4" />
        </>
      ) : rang === 1 ? (
        <>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c0-4.400 3.600-7 8-7s8 2.600 8 7" />
        </>
      ) : (
        <>
          <path d="M3 21h18M5 21V8l7-5 7 5v13" />
          <path d="M10 21v-6h4v6" />
        </>
      )}
    </svg>
  );
}

/** Trajectoire en pointillés ronds entre les trois nœuds (charte D19), ordinateur seulement. */
export function Trajectoire() {
  return (
    <svg
      className="dpt-traj"
      viewBox="0 0 1000 120"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M120 70 C 300 0, 380 120, 500 60 S 760 10, 880 66" />
    </svg>
  );
}
