/**
 * Visuel de tête de la Méthodologie : une route à quatre étapes (SVG sur mesure, décoratif, couleurs = classes de la
 * feuille de la page, jamais de hex). `aria-hidden` : le texte voisin dit la même chose.
 */
export function RouteMethode() {
  return (
    <svg
      className="mt-route"
      viewBox="0 0 320 200"
      width="320"
      height="200"
      aria-hidden="true"
      focusable="false"
    >
      <path className="mt-route-voie" d="M30 160 C 90 160, 90 60, 140 60 S 220 140, 290 40" />
      <circle className="mt-route-pt" cx="30" cy="160" r="14" />
      <circle className="mt-route-pt" cx="140" cy="60" r="14" />
      <circle className="mt-route-pt" cx="215" cy="118" r="14" />
      <circle className="mt-route-pt mt-route-fin" cx="290" cy="40" r="18" />
      <text className="mt-route-n" x="30" y="166" textAnchor="middle">
        1
      </text>
      <text className="mt-route-n" x="140" y="66" textAnchor="middle">
        2
      </text>
      <text className="mt-route-n" x="215" y="124" textAnchor="middle">
        3
      </text>
      <text className="mt-route-n mt-route-n-fin" x="290" y="46" textAnchor="middle">
        4
      </text>
    </svg>
  );
}
