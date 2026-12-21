/**
 * Pictogrammes des pages « L'IA pour <public> » : sprite de la maquette (35 symboles utilisés), rendu EN LIGNE par le
 * serveur, une seule fois par page. Les identifiants portent le préfixe `pq-` (aucune collision avec l'en-tête ni le pied).
 * Aucun JavaScript, aucun fichier à charger.
 */
import type { ReactElement } from "react";

export function SpritePour(): ReactElement {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
      <symbol id="pq-i-arrow" viewBox="0 0 24 24">
        <path
          d="M5 12h14M13 6l6 6-6 6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="pq-p-croissance" viewBox="0 0 24 24">
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 20h16M5 15l5-5 3.5 3.5L19 7.5M14.5 7H19.5v5" />
        </g>
        <circle className="ac" cx="10" cy="10" r="2" />
      </symbol>
      <symbol
        id="pq-p-factory"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 20V10l6 4v-4l6 4V5h3v15zM7 20v-3M12 20v-3" />
      </symbol>
      <symbol
        id="pq-p-mairie"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 9l9-5 9 5M5 9v9M9.5 9v9M14.5 9v9M19 9v9M3 20h18" />
      </symbol>
      <symbol id="pq-p-masse" viewBox="0 0 24 24">
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 4v16M7 20h10M5 7.5h14M5 7.5l-2.5 6a2.5 2.5 0 0 0 5 0zM19 7.5l-2.5 6a2.5 2.5 0 0 0 5 0z" />
        </g>
        <circle className="ac" cx="12" cy="4" r="2" />
      </symbol>
      <symbol
        id="pq-p-people"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M17 9a2.5 2.5 0 1 0 0-5M17.5 14a5 5 0 0 1 3.5 6" />
      </symbol>
      <symbol id="pq-p-pilotage" viewBox="0 0 24 24">
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3" y="4" width="18" height="13" rx="2" />
          <path d="M7.5 13.5v-2.5M11.5 13.5V8.5M15.5 13.5v-4M8 21h8M12 17v4" />
        </g>
        <circle className="ac" cx="17" cy="8" r="2" />
      </symbol>
      <symbol id="pq-p-productivite" viewBox="0 0 24 24">
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M7 3h10M7 21h10M8 3c0 5 4 6.5 4 9s-4 4-4 9M16 3c0 5-4 6.5-4 9s4 4 4 9" />
        </g>
        <circle className="ac" cx="12" cy="12" r="2" />
      </symbol>
      <symbol id="pq-p-reactivite" viewBox="0 0 24 24">
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3.5 6a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v5.5a2 2 0 0 1-2 2H9l-3 3v-3H5.5a2 2 0 0 1-2-2z" />
          <circle cx="17" cy="17" r="4" />
          <path d="M17 15.2V17l1.3 1" />
        </g>
        <circle className="ac" cx="9.5" cy="8.8" r="2" />
      </symbol>
      <symbol id="pq-p-rentabilite" viewBox="0 0 24 24">
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 17a8 8 0 0 1 16 0" />
          <path d="M12 17l3.5-4.5M6 17H4M20 17h-2M7 10.5l-1-1M17 10.5l1-1" />
        </g>
        <circle className="ac" cx="16" cy="12" r="2" />
      </symbol>
      <symbol
        id="pq-p-sun"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />
      </symbol>
      <symbol
        id="pq-p-talk"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 5h16v10H10l-4 4v-4H4z" />
      </symbol>
      <symbol
        id="pq-p-wrench"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M14.5 6.5a4 4 0 0 0 5 5l-9.5 9.5a2.1 2.1 0 0 1-3-3z" />
      </symbol>
      <symbol id="pq-t-bell" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="pq-t-bill" viewBox="0 0 24 24">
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
      <symbol id="pq-t-cal" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="pq-t-cam" viewBox="0 0 24 24">
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z" />
          <circle cx="12" cy="13.500" r="3.200" />
        </g>
        <circle className="ac" cx="17.5" cy="10.5" r="2" />
      </symbol>
      <symbol id="pq-t-cart" viewBox="0 0 24 24">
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
      <symbol id="pq-t-chart" viewBox="0 0 24 24">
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
      <symbol id="pq-t-chat" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="pq-t-contract" viewBox="0 0 24 24">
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
      <symbol id="pq-t-doc" viewBox="0 0 24 24">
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
      <symbol id="pq-t-euro" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="pq-t-flag" viewBox="0 0 24 24">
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
      <symbol id="pq-t-folder-check" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="pq-t-globe" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="pq-t-handshake" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="pq-t-headset" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="pq-t-mail" viewBox="0 0 24 24">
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
      <symbol id="pq-t-megaphone" viewBox="0 0 24 24">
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
      </symbol>
      <symbol id="pq-t-mic" viewBox="0 0 24 24">
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6" />
        </g>
        <circle className="ac" cx="12" cy="8.5" r="2" />
      </symbol>
      <symbol id="pq-t-pen" viewBox="0 0 24 24">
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
      <symbol id="pq-t-search" viewBox="0 0 24 24">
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
      <symbol id="pq-t-shield" viewBox="0 0 24 24">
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
      <symbol id="pq-t-star" viewBox="0 0 24 24">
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
      </symbol>
    </svg>
  );
}

/** Pictogramme du sprite (décoratif). */
export function Pic({ id, className }: { id: string; className?: string }): ReactElement {
  return (
    <svg className={className} aria-hidden="true" focusable="false">
      <use href={`#pq-${id}`} />
    </svg>
  );
}
