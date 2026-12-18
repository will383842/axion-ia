import type { ReactNode } from "react";

/** Pictogrammes des comparatifs : traits, `currentColor`, aucune couleur écrite. Décoratifs (aria-hidden). */
const TRACES: Record<string, ReactNode> = {
  regle: <path d="M5 12l4 4 10-10" />,
  date: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M9 3v4M15 3v4" />
    </>
  ),
  oeil: (
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  outil: <path d="M14 6a4 4 0 0 0-5 5L3 17l4 4 6-6a4 4 0 0 0 5-5l-3 3-3-3z" />,
  projet: (
    <>
      <path d="M4 5h16v11H4z" />
      <path d="M9 20h6M12 16v4" />
    </>
  ),
  graphe: <path d="M5 20V10M12 20V4M19 20v-7" />,
  usine: <path d="M3 20V9l6 4V9l6 4V5h6v15z" />,
  carte: (
    <>
      <path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  fleche: <path d="M5 12h14M13 6l6 6-6 6" />,
  telecharger: <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />,
};

export function Picto({ nom }: { nom: keyof typeof TRACES | string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {TRACES[nom] ?? TRACES["regle"]}
    </svg>
  );
}

/** Héros des comparatifs : deux options face à face, séparées par « ou ». Illustration de l'accueil v4, version SVG. */
export function VisuelVersus({ gauche, droite }: { gauche: string; droite: string }) {
  return (
    <svg
      className="cx-vis"
      viewBox="0 0 560 360"
      role="img"
      aria-label={`${gauche} face à ${droite}`}
      width="560"
      height="360"
    >
      <rect
        x="20"
        y="40"
        width="220"
        height="280"
        rx="28"
        fill="var(--color-paper)"
        stroke="var(--color-sand-deep)"
        strokeWidth="2"
      />
      <rect
        x="320"
        y="40"
        width="220"
        height="280"
        rx="28"
        fill="var(--color-paper)"
        stroke="var(--color-sand-deep)"
        strokeWidth="2"
      />
      <rect x="20" y="40" width="220" height="14" rx="7" fill="var(--color-terracotta)" />
      <rect x="320" y="40" width="220" height="14" rx="7" fill="var(--color-pep-safran)" />
      <circle cx="130" cy="130" r="38" fill="var(--color-terracotta-soft)" />
      <circle cx="430" cy="130" r="38" fill="var(--color-pep-safran)" />
      <g fill="var(--color-sand-deep)">
        <rect x="52" y="200" width="156" height="14" rx="7" />
        <rect x="52" y="230" width="120" height="14" rx="7" />
        <rect x="52" y="260" width="140" height="14" rx="7" />
        <rect x="352" y="200" width="156" height="14" rx="7" />
        <rect x="352" y="230" width="132" height="14" rx="7" />
        <rect x="352" y="260" width="104" height="14" rx="7" />
      </g>
      <circle cx="280" cy="180" r="34" fill="var(--color-ink)" />
      <text
        x="280"
        y="190"
        textAnchor="middle"
        fontSize="28"
        fontWeight="800"
        fill="var(--color-pep-safran)"
      >
        ou
      </text>
    </svg>
  );
}

/** Héros de l'observatoire : barres et courbe de forme seulement (aucune valeur), l'effectif et les parts sont lus du relevé. */
export function VisuelObservatoire() {
  return (
    <svg
      className="cx-vis"
      viewBox="0 0 560 360"
      role="img"
      aria-label="Schéma : des barres de résultats et une courbe dans le temps"
      width="560"
      height="360"
    >
      <rect
        x="20"
        y="20"
        width="520"
        height="320"
        rx="28"
        fill="var(--color-paper)"
        stroke="var(--color-sand-deep)"
        strokeWidth="2"
      />
      <g fill="var(--color-terracotta)">
        <rect x="60" y="210" width="60" height="90" rx="10" />
        <rect x="150" y="160" width="60" height="140" rx="10" />
        <rect x="240" y="110" width="60" height="190" rx="10" />
      </g>
      <rect x="330" y="150" width="60" height="150" rx="10" fill="var(--color-pep-safran)" />
      <path
        d="M60 90 L170 70 L280 80 L400 50 L500 60"
        fill="none"
        stroke="var(--color-ink)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="500" cy="60" r="9" fill="var(--color-ink)" />
      <rect x="430" y="200" width="70" height="14" rx="7" fill="var(--color-sand-deep)" />
      <rect x="430" y="230" width="50" height="14" rx="7" fill="var(--color-sand-deep)" />
      <rect x="430" y="260" width="64" height="14" rx="7" fill="var(--color-sand-deep)" />
    </svg>
  );
}
