/**
 * Visuels de la page de merci des apporteurs v2027 (« le billet de rendez-vous ») : confettis de réussite (charte
 * D9 : huit formes, immobiles si l'utilisateur coupe les animations) et pictogrammes. Décor, `aria-hidden`.
 */
const FORMES = ["rond", "carre", "triangle", "anneau", "trait", "rond", "carre", "anneau"] as const;

export function Confettis() {
  return (
    <span className="avm-confettis" aria-hidden="true">
      {FORMES.map((f, i) => (
        <i key={i} className={`avm-c avm-c--${f} avm-c--${i + 1}`} />
      ))}
    </span>
  );
}

const TRAIT = {
  fill: "none",
  strokeWidth: 3,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

export const COCHE = (
  <svg className="avm-picto" viewBox="0 0 48 48" aria-hidden="true" focusable="false" {...TRAIT}>
    <path d="M11 25l9 9 17-20" />
  </svg>
);

export const CALENDRIER = (
  <svg className="avm-picto" viewBox="0 0 48 48" aria-hidden="true" focusable="false" {...TRAIT}>
    <rect x="7" y="10" width="34" height="30" rx="6" />
    <path d="M7 19h34M16 6v8M32 6v8M17 30l5 5 9-10" />
  </svg>
);

export const COURRIER = (
  <svg className="avm-picto" viewBox="0 0 48 48" aria-hidden="true" focusable="false" {...TRAIT}>
    <rect x="6" y="11" width="36" height="26" rx="6" />
    <path d="M8 15l16 12 16-12" />
  </svg>
);

export const LIVRE = (
  <svg className="avm-picto" viewBox="0 0 48 48" aria-hidden="true" focusable="false" {...TRAIT}>
    <path d="M8 11h13a4 4 0 0 1 4 4v24a4 4 0 0 0-4-4H8zM40 11H27a4 4 0 0 0-4 4" />
    <path d="M25 39a4 4 0 0 1 4-4h11V11" />
  </svg>
);

export const BULLES = (
  <svg className="avm-picto" viewBox="0 0 48 48" aria-hidden="true" focusable="false" {...TRAIT}>
    <path d="M8 10h32v22H22l-9 8v-8H8z" />
    <path d="M16 19h16M16 25h9" />
  </svg>
);
