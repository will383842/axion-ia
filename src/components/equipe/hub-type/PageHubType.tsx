/**
 * F2 (lot L4) : page d'un hub par type (`/fr/equipe/<hub_slug>`), maquette v8 validée.
 *
 * Server Component, AUCUN JavaScript client neuf : carte = `CarteFrance` existante telle quelle, grille =
 * `CarteCollaborateur`, Q/R en `<details>`. Peu de texte, échelle agrandie du 08/12 (jetons de ./echelle), jetons de la charte
 * seulement (aucune valeur hex). En-tête et pied de page : ceux du site (rendus par le gabarit racine).
 * Le bandeau de recrutement n'existe que pour le type `apporteur` ; c'est le seul endroit où le mot paraît.
 */
import { Container } from "@/components/layout/Container";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { CarteCollaborateur } from "@/components/equipe/CarteCollaborateur";
import { CarteFrance } from "@/components/equipe/CarteFrance";
import { varCss } from "@/components/equipe/couleurs-categorie";
import { preparerCarte } from "@/components/equipe/carte-donnees";
import { STYLE_TYPO, T_BOUTON, T_CORPS, T_H1, T_H2, T_PETIT } from "./echelle";
import type { HubType } from "@/lib/equipe/hub-type";
import { HUB_STATUT_LIGNE } from "@/content/equipe/hub";
import {
  HUB_TYPE_APPEL_TEXTE,
  HUB_TYPE_APPEL_TITRE,
  HUB_TYPE_BANDEAU_HREF,
  HUB_TYPE_BANDEAU_LIEN,
  HUB_TYPE_BANDEAU_TEXTE,
  HUB_TYPE_CARTE_AIDE,
  HUB_TYPE_CARTE_TITRE,
  HUB_TYPE_ETAPES,
  HUB_TYPE_FAQ_TITRE,
  HUB_TYPE_LISTE_TITRE,
  HUB_TYPE_PERSONNE_PRES,
  TYPE_AVEC_BANDEAU_RECRUTEMENT,
  boutonHubType,
  compteHubType,
} from "@/content/equipe/hub-type";

const BOUTON = `bg-terracotta text-paper inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 ${T_BOUTON} font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-mocha)]`;

export function PageHubType({
  hub,
  miniFiches = false,
}: {
  hub: HubType;
  /** Interrupteur `equipe.mini_fiche_carte`, lu par la route. */
  miniFiches?: boolean;
}) {
  const { type, hubSlug, fiches, fichesCarte } = hub;
  const appel = `/fr/appel?depuis=equipe-${hubSlug}`;
  const bouton = boutonHubType(type.slug);
  const couleur = varCss(type.jetonCouleur);
  const pointsCarte = preparerCarte(fichesCarte, [], { avecDirigeant: false }).total;

  return (
    <div data-hub-type={type.slug} style={STYLE_TYPO}>
      <Container className="border-border border-b py-3">
        <Breadcrumbs
          emitJsonLd={false}
          items={[
            { href: "/equipe", label: "Équipe" },
            { href: `/equipe/${hubSlug}`, label: type.libellePublic },
          ]}
        />
      </Container>

      <section
        className="bg-bg relative overflow-hidden py-10 sm:py-14"
        aria-labelledby="titre-hub"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[var(--color-pep-peche)] sm:h-80 sm:w-80"
        />
        <Container className="relative max-w-5xl">
          <h1
            id="titre-hub"
            className={`text-fg max-w-3xl ${T_H1} leading-[1.15] font-semibold tracking-tight`}
          >
            {type.titreHub}
          </h1>
          {type.phraseHub ? (
            <p data-answer className={`text-fg mt-4 max-w-[68ch] ${T_CORPS} leading-[1.6]`}>
              {type.phraseHub}
            </p>
          ) : null}
          <p className="mt-6 flex flex-wrap items-center gap-4">
            <a href={appel} className={BOUTON}>
              {bouton} <span aria-hidden="true">→</span>
            </a>
            <span
              className={`text-fg inline-flex items-center gap-2 ${T_PETIT} font-semibold`}
              data-hub-compte
            >
              <span
                aria-hidden="true"
                className="inline-block h-3 w-3 rounded-full"
                style={{ background: couleur }}
              />
              {compteHubType(hub.total)}
            </span>
          </p>
        </Container>
      </section>

      {type.slug === TYPE_AVEC_BANDEAU_RECRUTEMENT ? (
        <aside
          aria-label="Rejoindre l’équipe"
          className="bg-mocha text-mocha-fg"
          data-bandeau-recrutement
        >
          <Container className="flex max-w-5xl flex-wrap items-center justify-between gap-3 py-3">
            <p className={`${T_PETIT} font-medium`}>{HUB_TYPE_BANDEAU_TEXTE}</p>
            <a
              href={HUB_TYPE_BANDEAU_HREF}
              className={`text-mocha-fg inline-flex min-h-12 items-center ${T_BOUTON} font-semibold underline underline-offset-4`}
            >
              {HUB_TYPE_BANDEAU_LIEN} <span aria-hidden="true">&nbsp;→</span>
            </a>
          </Container>
        </aside>
      ) : null}

      {pointsCarte > 0 ? (
        <section className="bg-sand py-10 sm:py-12" aria-labelledby="hub-type-carte-titre">
          <Container className="max-w-5xl">
            <h2
              id="hub-type-carte-titre"
              className={`text-fg ${T_H2} font-semibold tracking-tight`}
            >
              {HUB_TYPE_CARTE_TITRE}
            </h2>
            <p className={`text-fg-soft mt-1 ${T_PETIT}`}>{HUB_TYPE_CARTE_AIDE}</p>
            <div className="mt-5">
              <CarteFrance
                fiches={fichesCarte}
                idTitre="hub-type-carte-titre"
                avecDirigeant={false}
                miniFiches={miniFiches}
                hrefFiche={(slug) => `/fr/equipe/${slug}`}
              />
            </div>
            <p className={`text-fg mt-5 flex flex-wrap items-center gap-3 ${T_PETIT}`}>
              {HUB_TYPE_PERSONNE_PRES}
              <a
                href={appel}
                className={`text-terracotta inline-flex min-h-12 items-center ${T_BOUTON} font-semibold underline`}
              >
                {bouton}
              </a>
            </p>
          </Container>
        </section>
      ) : null}

      <section className="py-10 sm:py-12" aria-labelledby="hub-type-liste-titre">
        <Container className="max-w-6xl">
          <h2
            id="hub-type-liste-titre"
            className={`text-fg border-l-8 pl-4 ${T_H2} font-semibold tracking-tight`}
            style={{ borderColor: couleur }}
          >
            {HUB_TYPE_LISTE_TITRE}
          </h2>
          <ul className="mt-5 grid list-none gap-4 p-0 min-[600px]:grid-cols-2 min-[900px]:grid-cols-3 min-[1200px]:grid-cols-4">
            {fiches.map((fiche) => (
              <li key={fiche.slug}>
                <CarteCollaborateur
                  fiche={fiche}
                  href={`/fr/equipe/${fiche.slug}`}
                  niveauTitre="h3"
                />
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <section className="py-8 sm:py-10" aria-labelledby="hub-type-appel-titre">
        <Container className="max-w-5xl">
          <div className="rounded-3xl bg-[var(--color-pep-peche)] p-6 sm:p-10">
            <h2
              id="hub-type-appel-titre"
              className={`text-fg ${T_H2} font-semibold tracking-tight`}
            >
              {HUB_TYPE_APPEL_TITRE}
            </h2>
            <p className={`text-fg mt-3 max-w-[68ch] ${T_CORPS} leading-[1.6]`}>
              {HUB_TYPE_APPEL_TEXTE}
            </p>
            <p className="mt-5">
              <a href={appel} className={BOUTON}>
                {bouton} <span aria-hidden="true">→</span>
              </a>
            </p>
            <ol className="mt-6 grid list-none gap-3 p-0 sm:grid-cols-3">
              {HUB_TYPE_ETAPES.map((etape, i) => (
                <li
                  key={etape}
                  className={`bg-paper text-fg flex items-center gap-3 rounded-2xl p-3 ${T_PETIT}`}
                >
                  <span
                    aria-hidden="true"
                    className="bg-terracotta text-paper flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-semibold"
                  >
                    {i + 1}
                  </span>
                  {etape}
                </li>
              ))}
            </ol>
          </div>
        </Container>
      </section>

      {type.faq.length > 0 ? (
        <section className="py-8 sm:py-10" aria-labelledby="hub-type-faq-titre">
          <Container className="max-w-3xl">
            <h2 id="hub-type-faq-titre" className={`text-fg ${T_H2} font-semibold tracking-tight`}>
              {HUB_TYPE_FAQ_TITRE}
            </h2>
            <div className="mt-5 grid gap-3">
              {type.faq.map((qr, i) => (
                <details
                  key={qr.question}
                  name="faq-hub"
                  open={i === 0}
                  className="bg-paper border-border rounded-2xl border p-4"
                >
                  <summary
                    data-faq-q
                    className={`text-fg min-h-12 cursor-pointer ${T_CORPS} font-semibold`}
                  >
                    {qr.question}
                  </summary>
                  <p
                    data-faq-a
                    className={`text-fg-soft mt-2 max-w-[68ch] ${T_CORPS} leading-[1.6]`}
                  >
                    {qr.reponse}
                  </p>
                </details>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      <Container className="max-w-3xl pb-8">
        <p className={`text-fg-soft ${T_PETIT} leading-relaxed`}>{HUB_STATUT_LIGNE}</p>
      </Container>
    </div>
  );
}
