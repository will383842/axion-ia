/**
 * Pictogrammes en ligne de l'en-tête, du menu téléphone et du pied de page (copie des symboles des maquettes
 * validées du 09/12/2026). Deux sprites séparés, aux identifiants PRÉFIXÉS (`nv-i-*`, `pd-i-*`) : chacun se
 * suffit, aucun identifiant en double dans la page, et le pied se rend seul (tests, aperçus).
 * Composants serveur : aucun JavaScript côté navigateur.
 */
export type NomIcone =
  | "chev"
  | "arrow"
  | "search"
  | "menu"
  | "x"
  | "mail"
  | "audit"
  | "form"
  | "auto"
  | "cog"
  | "talk"
  | "web"
  | "book"
  | "calc"
  | "grid"
  | "help"
  | "scale"
  | "pen"
  | "abc"
  | "in"
  | "fb"
  | "up";

export function SpriteEntete() {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" className="nv-sprite">
      <symbol id="nv-chev" viewBox="0 0 24 24">
        <path
          d="m6 9 6 6 6-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="nv-arrow" viewBox="0 0 24 24">
        <path
          d="M5 12h14M13 6l6 6-6 6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="nv-search" viewBox="0 0 24 24">
        <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
        <path
          d="m20 20-3.5-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </symbol>
      <symbol id="nv-menu" viewBox="0 0 24 24">
        <path
          d="M4 7h16M4 12h16M4 17h16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </symbol>
      <symbol id="nv-x" viewBox="0 0 24 24">
        <path
          d="M6 6l12 12M18 6 6 18"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </symbol>
      <symbol id="nv-mail" viewBox="0 0 24 24">
        <rect
          x="3"
          y="5"
          width="18"
          height="14"
          rx="2"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path
          d="m3 7 9 6 9-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </symbol>
      <symbol id="nv-audit" viewBox="0 0 24 24">
        <path
          d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="12" cy="12" r="3.5" fill="none" stroke="currentColor" strokeWidth="2" />
      </symbol>
      <symbol id="nv-form" viewBox="0 0 24 24">
        <path
          d="M22 10 12 5 2 10l10 5 10-5Z M6 12v5c3 2 9 2 12 0v-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="nv-auto" viewBox="0 0 24 24">
        <path
          d="m17 2 4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="nv-cog" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="2" />
        <path
          d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </symbol>
      <symbol id="nv-talk" viewBox="0 0 24 24">
        <path
          d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="nv-web" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
        <path
          d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
      </symbol>
      <symbol id="nv-book" viewBox="0 0 24 24">
        <path
          d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z M4 19a2 2 0 0 1 2-2h13"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="nv-calc" viewBox="0 0 24 24">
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
      <symbol id="nv-grid" viewBox="0 0 24 24">
        <rect
          x="3"
          y="3"
          width="7"
          height="7"
          rx="1.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <rect
          x="14"
          y="3"
          width="7"
          height="7"
          rx="1.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <rect
          x="3"
          y="14"
          width="7"
          height="7"
          rx="1.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <rect
          x="14"
          y="14"
          width="7"
          height="7"
          rx="1.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
      </symbol>
      <symbol id="nv-help" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
        <path
          d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h0"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </symbol>
      <symbol id="nv-scale" viewBox="0 0 24 24">
        <path
          d="M12 3v18M6 21h12M5 7h14M5 7l-3 7a3 3 0 0 0 6 0L5 7Zm14 0-3 7a3 3 0 0 0 6 0l-3-7Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="nv-pen" viewBox="0 0 24 24">
        <path
          d="M4 20l1-4L16 5l3 3L8 19l-4 1ZM14 7l3 3"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="nv-abc" viewBox="0 0 24 24">
        <path
          d="M3 18 7.5 6 12 18M4.8 14h5.4M15 6v12M15 8.5h3a2 2 0 0 1 0 4h-3m3 0a2 2 0 0 1 0 4.5h-3"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
    </svg>
  );
}

export function SpritePied() {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" className="pd-sprite">
      <symbol id="pd-arrow" viewBox="0 0 24 24">
        <path
          d="M5 12h14M13 6l6 6-6 6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="pd-mail" viewBox="0 0 24 24">
        <rect
          x="3"
          y="5"
          width="18"
          height="14"
          rx="2"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path
          d="m3 7 9 6 9-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </symbol>
      <symbol id="pd-help" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
        <path
          d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h0"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </symbol>
      <symbol id="pd-in" viewBox="0 0 24 24">
        <path
          fill="currentColor"
          d="M4.5 9h3.2v10.5H4.5zM6.1 3.9a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8zM10 9h3v1.5c.5-.9 1.6-1.7 3.3-1.7 3.1 0 3.7 2 3.7 4.7v6H17v-5.3c0-1.3 0-2.9-1.8-2.9s-2 1.4-2 2.8v5.4H10z"
        />
      </symbol>
      <symbol id="pd-fb" viewBox="0 0 24 24">
        <path
          fill="currentColor"
          d="M13.5 21v-7.6H16l.5-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.5V4.4c-.3 0-1.2-.1-2.2-.1-2.3 0-3.8 1.400-3.8 3.900v2.200H7.9v3h2.700V21z"
        />
      </symbol>
      <symbol id="pd-up" viewBox="0 0 24 24">
        <path
          d="M12 19V5M6 11l6-6 6 6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
    </svg>
  );
}

/** Une icône du sprite de l'en-tête (`zone="nv"`) ou du pied (`zone="pd"`). */
export function Ico({
  n,
  zone,
  className,
}: {
  n: NomIcone;
  zone: "nv" | "pd";
  className?: string | undefined;
}) {
  return (
    <svg aria-hidden="true" focusable="false" className={className}>
      <use href={`#${zone}-${n}`} />
    </svg>
  );
}
