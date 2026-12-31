import { DateMiseAJour } from "@/components/ui/DateMiseAJour";
import { EntiteComplete } from "@/components/seo/EntiteComplete";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { InfographiesDeLaPage } from "@/components/epingles/InfographiesDeLaPage";
import { ArrowRight, ShieldCheck, Building2, Calendar, Globe2, Check, X } from "lucide-react";
import { routing, type Locale } from "@/i18n/routing";
import { Section } from "@/components/layout/Section";
import { Container } from "@/components/layout/Container";
import { HeroBadge } from "@/components/marketing/HeroBadge";
import { Cta } from "@/components/marketing/Cta";
import { TimelineBlock } from "@/components/sections/TimelineBlock";
import { TeamGrid } from "@/components/sections/TeamGrid";
import { CtaBlock } from "@/components/sections/CtaBlock";
import { AboutHeroSchema } from "@/components/sections/AboutHeroSchema";
import { FaqBlock } from "@/components/sections/FaqBlock";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Illustration } from "@/components/visual/Illustration";
import { ABOUT_TIMELINE, ABOUT_TEAM } from "@/content/transversal";
import { ABOUT_PHOTO_CREDITS } from "@/content/a-propos/about-photos";
import { UnsplashCredit } from "@/components/media/UnsplashCredit";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { Link } from "@/i18n/navigation";
import {
  buildProductMetadata,
  buildPersonJsonLd,
  buildLocalBusinessJsonLd,
  SITE_URL,
} from "@/lib/seo";
import { dateRoute } from "@/lib/seo/fraicheur";
import { sansDateDeCreation } from "@/lib/identite-sans-date-creation";
import { buildSpeakableSpecification } from "@/lib/seo/speakable-universal";
// Prix formation dérivé du SSOT (jamais hardcodé) — même entrée de gamme que la
// page /tarifs vers laquelle la réponse renvoie (audit FAQ prix 2026-07-06).
// Nom du fondateur via SSOT `FOUNDER` (displayName « Williams ») — Q/R PAA entité.
import { FOUNDER, FOUNDER_PERSON_ID } from "@/lib/brand";
import { DESCRIPTION_ENTITE_FR } from "@/content/journee-ia-commun";
import { faqItems } from "@/content/questions-reference";
// Flag divulgation OF (Qualiopi/financement) — les Q/R Qualiopi/financement ne
// sont émises QUE si la Phase B est active (elles apparaîtront automatiquement
// dès le passage du flag, sans retoucher le code). Doctrine financement respectée.
import { isQualiopiCertificationObtenue } from "@/server/qualiopi/config/flag";

import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { BlocAvis } from "@/components/reviews/BlocAvis";
import { PORTEES } from "@/lib/reviews/portees";
import { marqueInsecable } from "@/components/ui/marque-insecable";
interface Props {
  params: Promise<{ locale: string }>;
}

const TITRE_FR = "Qui est Axion-IA.com ? L’équipe, la méthode, le fondateur";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  // Refonte 2027 : version nouvelle seulement si la clé vaut « nouvelle », ou en aperçu admin (noindex).
  if (await pageNouvelle("a-propos", locale)) {
    const { metaAPropos2027 } = await import("./_v2027/meta-2027");
    return avecApercu("a-propos", await metaAPropos2027());
  }
  const meta = await buildProductMetadata({
    locale,
    path: "/a-propos",
    title: locale === "fr" ? TITRE_FR : "About · French AI company · Axion-IA.com",
    description:
      locale === "fr"
        ? `Axion-IA.com, entreprise française fondée par ${FOUNDER.fullName}. Une équipe vient dans vos locaux, chiffre vos gains et met l’IA au travail dans vos équipes.`
        : "Axion-IA.com is a French company for AI in business. Mission, team, values, timeline.",
    alternates: { fr: "/a-propos", en: "/about" },
  });
  // Titre ABSOLU en FR : « Axion IA » (sans tiret) ne déclenche pas la détection de marque de
  // `buildProductMetadata`, et le gabarit racine ajouterait « · Axion-IA.com » une seconde fois.
  return locale === "fr" ? { ...meta, title: { absolute: TITRE_FR } } : meta;
}

// ISR — la page consomme le layout partagé (bandeau + JSON-LD Qualiopi gated
// Phase B, DB-sourcés au runtime). Sans `revalidate`, la page resterait figée
// au build stub. 24h suffit (contenu evergreen).
export const revalidate = 86400;

export default async function About({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // Refonte 2027 : nouveau corps (serveur seulement) si la clé vaut « nouvelle » ou en aperçu admin. L'ancien code suit, inchangé.
  if (await pageNouvelle("a-propos", locale)) {
    const { CorpsAPropos2027 } = await import("./_v2027/Corps");
    return (
      <>
        <EntiteComplete locale={locale as Locale} />
        <CorpsAPropos2027 />
      </>
    );
  }
  const loc = locale as Locale;
  const isFr = loc === "fr";

  // Breadcrumb visuel + JSON-LD intégré (composant unique). L'item "Accueil"
  // est ajouté automatiquement par le composant.
  const breadcrumbItems = [{ href: "/a-propos", label: isFr ? "À propos" : "About" }];

  // Person JSON-LD — E-E-A-T 2026 (Will fondateur identifié auprès des
  // answer engines : Google AI Overviews + Claude.ai + Perplexity + Bing
  // Copilot citent davantage les sources qui exposent un humain identifié
  // qu'une Organization faceless).
  const personJsonLd = buildPersonJsonLd({ locale: loc });

  // LocalBusiness root — 1 SEULE émission propre sur le site, sur /a-propos
  // (Sprint Correctif P1-2 2026-05-23 — audit E2E passe 2 runtime + décision Will).
  //
  // Axion-IA.com = entreprise qui intervient partout en France (Service Area
  // Business pattern). Décision Williams du 2026-11-08 (audit harmonie n°19) :
  // aucune adresse de siège dans les données structurées publiques — pays
  // seulement ; l'adresse complète reste dans les mentions légales, les CGV,
  // le devis et le pied d'e-mail. Toutes les autres pages ville-service
  // émettent Service+areaServed (pas LocalBusiness) pour ne pas claim de bureau
  // physique dans chaque ville (anti-spam local Google). La visibilité Paris /
  // Île-de-France / France est portée par `areaServed` + les pages pSEO villes.
  //
  // ⚠️ Pas de rue, de code postal, de ville ni de région : seul `addressCountry`.
  const localBusinessRootJsonLd = buildLocalBusinessJsonLd({
    locale: loc,
    path: "/a-propos",
    name: isFr
      ? "Axion-IA.com, entreprise française de l’IA"
      : "Axion-IA.com, a French company for AI in business",
    description: isFr
      ? "Axion-IA.com est une entreprise française de l’IA. Ses collaborateurs interviennent partout en France auprès des entreprises, associations et collectivités : audits, formations, mise en place de l’IA, coaching et sites web augmentés."
      : "Axion-IA.com is a French company for AI in business, serving the whole of France — including Paris and the Île-de-France region — for businesses, non-profits and public bodies: audits, training, implementations, 1-to-1 coaching and AI-augmented websites.",
    areaServed: { type: "AdministrativeArea", name: "France" },
    address: { country: "FR" },
  });

  // AboutPage JSON-LD — wrapper sémantique de la page « À propos ». Relie la
  // page au #website (isPartOf) et à l'entité canonique #organization (about /
  // mainEntity) pour consolider le knowledge graph (Google + AI Overviews
  // rattachent la page d'autorité à l'entité Axion-IA.com). dateModified = signal
  // de fraîcheur AEO 2026.
  const aboutPageUrl = `${SITE_URL}/${loc}/a-propos`;
  const aboutPageJsonLd = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    "@id": aboutPageUrl,
    url: aboutPageUrl,
    inLanguage: loc,
    name: isFr ? "À propos d'Axion-IA.com" : "About Axion-IA.com",
    description: isFr
      ? `Axion-IA.com, entreprise française de l’IA, fondée par ${FOUNDER.fullName} : mission, collaborateurs, méthode et engagements.`
      : "Axion-IA.com, a French company for AI in business, serving the whole of France including Paris and Île-de-France: mission, team, E-E-A-T values and method.",
    dateModified: dateRoute("/a-propos"),
    isPartOf: { "@type": "WebSite", "@id": `${SITE_URL}/#website` },
    mainEntity: { "@id": `${SITE_URL}/#organization` },
    about: { "@id": `${SITE_URL}/#organization` },
    // Speakable AEO — AboutPage est un sous-type WebPage : la propriété est valide
    // ici (défaut = h1 + [itemprop=text] + .speakable, présents dans le hero).
    speakable: buildSpeakableSpecification(),
  } as const;

  // FAQ AEO / PAA — Q/R factuelles citables sur l'entité Axion-IA.com (définition,
  // siège, ancienneté, fondateur, périmètre, délai, prix, contact). Ciblent les
  // « People Also Ask » de marque + les AI Overviews. FaqBlock émet automatiquement
  // le FAQPage JSON-LD via FaqAccordion. Prix/fondateur dérivés des SSOT (jamais
  // hardcodés). Aucune allégation Qualiopi/financement ici (gatées Phase B ailleurs).
  // Divulgation OF (Qualiopi/financement) — Phase B uniquement. Les Q/R gatées
  // ci-dessous s'affichent automatiquement dès l'activation du flag.
  // Audit F13 (2026-07-25) : pilote la FAQ « certifié Qualiopi » et « finançable »,
  // donc des affirmations — exige la certification réelle, pas la visibilité.
  const ofPublic = isQualiopiCertificationObtenue();

  // Réglage `IDENTITE_SANS_DATE_CREATION_ENABLED` : allumé, la page ne dit plus l'année de
  // création (FAQ, pastille du héros, repères, parcours). Éteint : rendu inchangé.
  const sansDate = sansDateDeCreation();

  const aboutFaq = isFr
    ? [
        {
          id: "definition",
          question: "Qu'est-ce qu'Axion-IA.com ?",
          answer: DESCRIPTION_ENTITE_FR,
        },
        {
          id: "siege",
          question: "Où intervient Axion-IA.com ?",
          answer:
            "Axion-IA.com est un spécialiste français de l'IA opérationnelle, qui intervient partout en France ; en français ou en anglais — notamment à Paris et en Île-de-France — auprès des entreprises, associations et collectivités. L'adresse du siège figure dans les mentions légales.",
        },
        {
          id: "couverture-paris",
          question: "Axion-IA.com intervient-il à Paris et en Île-de-France ?",
          answer:
            "Oui. Paris et l'Île-de-France sont le premier terrain d'intervention d'Axion-IA.com : audits, formations et implémentations y sont assurés dans les arrondissements parisiens et la première couronne, aux mêmes conditions tarifaires qu'en région. Les interventions sont menées partout en France.",
        },
        sansDate
          ? {
              id: "qui-est",
              question: "Qui est Axion-IA.com ?",
              answer:
                "Axion-IA.com est une entreprise française qui aide les TPE et PME à transformer leur façon de travailler avec l'IA et les automatisations, partout en France : audits, formations, mise en place, coaching et sites web augmentés.",
            }
          : {
              id: "depuis-quand",
              question: "Depuis quand Axion-IA.com existe-t-il ?",
              answer:
                "Axion-IA.com a été fondé en 2026. La société a été créée en France pour la stabilité juridique et la proximité avec les entreprises françaises et européennes.",
            },
        {
          id: "fondateur",
          question: "Qui est le fondateur d'Axion-IA.com ?",
          answer: `Axion-IA.com a été fondée par ${FOUNDER.fullName}, son fondateur et CEO. Son parcours et son domaine d'expertise — l'IA opérationnelle pour l'entreprise — sont détaillés sur sa fiche fondateur dédiée.`,
        },
        {
          id: "perimetre",
          question: "Quel est le périmètre d'intervention d'Axion-IA.com ?",
          answer:
            "Axion-IA.com couvre les interventions IA, les audits, les implémentations en production, le coaching 1-à-1 et les sites web augmentés. Les données sont hébergées dans l'Union européenne (Hetzner Frankfurt).",
        },
        {
          id: "delai-reponse",
          question: "Qui répond aux demandes envoyées à Axion-IA.com ?",
          answer:
            "Chaque demande de devis ou de contact est lue et traitée par un membre de notre équipe, jamais par un robot, sans engagement.",
        },
        ...faqItems(["ref-formation-prix"]).map(({ id, question, answer }) => ({
          id,
          question,
          answer,
        })),
        {
          id: "contact",
          question: "Comment contacter Axion-IA.com ?",
          answer:
            "Le plus simple est de passer par la page Contact : un formulaire unique couvre les devis, audits, formations, implémentations, 1-à-1 et partenariats, avec une réponse humaine. Vous pouvez aussi réserver directement un échange gratuit et sans engagement, en visio ou par téléphone.",
        },
        // Q/R Qualiopi / financement — émises UNIQUEMENT en Phase B (flag OF).
        // Doctrine financement : jamais de CPF, jamais « 100 % / gratuit »,
        // jamais de numéro de certificat ; uniquement OPCO / France Travail,
        // « prise en charge possible selon votre situation ».
        ...(ofPublic
          ? [
              {
                id: "qualiopi",
                question: "Axion-IA.com est-il un organisme de formation certifié Qualiopi ?",
                answer:
                  "Oui. Axion-IA.com est un organisme de formation certifié Qualiopi au titre des actions de formation. Cette certification atteste de la qualité du processus de formation et conditionne l'accès aux financements publics et mutualisés (OPCO, France Travail).",
              },
              {
                id: "financement",
                question:
                  "Les formations IA d'Axion-IA.com sont-elles finançables (OPCO, France Travail) ?",
                answer:
                  "Selon votre situation, une formation IA peut être prise en charge, en tout ou partie, par votre OPCO (salariés) ou par France Travail (demandeurs d'emploi). Axion-IA.com étudie votre éligibilité et monte le dossier avec vous, partout en France. Le versement dépend de l'accord de l'organisme financeur.",
              },
            ]
          : []),
      ]
    : [
        {
          id: "definition",
          question: "What is Axion-IA.com?",
          answer:
            "Axion-IA.com is a French company for AI in business. It supports businesses, non-profits and public bodies on AI audits, training, production AI implementation, 1-to-1 coaching and AI-augmented websites, with a focus on concrete, measurable results.",
        },
        {
          id: "siege",
          question: "Where does Axion-IA.com operate?",
          answer:
            "Axion-IA.com is a French company for AI in business, serving the whole of France, in French or English — including Paris and the Île-de-France region — for businesses, non-profits and public bodies. The registered address is given in the legal notice.",
        },
        {
          id: "couverture-paris",
          question: "Does Axion-IA.com operate in Paris and the Île-de-France region?",
          answer:
            "Yes. Paris and Greater Paris are Axion-IA.com's primary engagement ground: audits, training and implementations are delivered in the Paris arrondissements and inner suburbs, on the same pricing terms as the rest of the country. Engagements are run across France.",
        },
        sansDate
          ? {
              id: "qui-est",
              question: "Who is Axion-IA.com?",
              answer:
                "Axion-IA.com is a French company that helps small and medium-sized businesses transform the way they work with AI and automation, across France: audits, training, implementation, coaching and AI-augmented websites.",
            }
          : {
              id: "depuis-quand",
              question: "How long has Axion-IA.com existed?",
              answer:
                "Axion-IA.com was founded in 2026. The consultancy was created in France for legal stability and proximity to French and European companies.",
            },
        {
          id: "fondateur",
          question: "Who founded Axion-IA.com?",
          answer: `Axion-IA.com was founded by ${FOUNDER.fullName}, its founder and CEO. His background and area of expertise — operational AI for businesses — are detailed on his dedicated founder page.`,
        },
        {
          id: "perimetre",
          question: "What is Axion-IA.com's scope of work?",
          answer:
            "Axion-IA.com covers AI sessions, audits, production implementations, 1-to-1 coaching and AI-augmented websites. Data is hosted in the European Union (Hetzner Frankfurt).",
        },
        {
          id: "delai-reponse",
          question: "Who answers requests sent to Axion-IA.com?",
          answer:
            "Every quote or contact request is read and handled by a member of our team, never by a bot, with no commitment.",
        },
        {
          id: "prix-formation-ia",
          question: "How much does corporate AI training cost?",
          answer:
            "Corporate AI training is quoted per group: the price depends on duration (4 h to 2 days), format and number of participants. The precise written quote is built after a call about your context, and dates are chosen with you.",
        },
        {
          id: "contact",
          question: "How do I contact Axion-IA.com?",
          answer:
            "The simplest way is the Contact page: a single form covers quotes, audits, training, implementations, 1-to-1 and partnerships, with a human reply. You can also book a discovery call directly.",
        },
        // Qualiopi / funding Q&A — emitted ONLY in Phase B (OF flag). Funding
        // doctrine: never CPF, never "100% / free", never a certificate number;
        // only OPCO / France Travail, "coverage possible depending on your situation".
        ...(ofPublic
          ? [
              {
                id: "qualiopi",
                question: "Is Axion-IA.com a Qualiopi-certified training provider?",
                answer:
                  "Yes. Axion-IA.com is a Qualiopi-certified training provider for training actions. This certification attests to the quality of the training process and is a prerequisite for access to public and pooled funding (OPCO, France Travail).",
              },
              {
                id: "financement",
                question: "Can Axion-IA.com's AI trainings be funded (OPCO, France Travail)?",
                answer:
                  "Depending on your situation, an AI training may be covered, in whole or in part, by your OPCO (for employees) or by France Travail (for jobseekers). Axion-IA.com reviews your eligibility and builds the file with you, across France. Payment depends on the funding body's approval.",
              },
            ]
          : []),
      ];

  return (
    <>
      <Container className="border-border flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b py-3">
        <Breadcrumbs items={breadcrumbItems} />
        <DateMiseAJour iso={dateRoute("/a-propos")} locale={locale} />
      </Container>

      {/* HERO 2-col custom — texte à gauche, AboutHeroSchema à droite */}
      <section className="bg-halo-warm text-fg relative pt-12 pb-20 sm:pt-14 sm:pb-24 lg:pt-16 lg:pb-28">
        <Container className="relative">
          {/* Eyebrow → pastille centrée sur la page, au-dessus de la grille. */}
          <HeroBadge className="mb-8 sm:mb-10">
            <span
              aria-hidden="true"
              className="bg-terracotta inline-block h-1.5 w-1.5 rounded-full"
            />
            {isFr ? "À propos" : "About"}
          </HeroBadge>
          <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14 xl:gap-16">
            <div className="max-w-xl">
              <h1 className="display-editorial text-fg">
                {marqueInsecable(isFr ? "Axion-IA.com, entreprise française " : "Operational AI ")}
                <span
                  className="text-terracotta italic"
                  style={{ fontFamily: "var(--font-serif)" }}
                >
                  {isFr ? "de l’IA" : "consultancy"}
                </span>
              </h1>
              <p className="text-fg-soft mt-6 max-w-2xl text-lg leading-relaxed sm:text-xl">
                {isFr
                  ? `Axion-IA.com est une entreprise française fondée par ${FOUNDER.fullName}. Ses collaborateurs aident les dirigeants à passer à l’IA avec un vrai plan. Le point de départ est souvent la Journée IA : ils viennent dans vos locaux, regardent comment vous travaillez, puis chiffrent vos gains dans un rapport. Partout en France.`
                  : "AI that reaches production and delivers measurable ROI — not one more demo. We identify your use cases, prove them on your real data, then deploy them inside your processes. EU hosting, documented method, actionable deliverables."}
              </p>
              {/* Pills réassurance */}
              <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2.5">
                {[
                  {
                    icon: Building2,
                    label: isFr ? "Axion-IA.com · Europe" : "Axion-IA.com · Europe",
                  },
                  { icon: ShieldCheck, label: isFr ? "Hébergement UE" : "EU hosting" },
                  ...(sansDate
                    ? []
                    : [{ icon: Calendar, label: isFr ? "Fondé 2026" : "Founded 2026" }]),
                  { icon: Globe2, label: isFr ? "FR · EN · UE" : "FR · EN · EU" },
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
                <Cta href="/formations" size="lg">
                  {isFr ? "Voir nos formations" : "See our trainings"}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Cta>
                <Cta href="/audit" variant="outline" size="lg">
                  {isFr ? "Demander un audit" : "Request an audit"}
                </Cta>
              </div>
            </div>
            <AboutHeroSchema
              isFr={isFr}
              className="hero-schema"
              ariaLabel={
                isFr
                  ? "Schéma : doctrine Axion-IA.com en 3 piliers — opérationnel d'abord, ROI mesurable, souveraineté UE."
                  : "Diagram: Axion-IA.com doctrine in 3 pillars — operational first, measurable ROI, EU sovereignty."
              }
            />
          </div>
        </Container>
      </section>

      {/* Pourquoi Axion-IA.com — comparaison visuelle « promesses du marché » vs
         « méthode Axion-IA.com ». Casse le pavé de texte en 2 colonnes contrastées. */}
      <Section eyebrow={isFr ? "Pourquoi Axion-IA.com" : "Why Axion-IA.com"} tone="paper">
        <Container className="max-w-5xl">
          <p className="text-fg mx-auto max-w-3xl text-center text-2xl leading-snug font-medium tracking-tight sm:text-3xl">
            {isFr ? (
              <>
                Le marché de l&apos;IA d&apos;entreprise est saturé de promesses non tenues.{" "}
                <span
                  className="text-terracotta italic"
                  style={{ fontFamily: "var(--font-serif)" }}
                >
                  Nous prenons le contre-pied.
                </span>
              </>
            ) : (
              <>
                The enterprise AI market is saturated with broken promises.{" "}
                <span
                  className="text-terracotta italic"
                  style={{ fontFamily: "var(--font-serif)" }}
                >
                  We take the opposite stance.
                </span>
              </>
            )}
          </p>

          <div className="mt-12 grid gap-6 lg:grid-cols-2 lg:gap-8">
            {/* Colonne « ce que le marché fait » — ton éteint, X */}
            <div className="border-border bg-bg/40 rounded-2xl border border-dashed p-7 sm:p-8">
              <p className="text-fg-muted text-[12px] font-semibold tracking-[0.16em] uppercase">
                {isFr ? "Les promesses du marché" : "The market's promises"}
              </p>
              <ul className="mt-6 space-y-5" role="list">
                {(isFr
                  ? [
                      "Des pilotes qui ne passent jamais en production.",
                      "Des démos époustouflantes sur des données fabriquées.",
                      "Des factures longues comme un bras, sans ROI mesurable.",
                    ]
                  : [
                      "Pilots that never reach production.",
                      "Stunning demos built on fabricated data.",
                      "Long invoices, with no measurable ROI.",
                    ]
                ).map((item) => (
                  <li key={item} className="flex items-start gap-3.5">
                    <span
                      aria-hidden="true"
                      className="border-border text-fg-muted mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </span>
                    <span className="text-fg-soft decoration-fg-muted/40 text-[15px] leading-snug line-through">
                      {item}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Colonne « ce qu'Axion-IA.com fait » — accent terracotta, Check */}
            <div className="border-terracotta/40 bg-paper shadow-card rounded-2xl border-2 p-7 sm:p-8">
              <p className="text-terracotta text-[12px] font-semibold tracking-[0.16em] uppercase">
                {isFr ? "La méthode Axion-IA.com" : "The Axion-IA.com method"}
              </p>
              <ul className="mt-6 space-y-5" role="list">
                {(isFr
                  ? [
                      "Aucune intervention sans démonstration sur vos données réelles.",
                      "Aucun devis sans plan d'action chiffré et priorisé.",
                      "Aucun déploiement sans code et documentation remis.",
                    ]
                  : [
                      "No engagement without a live demo on your real data.",
                      "No quote without a costed, prioritised action plan.",
                      "No deployment without code and documentation handed over.",
                    ]
                ).map((item) => (
                  <li key={item} className="flex items-start gap-3.5">
                    <span
                      aria-hidden="true"
                      className="bg-terracotta-soft text-terracotta mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </span>
                    <span className="text-fg text-[15px] leading-snug font-medium">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <p className="text-fg-soft mx-auto mt-10 max-w-3xl text-center text-base leading-relaxed">
            {isFr
              ? "Être opérationnel, ça veut dire une chose : on travaille dans vos process, pas à côté. Notre siège est en France, choisi pour la stabilité juridique et la proximité avec les entreprises françaises et européennes."
              : "Being operational means one thing: we work inside your processes, not next to them. Our head office is in France, chosen for legal stability and proximity to French and European companies."}
          </p>
        </Container>
      </Section>

      {/* Proof — chiffres clés */}
      <Section eyebrow={isFr ? "Repères" : "Key figures"} tone="sand">
        <Container>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[
              sansDate
                ? {
                    figure: "France",
                    label: isFr ? "Partout en France" : "Across France",
                    detail: isFr
                      ? "Nous venons dans vos locaux, à Paris comme en région."
                      : "We come to your premises, in Paris and in every region.",
                  }
                : {
                    figure: "2026",
                    label: isFr ? "Fondée 2026" : "Founded 2026",
                    detail: isFr
                      ? "Spécialiste français de l'IA, fondé en 2026."
                      : "French AI consultancy founded in 2026.",
                  },
              {
                figure: "100 %",
                label: isFr ? "Hébergement UE" : "EU hosting",
                detail: isFr
                  ? "Données stockées sur Hetzner Frankfurt."
                  : "Data hosted on Hetzner Frankfurt.",
              },
              {
                figure: isFr ? "100 %" : "100%",
                label: isFr ? "Réponse humaine" : "Human reply",
                detail: isFr
                  ? "Chaque message est lu par un humain."
                  : "Every message is read by a human.",
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="border-border bg-paper shadow-subtle rounded-2xl border p-6"
              >
                <p
                  className="text-terracotta text-4xl leading-none font-medium tracking-tight"
                  style={{ fontFamily: "var(--font-serif)" }}
                >
                  {stat.figure}
                </p>
                <p className="text-fg mt-3 text-sm font-semibold tracking-tight">{stat.label}</p>
                <p className="text-fg-soft mt-1.5 text-sm leading-snug">{stat.detail}</p>
              </div>
            ))}
          </div>
        </Container>
      </Section>

      {/* Le parcours ne porte qu'un repère, l'année de création : sans date, la section entière sort. */}
      {sansDate ? null : (
        <Section eyebrow={isFr ? "Parcours" : "Timeline"}>
          <Container className="max-w-3xl">
            <TimelineBlock
              events={ABOUT_TIMELINE.map((e) => ({
                id: e.id,
                date: e.date,
                title: e[loc].title,
                description: e[loc].description,
              }))}
            />
          </Container>
        </Section>
      )}

      <Section eyebrow={isFr ? "Équipe" : "Team"}>
        <TeamGrid
          members={ABOUT_TEAM.map((m) => ({
            id: m.id,
            name: m[loc].name,
            role: m[loc].role,
            bio: m[loc].bio,
            // Photo réelle du fondateur sur la carte Will.
            ...(m.id === "will"
              ? {
                  photoUrl: "/illustrations/axion-ia-williams-jullin-fondateur-portrait.avif",
                  photoAlt: isFr
                    ? `Portrait de ${FOUNDER.fullName}, fondateur d'Axion-IA.com`
                    : `Portrait of ${FOUNDER.fullName}, founder of Axion-IA.com`,
                  // La fiche d'entité du fondateur n'est servie qu'en FR
                  // (`/equipe/[slug]` → `notFound()` hors FR) : pas de lien en EN,
                  // plutôt qu'un lien vers une page qui n'existe pas.
                  ...(isFr
                    ? {
                        href: FOUNDER.pagePath,
                        hrefLabel: `Le parcours de ${FOUNDER.displayName}`,
                      }
                    : {}),
                }
              : {}),
          }))}
        />
        {isFr ? (
          <Container className="max-w-5xl">
            <p className="mt-8 text-base">
              <Link
                href="/equipe"
                className="text-terracotta font-semibold underline underline-offset-4"
              >
                Toute l’équipe d’Axion-IA.com, fondée par {FOUNDER.fullName}
              </Link>
            </p>
          </Container>
        ) : null}
      </Section>

      {/* Infographies reçues pour cette page — après la carte de Williams (section « Équipe »). */}
      <InfographiesDeLaPage chemin="/fr/a-propos" locale={loc} />

      <Section eyebrow={isFr ? "Valeurs" : "Values"}>
        <Container className="max-w-5xl">
          <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-14">
            <div className="text-fg space-y-6 text-lg leading-relaxed">
              <p>
                <strong>{isFr ? "Opérationnel d'abord." : "Operational first."}</strong>{" "}
                {isFr
                  ? "Aucune intervention sans démonstration sur vos données réelles."
                  : "No engagement without a live demo on your real data."}
              </p>
              <p>
                <strong>{isFr ? "ROI mesurable." : "Measurable ROI."}</strong>{" "}
                {isFr ? "Plan d'action chiffré et priorisé." : "Costed, prioritised action plan."}
              </p>
              <p>
                <strong>{isFr ? "Souveraineté." : "Sovereignty."}</strong>{" "}
                {isFr
                  ? "Hébergement UE par défaut, modèles open-source quand pertinent."
                  : "EU hosting by default, open-source models when relevant."}
              </p>
            </div>
            <div>
              <Illustration
                slot="APROPOS-02-mid"
                src="/illustrations/a-propos/valeurs.avif"
                aspectRatio="1:1"
                filenameTarget="public/illustrations/a-propos/valeurs.avif"
                caption={
                  isFr
                    ? "La précision opérationnelle d'Axion-IA.com."
                    : "Axion-IA.com's operational precision."
                }
                alt={
                  isFr
                    ? "Un homme casque audio sur les oreilles, penché sur une table, dessine un schéma au stylo sur une grande feuille"
                    : "A maker at work, headphones on, sketching a diagram — Axion-IA.com's operational precision."
                }
              />
              <UnsplashCredit
                photographerName={ABOUT_PHOTO_CREDITS.valeurs?.photographer}
                photographerUrl={ABOUT_PHOTO_CREDITS.valeurs?.photographerUrl}
              />
            </div>
          </div>
          <p className="text-fg-soft mt-10 text-base leading-relaxed">
            {isFr
              ? "Axion-IA.com compte aussi des collaboratrices et collaborateurs qui présentent la Journée IA aux dirigeants qu'ils connaissent. "
              : "Axion-IA.com also counts team members who introduce the AI Day to business owners they know. "}
            <Link
              href={"/devenir-commercial-ia" as never}
              className="text-terracotta font-semibold underline underline-offset-4"
            >
              {isFr ? "Rejoindre l'équipe d'Axion-IA.com" : "Join the Axion-IA.com team"}
            </Link>
            .
          </p>
        </Container>
      </Section>

      <Section tone="canvas">
        <Container className="max-w-3xl">
          <h2
            className="text-fg text-center text-3xl leading-tight font-medium tracking-tight sm:text-4xl"
            style={{ fontFamily: "var(--font-serif)" }}
          >
            {isFr ? (
              <>
                Une méthode, <span className="text-terracotta italic">pas une promesse.</span>
              </>
            ) : (
              <>
                A method, <span className="text-terracotta italic">not a promise.</span>
              </>
            )}
          </h2>
          <p className="text-fg-soft mx-auto mt-4 max-w-2xl text-center text-lg leading-relaxed">
            {isFr
              ? "Chaque mission suit le même fil : cadrage, démonstration sur vos données, déploiement. Vous voyez le résultat avant de vous engager."
              : "Every engagement follows the same thread: scoping, a demo on your data, deployment. You see the result before you commit."}
          </p>
          <div className="mt-10">
            <Illustration
              slot="APROPOS-03-closing"
              src="/illustrations/a-propos/closing.avif"
              aspectRatio="16:9"
              filenameTarget="public/illustrations/a-propos/closing.avif"
              caption={
                isFr
                  ? "Une équipe réunie autour d'un ordinateur portable, au travail."
                  : "A team gathered around a laptop, at work."
              }
              alt={
                isFr
                  ? "Plusieurs collègues penchés ensemble sur un ordinateur portable dans un bureau lumineux, l'air détendu"
                  : "A team gathered around laptops in a bright office — an operational AI consultancy at work."
              }
            />
            <UnsplashCredit
              photographerName={ABOUT_PHOTO_CREDITS.closing?.photographer}
              photographerUrl={ABOUT_PHOTO_CREDITS.closing?.photographerUrl}
            />
          </div>
        </Container>
      </Section>

      {/* FAQ AEO — entité Axion-IA.com (siège, ancienneté, périmètre) + FAQPage
         JSON-LD auto via FaqAccordion.

         `faqAuthorId` : sans lui, la factory `buildFaqJsonLd` crédite la persona
         éditoriale par défaut. Ces réponses parlent du siège, de
         l'ancienneté et du périmètre de l'entreprise, signées par son fondateur —
         les attribuer à une persona générée détruit exactement le signal
         E-E-A-T que la page « À propos » existe pour poser. */}
      <FaqBlock
        tone="canvas"
        faqAuthorId={FOUNDER_PERSON_ID}
        eyebrow="FAQ"
        title={isFr ? "Questions sur" : "Questions about"}
        titleEm="Axion-IA.com"
        description={
          sansDate
            ? isFr
              ? "Siège, périmètre, délai de réponse — l'essentiel sur Axion-IA.com."
              : "Head office, scope, response time — the essentials about the consultancy."
            : isFr
              ? "Siège, ancienneté, périmètre, délai de réponse — l'essentiel sur Axion-IA.com."
              : "Head office, history, scope, response time — the essentials about the consultancy."
        }
        items={aboutFaq}
      />

      <BlocAvis portee={PORTEES["a-propos"]} />

      <CtaBlock
        eyebrow={isFr ? "Démarrer" : "Start"}
        title={
          isFr ? "Démarrons par une intervention concrète" : "Let's start with a concrete session"
        }
        description={
          isFr
            ? `Le format collectif (1 journée) est conçu pour démarrer vite, sans pré-requis IA.`
            : `The group format (one day) is designed to start fast, with no AI prerequisites.`
        }
        cta={
          <Cta href="/formations" size="lg">
            {isFr ? "Voir nos formations" : "See our trainings"} →
          </Cta>
        }
        tone="dark"
      />

      <EntiteComplete locale={locale as Locale} />
      <JsonLd data={aboutPageJsonLd} scriptId="jsonld-axion-ia-aboutpage" />
      <JsonLd data={personJsonLd} />
      <JsonLd data={localBusinessRootJsonLd} scriptId="jsonld-axion-ia-root-localbusiness" />
    </>
  );
}
