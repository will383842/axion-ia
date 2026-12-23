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

/** Le grand compteur n'a de sens qu'à partir de ce nombre de personnes. */
const SEUIL_COMPTEUR = 5;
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
  const nbVilles = carte.regions.reduce((n, r) => n + r.villes.length, 0);
  const pluriel = carte.total > 1;
  return (
    <section
      id="equipe-france"
      aria-labelledby={ID_TITRE}
      className={`bg-bg py-14 md:py-24 lg:py-32 ${className}`.trim()}
    >
      <Container>
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2
              id={ID_TITRE}
              className="text-fg text-[28px] leading-[1.06] font-extrabold tracking-[-0.03em] text-balance md:text-[40px] lg:text-5xl"
            >
              Votre interlocuteur Axion-IA.com près de chez vous
            </h2>
            <p className="text-fg-soft mt-4 max-w-xl text-lg leading-relaxed">
              Touchez un point : voici la personne près de chez vous.
            </p>
          </div>
          {carte.total >= SEUIL_COMPTEUR ? (
            <p
              className="bg-terracotta-soft text-terracotta-deep rounded-3xl px-6 py-4 text-center"
              data-testid="equipe-france-chiffres"
            >
              <span className="block text-4xl leading-none font-extrabold">{carte.total}</span>
              <span className="mt-1 block text-sm font-bold">
                {pluriel ? "collaboratrices et collaborateurs" : "collaboratrice ou collaborateur"}
                {nbVilles > 1 ? ` · ${nbVilles} villes` : ""}
              </span>
            </p>
          ) : null}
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
