import Link from "next/link";

/** Visuels décoratifs des Corrections (SVG sur mesure, `aria-hidden`, couleurs = classes de la feuille, jamais de hex). */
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

/** Croix, pour « Autre demande » (décor). */
export function Croix() {
  return (
    <svg
      className="cc-coche"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="cc-croix-fond" cx="12" cy="12" r="12" />
      <path className="cc-coche-trait" d="M8 8l8 8M16 8l-8 8" />
    </svg>
  );
}

/** Enveloppe du modèle de message (décor). */
export function Enveloppe() {
  return (
    <svg
      className="cc-enveloppe"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      aria-hidden="true"
      focusable="false"
    >
      <rect className="cc-env-corps" x="2" y="5" width="20" height="14" rx="3" />
      <path className="cc-env-trait" d="M3 7l9 7 9-7" />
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
