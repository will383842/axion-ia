import Link from "next/link";

/** Visuels décoratifs de la Charte éditoriale (SVG sur mesure, `aria-hidden`, couleurs = classes de la feuille, jamais de hex). */
/**
 * Héros « Charte » (maquette) : feuille de trois règles cochées, stylo, panneau « euro » barré (aucun contenu sponsorisé),
 * sceau entouré d'une flèche (charte revérifiée). Décor : le texte voisin dit la même chose.
 */
export function Sceau() {
  return (
    <svg
      className="cc-sceau"
      viewBox="0 0 520 440"
      width="520"
      height="440"
      aria-hidden="true"
      focusable="false"
    >
      <rect className="cc-h-fond" x="2" y="2" width="516" height="436" rx="44" />
      <g transform="rotate(-3 230 220)">
        <rect className="cc-h-feuille" x="84" y="44" width="300" height="340" rx="20" />
        <path className="cc-h-ent" d="M84 114V64a20 20 0 0 1 20-20h260a20 20 0 0 1 20 20v50z" />
        <text className="cc-h-titre" x="234" y="96" textAnchor="middle">
          Charte
        </text>
        {[168, 236, 304].map((y, i) => (
          <g key={y}>
            <circle className="cc-h-rond" cx="128" cy={y} r="24" />
            <path className="cc-h-coche" d={`m117 ${y}l8 8 15-17`} />
            <path className="cc-h-ligne" d={`M170 ${y - 8}h${[150, 150, 110][i]}`} />
            <path className="cc-h-ligne" d={`M170 ${y + 16}h${[96, 70, 60][i]}`} />
          </g>
        ))}
      </g>
      <g transform="translate(404 118) rotate(38)">
        <path className="cc-h-stylo" d="M-16 -86h32l6 112-22 34-22-34z" />
        <path className="cc-h-trait" d="M-16 -50h32" />
        <path className="cc-h-trait" d="M0 60v-26" />
      </g>
      <g transform="translate(64 374)">
        <circle className="cc-h-euro" r="46" />
        <text className="cc-h-sym" y="17" textAnchor="middle">
          €
        </text>
        <path className="cc-h-barre" d="M-32 32L32 -32" />
      </g>
      <g transform="translate(402 336)">
        <circle className="cc-h-sceau" r="76" />
        <circle className="cc-h-pointille" r="60" />
        <path className="cc-h-ecu" d="M0 -38l30 13v24c0 20-13 34-30 40-17-6-30-20-30-40v-24z" />
        <path className="cc-h-coche cc-h-coche--gros" d="m-14 0 11 11 20-23" />
        <g className="cc-h-fleche">
          <path d="M-70 -50a90 90 0 0 1 128 -20" />
          <path d="m46 -86 16 14-20 8" />
        </g>
      </g>
      <circle className="cc-h-pt cc-h-pt--a" cx="454" cy="226" r="9" />
      <circle className="cc-h-pt cc-h-pt--b" cx="52" cy="62" r="9" />
      <circle className="cc-h-pt cc-h-pt--c" cx="470" cy="58" r="6" />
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
