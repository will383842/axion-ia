/**
 * Visuel du premier écran d'un communiqué v2027 : la feuille à en-tête et le porte-voix. SVG en ligne, décoratif,
 * dimensions fixées (CLS 0). Chaque forme prend un jeton par sa classe (`presse-communique.css`).
 */
export function VisuelCommunique() {
  return (
    <svg className="cm-svg" viewBox="0 0 500 360" width="500" height="360" focusable="false">
      <circle className="cm-f-safran" cx="404" cy="70" r="40" />
      {/* la feuille, penchée, et son double derrière */}
      <g transform="rotate(-6 210 190)">
        <rect className="cm-f-mocha" x="96" y="46" width="236" height="296" rx="18" />
        <rect className="cm-f-blanc" x="80" y="30" width="236" height="296" rx="18" />
        <path className="cm-f-brique" d="M80 48a18 18 0 0 1 18-18h200a18 18 0 0 1 18 18v32H80z" />
        <rect className="cm-f-blanc" x="100" y="46" width="70" height="18" rx="9" />
        <rect className="cm-f-encre" x="104" y="108" width="188" height="16" rx="8" />
        <rect className="cm-f-encre" x="104" y="134" width="132" height="16" rx="8" />
        <rect className="cm-f-trait" x="104" y="176" width="188" height="9" rx="4.5" />
        <rect className="cm-f-trait" x="104" y="196" width="188" height="9" rx="4.5" />
        <rect className="cm-f-trait" x="104" y="216" width="150" height="9" rx="4.5" />
        <rect className="cm-f-trait" x="104" y="252" width="188" height="9" rx="4.5" />
        <rect className="cm-f-trait" x="104" y="272" width="110" height="9" rx="4.5" />
      </g>
      {/* le porte-voix */}
      <g transform="rotate(-14 372 236)">
        <path className="cm-f-brique" d="M318 214l96-44v132l-96-44z" />
        <rect className="cm-f-mocha" x="294" y="210" width="32" height="52" rx="10" />
        <rect className="cm-f-mocha" x="410" y="158" width="18" height="156" rx="9" />
        <path className="cm-f-mocha" d="M312 262h26l10 44h-26z" />
      </g>
      <path className="cm-t-onde" d="M446 150c12 10 18 24 18 40M456 122c22 18 32 42 32 68" />
    </svg>
  );
}
