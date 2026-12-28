/**
 * Illustrations de la landing apporteurs v2027 (dessins de la maquette 41, redessinés en SVG serveur).
 * Aucune couleur écrite ici : chaque forme porte une classe `lap-s-*` dont la couleur est un jeton
 * (`public/refonte/pages/landing-apporteurs.css`). Aucun JavaScript.
 */
import type { ReactNode } from "react";

/** Premier écran : vous présentez une entreprise, « Payé. ». */
export function IllustrationHero() {
  return (
    <svg
      className="lap-ill"
      viewBox="0 0 360 300"
      width="360"
      height="300"
      role="img"
      aria-label="Illustration : vous présentez une entreprise"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="360" height="300" rx="28" className="lap-s-peche" />
      <circle cx="290" cy="60" r="34" className="lap-s-safran" />
      <circle cx="120" cy="110" r="34" className="lap-s-peau1" />
      <path d="M60 290 q0-110 60-110 q60 0 60 110z" className="lap-s-brique" />
      <rect x="170" y="70" width="150" height="100" rx="22" className="lap-s-blanc" />
      <path d="M200 170l-14 26 36-26z" className="lap-s-blanc" />
      <text x="245" y="136" textAnchor="middle" className="lap-s-mot">
        Payé.
      </text>
      <rect x="230" y="206" width="90" height="70" rx="10" className="lap-s-mocha" />
      <rect x="242" y="218" width="30" height="20" rx="4" className="lap-s-safran" />
      <rect x="280" y="218" width="30" height="20" rx="4" className="lap-s-vert-doux" />
      <rect x="242" y="246" width="68" height="30" rx="4" className="lap-s-brique" />
    </svg>
  );
}

function Scene({ children, hauteur = 200 }: { children: ReactNode; hauteur?: number }) {
  return (
    <svg
      className="lap-scene"
      viewBox={`0 0 320 ${hauteur}`}
      width="320"
      height={hauteur}
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      {children}
    </svg>
  );
}

const SOLEIL = <circle cx="262" cy="46" r="26" className="lap-s-safran lap-s-leger" />;

/** Les quatre scènes des étapes (même ordre que `COMMENT.etapes`). */
export const SCENES_ETAPES: ReadonlyArray<ReactNode> = [
  <Scene key="1">
    <rect width="320" height="200" rx="22" className="lap-s-peche" />
    {SOLEIL}
    <circle cx="100" cy="82" r="22" className="lap-s-peau1" />
    <path d="M66 156 q0-58 34-58 q34 0 34 58z" className="lap-s-vert" />
    <circle cx="220" cy="82" r="22" className="lap-s-peau2" />
    <path d="M186 156 q0-58 34-58 q34 0 34 58z" className="lap-s-brique" />
    <rect x="130" y="52" width="60" height="38" rx="10" className="lap-s-blanc" />
    <text x="160" y="79" textAnchor="middle" className="lap-s-mot lap-s-mot--s">
      IA
    </text>
  </Scene>,
  <Scene key="2">
    <rect width="320" height="200" rx="22" className="lap-s-vert-doux" />
    {SOLEIL}
    <rect x="92" y="34" width="136" height="110" rx="14" className="lap-s-blanc" />
    <rect x="92" y="34" width="136" height="30" rx="14" className="lap-s-brique" />
    <rect x="104" y="80" width="20" height="16" rx="4" className="lap-s-safran" />
    <rect x="104" y="106" width="20" height="16" rx="4" className="lap-s-vert-doux" />
    <rect x="134" y="80" width="20" height="16" rx="4" className="lap-s-vert-doux" />
    <rect x="134" y="106" width="20" height="16" rx="4" className="lap-s-vert-doux" />
    <rect x="164" y="80" width="20" height="16" rx="4" className="lap-s-vert-doux" />
    <rect x="164" y="106" width="20" height="16" rx="4" className="lap-s-safran" />
    <rect x="194" y="80" width="20" height="16" rx="4" className="lap-s-safran" />
    <rect x="194" y="106" width="20" height="16" rx="4" className="lap-s-vert-doux" />
    <circle cx="58" cy="128" r="22" className="lap-s-peau1" />
    <path d="M24 202 q0-58 34-58 q34 0 34 58z" className="lap-s-vert" />
    <circle cx="262" cy="128" r="22" className="lap-s-peau2" />
    <path d="M228 202 q0-58 34-58 q34 0 34 58z" className="lap-s-mocha" />
  </Scene>,
  <Scene key="3">
    <rect width="320" height="200" rx="22" className="lap-s-or-doux" />
    {SOLEIL}
    <rect x="100" y="24" width="120" height="152" rx="12" className="lap-s-blanc" />
    <rect x="118" y="46" width="84" height="9" rx="4" className="lap-s-trait" />
    <rect x="118" y="68" width="60" height="9" rx="4" className="lap-s-trait" />
    <rect x="118" y="90" width="84" height="9" rx="4" className="lap-s-trait" />
    <rect x="118" y="112" width="60" height="9" rx="4" className="lap-s-trait" />
    <circle cx="210" cy="150" r="30" className="lap-s-vert" />
    <path d="M196 150l10 10 18-20" className="lap-s-coche" />
  </Scene>,
  <Scene key="4">
    <rect width="320" height="200" rx="22" className="lap-s-terracotta-doux" />
    {SOLEIL}
    <circle cx="160" cy="100" r="58" className="lap-s-safran" />
    <circle cx="160" cy="100" r="44" className="lap-s-anneau" />
    <text x="160" y="118" textAnchor="middle" className="lap-s-mot lap-s-mot--m">
      €
    </text>
    <path d="M60 160h200" className="lap-s-sol" />
  </Scene>,
];

const TRAIT = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** Les trois icônes de « Pour commencer » : SIREN (mallette), contrat (document), espace (personne). */
export const ICONES_COMMENCER: ReadonlyArray<ReactNode> = [
  <svg key="s" className="lap-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <rect x="3" y="6" width="18" height="13" rx="3" {...TRAIT} />
    <path d="M8 6V4h8v2M3 12h18" {...TRAIT} />
  </svg>,
  <svg key="c" className="lap-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6" {...TRAIT} />
  </svg>,
  <svg key="e" className="lap-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <circle cx="12" cy="8" r="4" {...TRAIT} />
    <path d="M4 21c0-4 3.5-7 8-7s8 3 8 7" {...TRAIT} />
  </svg>,
];

/** Un dirigeant : tête et buste, posés en (x, y), à l'échelle `e`. */
function Personne({
  x,
  y,
  e = 1,
  haut,
  peau,
}: Record<"x" | "y", number> & {
  e?: number;
  haut: "vert" | "brique" | "mocha" | "safran";
  peau: 1 | 2;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${e})`}>
      <circle cx="0" cy="-74" r="22" className={`lap-s-peau${peau}`} />
      <path d="M-34 0q0-58 34-58q34 0 34 58z" className={`lap-s-${haut}`} />
    </g>
  );
}

const HAUTS = ["vert", "brique", "mocha"] as const;

/** Les deux cartes « un ou dix » : une personne devant son entreprise, puis dix personnes. */
export const SCENES_UN_OU_DIX: Readonly<Record<"un" | "dix", ReactNode>> = {
  un: (
    <Scene hauteur={120}>
      <rect width="320" height="120" rx="22" className="lap-s-peche" />
      <rect x="176" y="30" width="84" height="90" rx="10" className="lap-s-blanc" />
      <rect x="188" y="44" width="24" height="18" rx="4" className="lap-s-safran" />
      <rect x="224" y="44" width="24" height="18" rx="4" className="lap-s-vert-doux" />
      <rect x="206" y="78" width="24" height="42" rx="4" className="lap-s-brique" />
      <Personne x={110} y={120} haut="vert" peau={1} />
    </Scene>
  ),
  dix: (
    <Scene hauteur={120}>
      <rect width="320" height="120" rx="22" className="lap-s-peche" />
      {Array.from({ length: 10 }, (_, i) => (
        <Personne
          key={i}
          x={48 + (i % 5) * 56}
          y={i < 5 ? 62 : 120}
          e={0.56}
          haut={HAUTS[i % 3]!}
          peau={i % 2 === 0 ? 1 : 2}
        />
      ))}
    </Scene>
  ),
};

/** Les trois profils (même ordre que `PROFILS.cartes`) : boutique, dirigeant à son bureau, deux entreprises reliées. */
export const SCENES_PROFILS: ReadonlyArray<ReactNode> = [
  <Scene key="commerce" hauteur={150}>
    <rect width="320" height="150" rx="22" className="lap-s-vert-doux" />
    <rect x="70" y="44" width="180" height="106" rx="8" className="lap-s-blanc" />
    <path d="M60 26h200l12 34H48z" className="lap-s-brique" />
    <path d="M100 26h40l-4 34H92zM180 26h40l8 34h-44z" className="lap-s-peche" />
    <rect x="90" y="78" width="72" height="46" rx="6" className="lap-s-safran" />
    <rect x="184" y="78" width="44" height="72" rx="6" className="lap-s-mocha" />
  </Scene>,
  <Scene key="dirigeant" hauteur={150}>
    <rect width="320" height="150" rx="22" className="lap-s-or-doux" />
    <Personne x={160} y={122} haut="vert" peau={2} />
    <rect x="70" y="112" width="180" height="14" rx="7" className="lap-s-mocha" />
    <rect x="196" y="76" width="46" height="36" rx="6" className="lap-s-blanc" />
    <rect x="90" y="92" width="34" height="20" rx="4" className="lap-s-brique" />
  </Scene>,
  <Scene key="entreprises" hauteur={150}>
    <rect width="320" height="150" rx="22" className="lap-s-terracotta-doux" />
    <rect x="40" y="46" width="78" height="104" rx="10" className="lap-s-vert" />
    <rect x="202" y="30" width="78" height="120" rx="10" className="lap-s-mocha" />
    <path d="M118 104h84" className="lap-s-sol" />
    <rect x="54" y="62" width="20" height="16" rx="4" className="lap-s-safran" />
    <rect x="84" y="62" width="20" height="16" rx="4" className="lap-s-blanc" />
    <rect x="216" y="48" width="20" height="16" rx="4" className="lap-s-blanc" />
    <rect x="246" y="48" width="20" height="16" rx="4" className="lap-s-safran" />
    <rect x="216" y="76" width="20" height="16" rx="4" className="lap-s-safran" />
    <rect x="246" y="76" width="20" height="16" rx="4" className="lap-s-blanc" />
    <circle cx="160" cy="104" r="20" className="lap-s-brique" />
    <path d="M150 104l7 7 13-14" className="lap-s-coche" />
  </Scene>,
];

/** Mise en service : une prise qui se branche. */
export const ICONE_MISE_EN_SERVICE: ReactNode = (
  <svg className="lap-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4" {...TRAIT} />
  </svg>
);
