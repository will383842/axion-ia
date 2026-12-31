/**
 * Section d'accueil « Une équipe partout en France » : composant serveur.
 *
 * Réutilise la carte de France de référence (`CarteFranceUnique`, la même que partout) avec
 * les fiches publiées (`lireEquipeAccueil`) : prénom, ville, lien vers la fiche, aucune photo, aucun nom
 * de famille. Rien en dur : un collaborateur publié apparaît tout seul. Aucune fiche → rien du tout
 * (build sans base, base indisponible).
 */
import { Link } from "@/i18n/navigation";
import type { FichePublique } from "@/lib/equipe";
import { Container } from "@/components/layout/Container";
import { preparerCarte } from "./carte-donnees";
import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";

const ID_TITRE = "accueil-equipe-titre";

export function EquipePartoutEnFrance({
  fiches,
  className = "",
}: {
  fiches: ReadonlyArray<FichePublique>;
  className?: string;
}) {
  const carte = preparerCarte(fiches, [], { avecDirigeant: false });
  if (carte.total === 0) return null;
  return (
    <section
      id="equipe-france"
      aria-labelledby={ID_TITRE}
      className={`bg-bg py-14 md:py-24 lg:py-32 ${className}`.trim()}
    >
      <Container>
        <div className="mb-10">
          <h2
            id={ID_TITRE}
            className="text-fg text-[28px] leading-[1.06] font-extrabold tracking-[-0.03em] text-balance md:text-[40px] lg:text-5xl"
          >
            Votre interlocuteur Axion-IA.com près de votre entreprise
          </h2>
          <p className="text-fg-soft mt-4 max-w-xl text-lg leading-relaxed">
            Touchez un point&nbsp;: voici la personne près de vos locaux.
          </p>
        </div>
        <CarteFranceUnique usage="collaborateurs" fiches={fiches} idTitre={ID_TITRE} />
        <p className="mt-8 text-center">
          <Link
            href="/equipe"
            className="bg-paper border-ink text-fg hover:bg-ink hover:text-paper focus-visible:ring-terracotta inline-flex min-h-14 items-center justify-center rounded-full border-[1.5px] px-7 py-3 text-base font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-offset-[3px] focus-visible:outline-none"
          >
            Voir toute l’équipe
          </Link>
        </p>
      </Container>
    </section>
  );
}
