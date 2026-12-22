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

/** Pictos de la maquette de l'Observatoire (grille 48) : taille, secteur, région, méthode, licence. */
const TRACES48: Record<string, ReactNode> = {
  personnes: (
    <>
      <circle cx="17" cy="16" r="6" />
      <circle cx="33" cy="18" r="5" />
      <path d="M5 40c0-8 5-13 12-13s12 5 12 13M30 29c7 0 13 4 13 11" />
    </>
  ),
  graph: (
    <>
      <path d="M8 6v34h34" />
      <path d="M16 32V24M25 32V16M34 32V10" />
    </>
  ),
  carte48: (
    <>
      <path d="M24 43S9 29 9 19a15 15 0 0 1 30 0c0 10-15 24-15 24z" />
      <circle cx="24" cy="19" r="5" />
    </>
  ),
  bulle: (
    <>
      <path d="M7 10h34v22H22l-9 8v-8H7z" />
      <path d="M15 19h18M15 25h11" />
    </>
  ),
  cadenas: (
    <>
      <rect x="9" y="21" width="30" height="21" rx="5" />
      <path d="M15 21v-6a9 9 0 0 1 18 0v6" />
    </>
  ),
  calendrier: (
    <>
      <rect x="7" y="11" width="34" height="30" rx="5" />
      <path d="M7 20h34M15 7v8M33 7v8" />
    </>
  ),
  source: <path d="M12 6h18l8 8v28H12zM30 6v8h8M18 24h14M18 31h14" />,
  oeil48: (
    <>
      <path d="M4 24c6-10 14-14 20-14s14 4 20 14c-6 10-14 14-20 14S10 34 4 24z" />
      <circle cx="24" cy="24" r="6" />
    </>
  ),
  logiciel: (
    <>
      <rect x="6" y="9" width="36" height="30" rx="5" />
      <path d="M6 18h36M14 26h12M14 32h20" />
    </>
  ),
  mesure: (
    <>
      <circle cx="24" cy="15" r="7" />
      <path d="M10 41c0-8 6-13 14-13s14 5 14 13M34 8l4-4M38 12l4-4" />
    </>
  ),
  equipe: (
    <>
      <circle cx="24" cy="14" r="6" />
      <circle cx="10" cy="21" r="4.5" />
      <circle cx="38" cy="21" r="4.5" />
      <path d="M13 40c0-7 5-12 11-12s11 5 11 12M3 38c0-5 3-8 7-9M45 38c0-5-3-8-7-9" />
    </>
  ),
  licence: (
    <>
      <circle cx="24" cy="24" r="17" />
      <path d="M19 20a6 6 0 1 0 0 8M32 20a6 6 0 1 0 0 8" />
    </>
  ),
};

/** Pictos des deux options de chaque comparatif, dans l'ordre de `SLUGS_2027` (maquette 19/12). */
export const PICTOS_VERSUS: ReadonlyArray<readonly [string, string]> = [
  ["logiciel", "mesure"],
  ["source", "graph"],
  ["mesure", "equipe"],
];

export function Picto({ nom }: { nom: keyof typeof TRACES | string }) {
  const grand = TRACES48[nom];
  return (
    <svg
      viewBox={grand ? "0 0 48 48" : "0 0 24 24"}
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth={grand ? 2.4 : 2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {grand ?? TRACES[nom] ?? TRACES["regle"]}
    </svg>
  );
}

const TR = {
  fill: "none",
  strokeWidth: 2.4,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** Héros d'une fiche : deux options face à face, séparées par « ou » (maquette 19/12). */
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
        rx="36"
        fill="var(--color-paper)"
        stroke="var(--color-sand-deep)"
        strokeWidth="2"
      />
      <rect x="320" y="40" width="220" height="280" rx="36" fill="var(--color-pep-safran)" />
      <g transform="translate(78 92) scale(2.5)" stroke="var(--color-terracotta)" {...TR}>
        <rect x="6" y="9" width="36" height="30" rx="5" />
        <path d="M6 18h36M14 26h12M14 32h20" />
      </g>
      <g transform="translate(378 92) scale(2.5)" stroke="var(--color-ink)" {...TR}>
        <circle cx="24" cy="15" r="7" />
        <path d="M10 41c0-8 6-13 14-13s14 5 14 13M34 8l4-4M38 12l4-4" />
      </g>
      <path
        d="M60 262h140M360 262h140"
        stroke="var(--color-sand-deep)"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path
        d="M60 262h90"
        stroke="var(--color-terracotta)"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path d="M360 262h110" stroke="var(--color-ink)" strokeWidth="10" strokeLinecap="round" />
      <circle cx="280" cy="180" r="38" fill="var(--color-ink)" />
      <text
        x="280"
        y="192"
        textAnchor="middle"
        fontSize="34"
        fontWeight="800"
        fill="var(--color-pep-safran)"
      >
        ou
      </text>
    </svg>
  );
}

/** Héros du hub : trois voies partent d'une même question (maquette 19/12). */
export function VisuelTroisVoies() {
  return (
    <svg
      className="cx-vis"
      viewBox="0 0 560 440"
      role="img"
      aria-label="Trois voies partent d’une même question : un logiciel prêt à l’emploi, un prestataire, une équipe interne."
      width="560"
      height="440"
    >
      <defs>
        <linearGradient id="cx-hg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--color-paper)" />
          <stop offset="1" stopColor="var(--color-hm-france-milieu)" />
        </linearGradient>
      </defs>
      <path
        d="M92 220C200 220 220 78 360 78M92 220H360M92 220C200 220 220 362 360 362"
        fill="none"
        stroke="var(--color-terracotta)"
        strokeWidth="3"
        strokeDasharray="2 9"
        strokeLinecap="round"
      />
      <circle cx="70" cy="220" r="44" fill="var(--color-ink)" />
      <path
        d="M52 206a18 18 0 1 1 26 16c-6 3-8 6-8 12M70 246v4"
        fill="none"
        stroke="var(--color-pep-safran)"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <rect
        x="360"
        y="22"
        width="180"
        height="112"
        rx="28"
        fill="url(#cx-hg)"
        stroke="var(--color-sand-deep)"
        strokeWidth="2"
      />
      <g transform="translate(398 38) scale(1.7)" stroke="var(--color-terracotta)" {...TR}>
        <rect x="6" y="9" width="36" height="30" rx="5" />
        <path d="M6 18h36M14 26h12M14 32h20" />
      </g>
      <rect x="360" y="164" width="180" height="112" rx="28" fill="var(--color-pep-safran)" />
      <g transform="translate(398 180) scale(1.7)" stroke="var(--color-ink)" {...TR}>
        <circle cx="24" cy="15" r="7" />
        <path d="M10 41c0-8 6-13 14-13s14 5 14 13" />
      </g>
      <rect x="360" y="306" width="180" height="112" rx="28" fill="var(--color-terracotta)" />
      <g transform="translate(398 322) scale(1.7)" stroke="var(--color-paper)" {...TR}>
        <circle cx="24" cy="14" r="6" />
        <circle cx="10" cy="21" r="4.5" />
        <circle cx="38" cy="21" r="4.5" />
        <path d="M13 40c0-7 5-12 11-12s11 5 11 12" />
      </g>
    </svg>
  );
}

/** Héros de l'observatoire : barres et loupe, forme seulement (aucune valeur ; maquette 19/12). */
export function VisuelObservatoire() {
  return (
    <svg
      className="cx-vis"
      viewBox="0 0 560 420"
      role="img"
      aria-label="Des barres de résultats et une loupe."
      width="560"
      height="420"
    >
      <rect
        x="30"
        y="30"
        width="400"
        height="330"
        rx="36"
        fill="var(--color-paper)"
        stroke="var(--color-sand-deep)"
        strokeWidth="2"
      />
      <g strokeLinecap="round" strokeWidth="22">
        <path d="M80 110h250M80 175h250M80 240h250M80 305h250" stroke="var(--color-sand)" />
        <path d="M80 110h170M80 305h90" stroke="var(--color-terracotta)" />
        <path d="M80 175h120" stroke="var(--color-pep-safran)" />
        <path d="M80 240h210" stroke="var(--color-ink)" />
      </g>
      <circle cx="410" cy="290" r="82" fill="var(--color-pep-safran)" opacity=".95" />
      <circle cx="410" cy="290" r="56" fill="none" stroke="var(--color-ink)" strokeWidth="16" />
      <path d="M452 332l56 56" stroke="var(--color-ink)" strokeWidth="22" strokeLinecap="round" />
    </svg>
  );
}
