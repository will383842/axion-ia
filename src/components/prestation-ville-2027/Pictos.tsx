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

export function Coche() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
