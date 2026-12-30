/**
 * Dessins du bandeau « Votre prochaine étape » (maquette `53-espace-client`). Décor seul, caché aux lecteurs
 * d'écran ; les couleurs viennent des classes `d-*` de la feuille (jetons de la charte).
 */
import type { ReactNode } from "react";

function Toile({ children }: { children: ReactNode }) {
  return (
    <svg
      className="dsn"
      viewBox="0 0 440 320"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="d-fond" cx="330" cy="180" r="190" />
      <circle className="d-safran" cx="390" cy="58" r="34" />
      {children}
    </svg>
  );
}

/** Une pièce à signer. */
export function DessinSignature() {
  return (
    <Toile>
      <g transform="rotate(-5 220 170)">
        <rect className="d-ivoire" x="112" y="44" width="200" height="262" rx="16" />
        <rect className="d-brique" x="138" y="74" width="92" height="16" rx="8" />
        <rect className="d-ligne" x="138" y="108" width="146" height="9" rx="4" />
        <rect className="d-ligne" x="138" y="128" width="146" height="9" rx="4" />
        <rect className="d-ligne" x="138" y="148" width="104" height="9" rx="4" />
        <rect className="d-or" x="138" y="184" width="148" height="78" rx="12" />
        <path className="d-trait" d="M152 236c14-34 26-34 24-8s16 14 24-4 14-8 12 6 18 6 30-6" />
      </g>
      <g transform="translate(262 214) rotate(-42)">
        <rect className="d-safran" y="-13" width="118" height="26" rx="8" />
        <path className="d-peche" d="M0-13-28 0 0 13Z" />
        <path className="d-encre" d="M-18-4.6-28 0l10 4.6Z" />
        <rect className="d-mocha" x="100" y="-13" width="22" height="26" rx="7" />
      </g>
    </Toile>
  );
}

/** Une date connue : un calendrier. */
export function DessinDate() {
  return (
    <Toile>
      <rect className="d-ivoire" x="120" y="74" width="208" height="196" rx="22" />
      <path className="d-brique" d="M120 96a22 22 0 0 1 22-22h164a22 22 0 0 1 22 22v30H120Z" />
      <rect className="d-mocha" x="158" y="58" width="16" height="36" rx="8" />
      <rect className="d-mocha" x="274" y="58" width="16" height="36" rx="8" />
      {[148, 196, 244].map((x) => (
        <rect key={x} className="d-ligne" x={x} y="152" width="34" height="34" rx="8" />
      ))}
      <rect className="d-ligne" x="148" y="208" width="34" height="34" rx="8" />
      <rect className="d-safran" x="196" y="208" width="34" height="34" rx="8" />
      <rect className="d-ligne" x="244" y="208" width="34" height="34" rx="8" />
    </Toile>
  );
}

/** Rien à signer : une pièce cochée. */
export function DessinAJour() {
  return (
    <Toile>
      <rect className="d-ivoire" x="132" y="52" width="188" height="232" rx="18" />
      <rect className="d-brique" x="158" y="84" width="86" height="15" rx="7" />
      <rect className="d-ligne" x="158" y="118" width="136" height="9" rx="4" />
      <rect className="d-ligne" x="158" y="140" width="112" height="9" rx="4" />
      <circle className="d-vert" cx="226" cy="214" r="44" />
      <path className="d-coche" d="m204 215 15 15 30-31" />
    </Toile>
  );
}
