// Bloc d'avis clients d'une page (lot L3). Composant SERVEUR, 0 octet de JS client.
//
// - 3 avis au plus, du plus récent au plus ancien (aucun tri sur la note, rien « en avant ») ;
// - n'apparaît que si la portée compte au moins 3 avis publiés (sinon rien du tout) ;
// - chaque carte : étoiles, prénom et initiale, prestation, date de l'expérience, date de
//   publication, badge « Expérience vérifiée », réponse d'Axion-IA ;
// - AUCUNE note moyenne (étoiles par carte seulement) et AUCUN JSON-LD ;
// - pied : lien « Comment nous contrôlons les avis » et lien vers la facette si elle existe.
// Structure : un `h2` puis une liste (lecteurs d'écran).

import { Section } from "@/components/layout/Section";
import { Link } from "@/i18n/navigation";
import { ReviewCard } from "./ReviewCard";
import { avisPourBloc } from "@/server/reviews/vitrine";
import { slugFacetteOffre } from "@/lib/reviews/offre-avis";
import { FACET_MIN_COUNT } from "@/lib/reviews/config";
import type { PorteeBloc } from "@/lib/reviews/portees";

export async function BlocAvis({
  portee,
  titre = "Ce que disent nos clients",
  ton,
  chapeau,
}: {
  portee: PorteeBloc;
  titre?: string;
  /** `"chaud"` : liens en terracotta foncé au lieu du bleu par défaut (pages d'équipe). */
  ton?: "chaud";
  /** Phrase sous le H2 (facultative). */
  chapeau?: string;
}) {
  const { items, total, portee: retenue } = await avisPourBloc(portee);
  if (items.length === 0) return null;

  const classeLien = `${ton === "chaud" ? "text-terracotta-deep" : "text-primary"} font-medium underline`;
  const titreAffiche = retenue === "departement" ? "Avis de clients du département" : titre;
  // La facette n'existe qu'à partir de FACET_MIN_COUNT avis, pour UNE seule prestation.
  const offreUnique =
    portee.genre === "offres" && portee.offres.length === 1 ? portee.offres[0] : undefined;
  const lienFacette = offreUnique && total >= FACET_MIN_COUNT ? offreUnique : undefined;

  return (
    <Section tone="sand">
      <h2 className="font-serif text-2xl font-semibold md:text-3xl">{titreAffiche}</h2>
      {chapeau ? <p className="text-fg-soft mt-3 max-w-3xl leading-relaxed">{chapeau}</p> : null}
      <ul className="mt-6 grid list-none gap-6 p-0 md:grid-cols-2 lg:grid-cols-3">
        {items.slice(0, 3).map((r) => (
          <li key={r.id}>
            <ReviewCard review={r} />
          </li>
        ))}
      </ul>
      <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
        <Link href="/avis/charte" className={classeLien}>
          Comment nous contrôlons les avis
        </Link>
        {lienFacette ? (
          <Link
            href={{
              pathname: "/avis/service/[service]",
              params: { service: slugFacetteOffre(lienFacette) },
            }}
            className={classeLien}
          >
            Voir tous les avis →
          </Link>
        ) : (
          <Link href="/avis" className={classeLien}>
            Voir tous les avis →
          </Link>
        )}
      </p>
    </Section>
  );
}
