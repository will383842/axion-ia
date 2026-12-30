import type { ReactNode } from "react";
import Link from "next/link";

/**
 * Visuels de la Méthodologie, repris de la maquette `33-methodo-transparence` : schéma en quatre cases, une
 * illustration par temps, l'espace du Bras droit et les pictogrammes au trait. Tout est décoratif (`aria-hidden` : le
 * texte voisin dit la même chose). Couleurs = classes de la feuille de la page (jetons), jamais de hex.
 */

/** Cadre d'une case du schéma : 288 × 214, numéro dans un disque, libellé sous le dessin. */
function Tuile({
  x,
  y,
  n,
  libelle,
  fin = false,
  children,
}: {
  x: number;
  y: number;
  n: number;
  libelle: string;
  fin?: boolean;
  children: ReactNode;
}) {
  return (
    <g className={fin ? "mt-tuile mt-tuile--fin" : "mt-tuile"}>
      <rect
        className="mt-tuile-fond mt-ti"
        x={x}
        y={y}
        width="288"
        height="214"
        rx="28"
        strokeWidth="5"
      />
      <g transform={`translate(${x + 68} ${y + 22})`}>{children}</g>
      <circle className="mt-a mt-tp" cx={x + 36} cy={y + 36} r="30" strokeWidth="5" />
      <text className="mt-p mt-tuile-n" x={x + 36} y={y + 49} textAnchor="middle">
        {n}
      </text>
      <text className="mt-i mt-tuile-l" x={x + 144} y={y + 190} textAnchor="middle">
        {libelle}
      </text>
    </g>
  );
}

/** Héros : les quatre temps reliés par un chemin en U. Libellés = noms courts des temps de la page. */
export function SchemaMethode() {
  const fleches = [
    ["M298 116H338", "M328 104l12 12-12 12"],
    ["M488 228V262", "M476 252l12 12 12-12"],
    ["M342 384H302", "M312 372l-12 12 12 12"],
  ] as const;
  return (
    <svg
      className="mt-schema"
      viewBox="-30 -30 700 560"
      width="700"
      height="560"
      aria-hidden="true"
      focusable="false"
    >
      <rect className="mt-pe" x="-28" y="-28" width="696" height="556" rx="48" />
      {fleches.map(([trait, pointe]) => (
        <g key={trait} className="mt-ta" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d={trait} strokeWidth="7" strokeDasharray="2 14" />
          <path d={pointe} strokeWidth="8" />
        </g>
      ))}
      <Tuile x={8} y={8} n={1} libelle="Journée IA">
        <path
          className="mt-p mt-ti"
          d="M14 118V54l62-34 62 34v64z"
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <rect className="mt-s" x="38" y="64" width="28" height="26" rx="4" />
        <rect className="mt-s" x="86" y="64" width="28" height="26" rx="4" />
        <rect className="mt-i" x="62" y="92" width="28" height="26" rx="4" />
      </Tuile>
      <Tuile x={344} y={8} n={2} libelle="Rapport">
        <rect
          className="mt-p mt-ti"
          x="20"
          y="14"
          width="96"
          height="108"
          rx="10"
          strokeWidth="6"
        />
        <path
          className="mt-tsa"
          d="M38 44h60M38 66h60M38 88h34"
          strokeWidth="9"
          strokeLinecap="round"
        />
        <circle className="mt-i" cx="112" cy="104" r="26" />
        <text className="mt-s mt-tuile-e" x="112" y="116" textAnchor="middle">
          €
        </text>
      </Tuile>
      <Tuile x={344} y={278} n={3} libelle="Mise en place">
        <rect className="mt-a" x="10" y="40" width="48" height="48" rx="10" />
        <rect className="mt-i" x="94" y="40" width="48" height="48" rx="10" />
        <path className="mt-ti" d="M58 64h36" strokeWidth="8" strokeLinecap="round" />
        <circle className="mt-s mt-ti" cx="76" cy="64" r="11" strokeWidth="5" />
        <path className="mt-ti" d="M34 104v14M118 104v14" strokeWidth="6" strokeLinecap="round" />
      </Tuile>
      <Tuile x={8} y={278} n={4} libelle="Gains" fin>
        <path className="mt-ti" d="M14 118h124" strokeWidth="6" strokeLinecap="round" />
        <g
          className="mt-ta"
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M26 98 62 64l26 20 44-56" />
          <path d="m108 24 24 4-4 24" />
        </g>
      </Tuile>
    </svg>
  );
}

/** Une illustration par temps (même ordre que `TEMPS`). */
const SCENES: ReadonlyArray<ReactNode> = [
  <g key="journee">
    <circle className="mt-s" cx="120" cy="86" r="46" />
    <path
      className="mt-ts"
      d="M120 22v-12M120 162v-12M56 86H44M196 86h-12M75 41l-9-9M165 131l9 9"
      strokeWidth="5"
      strokeLinecap="round"
    />
    <rect className="mt-p mt-ti" x="190" y="104" width="190" height="150" rx="10" strokeWidth="5" />
    <path className="mt-ti" d="M190 140h190" strokeWidth="5" />
    <rect className="mt-a" x="218" y="160" width="36" height="30" rx="6" />
    <rect className="mt-s" x="274" y="160" width="36" height="30" rx="6" />
    <rect className="mt-v" x="330" y="160" width="36" height="30" rx="6" />
    <rect className="mt-pr" x="218" y="206" width="36" height="30" rx="6" />
    <rect className="mt-sa mt-ti" x="274" y="206" width="92" height="30" rx="6" strokeWidth="3" />
    <rect className="mt-i" x="60" y="196" width="96" height="58" rx="12" />
    <path className="mt-ts" d="M80 218h56M80 234h34" strokeWidth="6" strokeLinecap="round" />
  </g>,
  <g key="rapport">
    <rect className="mt-p mt-ti" x="130" y="30" width="220" height="244" rx="14" strokeWidth="5" />
    <path className="mt-ti" d="M160 66h110M160 90h70" strokeWidth="7" strokeLinecap="round" />
    <rect className="mt-s" x="164" y="174" width="34" height="56" rx="6" />
    <rect className="mt-b" x="214" y="150" width="34" height="80" rx="6" />
    <rect className="mt-a" x="264" y="118" width="34" height="112" rx="6" />
    <path className="mt-ti" d="M160 232h150" strokeWidth="5" strokeLinecap="round" />
    <circle className="mt-i" cx="350" cy="214" r="48" />
    <text className="mt-s mt-scene-e" x="350" y="232" textAnchor="middle">
      €
    </text>
    <path
      className="mt-tv"
      d="m316 62 14 14 28-30"
      fill="none"
      strokeWidth="9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </g>,
  <g key="place">
    <rect className="mt-p mt-ti" x="40" y="110" width="110" height="80" rx="14" strokeWidth="5" />
    <rect className="mt-a" x="185" y="60" width="110" height="80" rx="14" />
    <rect className="mt-s mt-ti" x="185" y="170" width="110" height="80" rx="14" strokeWidth="5" />
    <rect className="mt-i" x="330" y="110" width="110" height="80" rx="14" />
    <path
      className="mt-ti"
      d="M150 150h18v-50h17M150 150h18v60h17M295 100h17v50h18M295 210h17v-60h18"
      fill="none"
      strokeWidth="6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle className="mt-s mt-ti" cx="168" cy="150" r="9" strokeWidth="4" />
    <circle className="mt-s mt-ti" cx="312" cy="150" r="9" strokeWidth="4" />
    <path
      className="mt-ts"
      d="m365 138 18 12-18 12"
      fill="none"
      strokeWidth="7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      className="mt-ti"
      d="M64 134h60M64 150h40M64 166h50"
      strokeWidth="6"
      strokeLinecap="round"
    />
    <path className="mt-tp" d="M214 100h52M214 116h30" strokeWidth="6" strokeLinecap="round" />
  </g>,
  <g key="gains">
    <path
      className="mt-tsa"
      d="M110 210a130 130 0 0 1 260 0"
      fill="none"
      strokeWidth="34"
      strokeLinecap="round"
    />
    <path
      className="mt-tv"
      d="M110 210a130 130 0 0 1 150-128"
      fill="none"
      strokeWidth="34"
      strokeLinecap="round"
    />
    <path className="mt-ti" d="m240 210 56-70" strokeWidth="10" strokeLinecap="round" />
    <circle className="mt-i" cx="240" cy="210" r="18" />
    <rect className="mt-p mt-ti" x="90" y="236" width="300" height="34" rx="17" strokeWidth="4" />
    <path className="mt-ta" d="M110 253h56M180 253h30" strokeWidth="7" strokeLinecap="round" />
    <path
      className="mt-ta"
      d="m330 60 14 14 28-30"
      fill="none"
      strokeWidth="9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </g>,
];

export function SceneTemps({ rang }: { rang: number }) {
  return (
    <svg
      className="mt-scene"
      viewBox="0 0 480 300"
      width="480"
      height="300"
      aria-hidden="true"
      focusable="false"
    >
      {SCENES[rang]}
    </svg>
  );
}

/** Le Bras droit : un espace de travail avec des briques posées et des emplacements libres. */
export function EspaceBrasDroit() {
  return (
    <svg
      className="mt-espace"
      viewBox="0 0 520 340"
      width="520"
      height="340"
      aria-hidden="true"
      focusable="false"
    >
      <rect className="mt-p mt-ti" x="6" y="6" width="508" height="328" rx="30" strokeWidth="5" />
      <path className="mt-ti" d="M6 64h508" strokeWidth="5" />
      <circle className="mt-a" cx="38" cy="35" r="8" />
      <circle className="mt-s" cx="64" cy="35" r="8" />
      <circle className="mt-v" cx="90" cy="35" r="8" />
      <rect className="mt-a" x="40" y="96" width="132" height="92" rx="16" />
      <rect className="mt-s" x="194" y="96" width="132" height="92" rx="16" />
      <rect className="mt-i" x="348" y="96" width="132" height="92" rx="16" />
      <rect
        className="mt-pe mt-ti"
        x="40"
        y="214"
        width="132"
        height="92"
        rx="16"
        strokeWidth="4"
      />
      <g className="mt-ta" fill="none" strokeWidth="5" strokeDasharray="10 10">
        <rect x="194" y="214" width="132" height="92" rx="16" />
        <rect x="348" y="214" width="132" height="92" rx="16" />
      </g>
      <g fill="none" strokeWidth="7" strokeLinecap="round">
        <path className="mt-tp" d="M64 128h60M64 148h36" />
        <path className="mt-ti" d="M218 128h60M218 148h36M64 246h60M64 266h36" />
        <path className="mt-ts" d="M372 128h60M372 148h36" />
      </g>
      <path
        className="mt-ta"
        d="M260 244v32M244 260h32M414 244v32M398 260h32"
        strokeWidth="8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Pictogrammes au trait (24 × 24, `currentColor`) propres à cette page. */
const TRACES = {
  liste: ["M9 6h11M9 12h11M9 18h11M4.5 6h0M4.5 12h0M4.5 18h0"],
  repetition: [
    "M4 12a8 8 0 0 1 13.5-5.8L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.5 5.8L4 15.5M4 20v-4.5h4.5",
  ],
  horloge: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z", "M12 7v5.5l3.5 2"],
  jauge: ["M4 17a8 8 0 1 1 16 0", "m12 17 4-6"],
  euro: ["M17 6.5a6 6 0 1 0 0 11M4 10h9M4 14h9"],
  recherche: ["M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z", "m16 16 4.5 4.5"],
  document: ["M6 3h8l4 4v14H6z", "M14 3v4h4M9 12h6M9 16h6"],
  calendrier: [
    "M6 5h12a2.5 2.5 0 0 1 2.5 2.5v10A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5v-10A2.5 2.5 0 0 1 6 5Z",
    "M3.5 10h17M8 3v4M16 3v4",
  ],
  equipe: [
    "M12.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z",
    "M2.5 20c.5-3.5 3-5.5 6.5-5.5s6 2 6.5 5.5",
    "M16 5a3.3 3.3 0 0 1 0 6.2M18 14.8c2 .6 3.2 2.3 3.5 5.2",
  ],
  courrier: [
    "M5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9A2.5 2.5 0 0 1 5.5 5Z",
    "m4 7 8 6 8-6",
  ],
  soleil: [
    "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
    "M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.2 5.2 7 7M17 17l1.8 1.8M5.2 18.8 7 17M17 7l1.8-1.8",
  ],
  courbe: ["M4 20V5M4 20h16", "M8 16v-4M12 16V8M16 16v-6"],
  prise: ["M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4"],
  cible: [
    "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z",
    "M13.2 12a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 0 1 2.4 0Z",
  ],
  boussole: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z", "m15.5 8.5-2 5-5 2 2-5z"],
  cadenas: [
    "M7.5 10.5h9A2.5 2.5 0 0 1 19 13v5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 18v-5a2.5 2.5 0 0 1 2.5-2.5Z",
    "M8 10.5V8a4 4 0 0 1 8 0v2.5",
  ],
} as const;

export type NomPicto = keyof typeof TRACES;

export function Picto({ nom }: { nom: NomPicto }) {
  return (
    <svg
      className="mt-pic"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {TRACES[nom].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** Pied de production de la page (maquette) : transparence sur l'usage de l'IA, sans rien promettre de plus. */
export function PiedProduction({ iso, lisible }: { iso: string; lisible: string }) {
  return (
    <section className="mt-prod" aria-label="Production de la page">
      <div className="p27-in">
        <p>
          Rédigé par l’équipe Axion-IA.com avec l’aide d’une IA, sous la responsabilité de Williams
          Jullin, fondateur. Mis à jour le <time dateTime={iso}>{lisible}</time>.{" "}
          <Link className="mt-lien" href="/fr/equipe/williams" prefetch={false}>
            Qui est derrière
          </Link>
        </p>
      </div>
    </section>
  );
}
