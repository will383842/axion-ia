/**
 * VilleCommunesProches — Grille des 8-12 communes proches d'une ville, avec
 * maillage interne SEO et JSON-LD ItemList AEO.
 *
 * Sprint A — composant partagé Server. Utilisable depuis :
 *   1) Hub ville `/{locale}/implantations/{region}/{ville}` — `verticale` absent → liens vers hub ville voisin.
 *   2) Page ville × verticale `/{locale}/implantations/{region}/{ville}/{verticale}` — liens vers même verticale.
 *
 * Données : in-memory `VILLES` SSOT (`@/content/villes`) + helper `getNearbyVilles`
 * (Haversine, déjà testé). PAS de table Prisma `Ville` dans ce repo — la SSOT est TS
 * hardcodée (cf. ADR 0006). Guard `stub.invalid` (ADR 0026) néanmoins présent par
 * défensivité (early-exit no-op si jamais le composant tape un client Prisma stub
 * dans une future évolution).
 */

import { LienSimple } from "@/components/nav/LienSimple";
import type { Ville } from "@/content/villes";
import { getVilleCore, type VilleData } from "@/content/villes/core";
import type { VerticaleSlug } from "@/components/services/types";
import { getRegion } from "@/content/regions";
import { getNearbyVilles } from "@/lib/geo";
import { deVille } from "@/content/villes/page-de-reference";
import { VILLES_INDEXEES, siegeJamaisEnTeteNiSeul } from "@/content/villes/villes-indexees";
import { fmtPopulation } from "@/lib/intl";
import { SITE_URL } from "@/lib/seo";
import { Container } from "@/components/layout/Container";

interface VilleCommunesProchesProps {
  /** Ville source (composite TS hardcode SSOT, cf. `@/content/villes`). */
  readonly ville: Ville;
  /**
   * Verticale optionnelle. Si présente, les liens pointent vers
   * `/implantations/{region}/{slug}/{verticale}` (page service × ville).
   * Si absente, les liens pointent vers `/implantations/{region}/{slug}`
   * (hub ville générique).
   */
  readonly verticale?: VerticaleSlug;
  /** Locale active (FR canonique, EN miroir). */
  readonly isFr: boolean;
  /** Pages v2027 : « proches » en accent (même phrase). */
  readonly accent?: boolean;
}

/** Nombre de communes proches affichées (cap supérieur — JSON-LD ItemList Google). */
const MAX_NEARBY = 12;

/** Au-delà, une commune n'est plus « proche » (REFONTE-476) : elle n'est pas affichée ; aucune en deçà = aucun bloc. */
export const DISTANCE_MAX_COMMUNES_KM = 60;

/** Sous ce nombre de communes à 60 km au plus, des villes indexées de la région complètent (REFONTE-478). */
export const SEUIL_COMPLEMENT_REGION = 3;
/** Total de liens vers des villes quand la région complète. */
export const LIENS_AVEC_COMPLEMENT = 6;

/** Aucune ville indexée à 60 km au plus : seul le groupe de la région d'une autre page peut y mener. */
function estIsolee(v: VilleData): boolean {
  return (
    getNearbyVilles(v.geo, 1, {
      excludeSlug: v.slug,
      maxKm: DISTANCE_MAX_COMMUNES_KM,
      indexeesSeulement: true,
    }).length === 0
  );
}

/**
 * Les villes indexées de la région, les plus proches d'abord. Une exception : quand la liste est coupée, la dernière
 * place revient à une ville isolée laissée dehors, sinon elle ne recevrait aucun lien (Clermont-Ferrand).
 */
function villesDeLaRegion(source: Ville, dejaLiees: ReadonlySet<string>, places: number) {
  const toutes = siegeJamaisEnTeteNiSeul(
    getNearbyVilles(source.geo, VILLES_INDEXEES.size, {
      excludeSlug: source.slug,
      sameRegion: source.region,
      indexeesSeulement: true,
    }).filter((n) => !dejaLiees.has(n.ville.slug)),
    (n) => n.ville.slug,
  );
  const retenues = toutes.slice(0, places);
  const oubliee = toutes.slice(places).find((n) => estIsolee(n.ville));
  if (oubliee) {
    const i = retenues.map((n) => estIsolee(n.ville)).lastIndexOf(false);
    if (i >= 0) retenues.splice(i, 1, oubliee);
    retenues.sort((a, b) => a.distanceKm - b.distanceKm);
  }
  // Le tri par distance peut ramener le siège en tête (Annecy, Romans-sur-Isère) : la règle se repasse à la fin.
  return siegeJamaisEnTeteNiSeul(retenues, (n) => n.ville.slug);
}

/** Style porté une fois par la liste (H7b), pas répété sur chaque lien. */
const CLASSES_LISTE =
  "[&_a]:hover:bg-sand [&_a]:focus-visible:ring-terracotta [&_span:first-child]:text-fg [&_a:hover>span:first-child]:text-terracotta [&_span:last-child]:text-fg-muted mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 [&_a]:block [&_a]:rounded-lg [&_a]:px-3 [&_a]:py-2.5 [&_a]:transition [&_a]:focus-visible:ring-2 [&_a]:focus-visible:ring-offset-2 [&_a]:focus-visible:outline-none [&_span:first-child]:block [&_span:first-child]:text-sm [&_span:first-child]:font-semibold [&_span:first-child]:tracking-tight [&_span:first-child]:transition [&_span:last-child]:mt-0.5 [&_span:last-child]:block [&_span:last-child]:text-[11px] [&_span:last-child]:tabular-nums";

/**
 * Construit le JSON-LD ItemList Google/AEO d'un groupe de liens affiché (même nom qu'à l'écran).
 * Format Schema.org standard : position 1-N + url + name (anti-spam).
 */
function buildItemListJsonLd(args: {
  readonly name: string;
  readonly items: ReadonlyArray<{ readonly url: string; readonly name: string }>;
}): string {
  const payload = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: args.name,
    numberOfItems: args.items.length,
    itemListElement: args.items.map((it, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      url: it.url,
      name: it.name,
    })),
  };
  return JSON.stringify(payload);
}

/**
 * Server Component async — communes à 60 km au plus (Haversine), complétées s'il en reste moins de 3 par des villes
 * indexées de la même région (groupe à part, sans distance) ; région sans autre ville indexée : un lien vers sa page.
 * Retourne `null` s'il n'y a rien à lier.
 */
export async function VilleCommunesProches(props: VilleCommunesProchesProps) {
  const { ville, verticale, isFr, accent } = props;

  // ADR 0026 — early-exit en build stub (no DB available). Le helper actuel
  // est in-memory donc immune, mais on garde le guard par défensivité.
  if (process.env.DATABASE_URL?.includes("stub.invalid")) {
    return null;
  }

  // 1) Idéal : tenter la même région (maillage SEO cohérent), trier par distance.
  // 2) Sinon : sans filtre de région. Dans les deux cas, 60 km au plus.
  const pageIndexee = VILLES_INDEXEES.has(ville.slug);
  let nearby = getNearbyVilles(ville.geo, MAX_NEARBY, {
    excludeSlug: ville.slug,
    sameRegion: ville.region,
    maxKm: DISTANCE_MAX_COMMUNES_KM,
    // S6-1 — une page INDEXÉE ne mène qu'à des pages indexées (`villes-indexees.ts`).
    // `indexableOnly` (« a un copy ») est vrai pour les 2 157 communes depuis
    // le 18/11/2026 : il ne protège plus des pages noindex. Les pages noindex
    // gardent leur voisinage géographique habituel (aucun effet sur l'index).
    indexableOnly: true,
    indexeesSeulement: pageIndexee,
  });
  if (nearby.length === 0) {
    // Fallback : hors contrainte région (villes indexées les plus proches,
    // même si en région limitrophe) — toujours indexées seulement.
    nearby = getNearbyVilles(ville.geo, MAX_NEARBY, {
      excludeSlug: ville.slug,
      maxKm: DISTANCE_MAX_COMMUNES_KM,
      indexableOnly: true,
      indexeesSeulement: pageIndexee,
    });
  }

  // REFONTE-478 — moins de 3 communes à 60 km : villes INDEXÉES de la même région, les plus proches d'abord.
  const complete = nearby.length < SEUIL_COMPLEMENT_REGION;
  const dejaLiees = new Set(nearby.map((n) => n.ville.slug));
  const autres = complete
    ? villesDeLaRegion(ville, dejaLiees, LIENS_AVEC_COMPLEMENT - nearby.length)
    : [];
  const regionAutreVille =
    complete &&
    [...VILLES_INDEXEES].some(
      (slug) => slug !== ville.slug && getVilleCore(slug)?.region === ville.region,
    );
  const region = complete && !regionAutreVille ? getRegion(ville.region) : undefined;

  if (nearby.length === 0 && autres.length === 0 && !region) {
    return null; // anti-section-vide (spec)
  }

  const suffix = verticale ? `/${verticale}` : "";
  const sectionId = `ville-communes-proches-${ville.slug}`;
  const headingId = `${sectionId}-h`;

  // P0-04 audit E2E Sprint A 2026-05-25 — ItemList Schema.org exige des URLs
  // absolues. Les URLs relatives sont rejetées par Google AI Overviews / Perplexity
  // pour le maillage AEO (~12 900 pages impactées avant correctif).
  const localePrefix = isFr ? "fr" : "en";
  const locale = isFr ? "fr" : "en";
  const titreProches = isFr
    ? `Communes proches ${deVille(ville.nameFr)}`
    : `Cities near ${ville.nameFr}`;
  const titreAutres = isFr ? "Autres villes de la région" : "Other cities in the region";
  const nomRegion = region ? (isFr ? region.nameFr : region.nameEn) : "";
  const titreRegion = isFr ? `La région ${nomRegion}` : `The ${nomRegion} region`;
  const tracking = verticale ? `ville_${verticale}_nearby` : `ville_hub_nearby`;

  const itemList = (name: string, liste: typeof nearby) => (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: buildItemListJsonLd({
          name,
          items: liste.map(({ ville: v }) => ({
            url: `${SITE_URL}/${localePrefix}/implantations/${v.region}/${v.slug}${suffix}`,
            name: v.nameFr,
          })),
        }),
      }}
    />
  );

  // H7b : le style est porté une fois par la liste, pas répété sur chaque commune.
  const grille = (liste: typeof nearby, avecDistance: boolean) => (
    <ul role="list" className={CLASSES_LISTE}>
      {liste.map(({ ville: v, distanceKm }) => {
        const habitants =
          v.population > 0
            ? `${fmtPopulation(v.population, locale)} ${isFr ? "hab." : "inhab."}`
            : "";
        return (
          <li key={v.slug}>
            <LienSimple
              locale={locale}
              href={`/implantations/${v.region}/${v.slug}${suffix}` as never}
              data-source-region={v.region}
              data-source-ville={v.slug}
              data-cta-tracking={tracking}
            >
              <span>{v.nameFr}</span>
              <span>
                {avecDistance
                  ? `${Math.round(distanceKm)} km${habitants ? ` · ${habitants}` : ""}`
                  : habitants}
              </span>
            </LienSimple>
          </li>
        );
      })}
    </ul>
  );

  const titre = "text-fg text-xl leading-tight font-semibold tracking-tight sm:text-2xl";
  const intro = "text-fg-soft mt-3 max-w-2xl text-base leading-relaxed";
  const avecProches = nearby.length > 0;

  return (
    <section aria-labelledby={headingId} className="bg-bg py-12 sm:py-16">
      <Container>
        {/* Encadrement léger (Will 2026-05-26) — la liste des communes
            proches était visuellement plate. Card avec border + rounded +
            shadow-subtle pour un bloc cohérent et premium. */}
        <div className="bg-paper border-border shadow-subtle rounded-2xl border p-6 sm:p-8 lg:p-10">
          {avecProches ? (
            <>
              <h2 id={headingId} className={titre}>
                {isFr && accent ? (
                  <>
                    Communes <em className="p27-acc">proches</em>
                    {` ${deVille(ville.nameFr)}`}
                  </>
                ) : (
                  titreProches
                )}
              </h2>
              <p className={intro}>
                {isFr
                  ? verticale
                    ? `Communes éligibles aux mêmes prestations dans un rayon proche de ${ville.nameFr}, triées par distance.`
                    : `Communes voisines où nous menons aussi la Journée IA, dans les locaux des entreprises, triées par distance depuis ${ville.nameFr}.`
                  : verticale
                    ? `Cities eligible for the same services within close range of ${ville.nameFr}, sorted by distance.`
                    : `Surrounding cities covered by Axion-IA.com, sorted by distance from ${ville.nameFr}.`}
              </p>
              {grille(nearby, true)}
              {itemList(titreProches, nearby)}
            </>
          ) : null}
          {autres.length > 0 ? (
            <>
              {avecProches ? (
                <h3 className="text-fg mt-8 text-lg font-semibold tracking-tight">{titreAutres}</h3>
              ) : (
                <h2 id={headingId} className={titre}>
                  {titreAutres}
                </h2>
              )}
              {grille(autres, false)}
              {itemList(titreAutres, autres)}
            </>
          ) : null}
          {region ? (
            <>
              {avecProches ? null : (
                <h2 id={headingId} className={titre}>
                  {titreRegion}
                </h2>
              )}
              <p className="mt-4">
                <LienSimple
                  locale={locale}
                  href={`/implantations/${region.slug}` as never}
                  data-source-region={region.slug}
                  data-cta-tracking={tracking}
                  className="text-fg font-semibold underline underline-offset-4"
                >
                  {isFr ? `Toute la région ${nomRegion}` : `The whole ${nomRegion} region`}
                </LienSimple>
              </p>
              <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{
                  __html: buildItemListJsonLd({
                    name: avecProches
                      ? isFr
                        ? `Toute la région ${nomRegion}`
                        : `The whole ${nomRegion} region`
                      : titreRegion,
                    items: [
                      {
                        url: `${SITE_URL}/${localePrefix}/implantations/${region.slug}`,
                        name: nomRegion,
                      },
                    ],
                  }),
                }}
              />
            </>
          ) : null}
        </div>
      </Container>
    </section>
  );
}
