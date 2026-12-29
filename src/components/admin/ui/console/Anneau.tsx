/** Part faite d'un total, en anneau ; le contenu au centre est décoratif, `dit` le dit en clair. */
const RAYON = 42;
const TOUR = 2 * Math.PI * RAYON;

export function Anneau({
  valeur,
  max,
  dit,
  taille = 132,
  couleur = "var(--cd-brique)",
  children,
}: {
  valeur: number;
  max: number;
  dit: string;
  taille?: number;
  couleur?: string;
  children?: React.ReactNode;
}): React.ReactElement {
  const part = max > 0 ? Math.min(1, Math.max(0, valeur / max)) : 0;
  return (
    <span
      role="img"
      aria-label={dit}
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: taille, height: taille }}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={RAYON} fill="none" stroke="var(--cd-sable)" strokeWidth="13" />
        {part > 0 ? (
          <circle
            cx="50"
            cy="50"
            r={RAYON}
            fill="none"
            stroke={couleur}
            strokeWidth="13"
            strokeDasharray={`${TOUR * part} ${TOUR}`}
          />
        ) : null}
      </svg>
      <span aria-hidden="true" className="relative text-center">
        {children}
      </span>
    </span>
  );
}
