import { Link } from "@/i18n/navigation";
import { Container } from "@/components/layout/Container";
import { PRESTATIONS_NAV } from "@/components/nav/prestations-nav";
import {
  CHEMIN_JOURNEE_IA,
  CONDITION_GARANTIE,
  EN_BREF_JOURNEE_IA_PARAGRAPHES,
  GARANTIE_PHRASE,
} from "@/content/journee-ia-commun";
import { aVille, enRegion } from "@/content/villes/journee-ia-locale";
import type { ContenuV2 } from "@/lib/equipe/contenu";
import { BlocQuiDirige } from "./BlocQuiDirige";

const IDS_SERVICES = ["formations", "implementation", "unAUn"] as const;

const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-11 items-center font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2";

/**
 * Bas de fiche v2 : la Journée IA, trois services, puis la carte « Qui dirige Axion-IA.com ».
 * Composant serveur. Tous les textes sont importés des sources du site (aucun prix, aucun montant).
 * Le seul paragraphe repris de « En bref » est le déroulé (`[1]`) : `[0]` nomme une taille
 * d'entreprise et `[2]` porte le prix.
 */
export function ServicesEtDirection({
  v2,
  ville,
  surPageFondateur = false,
}: {
  v2?: Pick<ContenuV2, "regionNom" | "regionSlug" | "villeIndexee"> | undefined;
  /** Nom de la ville, seulement si la personne a choisi de l'afficher. */
  ville?: string | undefined;
  /** Page du fondateur : la carte « Qui dirige » n'y renvoie pas à la page où elle se trouve. */
  surPageFondateur?: boolean;
}) {
  const services = IDS_SERVICES.map((id) => PRESTATIONS_NAV.find((p) => p.id === id)).filter(
    (p): p is NonNullable<typeof p> => p !== undefined,
  );
  const indexee = v2?.villeIndexee ?? null;
  const region =
    v2?.regionSlug && v2.regionNom ? { slug: v2.regionSlug, nameFr: v2.regionNom } : null;

  return (
    <section
      id="services"
      aria-labelledby="services-titre"
      data-fond="clair"
      className="bg-bg text-fg py-16 sm:py-20 lg:py-24"
    >
      <Container>
        <h2
          id="services-titre"
          className="max-w-3xl font-serif text-[clamp(1.75rem,3.2vw,2.5rem)] leading-tight tracking-tight"
        >
          Ce qu&apos;Axion-IA.com réalise pour les entreprises
        </h2>

        <div className="mt-8 max-w-3xl">
          <h3 className="text-xl font-semibold">La Journée IA</h3>
          <p className="text-fg-soft mt-3 leading-relaxed">{EN_BREF_JOURNEE_IA_PARAGRAPHES[1]}</p>
          <p className="text-fg mt-3 leading-relaxed">
            {GARANTIE_PHRASE} {CONDITION_GARANTIE}
          </p>
          <p className="mt-3 flex flex-wrap gap-x-6">
            <Link href={CHEMIN_JOURNEE_IA as never} className={LIEN}>
              Découvrir la Journée IA
            </Link>
            {indexee && ville ? (
              <Link
                href={{
                  pathname: "/implantations/[region]/[ville]",
                  params: { region: indexee.regionSlug, ville: indexee.slug },
                }}
                className={LIEN}
              >
                {`La Journée IA ${aVille(ville)}`}
              </Link>
            ) : region ? (
              <Link
                href={{ pathname: "/implantations/[region]", params: { region: region.slug } }}
                className={LIEN}
              >
                {`La Journée IA ${enRegion(region)}`}
              </Link>
            ) : null}
          </p>
        </div>

        <ul role="list" className="mt-10 grid gap-4 md:grid-cols-3">
          {services.map((s) => (
            <li key={s.id} className="bg-paper border-border rounded-2xl border p-6">
              <h3 className="text-lg font-semibold">
                <Link
                  href={s.href as never}
                  className="hover:text-terracotta-deep focus-visible:outline-terracotta underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  {s.labelFr}
                </Link>
              </h3>
              <p className="text-fg-soft mt-2 leading-relaxed">{s.descriptionFr}</p>
            </li>
          ))}
        </ul>

        <h2 className="mt-16 max-w-3xl font-serif text-[clamp(1.75rem,3.2vw,2.5rem)] leading-tight tracking-tight">
          Qui dirige Axion-IA.com
        </h2>
        <div className="mt-8">
          <BlocQuiDirige surPageFondateur={surPageFondateur} />
        </div>
      </Container>
    </section>
  );
}
