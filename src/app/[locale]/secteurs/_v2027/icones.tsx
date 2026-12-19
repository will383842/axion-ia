/**
 * Pictogrammes des pages Secteurs v2027 : tracés des maquettes (sprite 24 × 24, trait `currentColor`), rendus EN LIGNE
 * par le serveur (aucun sprite à charger, aucun JavaScript). Décoratifs : `aria-hidden`.
 */
import type { ReactNode } from "react";

const TRACES: Readonly<Record<string, ReactNode>> = {
  "p-chart": <path d="M4 20V11M10 20V4M16 20v-7M22 20H2" />,
  "p-hat": <path d="M3 19h18M5 19a7 7 0 0 1 14 0M12 7v5M8 9v3M16 9v3" />,
  "p-fork": <path d="M7 3v8a2 2 0 0 0 2 2v8M4.5 3v5.5M9.5 3v5.5M17 3c-2.5 2-2.5 7 0 9v9" />,
  "p-cross": <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" />,
  "p-scale": (
    <path d="M12 4v16M7 20h10M5 7h14M5 7l-3 7a3.5 3.5 0 0 0 6 0zM19 7l-3 7a3.5 3.5 0 0 0 6 0z" />
  ),
  "p-bag": <path d="M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0" />,
  "p-factory": <path d="M3 20V10l6 4v-4l6 4V5h3v15zM7 20v-3M12 20v-3" />,
  "p-wrench": <path d="M14.5 6.5a4 4 0 0 0 5 5l-9.5 9.5a2.1 2.1 0 0 1-3-3z" />,
  "p-people": (
    <path d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M17 9a2.5 2.5 0 1 0 0-5M17.5 14a5 5 0 0 1 3.5 6" />
  ),
  "p-mairie": <path d="M3 9l9-5 9 5M5 9v9M9.5 9v9M14.5 9v9M19 9v9M3 20h18" />,
  "p-loupe": <path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5" />,
  "p-doc": <path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6" />,
  "p-box": <path d="M3 8l9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9" />,
  "p-cal": <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />,
  "p-bell": <path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4" />,
  "p-photo": <path d="M3 7h4l2-3h6l2 3h4v13H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" />,
  "p-mail": <path d="M3 6h18v12H3zM3 7l9 7 9-7" />,
  "p-sun": (
    <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />
  ),
  "p-school": <path d="M2 9l10-5 10 5-10 5zM6 11.5V16c3 3 9 3 12 0v-4.5" />,
  "p-flag": <path d="M5 21V4M5 5h13l-3 4 3 4H5" />,
  "p-book": <path d="M4 5a2 2 0 0 1 2-1h13v15H6a2 2 0 0 0-2 2zM4 19V5M8 8h7" />,
  "p-talk": <path d="M4 5h16v10H10l-4 4v-4H4z" />,
  "p-cog": (
    <path d="M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />
  ),
  "p-web": <path d="M3 5h18v14H3zM3 9h18M7 7h.01M10 7h.01" />,
};

export function Icone({ id }: { id: string }) {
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
      {TRACES[id] ?? null}
    </svg>
  );
}

/** Flèche des liens et des boutons. */
export function Fleche() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M5 12h14M13 6l6 6-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
