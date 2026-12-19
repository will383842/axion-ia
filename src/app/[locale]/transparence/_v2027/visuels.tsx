/** Petits visuels décoratifs de la Transparence IA (SVG sur mesure, `aria-hidden`, couleurs = feuille de la page). */
export function Coche() {
  return (
    <svg
      className="mt-coche"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="mt-coche-fond" cx="12" cy="12" r="12" />
      <path className="mt-coche-trait" d="M7 12.5l3.2 3.2L17 8.8" />
    </svg>
  );
}
