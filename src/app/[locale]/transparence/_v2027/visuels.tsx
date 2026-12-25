import Link from "next/link";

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
