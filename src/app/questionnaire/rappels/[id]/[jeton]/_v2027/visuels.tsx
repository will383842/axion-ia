/**
 * Visuel de « Ne plus recevoir de rappel » v2027 : la cloche des rappels et son interrupteur. Avant le clic, elle
 * sonne devant les rappels reçus ; après, elle est coupée et l'interrupteur est à gauche. SVG en ligne, sans requête
 * réseau ni JavaScript. Aucune couleur écrite ici : classes `qr-s-*` de `public/refonte/pages/questionnaire-rappels.css`.
 * Décor : le titre de l'écran dit tout, le dessin est masqué aux lecteurs d'écran.
 */

/** Un rappel reçu : une enveloppe, penchée. */
function Rappel({ x, y, angle, eteint }: { x: number; y: number; angle: number; eteint: boolean }) {
  return (
    <g transform={`rotate(${angle} ${x + 70} ${y + 46})`} className={eteint ? "qr-s-eteint" : ""}>
      <rect x={x} y={y} width="140" height="92" rx="12" className="qr-s-blanc" />
      <path d={`M${x + 8} ${y + 10}l62 44 62-44`} className="qr-s-pli" />
      <circle cx={x + 118} cy={y + 70} r="9" className="qr-s-brique" />
    </g>
  );
}

export function ClocheVisuel({ fait }: { fait: boolean }) {
  return (
    <svg
      className="qr-ill"
      viewBox="0 0 480 400"
      width="480"
      height="400"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="480" height="400" className="qr-s-fond" />
      <path d="M0 0h480v92q-130 46-250 14T0 128z" className="qr-s-vague" />
      <Rappel x={30} y={132} angle={-13} eteint={fait} />
      <Rappel x={308} y={150} angle={11} eteint={fait} />

      {/* La cloche. */}
      <g transform={fait ? "translate(0 -22)" : "translate(0 -22) rotate(-9 240 120)"}>
        <rect x="228" y="92" width="24" height="26" rx="12" className="qr-s-mocha" />
        <path
          d="M170 262q0-26 14-44v-36a56 56 0 0 1 112 0v36q14 18 14 44z"
          className="qr-s-mocha"
        />
        <rect x="158" y="254" width="164" height="22" rx="11" className="qr-s-mocha" />
        <circle cx="240" cy="290" r="16" className={fait ? "qr-s-sable-fonce" : "qr-s-safran"} />
        <path d="M206 186q4-26 26-34" className="qr-s-reflet" />
      </g>
      {fait ? (
        <>
          <path d="M150 284L330 82" className="qr-s-barre-fond" />
          <path d="M150 284L330 82" className="qr-s-barre" />
        </>
      ) : (
        <g className="qr-s-onde">
          <path d="M150 112l-20-18" />
          <path d="M176 88l-10-24" />
          <path d="M318 96l18-20" />
          <path d="M344 126l24-10" />
        </g>
      )}

      {/* L'interrupteur : à droite tant que les rappels partent, à gauche une fois coupés. */}
      <g transform="rotate(-6 116 292)">
        <rect
          x="58"
          y="264"
          width="116"
          height="56"
          rx="28"
          className={fait ? "qr-s-rail-off" : "qr-s-rail-on"}
        />
        <circle cx={fait ? 86 : 146} cy="292" r="21" className="qr-s-blanc" />
      </g>
    </svg>
  );
}
