/**
 * F2 (lot L4) : page d'un hub par type (`/fr/equipe/<hub_slug>`), maquette v10b validée (08/12/2026).
 *
 * C'est la page `/fr/equipe` filtrée sur UN type : même héros, même carte, mêmes cartes de collaborateurs,
 * même bloc « Qui dirige », mêmes sections. Seules les données changent (titre, phrase de tête et Q/R du type ;
 * personnes du type). Composants du hub réutilisés tels quels : `CarteFrance`, `CarteCollaborateur`,
 * `BlocQuiDirige`, `TravailEquipe`. Server Component, aucun JavaScript client neuf. Échelle de texte du 08/12
 * (jetons de ./echelle). En-tête et pied de page : ceux du site.
 */
import { Container } from "@/components/layout/Container";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { PRESTATIONS_NAV } from "@/components/nav/prestations-nav";
import { BlocQuiDirige } from "@/components/equipe/BlocQuiDirige";
import { CarteCollaborateur } from "@/components/equipe/CarteCollaborateur";
import { CarteFrance } from "@/components/equipe/CarteFrance";
import { TravailEquipe } from "@/components/equipe/TravailEquipe";
import { varCss } from "@/components/equipe/couleurs-categorie";
import { preparerCarte } from "@/components/equipe/carte-donnees";
import { STYLE_TYPO, T_BOUTON, T_CORPS, T_H1, T_H2, T_PETIT } from "./echelle";
import type { HubType } from "@/lib/equipe/hub-type";
import { HUB_STATUT_LIGNE, HUB_TRANSPARENCE_TEXTE } from "@/content/equipe/hub";
import {
  HUB_TYPE_APPEL_BOUTON,
  HUB_TYPE_CARTE_BOUTON,
  HUB_TYPE_CARTE_TITRE,
  HUB_TYPE_ETAPES,
  HUB_TYPE_FAQ_TITRE,
  HUB_TYPE_LISTE_TITRE,
  HUB_TYPE_PERSONNE_PRES,
  HUB_TYPE_REJOINDRE_HREF,
  HUB_TYPE_REJOINDRE_LIEN,
  HUB_TYPE_REJOINDRE_TEXTE,
  HUB_TYPE_REJOINDRE_TITRE,
  compteHubType,
} from "@/content/equipe/hub-type";

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-mocha)]";
const BOUTON_BASE = `inline-flex min-h-12 items-center justify-center rounded-full px-6 ${T_BOUTON} font-semibold ${FOCUS}`;
const BOUTON_PLEIN = `${BOUTON_BASE} bg-terracotta text-paper`;
const BOUTON_CONTOUR = `${BOUTON_BASE} border-border-strong bg-paper text-fg border`;

const DATE_LISIBLE = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function PageHubType({
  hub,
  miniFiches = false,
}: {
  hub: HubType;
  /** Interrupteur `equipe.mini_fiche_carte`, lu par la route. */
  miniFiches?: boolean;
}) {
  const { type, hubSlug, fiches, fichesCarte, derniereMaj } = hub;
  const appel = `/fr/appel?depuis=equipe-${hubSlug}`;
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
        className="bg-bg relative overflow-hidden py-12 sm:py-16"
        aria-labelledby="titre-hub"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-28 h-72 w-72 rounded-full bg-[var(--color-pep-peche)] sm:h-96 sm:w-96"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-6 bottom-0 hidden h-44 w-32 rounded-t-[999px] bg-[var(--color-pep-framboise-soft)] min-[900px]:block"
        />
        <Container className="relative max-w-5xl">
          <h1
            id="titre-hub"
            className={`text-fg max-w-3xl ${T_H1} leading-[1.15] font-semibold tracking-tight`}
          >
            {type.titreHub}
          </h1>
          {type.phraseHub ? (
            <p data-answer className={`text-fg mt-5 max-w-[68ch] ${T_CORPS} leading-[1.6]`}>
              {type.phraseHub}
            </p>
          ) : null}
          <p
            className={`text-fg mt-4 inline-flex items-center gap-2 ${T_PETIT} font-semibold`}
            data-hub-compte
          >
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3 rounded-full"
              style={{ background: couleur }}
            />
            {compteHubType(hub.total)}
          </p>
          {derniereMaj ? (
            <p className={`text-fg-muted mt-2 ${T_PETIT}`}>
              Mis à jour le{" "}
              <time dateTime={derniereMaj.toISOString().slice(0, 10)}>
                {DATE_LISIBLE.format(derniereMaj)}
              </time>
            </p>
          ) : null}
          <p className="mt-6 flex flex-wrap gap-3">
            {pointsCarte > 0 ? (
              <a href="#hub-type-carte-titre" className={BOUTON_PLEIN}>
                {HUB_TYPE_CARTE_BOUTON}
              </a>
            ) : null}
            <a href={appel} className={pointsCarte > 0 ? BOUTON_CONTOUR : BOUTON_PLEIN}>
              {HUB_TYPE_APPEL_BOUTON}
            </a>
          </p>
          <ul
            className="mt-6 flex list-none flex-wrap gap-2 p-0"
            aria-label="Ce que fait Axion-IA.com"
          >
            {PRESTATIONS_NAV.filter((p) => p.icone !== "web").map((p) => (
              <li key={p.id}>
                <a
                  href={`/fr${p.href}`}
                  className={`bg-paper border-border text-fg hover:text-terracotta-deep inline-flex min-h-12 items-center rounded-full border px-4 ${T_PETIT} font-medium`}
                >
                  {p.labelFr}
                </a>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      {pointsCarte > 0 ? (
        <section className="bg-sand py-10 sm:py-14">
          <Container className="max-w-5xl">
            <h2
              id="hub-type-carte-titre"
              className={`text-fg mx-auto max-w-4xl ${T_H2} font-semibold tracking-tight`}
            >
              {HUB_TYPE_CARTE_TITRE}
            </h2>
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
                {HUB_TYPE_APPEL_BOUTON}
              </a>
            </p>
          </Container>
        </section>
      ) : null}

      <section className="py-8 sm:py-10" aria-labelledby="hub-type-liste-titre">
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

      <section className="py-8 sm:py-10">
        <Container className="max-w-5xl">
          <BlocQuiDirige />
        </Container>
      </section>

      <TravailEquipe />

      <section className="py-8 sm:py-10" aria-labelledby="hub-type-rejoindre-titre">
        <Container className="max-w-5xl">
          <div className="rounded-3xl bg-[var(--color-pep-peche)] p-6 sm:p-10">
            <h2
              id="hub-type-rejoindre-titre"
              className={`text-fg ${T_H2} font-semibold tracking-tight`}
            >
              {HUB_TYPE_REJOINDRE_TITRE}
            </h2>
            <p className={`text-fg mt-4 max-w-[68ch] ${T_CORPS} leading-[1.6]`}>
              {HUB_TYPE_REJOINDRE_TEXTE}
            </p>
            <p className="mt-5">
              <a href={HUB_TYPE_REJOINDRE_HREF} className={BOUTON_PLEIN}>
                {HUB_TYPE_REJOINDRE_LIEN} <span aria-hidden="true">&nbsp;→</span>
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

      <aside className="pt-4 pb-8">
        <Container className="max-w-3xl">
          <p
            className={`border-border bg-sand text-fg-soft rounded-2xl border p-4 ${T_PETIT} leading-relaxed`}
          >
            {HUB_TRANSPARENCE_TEXTE}
          </p>
        </Container>
      </aside>

      <Container className="max-w-3xl pb-8">
        <p className={`text-fg-soft ${T_PETIT} leading-relaxed`}>{HUB_STATUT_LIGNE}</p>
      </Container>
    </div>
  );
}
