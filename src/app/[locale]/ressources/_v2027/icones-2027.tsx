import type { ReactNode } from "react";

/** Pictos de la maquette « ressources » (viewBox 24, trait courant), locaux : aucun sprite global requis. */
const TRACES: Record<string, ReactNode> = {
  abc: (
    <path d="M3 18 7.5 6 12 18M4.8 14h5.4M15 6v12M15 8.5h3a2 2 0 0 1 0 4h-3m3 0a2 2 0 0 1 0 4.5h-3" />
  ),
  aide: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h0" />
    </>
  ),
  courbe: (
    <>
      <path d="M4 4v16h16M8 15l3.5-4.5 3 3L19 8" />
      <circle cx="19" cy="8" r="2" />
    </>
  ),
  livre: <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z M4 19a2 2 0 0 1 2-2h13" />,
  calcul: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M8 7h8M8 12h2M12 12h2M16 12h0M8 16h2M12 16h2M16 16h0" />
    </>
  ),
  grille: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  balance: (
    <path d="M12 3v18M6 21h12M5 7h14M5 7l-3 7a3 3 0 0 0 6 0L5 7Zm14 0-3 7a3 3 0 0 0 6 0l-3-7Z" />
  ),
  plume: <path d="M4 20l1-4L16 5l3 3L8 19l-4 1ZM14 7l3 3" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
    </>
  ),
  courrier: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </>
  ),
  fleche: <path d="M5 12h14M13 6l6 6-6 6" />,
  rss: (
    <>
      <path d="M5 5a14 14 0 0 1 14 14M5 11a8 8 0 0 1 8 8" />
      <circle cx="6" cy="18" r="1.6" fill="currentColor" />
    </>
  ),
};

export type NomPicto2027 = keyof typeof TRACES;

export function Picto2027({ nom }: { nom: NomPicto2027 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {TRACES[nom]}
    </svg>
  );
}

/** Visuel du héros : quatre fiches posées autour d'un disque (décoratif, couleurs par jetons via classes `rs-*`). */
export function VisuelHeros2027() {
  return (
    <div className="rs-vis">
      <svg viewBox="0 0 520 440" role="presentation" aria-hidden="true" focusable="false">
        <circle cx="262" cy="214" r="168" className="rs-disque" />
        <circle cx="262" cy="214" r="168" className="rs-pointilles" />
        <g transform="rotate(-8 130 120)">
          <rect x="40" y="62" width="190" height="130" rx="18" className="rs-papier" />
          <rect x="58" y="86" width="110" height="12" rx="6" className="rs-brique" />
          <rect x="58" y="112" width="150" height="10" rx="5" className="rs-encre" opacity=".75" />
          <rect x="58" y="134" width="130" height="10" rx="5" className="rs-encre" opacity=".5" />
        </g>
        <g transform="rotate(6 400 130)">
          <rect x="318" y="60" width="170" height="140" rx="18" className="rs-safran" />
          <rect x="338" y="150" width="26" height="30" rx="5" className="rs-encre" />
          <rect x="376" y="124" width="26" height="56" rx="5" className="rs-encre" />
          <rect x="414" y="96" width="26" height="84" rx="5" className="rs-brique" />
        </g>
        <g transform="rotate(4 130 330)">
          <rect x="50" y="268" width="180" height="130" rx="18" className="rs-rose" />
          <rect x="70" y="292" width="64" height="64" rx="14" className="rs-encre" />
          <rect x="146" y="298" width="64" height="10" rx="5" className="rs-encre" />
          <rect x="146" y="322" width="48" height="10" rx="5" className="rs-encre" />
        </g>
        <g transform="rotate(-5 400 340)">
          <rect x="320" y="276" width="170" height="124" rx="18" className="rs-peche" />
          <rect x="340" y="300" width="130" height="12" rx="6" className="rs-encre" />
          <rect x="340" y="326" width="100" height="10" rx="5" className="rs-encre" opacity=".7" />
          <rect x="340" y="348" width="116" height="10" rx="5" className="rs-encre" opacity=".5" />
        </g>
      </svg>
    </div>
  );
}
