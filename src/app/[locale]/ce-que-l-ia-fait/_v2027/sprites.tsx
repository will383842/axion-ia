/**
 * Pictogrammes de la page d'ensemble : sprite SVG de la maquette (`44-cas-usage`), repris tel quel, rendu en tête de page et référencé par
 * `<use href="#…">`. Composant serveur, sans JavaScript. Couleurs : `currentColor`.
 */
const STYLE = { position: "absolute", width: 0, height: 0 } as const;

export function SpriteHub() {
  return (
    <svg aria-hidden="true" focusable="false" width="0" height="0" style={STYLE}>
      <symbol id="i-arrow" viewBox="0 0 24 24">
        <path
          d="M5 12h14M13 6l6 6-6 6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="i-book" viewBox="0 0 24 24">
        <path
          d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z M4 19a2 2 0 0 1 2-2h13"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="i-calc" viewBox="0 0 24 24">
        <rect
          x="5"
          y="3"
          width="14"
          height="18"
          rx="2"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path
          d="M8 7h8M8 12h2M12 12h2M16 12h0M8 16h2M12 16h2M16 16h0"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </symbol>
      <symbol id="t-bill" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="t-bolt" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="t-calc" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="t-cart" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="t-chart" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="t-clip" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="t-contract" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="t-doc" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="t-flag" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="t-helmet" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="t-mail" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="t-pen" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="t-search" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="t-shield" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="t-truck" viewBox="0 0 24 24">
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
      </symbol>
    </svg>
  );
}
