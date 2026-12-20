import Link from "next/link";

/** Visuels décoratifs de la Charte éditoriale (SVG sur mesure, `aria-hidden`, couleurs = classes de la feuille, jamais de hex). */
export function Coche() {
  return (
    <svg
      className="cc-coche"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="cc-coche-fond" cx="12" cy="12" r="12" />
      <path className="cc-coche-trait" d="M7 12.5l3.2 3.2L17 8.8" />
    </svg>
  );
}

/** Feuille « Charte » : trois règles cochées et un sceau (décor ; le texte voisin dit la même chose). */
export function Sceau() {
  return (
    <svg
      className="cc-sceau"
      viewBox="0 0 320 220"
      width="320"
      height="220"
      aria-hidden="true"
      focusable="false"
    >
      <rect className="cc-sceau-feuille" x="40" y="14" width="190" height="192" rx="18" />
      <rect className="cc-sceau-titre" x="62" y="38" width="96" height="12" rx="6" />
      {[84, 124, 164].map((y) => (
        <g key={y}>
          <circle className="cc-sceau-pt" cx="74" cy={y} r="13" />
          <path className="cc-sceau-trait" d={`M67 ${y}l5 5 9-10`} />
          <rect className="cc-sceau-ligne" x="98" y={y - 5} width="102" height="10" rx="5" />
        </g>
      ))}
      <circle className="cc-sceau-rond" cx="244" cy="162" r="48" />
      <circle className="cc-sceau-rond-int" cx="244" cy="162" r="36" />
      <path className="cc-sceau-trait cc-sceau-trait--gros" d="M226 162l13 13 26-28" />
    </svg>
  );
}

/** Pied de production de la page (maquette) : transparence sur l'usage de l'IA, sans rien promettre de plus. */
export function PiedProduction({ iso, lisible }: { iso: string; lisible: string }) {
  return (
    <section className="mt-prod" aria-label="Production de la page">
      <div className="p27-in">
        <p>
          Rédigé par l’équipe Axion-IA.com avec l’aide d’une IA, sous la responsabilité de Williams
          Jullin, fondateur. Mis à jour le <time dateTime={iso}>{lisible}</time>.{" "}
          <Link className="mt-lien" href="/fr/equipe/williams" prefetch={false}>
            Qui est derrière
          </Link>
        </p>
      </div>
    </section>
  );
}
