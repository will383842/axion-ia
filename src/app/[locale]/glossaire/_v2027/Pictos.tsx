import type { GlossaryCategory } from "@/content/glossary-extension";

/** Tracés (24 × 24) des pictogrammes de la maquette du glossaire ; aucun fichier d'image, aucun JavaScript. */
const TRACES = {
  abc: "M3 18 7.5 6 12 18M4.8 14h5.4M15 6v12M15 8.5h3a2 2 0 0 1 0 4h-3m3 0a2 2 0 0 1 0 4.5h-3",
  cog: "M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  recherche: "M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM20 20l-3.5-3.5",
  etincelle: "M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M6 18l3-3M15 9l3-3",
  dossier:
    "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 13.5l2 2 4-4",
  bouclier: "M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6zM9 12l2.2 2.2L15.5 10",
  balance: "M12 3v18M6 21h12M5 7h14M5 7l-3 7a3 3 0 0 0 6 0L5 7Zm14 0-3 7a3 3 0 0 0 6 0l-3-7Z",
  courbe: "M4 4v16h16M8 15l3.5-4.5 3 3L19 8",
  grille:
    "M4.5 3h4A1.5 1.5 0 0 1 10 4.5v4A1.5 1.5 0 0 1 8.5 10h-4A1.5 1.5 0 0 1 3 8.5v-4A1.5 1.5 0 0 1 4.5 3ZM15.5 3h4A1.5 1.5 0 0 1 21 4.5v4a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 14 8.5v-4A1.5 1.5 0 0 1 15.5 3ZM4.5 14h4A1.5 1.5 0 0 1 10 15.5v4A1.5 1.5 0 0 1 8.5 21h-4A1.5 1.5 0 0 1 3 19.5v-4A1.5 1.5 0 0 1 4.5 14ZM15.5 14h4a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5v-4a1.5 1.5 0 0 1 1.5-1.5Z",
  monde:
    "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18",
  fleche: "M5 12h14M13 6l6 6-6 6",
} as const;

export type NomPicto = keyof typeof TRACES;

/** Un pictogramme par famille de mots (maquette `maquette-glossaire.html`). */
export const PICTO_FAMILLE: Readonly<Record<GlossaryCategory, NomPicto>> = {
  foundational: "abc",
  models: "cog",
  rag: "recherche",
  agents: "etincelle",
  usages: "dossier",
  security: "bouclier",
  gouvernance: "balance",
  evaluation: "courbe",
  infra: "grille",
  visibilite: "monde",
};

export function Picto2027({ nom }: { nom: NomPicto }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={TRACES[nom]} />
    </svg>
  );
}

/** Pastille ronde du héros du hub : « A–Z en clair » (couleurs par classes, jetons de la charte). */
export function VisuelAZ() {
  return (
    <div className="gr-vis">
      <svg viewBox="0 0 400 400" role="presentation" aria-hidden="true" focusable="false">
        <circle className="gr-vis-fond" cx="200" cy="200" r="184" />
        <circle
          className="gr-vis-anneau"
          cx="200"
          cy="200"
          r="184"
          strokeWidth="5"
          strokeDasharray="2 16"
          strokeLinecap="round"
        />
        <text
          className="gr-vis-az"
          x="200"
          y="250"
          textAnchor="middle"
          fontWeight="800"
          fontSize="150"
          letterSpacing="-8"
        >
          A–Z
        </text>
        <text
          className="gr-vis-clair"
          x="200"
          y="312"
          textAnchor="middle"
          fontWeight="700"
          fontSize="30"
        >
          en clair
        </text>
      </svg>
    </div>
  );
}

/** Pastille ronde du héros de la fiche : pictogramme de la famille et nombre de mots de la famille (maquette 29). */
export function VisuelFamille({ nom, n }: { nom: NomPicto; n: number }) {
  return (
    <div className="gr-vis">
      <svg viewBox="0 0 400 400" role="presentation" aria-hidden="true" focusable="false">
        <circle className="gr-vis-fond" cx="200" cy="200" r="184" />
        <circle
          className="gr-vis-anneau"
          cx="200"
          cy="200"
          r="184"
          strokeWidth="5"
          strokeDasharray="2 16"
          strokeLinecap="round"
        />
        <g
          className="gr-vis-pic"
          transform="translate(138 52) scale(5.2)"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={TRACES[nom]} />
        </g>
        <text
          className="gr-vis-nb"
          x="200"
          y="296"
          textAnchor="middle"
          fontWeight="800"
          fontSize="92"
          letterSpacing="-4"
        >
          {n}
        </text>
        <text
          className="gr-vis-clair"
          x="200"
          y="338"
          textAnchor="middle"
          fontWeight="700"
          fontSize="26"
        >
          mots
        </text>
      </svg>
    </div>
  );
}
