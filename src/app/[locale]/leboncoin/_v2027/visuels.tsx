/**
 * Dessins de la landing Le Bon Coin v2027 : « le carnet d'adresses ». SVG serveur, aucun JavaScript. Aucune couleur
 * écrite ici : chaque forme porte une classe `lb-s-*` dont la couleur est un jeton
 * (`public/refonte/pages/landing-leboncoin.css`). Dimensions fixées : CLS 0.
 */
import type { ReactNode } from "react";

/** Une fiche de contact du carnet : un visage, deux lignes, l'enseigne de son entreprise. */
function FicheContact({
  x,
  y,
  angle,
  teinte,
  enseigne,
  choisie = false,
}: {
  x: number;
  y: number;
  angle: number;
  teinte: string;
  enseigne: ReactNode;
  choisie?: boolean;
}) {
  return (
    <g transform={`rotate(${angle} ${x + 130} ${y + 80})`}>
      <rect className="lb-s-ombre" x={x + 8} y={y + 10} width="260" height="160" rx="20" />
      <rect
        className={choisie ? "lb-s-blanc lb-s-choisie" : "lb-s-blanc"}
        x={x}
        y={y}
        width="260"
        height="160"
        rx="20"
      />
      <circle className={teinte} cx={x + 54} cy={y + 60} r="30" />
      <circle className="lb-s-peau" cx={x + 54} cy={y + 52} r="12" />
      <path className="lb-s-peau" d={`M${x + 32} ${y + 82}q22-28 44 0z`} />
      <rect className="lb-s-encre" x={x + 100} y={y + 38} width="112" height="14" rx="7" />
      <rect className="lb-s-trait" x={x + 100} y={y + 62} width="80" height="10" rx="5" />
      <g transform={`translate(${x + 24} ${y + 106})`}>{enseigne}</g>
    </g>
  );
}

/** Premier écran : trois fiches du carnet, dont une présentée à Axion-IA.com. */
export function IllustrationCarnet({ alt }: { alt: string }) {
  return (
    <svg
      className="lb-ill"
      viewBox="0 0 520 440"
      width="520"
      height="440"
      role="img"
      aria-label={alt}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        className="lb-s-sable"
        d="M40 150C70 40 230-6 350 30c110 34 170 130 150 240-18 100-110 160-230 162-110 2-210-40-240-140-14-46-12-96 10-142z"
      />
      <circle className="lb-s-safran" cx="78" cy="92" r="40" />

      <FicheContact
        x={36}
        y={196}
        angle={-12}
        teinte="lb-s-vert-doux"
        enseigne={
          <>
            <rect className="lb-s-vert-doux" width="212" height="34" rx="10" />
            <path className="lb-s-picto" d="M14 24V12l8-5 8 5v12M40 12h10M40 20h18" />
          </>
        }
      />
      <FicheContact
        x={214}
        y={228}
        angle={9}
        teinte="lb-s-or-doux"
        enseigne={
          <>
            <rect className="lb-s-or-doux" width="212" height="34" rx="10" />
            <path className="lb-s-picto" d="M12 24V10h18v14M12 14h18M40 12h10M40 20h18" />
          </>
        }
      />
      <FicheContact
        x={118}
        y={108}
        angle={-3}
        teinte="lb-s-peche"
        choisie
        enseigne={
          <>
            <rect className="lb-s-peche" width="212" height="34" rx="10" />
            <path
              className="lb-s-picto"
              d="M12 24V8h10v16M22 14h10v10M16 12h2M16 17h2M40 12h10M40 20h18"
            />
          </>
        }
      />

      {/* La présentation : un trait pointillé, de la fiche choisie vers Axion-IA.com */}
      <path className="lb-s-lien" d="M330 112c20-40 50-58 92-56" />
      <path className="lb-s-fleche" d="M408 42l18 14-20 12" />
      <g transform="rotate(6 430 78)">
        <rect className="lb-s-mocha" x="352" y="74" width="160" height="50" rx="25" />
        <text className="lb-s-mot" x="432" y="106" textAnchor="middle">
          Axion-IA.com
        </text>
      </g>
      <g transform="rotate(-10 150 96)">
        <rect className="lb-s-brique" x="104" y="74" width="136" height="42" rx="21" />
        <text className="lb-s-mot lb-s-mot--clair" x="172" y="102" textAnchor="middle">
          Présenté
        </text>
      </g>
    </svg>
  );
}

const TRACES = {
  artisan: "M14.5 5.5a4 4 0 0 0-5 5L4 16l4 4 5.5-5.500a4 4 0 0 0 5-5l-2.5 2.5-2-2z",
  commerce:
    "M4 10l1.5-5h13L20 10M5 10v10h14V10M4 10a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M10 20v-5h4v5",
  cabinet: "M5 21V4h9v17M14 10h5v11M3 21h18M8 8h3M8 12h3M8 16h3",
  pme: "M3 21V10l6 3V10l6 3V6h6v15zM7 17h2M12 17h2M17 17h2M17 11h2",
  association:
    "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M2.5 20c0-3.5 2.5-5.5 5.5-5.500s5.5 2 5.5 5.500M13 15c3.5-1.5 8.5.5 8.5 5",
  mairie: "M3 21h18M5 21V10M19 21V10M9 21v-7M15 21v-7M3 10l9-6 9 6zM12 4V2h3",
} as const;

export type IdFiche = keyof typeof TRACES;

export function PictoFiche({ id }: { id: IdFiche }) {
  return (
    <svg className="lb-picto" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={TRACES[id]} />
    </svg>
  );
}

/** Le relais : un trait pointillé qui passe de main en main (décor, ordinateur seulement). */
export function TraitRelais() {
  return (
    <svg
      className="lb-trait"
      viewBox="0 0 1000 80"
      width="1000"
      height="80"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M20 60C180-10 320-10 500 40s320 50 480-20" />
    </svg>
  );
}

/** Bord penché entre deux bandes : rempli de la couleur de la bande du DESSUS. */
export function Biais({ classe }: { classe: string }) {
  return (
    <svg
      className={`lb-biais ${classe}`}
      viewBox="0 0 1440 48"
      width="1440"
      height="48"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M0 0h1440v8L0 48z" />
    </svg>
  );
}
