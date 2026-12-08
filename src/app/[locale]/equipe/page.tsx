/**
 * Hub `/fr/equipe` — « L'équipe d'Axion-IA ».
 *
 * Liste les personnes par catégorie (une catégorie vide n'a pas de section) : Williams
 * (statique, toujours en tête de Direction) puis les collaborateurs publiés en base. La carte
 * de France reçoit les points `listMapPoints()` ; sur la base stub : Williams seul, sans carte.
 *
 * FR uniquement, comme les fiches qu'il liste. Server Component, aucun JS client.
 */

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { Container } from "@/components/layout/Container";
import { JsonLdGraph } from "@/components/marketing/JsonLdGraph";
import { FaqAccordion } from "@/components/marketing/FaqAccordion";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { BlocQuiDirige } from "@/components/equipe/BlocQuiDirige";
import { CarteCollaborateur } from "@/components/equipe/CarteCollaborateur";
import { jetonsDe, varCss } from "@/components/equipe/couleurs-categorie";
import { PRESTATIONS_NAV } from "@/components/nav/prestations-nav";
import { buildProductMetadata } from "@/lib/seo";
import { buildEquipeHubJsonLd } from "@/lib/seo/equipe-hub-jsonld";
import { FOUNDER } from "@/lib/brand";
import { preparerCarte } from "@/components/equipe/carte-donnees";
import { CarteFrance } from "@/components/equipe/CarteFrance";
import type { Categorie } from "@/lib/equipe/types";
import { construireHubEquipe } from "@/lib/equipe/hub";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { listMapPoints, listPublishedMembers } from "@/lib/equipe/collaborateurs";
import { lireHubsIndexables } from "@/lib/equipe/hubs-type-lecture";
import {
  HUB_APPORTEURS_LIEN,
  HUB_STATUT_LIGNE,
  HUB_DATE_MAJ,
  HUB_FAQ,
  HUB_FAQ_TITRE,
  HUB_META_DESCRIPTION,
  HUB_META_TITRE,
  HUB_REJOINDRE_TEXTE,
  HUB_REJOINDRE_TITRE,
  HUB_REPONSE,
  HUB_TITRE,
  HUB_TRANSPARENCE_TEXTE,
  HUB_TRAVAIL_ETAPES,
  HUB_TRAVAIL_INTRO,
  HUB_TRAVAIL_TITRE,
} from "@/content/equipe/hub";

/** Boutons du hub : cible ≥ 44 px, anneau de focus mocha (jamais bleu), aucune animation. */
const BOUTON_BASE =
  "inline-flex min-h-11 items-center justify-center rounded-full px-5 text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-mocha)]";
const BOUTON_PLEIN = `${BOUTON_BASE} bg-terracotta text-paper`;
const BOUTON_CONTOUR = `${BOUTON_BASE} border-border-strong bg-paper text-fg border`;

export const revalidate = 3600;

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale) || locale !== "fr") return {};
  return buildProductMetadata({
    locale,
    path: "/equipe",
    // Le titre porte la marque : pas de second « · Axion-IA » apposé.
    title: HUB_META_TITRE,
    description: HUB_META_DESCRIPTION,
    alternates: { fr: "/equipe" },
  });
}

const DATE_MAJ_LISIBLE = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
}).format(new Date(`${HUB_DATE_MAJ}T00:00:00Z`));

export default async function HubEquipePage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale) || locale !== "fr") notFound();
  setRequestLocale(locale as Locale);

  // Lectures stub-aware : sur la base stub, `[]` sans appeler Prisma (Williams reste présent).
  const [membres, points, miniFiches, hubsType] = await Promise.all([
    listPublishedMembers(),
    listMapPoints(),
    // Petite fiche de la carte : éteinte par défaut (`equipe.mini_fiche_carte`), visible au plus tard 1 h après (ISR).
    interrupteurEquipeActif(CLES_EQUIPE.miniFicheCarte),
    // F2 : hubs par type INDEXABLES (N ≥ 2) ; interrupteur `equipe.hubs_par_type` éteint → `[]`, page inchangée.
    lireHubsIndexables(),
  ]);
  // Section → hub de son type, seulement quand le type de la base correspond exactement à la catégorie.
  const hubDeSection = (id: string): string | null =>
    hubsType.find((h) => h.type.slug.replaceAll("_", "-") === id)?.hubSlug ?? null;
  const hub = construireHubEquipe(membres, points);
  const { sections, fichesCarte, indexables } = hub;
  // Le titre de la carte n'est rendu que si au moins un point est réellement placé.
  const pointsCarte = preparerCarte(fichesCarte, [], { avecDirigeant: false }).total;

  return (
    <>
      <JsonLdGraph schemas={buildEquipeHubJsonLd(indexables)} />
      <Container className="border-border border-b py-3">
        {/* Le BreadcrumbList est déjà dans le `@graph` unique ci-dessus. */}
        <Breadcrumbs emitJsonLd={false} items={[{ href: "/equipe", label: "Équipe" }]} />
      </Container>

      <section className="bg-bg relative overflow-hidden py-12 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-28 h-72 w-72 rounded-full bg-[var(--color-pep-peche)] sm:h-96 sm:w-96"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-6 bottom-0 hidden h-44 w-32 rounded-t-[999px] bg-[var(--color-pep-framboise-soft)] min-[900px]:block"
        />
        <Container className="relative max-w-5xl">
          <h1 className="text-fg max-w-3xl text-[clamp(2rem,4.5vw,3.25rem)] leading-[1.1] font-semibold tracking-tight">
            {HUB_TITRE}
          </h1>
          <p
            data-answer
            data-hub-reponse
            className="text-fg mt-5 max-w-3xl text-lg leading-relaxed"
          >
            {HUB_REPONSE}
          </p>
          <p className="text-fg-muted mt-3 text-sm">
            Mis à jour le <time dateTime={HUB_DATE_MAJ}>{DATE_MAJ_LISIBLE}</time>
          </p>
          <p className="mt-6 flex flex-wrap gap-3">
            {pointsCarte > 0 ? (
              <a href="#equipe-carte-titre" className={BOUTON_PLEIN}>
                Trouver un collaborateur près de chez moi
              </a>
            ) : null}
            <Link
              href={"/appel" as never}
              className={`plausible-event-name=Appel+clic plausible-event-depuis=equipe-hub ${BOUTON_CONTOUR}`}
            >
              Réserver un appel avec Axion-IA.com
            </Link>
          </p>
          <ul
            className="mt-6 flex list-none flex-wrap gap-2 p-0"
            aria-label="Ce que fait Axion-IA.com"
          >
            {PRESTATIONS_NAV.filter((p) => p.icone !== "web").map((p) => (
              <li key={p.id}>
                <Link
                  href={p.href as never}
                  className="bg-paper border-border text-fg hover:text-terracotta-deep inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium"
                >
                  {p.labelFr}
                </Link>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      {pointsCarte > 0 ? (
        <section className="bg-sand py-10 sm:py-14">
          <Container className="max-w-5xl">
            <h2
              id="equipe-carte-titre"
              className="text-fg mx-auto max-w-4xl text-2xl font-semibold tracking-tight"
            >
              Où sont les collaborateurs d&apos;Axion-IA
            </h2>
            <div className="mt-5">
              <CarteFrance
                fiches={fichesCarte}
                idTitre="equipe-carte-titre"
                avecDirigeant={false}
                miniFiches={miniFiches}
                hrefFiche={(slug) => `/${locale}/equipe/${slug}`}
              />
            </div>
          </Container>
        </section>
      ) : null}

      {sections.map(({ categorie, fiches: groupe }) => {
        const hubSection = hubDeSection(categorie.id);
        return (
          <section key={categorie.id} className="py-8 sm:py-10">
            <Container className="max-w-6xl">
              <h2
                className="text-fg border-l-8 pl-4 text-2xl font-semibold tracking-tight"
                style={{ borderColor: varCss(jetonsDe(categorie.id as Categorie).forme) }}
              >
                {hubSection ? (
                  <a
                    href={`/${locale}/equipe/${hubSection}`}
                    data-lien-hub-type
                    className="hover:text-terracotta-deep underline-offset-4 hover:underline"
                  >
                    {categorie.libellePluriel}
                  </a>
                ) : (
                  categorie.libellePluriel
                )}
              </h2>
              <ul className="mt-5 grid list-none gap-4 p-0 min-[600px]:grid-cols-2 min-[900px]:grid-cols-3 min-[1200px]:grid-cols-4">
                {groupe.map((fiche) => (
                  <li key={fiche.slug}>
                    <CarteCollaborateur
                      fiche={fiche}
                      href={`/${locale}/equipe/${fiche.slug}`}
                      niveauTitre="h3"
                    />
                  </li>
                ))}
              </ul>
              {categorie.id === "apporteur" ? (
                <p className="mt-4">
                  <Link
                    href={"/devenir-commercial-ia" as never}
                    className="text-terracotta inline-flex min-h-11 items-center underline"
                  >
                    {HUB_APPORTEURS_LIEN}
                  </Link>
                </p>
              ) : null}
            </Container>
          </section>
        );
      })}

      <section className="py-8 sm:py-10">
        <Container className="max-w-5xl">
          <BlocQuiDirige />
        </Container>
      </section>

      <section className="py-8 sm:py-10">
        <Container className="max-w-3xl">
          <h2 className="text-fg text-2xl font-semibold tracking-tight">{HUB_TRAVAIL_TITRE}</h2>
          <p className="text-fg-soft mt-4 leading-relaxed">{HUB_TRAVAIL_INTRO}</p>
          <ol className="mt-4 grid list-none gap-3 p-0">
            {HUB_TRAVAIL_ETAPES.map((etape, i) => (
              <li
                key={etape.titre}
                className="bg-paper border-border text-fg-soft flex items-start gap-4 rounded-2xl border p-4 leading-relaxed"
              >
                <span
                  aria-hidden="true"
                  className="bg-terracotta text-paper flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-semibold"
                >
                  {i + 1}
                </span>
                <span>
                  <strong className="text-fg">{etape.titre}</strong> : {etape.texte}
                </span>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section className="py-8 sm:py-10">
        <Container className="max-w-5xl">
          <div className="rounded-3xl bg-[var(--color-pep-peche)] p-6 sm:p-10">
            <h2 className="text-fg text-2xl font-semibold tracking-tight">{HUB_REJOINDRE_TITRE}</h2>
            <p className="text-fg mt-4 max-w-2xl leading-relaxed">{HUB_REJOINDRE_TEXTE}</p>
            <p className="mt-4 flex flex-wrap gap-3">
              <Link href={"/devenir-commercial-ia" as never} className={BOUTON_PLEIN}>
                {HUB_APPORTEURS_LIEN}
              </Link>
              <Link href="/carrieres" className={BOUTON_CONTOUR}>
                Voir les offres de la page Carrières
              </Link>
            </p>
          </div>
        </Container>
      </section>

      <section id="axion-faq" className="py-8 sm:py-10">
        <Container className="max-w-3xl">
          <h2 className="text-fg text-2xl font-semibold tracking-tight">{HUB_FAQ_TITRE}</h2>
          <div className="mt-6">
            {/* FAQPage déjà émis dans le `@graph` du hub. */}
            <FaqAccordion items={HUB_FAQ} emitJsonLd={false} questionAs="h3" />
          </div>
        </Container>
      </section>

      <aside className="pt-4 pb-16">
        <Container className="max-w-3xl">
          <p className="border-border bg-sand text-fg-soft rounded-2xl border p-4 text-sm leading-relaxed">
            {HUB_TRANSPARENCE_TEXTE}{" "}
            <Link
              href={{ pathname: "/equipe/[slug]", params: { slug: FOUNDER.slug } }}
              className="text-terracotta underline"
            >
              Voir la fiche de Williams Jullin
            </Link>
            .
          </p>
        </Container>
      </aside>

      <Container className="max-w-3xl pb-8">
        <p className="text-fg-soft text-xs leading-relaxed">{HUB_STATUT_LIGNE}</p>
      </Container>
    </>
  );
}
