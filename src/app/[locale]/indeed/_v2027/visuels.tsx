/**
 * Dessins de la landing Indeed v2027 : « le dossier sans CV ». SVG serveur, aucun JavaScript. Aucune couleur écrite
 * ici : chaque forme porte une classe `li-s-*` dont la couleur est un jeton (`public/refonte/pages/landing-indeed.css`).
 * Dimensions fixées (`width`, `height`, `viewBox`) : CLS 0.
 */
import type { ReactNode } from "react";

/** Premier écran : le CV, barré à la main ; à sa place, un dossier en ligne de trois minutes, déjà coché. */
export function IllustrationDossier({ alt }: { alt: string }) {
  return (
    <svg
      className="li-ill"
      viewBox="0 0 520 440"
      width="520"
      height="440"
      role="img"
      aria-label={alt}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Aplat organique et pastille */}
      <path
        className="li-s-peche"
        d="M62 96C120 18 300-10 410 44c92 46 124 158 80 258-40 92-150 138-262 126C116 416 34 356 22 262 14 198 28 142 62 96z"
      />
      <circle className="li-s-safran" cx="436" cy="92" r="46" />

      {/* Le CV, penché, barré */}
      <g transform="rotate(-9 170 230)">
        <rect className="li-s-ombre" x="62" y="82" width="216" height="290" rx="14" />
        <rect className="li-s-blanc" x="54" y="72" width="216" height="290" rx="14" />
        <rect className="li-s-sable" x="74" y="94" width="54" height="62" rx="8" />
        <circle className="li-s-trait" cx="101" cy="116" r="11" />
        <path className="li-s-trait" d="M83 150q18-24 36 0z" />
        <text className="li-s-mot li-s-mot--cv" x="146" y="134">
          CV
        </text>
        <g className="li-s-ligne">
          <path d="M74 186h176M74 208h150M74 230h176M74 252h120M74 286h176M74 308h160M74 330h100" />
        </g>
        <g className="li-s-barre">
          <path d="M50 96 276 344" />
          <path d="M270 88 62 348" />
        </g>
      </g>

      {/* Le dossier en ligne : trois questions cochées */}
      <g transform="rotate(5 362 270)">
        <rect className="li-s-ombre" x="256" y="130" width="226" height="282" rx="26" />
        <rect className="li-s-mocha" x="248" y="120" width="226" height="282" rx="26" />
        <rect className="li-s-blanc" x="258" y="130" width="206" height="262" rx="18" />
        <rect className="li-s-brique" x="258" y="130" width="206" height="54" rx="18" />
        <rect className="li-s-brique" x="258" y="160" width="206" height="24" />
        <text className="li-s-mot li-s-mot--tete" x="276" y="165">
          Dossier · 3 min
        </text>
        {[212, 262, 312].map((y) => (
          <g key={y}>
            <rect className="li-s-ivoire" x="272" y={y - 18} width="178" height="38" rx="12" />
            <circle className="li-s-vert" cx="294" cy={y + 1} r="12" />
            <path className="li-s-coche" d={`M288 ${y + 1}l4.5 4.5 8-9`} />
            <rect
              className="li-s-trait"
              x="316"
              y={y - 5}
              width={y === 262 ? 92 : 118}
              height="12"
              rx="6"
            />
          </g>
        ))}
        <rect className="li-s-sable" x="272" y="356" width="178" height="14" rx="7" />
        <rect className="li-s-safran" x="272" y="356" width="178" height="14" rx="7" />
      </g>

      {/* Flèche tracée à la main, du CV vers le dossier */}
      <path className="li-s-fleche" d="M206 60c40-30 98-26 132 14" />
      <path className="li-s-fleche" d="M322 56l18 20 6-26" />

      {/* Étiquette */}
      <g transform="rotate(-8 96 392)">
        <rect className="li-s-safran" x="26" y="366" width="150" height="50" rx="25" />
        <text className="li-s-mot li-s-mot--etiq" x="101" y="399" textAnchor="middle">
          Sans CV
        </text>
      </g>
    </svg>
  );
}

function Scene({ children }: { children: ReactNode }) {
  return (
    <svg
      className="li-scene"
      viewBox="0 0 320 180"
      width="320"
      height="180"
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      {children}
    </svg>
  );
}

/** Les trois scènes des étapes, au bureau (même ordre que `etapes`). */
export const SCENES_INDEED: ReadonlyArray<ReactNode> = [
  // 1. Un dossier court : un téléphone, trois questions.
  <Scene key="1">
    <rect className="li-s-peche" width="320" height="180" rx="22" />
    <circle className="li-s-safran" cx="268" cy="42" r="22" />
    <rect className="li-s-mocha" x="118" y="18" width="84" height="150" rx="16" />
    <rect className="li-s-blanc" x="125" y="28" width="70" height="130" rx="9" />
    <rect className="li-s-brique" x="125" y="28" width="70" height="22" rx="9" />
    {[66, 94, 122].map((y) => (
      <g key={y}>
        <circle className="li-s-vert" cx="138" cy={y} r="7" />
        <rect className="li-s-trait" x="150" y={y - 4} width="36" height="8" rx="4" />
      </g>
    ))}
  </Scene>,
  // 2. Une personne le lit : un bureau, un écran, quelqu'un de l'équipe.
  <Scene key="2">
    <rect className="li-s-vert-doux" width="320" height="180" rx="22" />
    <rect className="li-s-blanc" x="160" y="34" width="118" height="78" rx="10" />
    <rect className="li-s-brique" x="160" y="34" width="118" height="16" rx="8" />
    <rect className="li-s-trait" x="174" y="64" width="64" height="8" rx="4" />
    <rect className="li-s-trait" x="174" y="80" width="88" height="8" rx="4" />
    <rect className="li-s-safran" x="174" y="94" width="40" height="8" rx="4" />
    <rect className="li-s-mocha" x="212" y="112" width="14" height="18" />
    <circle className="li-s-peau" cx="92" cy="70" r="22" />
    <path className="li-s-brique" d="M52 148q0-52 40-52t40 52z" />
    <rect className="li-s-mocha" x="28" y="130" width="264" height="14" rx="7" />
  </Scene>,
  // 3. Un échange : deux personnes, deux bulles.
  <Scene key="3">
    <rect className="li-s-or-doux" width="320" height="180" rx="22" />
    <circle className="li-s-peau" cx="96" cy="92" r="22" />
    <path className="li-s-vert" d="M56 180q0-62 40-62t40 62z" />
    <circle className="li-s-peau2" cx="224" cy="92" r="22" />
    <path className="li-s-brique" d="M184 180q0-62 40-62t40 62z" />
    <rect className="li-s-blanc" x="110" y="22" width="64" height="38" rx="12" />
    <path className="li-s-blanc" d="M124 58l-8 14 22-14z" />
    <rect className="li-s-mocha" x="178" y="34" width="58" height="34" rx="12" />
    <path className="li-s-mocha" d="M222 66l8 12-20-12z" />
    <path className="li-s-ligne" d="M124 36h36M124 46h24" />
  </Scene>,
];

/** Vague de séparation entre deux bandes : remplie de la couleur de la bande du DESSUS. */
export function Vague({ classe }: { classe: string }) {
  return (
    <svg
      className={`li-vague ${classe}`}
      viewBox="0 0 1440 56"
      width="1440"
      height="56"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M0 0h1440v22c-180 40-420 40-720 14S180 6 0 40z" />
    </svg>
  );
}

const PICTOS = {
  matin: "M12 3v2M5.6 5.6l1.4 1.4M3 12h2M19 12h2M17 7l1.4-1.4M7 16a5 5 0 0 1 10 0M3 20h18",
  apresMidi: "M4 6h16v10H4zM9 20h6M12 16v4M8 10h8M8 13h5",
  lieu: "M4 21V8l8-5 8 5v13M9 21v-6h6v6M8 11h2M14 11h2",
} as const;

export function Picto({ nom }: { nom: keyof typeof PICTOS }) {
  return (
    <svg className="li-picto" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PICTOS[nom]} />
    </svg>
  );
}
