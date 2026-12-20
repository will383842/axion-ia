/**
 * Pictogrammes de la fiche formation v2027 : SVG de la maquette, repris tels quels (jetons de couleur).
 */
export const SITUATIONS: ReadonlyArray<() => React.JSX.Element> = [
  () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
  () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
  () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
  () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
  () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
  () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
];
export const AVANT_APRES: ReadonlyArray<() => React.JSX.Element> = [
  () => (
    <svg className="av-ill" viewBox="0 0 220 150" aria-hidden="true">
      <g transform="rotate(-9 110 80)">
        <rect x="50" y="22" width="100" height="112" rx="10" fill="var(--color-border-on-mocha)" />
      </g>
      <g transform="rotate(6 110 80)">
        <rect x="60" y="14" width="100" height="112" rx="10" fill="var(--color-fg-muted)" />
      </g>
      <g transform="rotate(-3 110 80)">
        <rect x="55" y="10" width="100" height="112" rx="10" fill="var(--color-mocha-fg)" />
        <rect x="70" y="30" width="48" height="8" rx="4" fill="var(--color-mocha)" />
        <rect x="70" y="50" width="70" height="6" rx="3" fill="var(--color-mocha-fg-muted)" />
        <rect x="70" y="64" width="62" height="6" rx="3" fill="var(--color-mocha-fg-muted)" />
        <rect x="70" y="78" width="68" height="6" rx="3" fill="var(--color-mocha-fg-muted)" />
        <rect x="70" y="92" width="40" height="6" rx="3" fill="var(--color-mocha-fg-muted)" />
      </g>
    </svg>
  ),
  () => (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
      <path
        d="M5 12h14M13 6l6 6-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
  () => (
    <svg className="av-ill" viewBox="0 0 220 150" aria-hidden="true">
      <rect x="40" y="10" width="140" height="130" rx="14" fill="var(--color-paper)" />
      <rect x="58" y="30" width="70" height="10" rx="5" fill="var(--color-terracotta)" />
      <rect x="58" y="54" width="104" height="7" rx="3.5" fill="var(--color-mocha)" />
      <rect x="58" y="70" width="90" height="7" rx="3.5" fill="var(--color-mocha)" />
      <rect x="58" y="86" width="98" height="7" rx="3.5" fill="var(--color-mocha)" />
      <circle cx="160" cy="118" r="20" fill="var(--color-mocha)" />
      <path
        d="M150 118l7 7 13-15"
        fill="none"
        stroke="var(--color-pep-safran)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
];
export const VOISINES: ReadonlyArray<() => React.JSX.Element> = [
  () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
];
export const GO2: ReadonlyArray<() => React.JSX.Element> = [
  () => (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
      <path
        d="M5 12h14M13 6l6 6-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
];

/** Pictogramme d'un métier ou d'un secteur (clé `icone` du catalogue) : symbole `t-*` de la maquette. */
export const PICTOS: Readonly<Record<string, () => React.JSX.Element>> = {
  etincelle: () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
  crayon: () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
  equipe: () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
  eclair: () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
  megaphone: () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
  poignee: () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
  calcul: () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <path d="M8 7.5h8M8 12h2M12 12h2M16 12h0M8 16h2M12 16h2M16 16h0" />
      </g>
      <circle className="ac" cx="16" cy="16" r="2" />
    </svg>
  ),
  contrat: () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
  casque: () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
  panier: () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 4h3l2 11h10l2-8H7" />
        <circle cx="10" cy="19.500" r="1.200" />
        <circle cx="17" cy="19.500" r="1.200" />
      </g>
      <circle className="ac" cx="12" cy="9" r="2" />
    </svg>
  ),
  "casque-audio": () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
  ecran: () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="4" width="18" height="12" rx="2" />
        <path d="M8 20h8M12 16v4" />
      </g>
      <circle className="ac" cx="17" cy="8" r="2" />
    </svg>
  ),
  bouclier: () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
  batiment: () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
  cloche: () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
  camion: () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" />
        <circle cx="7" cy="17.500" r="1.800" />
        <circle cx="17" cy="17.500" r="1.800" />
      </g>
      <circle className="ac" cx="8" cy="11" r="2" />
    </svg>
  ),
  euro: () => (
    <svg className="" aria-hidden="true" focusable="false" viewBox="0 0 24 24">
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
    </svg>
  ),
};
