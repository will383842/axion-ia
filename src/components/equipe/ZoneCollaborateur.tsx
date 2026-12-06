import { Link } from "@/i18n/navigation";
import { Container } from "@/components/layout/Container";
import { aVille, enRegion } from "@/content/villes/journee-ia-locale";
import type { ContenuV2 } from "@/lib/equipe/contenu";
import { localiserDansDepartement } from "@/lib/equipe/departements";
import { titreDeSection } from "@/lib/equipe/sections-page";
import type { Accord } from "@/lib/equipe/types";

const LIEN =
  "text-terracotta-deep font-semibold underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2";

/**
 * « Où {Prénom} intervient habituellement » : ancrage local et maillage interne.
 * Composant serveur. Toujours rendu (les liens servent même sans réponse). Un lien de ville
 * n'existe que si la ville est indexée ET choisie par la personne (`v2.villeIndexee`) ; sans
 * choix de ville, aucun nom de ville n'apparaît.
 */
export function ZoneCollaborateur({
  prenom,
  accord,
  ville,
  departement,
  v2,
}: {
  prenom: string;
  accord: Accord;
  /** Ville choisie par la personne ; absente sinon. */
  ville?: string | undefined;
  departement?: string | undefined;
  v2: ContenuV2;
}) {
  const titre = titreDeSection("zone", prenom, accord);
  const villeChoisie = ville && ville.trim() !== "" ? ville.trim() : null;
  const endroit = villeChoisie
    ? aVille(villeChoisie)
    : (localiserDansDepartement(departement) ?? null);
  const phrase = endroit
    ? `${prenom} intervient ${endroit} et partout en France avec Axion-IA.com.`
    : `${prenom} intervient partout en France avec Axion-IA.com.`;
  const lienVille = villeChoisie && v2.villeIndexee ? v2.villeIndexee : null;
  const lienRegion =
    v2.regionSlug && v2.regionNom ? { slug: v2.regionSlug, nom: v2.regionNom } : null;
  return (
    <section
      id="zone"
      aria-labelledby="zone-titre"
      data-fond="clair"
      className="bg-bg text-fg py-16 sm:py-20 lg:py-24"
    >
      <Container>
        <h2
          id="zone-titre"
          className="max-w-3xl font-serif text-[clamp(1.75rem,3.2vw,2.5rem)] leading-tight tracking-tight"
        >
          {titre}
        </h2>
        <div className="mt-8 max-w-3xl space-y-4 text-lg leading-relaxed lg:mt-10">
          {v2.zone ? <p data-origine="personne">{v2.zone}</p> : <p>{phrase}</p>}
          <ul className="flex flex-wrap gap-x-6 gap-y-3">
            {lienVille && villeChoisie ? (
              <li>
                <Link
                  href={{
                    pathname: "/implantations/[region]/[ville]",
                    params: { region: lienVille.regionSlug, ville: lienVille.slug },
                  }}
                  className={LIEN}
                >
                  Axion-IA.com {aVille(villeChoisie)}
                </Link>
              </li>
            ) : null}
            {lienRegion ? (
              <li>
                <Link
                  href={{
                    pathname: "/implantations/[region]",
                    params: { region: lienRegion.slug },
                  }}
                  className={LIEN}
                >
                  Axion-IA.com {enRegion({ slug: lienRegion.slug, nameFr: lienRegion.nom })}
                </Link>
              </li>
            ) : null}
            <li>
              <Link href="/equipe" className={LIEN}>
                Les collaborateurs d&apos;Axion-IA.com
              </Link>
            </li>
          </ul>
        </div>
      </Container>
    </section>
  );
}
