import type { ReactNode } from "react";

/**
 * Pictogrammes de la famille « Nous écrire, confirmation, recherche » : SVG en ligne, `currentColor`, décoratifs
 * (`aria-hidden`). Composant serveur, aucun JavaScript. Le sens est toujours porté par le texte voisin.
 */
const TRACES = {
  stylo: <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 013 3L8 19l-4 1zM14 7l3 3" />,
  personnes: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6" />
      <path d="M16 5.5a3 3 0 010 5.8M18 14.3c1.8.7 3 2.4 3 4.7" />
    </>
  ),
  courrier: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M4 7.5l8 6 8-6" />
    </>
  ),
  calendrier: (
    <>
      <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  loupe: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L21 21" />
    </>
  ),
  fleche: <path d="M5 12h14M13 6l6 6-6 6" />,
  coche: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  etincelle: <path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />,
  livre: <path d="M5 4h10a3 3 0 013 3v13H8a3 3 0 01-3-3V4zM5 17a3 3 0 013-3h10" />,
  aide: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.6 2.6 0 115 .9c0 1.7-2.5 2-2.5 3.6M12 17.2h.01" />
    </>
  ),
  euro: <path d="M17.5 7.5a6 6 0 100 9M4 10.5h9M4 13.5h9" />,
  engrenage: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
    </>
  ),
  audit: (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M9 12h7M9 16h5" />
    </>
  ),
  grille: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </>
  ),
  drapeau: <path d="M6 21V4M6 5h11l-2 4 2 4H6" />,
  abc: (
    <path d="M4 18l3.5-10L11 18M5.4 14h4.2M14 8v10M14 8h3a2.5 2.5 0 010 5h-3M14 13h3.4a2.5 2.5 0 010 5H14" />
  ),
  bouclier: <path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z" />,
  discussion: <path d="M4 5h16v11H9l-5 4z" />,
} satisfies Record<string, ReactNode>;

export type NomIcone = keyof typeof TRACES;

export function Icone({ nom, className }: { nom: NomIcone; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {TRACES[nom]}
    </svg>
  );
}

/** Pastille ronde d'icône (décorative). */
export function Pastille({ nom }: { nom: NomIcone }) {
  return (
    <span className="cr-pic">
      <Icone nom={nom} />
    </span>
  );
}
