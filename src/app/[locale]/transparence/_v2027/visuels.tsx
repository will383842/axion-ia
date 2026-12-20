import Link from "next/link";

/**
 * Pictogrammes de la Transparence IA : ceux de la maquette (trait 1,75, 24 px), posés en SVG inline : seul le pictogramme
 * utilisé est émis (pas de sprite recopié dans la page). Décoratifs : `aria-hidden`.
 */
const TRAITS = {
  pen: ["m4 20 1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z", "m14 7 3 3"],
  ia: [
    "M12 3l1.8 4.7L18.5 9.5 13.8 11.3 12 16l-1.8-4.7L5.5 9.5l4.7-1.8z",
    "M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z",
  ],
  eye: ["M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"],
  check: ["m5 12.5 4.5 4.5L19 7.5"],
  shield: ["M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6z", "m9 12 2.2 2.2L15.5 10"],
  flag: ["M5 21V4M5 4h11l-2 4 2 4H5"],
  chart: ["M4 20V5M4 20h16", "M8 16v-4M12 16V8M16 16v-6"],
  users: [
    "M2.5 20c.5-3.5 3-5.5 6.5-5.5s6 2 6.5 5.5",
    "M16 5a3.3 3.3 0 0 1 0 6.2M18 14.8c2 .6 3.2 2.3 3.5 5.2",
  ],
} as const;

export type NomIcone = keyof typeof TRAITS;

export function Icone({ nom, classe }: { nom: NomIcone; classe?: string }) {
  return (
    <svg className={classe} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {TRAITS[nom].map((d) => (
          <path key={d} d={d} />
        ))}
        {nom === "eye" ? <circle cx="12" cy="12" r="3" /> : null}
        {nom === "users" ? <circle cx="9" cy="8" r="3.5" /> : null}
      </g>
    </svg>
  );
}

/** Flèche du bouton plein (maquette : `#i-arrow`). */
export function Fleche() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M5 12h14M13 6l6 6-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Pied de production de la page (maquette) : transparence sur l'usage de l'IA, sans rien promettre de plus. */
export function PiedProduction({ iso, lisible }: { iso: string; lisible: string }) {
  return (
    <section className="band pg-prod" aria-label="Production de la page">
      <div className="in">
        <p>
          Rédigé par l’équipe Axion-IA.com avec l’aide d’une IA, sous la responsabilité de Williams
          Jullin, fondateur. Mis à jour le <time dateTime={iso}>{lisible}</time>.{" "}
          <Link href="/fr/equipe/williams" prefetch={false}>
            Qui est derrière
          </Link>
        </p>
      </div>
    </section>
  );
}
