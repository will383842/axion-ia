import type { ContenuFamille } from "./contenu";

/** Pictogrammes de famille : SVG en ligne, décoratifs (`aria-hidden`), `currentColor`, aucun fichier ni script. */
export function Picto({ nom }: { nom: ContenuFamille["picto"] }) {
  const commun = {
    viewBox: "0 0 64 64",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 3,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    focusable: false,
  };
  switch (nom) {
    case "formation":
      return (
        <svg {...commun}>
          <circle cx="22" cy="22" r="7" />
          <circle cx="44" cy="24" r="6" />
          <path d="M9 50c1-9 6-14 13-14s12 5 13 14M36 38c2-1.5 4-2 6-2 6 0 10 4 11 12" />
        </svg>
      );
    case "audit":
      return (
        <svg {...commun}>
          <circle cx="28" cy="28" r="14" />
          <path d="M38 38l15 15M22 28l4 4 8-9" />
        </svg>
      );
    case "mise-en-place":
      return (
        <svg {...commun}>
          <circle cx="32" cy="32" r="8" />
          <path d="M32 8v8M32 48v8M8 32h8M48 32h8M15 15l6 6M43 43l6 6M49 15l-6 6M21 43l-6 6" />
        </svg>
      );
    case "coaching":
      return (
        <svg {...commun}>
          <path d="M8 14h28a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H22l-9 8v-8H8a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4z" />
          <path d="M44 26h12a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4h-3v8l-9-8H34" />
        </svg>
      );
    case "site":
      return (
        <svg {...commun}>
          <rect x="6" y="10" width="52" height="44" rx="5" />
          <path d="M6 22h52M14 16h.01M21 16h.01M16 32h20M16 40h12M42 34h8v10h-8z" />
        </svg>
      );
  }
}

/** Tracés des trois étapes de chaque famille (ceux de la maquette), dans l'ordre d'affichage. */
const TRACES_ETAPES: Readonly<Record<ContenuFamille["picto"], ReadonlyArray<string>>> = {
  formation: [
    "M4.5 10.5a6 6 0 1 0 12 0a6 6 0 1 0-12 0M15 15l5.5 5.5M8.5 10.5h4",
    "M6 8a3 3 0 1 0 6 0a3 3 0 1 0-6 0M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16.5 5.5a3 3 0 0 1 0 5.5M18 14.5c1.8.8 3 2.5 3 5.5",
    "M7 4h10a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 4V3h6v1M9 11l2 2 4-4M9 17h6",
  ],
  audit: [
    "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 13.5l2 2 4-4",
    "M4 4v16h16M8 15l3.5-4.5 3 3L19 8",
    "M5 21V4M5 4h12l-2 4 2 4H5",
  ],
  "mise-en-place": [
    "M7 4h10a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 4V3h6v1M9 11l2 2 4-4M9 17h6",
    "M13 3L5 14h6l-1 7 8-11h-6z",
    "M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6zM9 12l2.2 2.2L15.5 10",
  ],
  coaching: [
    "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4 4v-4H6a2 2 0 0 1-2-2zM8.5 9h7M8.5 12h4",
    "M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 10h16M8.5 3v4M15.5 3v4",
    "M5 21V4M5 4h12l-2 4 2 4H5",
  ],
  site: [
    "M4 20l1-4L16.5 4.5l3 3L8 19zM14 7l3 3",
    "M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 20h8M12 16v4",
    "M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18",
  ],
};

/** Pictogramme de l'étape `rang` (0, 1, 2) d'une famille. */
export function PictoEtape({ nom, rang }: { nom: ContenuFamille["picto"]; rang: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={TRACES_ETAPES[nom][rang]} />
    </svg>
  );
}

/** Cachet de la carte-visuel : deux cercles et une coche, décoratif (aucun texte). */
export function Cachet() {
  return (
    <svg
      className="pv-cachet"
      viewBox="0 0 120 120"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="60" cy="60" r="56" strokeWidth={3} />
      <circle cx="60" cy="60" r="47" strokeWidth={3} strokeDasharray="1 8" />
      <circle cx="60" cy="60" r="38" strokeWidth={1.5} />
      <path d="M44 62l11 11 21-24" strokeWidth={5} />
    </svg>
  );
}

/** Flèche de fin de carte (« Autres prestations »). */
export function Fleche() {
  return (
    <svg
      className="pv-fleche"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}
