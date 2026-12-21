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

function Scene({ children }: { children: ReactNode }) {
  return (
    <svg
      className="lap-scene"
      viewBox="0 0 320 200"
      width="320"
      height="200"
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
