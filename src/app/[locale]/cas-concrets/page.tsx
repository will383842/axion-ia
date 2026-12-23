import { CAS_CONCRETS_AFFICHES } from "@/content/preuves-sociales";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  FileText,
  Building2,
  BarChart3,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { routing, type Locale } from "@/i18n/routing";
import { Section } from "@/components/layout/Section";
import { Container } from "@/components/layout/Container";
import { HeroBadge } from "@/components/marketing/HeroBadge";
import { Cta } from "@/components/marketing/Cta";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { CtaBlock } from "@/components/sections/CtaBlock";
import { CaseStudiesHeroSchema } from "@/components/sections/CaseStudiesHeroSchema";
import { Illustration } from "@/components/visual/Illustration";
import { EditorialPhotoCredit } from "@/components/media/EditorialPhotoCredit";
import { JsonLd } from "@/components/marketing/JsonLd";
import { CASE_STUDIES } from "@/content/case-studies";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import {
  buildProductMetadata,
  buildItemListJsonLd,
  buildPageImageGraphJsonLd,
  buildCollectionPageJsonLd,
  buildPrimaryImageOfPage,
} from "@/lib/seo";
import {
  CaseStudiesFilteredGrid,
  CaseStudiesFilterPills,
  type CaseDescriptor,
} from "./CaseStudiesFilteredGrid";

import { BlocAvis } from "@/components/reviews/BlocAvis";
import { casConcretsAllumes } from "@/lib/cas-concrets/cle";
import { PORTEES } from "@/lib/reviews/portees";
// ISR public — la page est purement statique côté serveur, le filtre joue
// uniquement côté client (cf. CaseStudiesFilteredGrid). Cache CDN-friendly :
// `Cache-Control: public, max-age=..., s-maxage=..., must-revalidate`.
// Audit Edge 2026-05-15 AGENT 5 §5.7. Une heure : le hub suit les vagues ouvertes en base.
export const revalidate = 3600;

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  // Refonte 2027 : nouveau hub derrière la clé « cas-concrets » (lue avec repli sur « ancienne »). Clé éteinte :
  // la suite, inchangée, s'applique (pages éteintes par `CAS_CONCRETS_AFFICHES`).
  if (locale === "fr" && casConcretsAllumes()) {
    const { metaListe } = await import("./_v2027/meta");
    return metaListe({ filtres: {}, page: 1, noms: [] });
  }
  if (!CAS_CONCRETS_AFFICHES) return {};
  const meta = await buildProductMetadata({
    locale,
    path: "/cas-concrets",
    title:
      locale === "fr"
        ? "Cas concrets · résultats clients chiffrés · Axion-IA.com"
        : "Case studies · client results, in numbers · Axion-IA.com",
    description:
      locale === "fr"
        ? "Études de cas IA opérationnelle : industrie, juridique, retail, banque, artisanat. Résultats chiffrés, témoignages, contexte."
        : "Operational AI case studies: industry, legal, retail, banking, trades. Numerical results, testimonials, context.",
    alternates: { fr: "/cas-concrets", en: "/case-studies" },
  });
  // Découvrabilité RSS (2026-06-14) : expose <link rel="alternate" rss> vers le
  // feed (comme le blog). buildProductMetadata ne propage pas alternates.types,
  // d'où le merge post-retour.
  return {
    ...meta,
    alternates: {
      ...meta.alternates,
      types: { "application/rss+xml": `/${locale}/cas-concrets/feed.xml` },
    },
  };
}

export default async function CaseStudiesListing({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  if (locale === "fr" && casConcretsAllumes()) {
    setRequestLocale(locale);
    const [{ donneesHub }, { HubCasConcrets }, { etatEffectif }] = await Promise.all([
      import("./_v2027/donnees"),
      import("./_v2027/Hub"),
      import("@/lib/cas-concrets/etat-effectif"),
    ]);
    const donnees = donneesHub({}, 1, await etatEffectif());
    if (!donnees) notFound();
    return <HubCasConcrets {...donnees} />;
  }
  if (!CAS_CONCRETS_AFFICHES) notFound();
  setRequestLocale(locale);
  const loc = locale as Locale;
  const isFr = loc === "fr";

  // Toutes les cas concrets — exposés côté serveur + au Client Component pour
  // filtrage CSS. Server ne consomme PLUS `searchParams` (qui forçait la page
  // en dynamic SSR `Cache-Control: private`). Audit Edge 2026-05-15 §5.7.
  const allIndustries = Array.from(
    new Set(CASE_STUDIES.map((c) => (isFr ? c.industry : c.industryEn))),
  );

  // Descripteurs sérialisables pour le Client Component (1 fois en payload
  // JSON inline ; excerpt + meta seulement, pas le body complet du cas).
  const caseDescriptors: ReadonlyArray<CaseDescriptor> = CASE_STUDIES.map((c) => {
    const copy = c[loc];
    return {
      slug: c.slug,
      title: copy.title,
      excerpt: copy.excerpt,
      industry: isFr ? c.industry : c.industryEn,
      industryKey: c.industry.toLowerCase(),
      industryKeyEn: c.industryEn.toLowerCase(),
      size: c.size,
      metric: c.metric,
    };
  });
  const allSizes: ReadonlyArray<{ key: string; label: string }> = [
    { key: "tpe", label: isFr ? "TPE" : "Small" },
    { key: "pme", label: "PME" },
    { key: "mid", label: isFr ? "Moyenne" : "Mid" },
    { key: "enterprise", label: isFr ? "Grande" : "Enterprise" },
  ];

  // Breadcrumb visuel + JSON-LD intégré (composant unique). L'item "Accueil"
  // est ajouté automatiquement par le composant.
  const breadcrumbItems = [
    { href: "/cas-concrets", label: isFr ? "Cas concrets" : "Case studies" },
  ];

  // ImageObject @graph — construit DEPUIS le manifeste SSOT
  // `@/lib/seo/page-images` (`PAGE_IMAGES_MANIFEST["/cas-concrets"]`). Le MÊME
  // manifeste alimente le JSON-LD ImageObject ET le sitemap images → aucune
  // divergence possible (avant : arrays inline + sitemap figé qui avaient dérivé).
  // Photos « proof social » : équipe + portrait fondateur, pour Google Images +
  // AI Overviews sur « cas clients IA », « références entreprise IA Axion-IA.com ».
  const casConcretsImagesJsonLd = buildPageImageGraphJsonLd({ locale: loc, path: "/cas-concrets" });

  // CollectionPage JSON-LD — porteur VALIDE du `speakable` (h1/h2 + réponses) et
  // du `primaryImageOfPage` (photo équipe représentative). La page /cas-concrets
  // est un listing (index des cas clients) → CollectionPage. Nœud AJOUTÉ lors de
  // la centralisation images SSOT (2026-07-01) : la page n'avait pas encore de
  // nœud WebPage/CollectionPage porteur du primaryImageOfPage.
  const collectionPageJsonLd = buildCollectionPageJsonLd({
    locale: loc,
    path: "/cas-concrets",
    name: isFr ? "Cas concrets Axion-IA.com" : "Axion-IA.com case studies",
    description: isFr
      ? "Études de cas IA opérationnelle : industrie, juridique, retail, banque, artisanat. Résultats chiffrés, témoignages, contexte."
      : "Operational AI case studies: industry, legal, retail, banking, trades. Numerical results, testimonials, context.",
    speakable: true,
    ...(buildPrimaryImageOfPage("/cas-concrets")
      ? { extra: { primaryImageOfPage: buildPrimaryImageOfPage("/cas-concrets") } }
      : {}),
  });

  // ItemList JSON-LD — expose tous les cas concrets au crawler depuis l'index
  // (AEO/GEO 2026 : LLMs résolvent « cas clients Axion-IA.com » avec liens directs).
  const itemListJsonLd = buildItemListJsonLd({
    locale: loc,
    path: "/cas-concrets",
    name: isFr ? "Cas concrets Axion-IA.com" : "Axion-IA.com case studies",
    items: CASE_STUDIES.map((c, idx) => {
      const copy = c[loc];
      const desc = copy.excerpt;
      return {
        position: idx + 1,
        name: copy.title,
        url: `https://axion-ia.com/${loc}/cas-concrets/${c.slug}`,
        ...(desc ? { description: desc.slice(0, 200) } : {}),
      };
    }),
  });

  return (
    <>
      <Container className="border-border border-b py-3">
        <Breadcrumbs items={breadcrumbItems} />
      </Container>
      {/* HERO 2 colonnes — texte à gauche, stack de mini-cards de cas réels
          à droite (CaseStudiesHeroSchema). Aligné sur le pattern audit /
          interventions / implementation. */}
      <section className="bg-halo-warm text-fg relative pt-12 pb-20 sm:pt-14 sm:pb-24 lg:pt-16 lg:pb-28">
        <Container className="relative">
          {/* Eyebrow → pastille centrée sur la page, au-dessus de la grille. */}
          <HeroBadge className="mb-8 sm:mb-10">
            <span aria-hidden="true" className="bg-sage inline-block h-1.5 w-1.5 rounded-full" />
            {isFr ? "Cas réels · de l'artisan à la PME" : "Real cases · from artisans to SMEs"}
          </HeroBadge>
          <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14 xl:gap-16">
            {/* Colonne gauche — eyebrow + titre + description */}
            <div className="max-w-xl">
              <h1 className="text-fg display-editorial">
                {isFr ? "Ce qu'ils ont " : "What they've "}
                <span
                  className="text-terracotta mx-2 italic"
                  style={{ fontFamily: "var(--font-serif)" }}
                >
                  {isFr ? "concrètement gagné" : "actually gained"}
                </span>
              </h1>
              <p className="text-fg-soft mt-6 max-w-2xl text-lg leading-relaxed sm:text-xl">
                {isFr
                  ? "Industrie, juridique, retail, banque, artisanat. Toutes les tailles, toutes les régions, tous les budgets — résultats chiffrés et témoignages anonymisés."
                  : "Industry, legal, retail, banking, trades. All sizes, all regions, all budgets — numerical results and anonymised testimonials."}
              </p>
              {/* Pills réassurance */}
              <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2.5">
                {[
                  {
                    icon: FileText,
                    label: `${CASE_STUDIES.length} ${isFr ? "cas concrets" : "case studies"}`,
                  },
                  {
                    icon: Building2,
                    label: isFr
                      ? `${allIndustries.length} secteurs`
                      : `${allIndustries.length} industries`,
                  },
                  { icon: BarChart3, label: isFr ? "Métriques chiffrées" : "Quantified metrics" },
                  {
                    icon: ShieldCheck,
                    label: isFr ? "Témoignages anonymisés" : "Anonymised testimonials",
                  },
                ].map((pill) => {
                  const Icon = pill.icon;
                  return (
                    <li
                      key={pill.label}
                      className="text-fg-soft inline-flex items-center gap-2 text-sm"
                    >
                      <Icon
                        aria-hidden="true"
                        className="text-terracotta h-4 w-4"
                        strokeWidth={2}
                      />
                      <span>{pill.label}</span>
                    </li>
                  );
                })}
              </ul>
              {/* CTAs hero */}
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Cta href="#cas" size="lg">
                  {isFr ? "Parcourir les cas" : "Browse cases"}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Cta>
                <Cta href="/audit" variant="outline" size="lg">
                  {isFr ? "Demander un audit" : "Request an audit"}
                </Cta>
              </div>
            </div>

            {/* Colonne droite — stack de 3 mini-cards exemples */}
            <CaseStudiesHeroSchema
              isFr={isFr}
              className="hero-schema"
              ariaLabel={
                isFr
                  ? "Exemples de cas concrets : industrie, conseil & juridique, retail multi-sites — chacun avec une métrique chiffrée concrète."
                  : "Concrete case examples: manufacturing, consulting & legal, multi-site retail — each with a concrete numerical metric."
              }
            />
          </div>
        </Container>
      </section>

      {/* Pillar copy — posture cas concrets */}
      <Section eyebrow={isFr ? "Posture" : "Stance"} tone="paper">
        <Container className="max-w-3xl">
          <p className="text-fg-soft text-lg leading-relaxed">
            {isFr
              ? `Chaque cas publié ici représente une mission Axion-IA.com réellement livrée. Aucune fabrication, aucun pilote théorique. Les noms des clients sont anonymisés à leur demande, mais les chiffres, les délais et la méthode sont fidèles à la réalité du terrain. Vous y verrez des contextes très différents, de la TPE artisanale à la PME industrielle, parce que la méthode Axion-IA.com s'adapte à chaque échelle, à condition de cadrer le bon sujet. Si un cas vous parle, on peut sans doute reproduire l'approche chez vous : commencez par un audit ou par le format collectif (1 journée) pour vérifier.`
              : `Each case study here represents an Axion-IA.com engagement actually delivered. No fabrication, no theoretical pilot. Client names are anonymised on request, but the numbers, timelines and methodology mirror the real fieldwork. You'll see very different contexts — small artisan business, industrial SME, retail SME — because the Axion-IA.com method adapts to each scale, provided the right scope is framed. If a case resonates, we can probably reproduce the approach for you: start with an audit or the group format to validate.`}
          </p>
        </Container>
      </Section>

      {/* Section anti-fear — "Choisir son cas" 3 critères */}
      <Section eyebrow={isFr ? "Choisir son cas" : "Pick your case"} tone="sand">
        <Container>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle as="h2" className="flex items-center gap-2">
                  <Users className="text-terracotta h-5 w-5" aria-hidden="true" />
                  {isFr ? "Par taille" : "By size"}
                </CardTitle>
                <CardDescription>
                  {isFr
                    ? "TPE, PME, association, collectivité. Chacune a sa logique : volume, gouvernance, vélocité décision."
                    : "Small business, SME. Each has its logic: volume, governance, decision velocity."}
                </CardDescription>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle as="h2" className="flex items-center gap-2">
                  <Building2 className="text-terracotta h-5 w-5" aria-hidden="true" />
                  {isFr ? "Par secteur" : "By industry"}
                </CardTitle>
                <CardDescription>
                  {isFr
                    ? "Industrie, juridique, retail, banque, artisanat. La pression IA n'est pas la même partout."
                    : "Industry, legal, retail, banking, trades. AI pressure isn't the same everywhere."}
                </CardDescription>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle as="h2" className="flex items-center gap-2">
                  <Wallet className="text-terracotta h-5 w-5" aria-hidden="true" />
                  {isFr ? "Par budget" : "By budget"}
                </CardTitle>
                <CardDescription>
                  {/* R7 (ordre de Williams du 08/11/2026) : plus aucun prix d'offre au
                      public — formations, audits et implémentations sur devis. */}
                  {isFr
                    ? "Du format collectif d'une journée à l'implémentation, en passant par l'audit : chaque palier sur devis, ROI documenté à chaque étape."
                    : "From the one-day group format to implementation, via the audit: each tier on quote, documented ROI at every step."}
                </CardDescription>
              </CardHeader>
            </Card>
          </div>
        </Container>
      </Section>

      <Section id="cas" eyebrow={isFr ? "Filtres" : "Filters"}>
        <CaseStudiesFilterPills
          locale={loc}
          industries={allIndustries.map((ind) => ({ value: ind.toLowerCase(), label: ind }))}
          sizes={allSizes.map((s) => ({ value: s.key, label: s.label }))}
        />
      </Section>

      <CaseStudiesFilteredGrid
        locale={loc}
        cases={caseDescriptors}
        totalCount={CASE_STUDIES.length}
      />

      {/* CLOSING ILLUSTRATION — Sprint Visual Rhythm 2026 */}
      <Section tone="canvas">
        <Container className="max-w-3xl">
          <Illustration
            slot="CAS-02-mid"
            aspectRatio="16:9"
            filenameTarget="public/illustrations/cas-concrets-mid-1.avif"
            src="/illustrations/cas-concrets-mid-1.avif"
            caption={
              isFr
                ? "Collection éditoriale d'objets opérationnels — chaque cas, sa preuve"
                : "Editorial collection of operational objects — each case, its proof"
            }
            alt={
              isFr
                ? "Courbe de progression tracée à la main sur du papier quadrillé, avec une règle, un stylo et un carnet jaune"
                : "A growth curve hand-drawn on graph paper, with a ruler and pen beside it."
            }
          />
          <EditorialPhotoCredit slot="cas-concrets-mid-1" />
        </Container>
      </Section>

      <BlocAvis portee={PORTEES["cas-concrets"]} />

      <CtaBlock
        eyebrow={isFr ? "Démarrer" : "Start"}
        title={isFr ? "Devenez le prochain cas concret" : "Become the next case study"}
        description={
          isFr
            ? "Démarrez par une formation collective pour identifier vos quick-wins."
            : "Start with a group training to identify your quick-wins."
        }
        cta={
          <Cta href="/formations" size="lg">
            {isFr ? "Voir nos formations" : "See our trainings"} →
          </Cta>
        }
        tone="dark"
      />

      <JsonLd data={collectionPageJsonLd} />
      <JsonLd data={itemListJsonLd} />
      {casConcretsImagesJsonLd ? <JsonLd data={casConcretsImagesJsonLd} /> : null}
    </>
  );
}
