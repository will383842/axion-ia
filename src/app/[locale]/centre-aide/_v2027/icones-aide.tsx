/**
 * Pictogrammes du centre d'aide v2027 (symboles de la maquette 38-legal-aide, tracés à l'identique) : composants SERVEUR.
 * Décoratifs (`aria-hidden`) ; le point d'accent est teinté par la variable `--ac`.
 */
import type { ReactNode } from "react";

const TRACES: Record<string, ReactNode> = {
  bill: (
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
  bolt: (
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
  box: (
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
  cal: (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="4" y="5" width="16" height="15" rx="2" />
        <path d="M4 10h16M8.5 3v4M15.5 3v4" />
      </g>
      <circle className="ac" cx="15" cy="15" r="2" />
    </>
  ),
  chart: (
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
  chat: (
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
  clip: (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="5" y="4" width="14" height="17" rx="2" />
        <path d="M9 4V3h6v1M9 11l2 2 4-4M9 17h6" />
      </g>
      <circle className="ac" cx="15" cy="17" r="2" />
    </>
  ),
  contract: (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 15h4" />
        <circle cx="16" cy="17.500" r="1.800" />
      </g>
      <circle className="ac" cx="16" cy="17.5" r="2" />
    </>
  ),
  euro: (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M15.5 8.5a4.5 4.5 0 1 0 0 7M7.5 11h6M7.5 13.5h6" />
      </g>
      <circle className="ac" cx="17" cy="7" r="2" />
    </>
  ),
  flag: (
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
  "folder-check": (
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
  globe: (
    <>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
      </g>
      <circle className="ac" cx="17" cy="7" r="2" />
    </>
  ),
  handshake: (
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
  headset: (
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
  pen: (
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
  people: (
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
  search: (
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
  shield: (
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
};

/** Loupe simple (symbole `i-search` de la maquette), pour le champ de recherche. */
const LOUPE = (
  <>
    <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
    <path
      d="m20 20-3.5-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </>
);

export function PicAide({
  nom,
  taille = 24,
  className,
}: {
  nom: string;
  taille?: number;
  className?: string;
}) {
  return (
    <svg
      className={className}
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      {nom === "loupe" ? LOUPE : (TRACES[nom] ?? TRACES.chat)}
    </svg>
  );
}

export function FlecheAide({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="24"
      height="24"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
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
