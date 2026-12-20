/**
 * Bloc COMMUN des pages provisoires : ce qu'Axion-IA.com apporte à une entreprise.
 *
 * Aucune donnée de la personne n'entre ici (le composant ne reçoit aucune propriété). Les textes et les adresses
 * viennent des sources du site (`PRESTATIONS_NAV`, `journee-ia-commun`) ; aucun prix, aucun témoignage, aucune image.
 * Composant serveur : zéro JavaScript client. Hauteurs fixes par le contenu seul (pas de média) : CLS = 0.
 */
import { Link } from "@/i18n/navigation";
import { PRESTATIONS_NAV } from "@/components/nav/prestations-nav";
import { CHEMIN_JOURNEE_IA, DELAI_RAPPORT_JOURS_OUVRES } from "@/content/journee-ia-commun";

const IDS_AFFICHES = ["audit", "formations", "implementation", "unAUn"] as const;

const ETAPES: ReadonlyArray<{ n: string; titre: string }> = [
  { n: "1", titre: "On repère vos tâches à alléger" },
  { n: "2", titre: "On forme vos équipes" },
  { n: "3", titre: "On met en place avec vous" },
];

export function BlocAxionProvisoire() {
  const prestations = IDS_AFFICHES.map((id) => PRESTATIONS_NAV.find((p) => p.id === id)).filter(
    (p): p is NonNullable<typeof p> => p !== undefined,
  );
  return (
    <section
      aria-labelledby="axion-provisoire-titre"
      data-bloc="axion-provisoire"
      className="bg-paper border-border mt-10 rounded-2xl border p-6 sm:p-8"
    >
      <h2
        id="axion-provisoire-titre"
        className="text-fg text-2xl leading-tight font-medium tracking-tight sm:text-3xl"
        style={{ fontFamily: "var(--font-serif)" }}
      >
        Ce qu&apos;Axion-IA.com fait pour les entreprises
      </h2>
      <ol className="mt-6 grid gap-3 sm:grid-cols-3" aria-label="Le chemin">
        {ETAPES.map((e) => (
          <li
            key={e.n}
            className="bg-terracotta-soft text-fg flex items-center gap-3 rounded-xl p-4 text-base"
          >
            <span
              aria-hidden="true"
              className="bg-terracotta flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-semibold text-white"
            >
              {e.n}
            </span>
            {e.titre}
          </li>
        ))}
      </ol>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {prestations.map((p) => (
          <li key={p.id}>
            <Link
              href={p.href as never}
              className="border-border text-fg hover:border-border-strong flex h-full min-h-11 flex-col justify-center gap-1 rounded-xl border p-4"
            >
              <span className="text-lg font-medium">{p.labelFr}</span>
              <span className="text-fg-soft text-base leading-snug">{p.descriptionFr}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-fg-soft mt-6 text-base leading-relaxed">
        Tout commence par la Journée IA : une journée dans votre entreprise, un rapport chiffré sous{" "}
        {DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés.{" "}
        <Link
          href={CHEMIN_JOURNEE_IA as never}
          className="text-terracotta-deep inline-flex min-h-11 items-center underline underline-offset-2"
        >
          Découvrir la Journée IA
        </Link>
      </p>
    </section>
  );
}
