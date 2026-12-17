import type { ReactNode } from "react";

/**
 * Pictogrammes de la famille « Mise en place de l'IA » : tracés repris des maquettes (`22-mise-en-place`), dessinés
 * en ligne (aucune feuille de symboles à charger, aucun JavaScript). Couleur = `currentColor` ; le point d'accent
 * (`.ac`) prend `var(--ac)`, posée par la feuille de page.
 */
const TRACES: Record<string, ReactNode> = {
  "i-arrow": (
    <>
      <path
        d="M5 12h14M13 6l6 6-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  "t-bill": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />
      </g>
      <circle className="ac" cx="15" cy="16" r="2" />
    </>
  ),
  "t-bolt": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M13 3L5 14h6l-1 7 8-11h-6z" />
      </g>
      <circle className="ac" cx="17" cy="6" r="2" />
    </>
  ),
  "t-box": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3.5 8L12 4l8.5 4v8.5L12 20.5 3.5 16.5zM3.5 8L12 12l8.5-4M12 12v8.5" />
      </g>
      <circle className="ac" cx="16" cy="6.5" r="2" />
    </>
  ),
  "t-chart": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 4v16h16M8 15l3.5-4.5 3 3L19 8" />
      </g>
      <circle className="ac" cx="19" cy="8" r="2" />
    </>
  ),
  "t-chat": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4 4v-4H6a2 2 0 0 1-2-2z" />
        <path d="M8.5 9h7M8.5 12h4" />
      </g>
      <circle className="ac" cx="17" cy="12" r="2" />
    </>
  ),
  "t-doc": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 15.5h6M9 19h3" />
      </g>
      <circle className="ac" cx="16" cy="5" r="2" />
    </>
  ),
  "t-flag": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 21V4M5 4h12l-2 4 2 4H5" />
      </g>
      <circle className="ac" cx="17" cy="4" r="2" />
    </>
  ),
  "t-folder-check": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <path d="M9 13.5l2 2 4-4" />
      </g>
      <circle className="ac" cx="18" cy="7" r="2" />
    </>
  ),
  "t-handshake": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 12l5-4 4 1.5L16 8l5 4M8 8l-5 4 5 5M16 8l5 4-5 5M10 17l2 2 2-2" />
      </g>
      <circle className="ac" cx="12" cy="12" r="2" />
    </>
  ),
  "t-headset": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 13v-1a7 7 0 0 1 14 0v1M5 13h2v4H5zM17 13h2v4h-2zM17 17c0 2-2 3-5 3" />
      </g>
      <circle className="ac" cx="12" cy="5.5" r="2" />
    </>
  ),
  "t-helmet": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 16a8 8 0 0 1 16 0M2.5 16h19M12 8V12M9 8.8 12 7.5l3 1.3" />
      </g>
      <circle className="ac" cx="12" cy="5.5" r="2" />
    </>
  ),
  "t-mail": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3.5 7l8.5 6 8.5-6" />
      </g>
      <circle className="ac" cx="18.5" cy="17" r="2" />
    </>
  ),
  "t-megaphone": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 10v4h3l8 4V6L7 10zM18.5 9a4 4 0 0 1 0 6" />
      </g>
      <circle className="ac" cx="18.5" cy="12" r="2" />
    </>
  ),
  "t-pen": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 20l1-4L16.5 4.5l3 3L8 19zM14 7l3 3" />
      </g>
      <circle className="ac" cx="6" cy="18" r="2" />
    </>
  ),
  "t-people": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="9" cy="8" r="3" />
        <path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6" />
        <path d="M16.5 5.5a3 3 0 0 1 0 5.5M18 14.5c1.8.8 3 2.5 3 5.5" />
      </g>
      <circle className="ac" cx="9" cy="8" r="2" />
    </>
  ),
  "t-shield": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6z" />
        <path d="M9 12l2.2 2.2L15.5 10" />
      </g>
      <circle className="ac" cx="12" cy="3" r="2" />
    </>
  ),
  "t-spark": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M6 18l3-3M15 9l3-3" />
      </g>
      <circle className="ac" cx="12" cy="12" r="2" />
    </>
  ),
  "t-star": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.5 7.1 18.2l.9-5.5-4-3.9 5.5-.8z" />
      </g>
      <circle className="ac" cx="12" cy="12" r="2" />
    </>
  ),
  "t-bell": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5a2 2 0 0 0 4 0" />
      </g>
      <circle className="ac" cx="17" cy="6" r="2" />
    </>
  ),
  "t-search": (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="10.500" cy="10.500" r="6" />
        <path d="M15 15l5.5 5.5M8.5 10.5h4" />
      </g>
      <circle className="ac" cx="10.5" cy="10.5" r="2" />
    </>
  ),
};

export function Picto({ nom }: { nom: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {TRACES[nom] ?? null}
    </svg>
  );
}
