/**
 * Page /transparence — Hub IA Act EU 2026 (méta-cert AGENT 20 P0-2).
 *
 * Consolide la doctrine éparse :
 *  - `/equipe/williams` — fiche de l’auteur signataire des articles
 *  - `/politique-confidentialite` §IA générative — base légale + droits RGPD art. 21
 *  - `/sous-processeurs` — liste exhaustive providers IA + DPA + cadre transfert
 *
 * Classification AI Act EU 2024/1689 :
 *  - Art. 50 (transparency) — applicable : factory de contenu éditorial IA-assisté
 *  - Art. 52 (high-risk) — NON applicable : marketing B2B ≠ système haut-risque
 *  - Art. 53 (general-purpose AI) — downstream user (consommateur de GPT-4o, Claude,
 *    Perplexity Sonar) — listés sur /sous-processeurs avec DPA + SCC
 *  - Art. 26 (FRIA) — NON applicable
 *
 * Pas de DB, full server component, ISR statique 1j. Cf. ADR 0024.
 *
 * JSON-LD : WebPage (publisher Organization + datePublished + dateModified
 * date réelle de la route (`dateRoute`) + speakable h1/FAQ) + FAQPage (via FaqAccordion). Lien retour
 * symétrique vers /charte-editoriale.
 */

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { Sparkles, ShieldCheck, FileText, Users } from "lucide-react";
import { routing, type Locale } from "@/i18n/routing";
import { textesPagesIa } from "@/content/visio-annonce-textes";
import { Section } from "@/components/layout/Section";
import { Container } from "@/components/layout/Container";
import { Cta } from "@/components/marketing/Cta";
import { CtaBlock } from "@/components/sections/CtaBlock";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { Link } from "@/i18n/navigation";
import { FaqAccordion } from "@/components/marketing/FaqAccordion";
import { buildProductMetadata, buildWebPageJsonLd } from "@/lib/seo";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";

interface Props {
  params: Promise<{ locale: string }>;
}

// Notice de l'enregistrement des visios : le texte suit la variable
// `COMPTES_RENDUS_VISIO_ETAT` (`src/server/visio/visio-annonce.ts`), lue au
// runtime. Page calculée à chaque visite, jamais figée au build.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  // Refonte 2027 : version nouvelle seulement si la clé vaut « nouvelle », ou en aperçu admin (noindex).
  if (await pageNouvelle("transparence", locale)) {
    const { metaTransparence2027 } = await import("./_v2027/meta-2027");
    return avecApercu("transparence", await metaTransparence2027());
  }
  const isFr = locale === "fr";
  return buildProductMetadata({
    locale,
    path: isFr ? "/transparence" : "/transparency",
    title: isFr
      ? "Transparence sur l’usage de l’IA"
      : "AI transparency — EU AI Act art. 50 · Axion-IA.com",
    description: isFr
      ? "Contenus IA-assistés d'Axion-IA.com : transparence AI Act EU 2024/1689, signature de l'auteur, sous-processeurs IA, droits RGPD."
      : "Axion-IA.com AI-assisted content: transparency under EU AI Act 2024/1689, author byline, AI sub-processors, GDPR rights.",
    alternates: { fr: "/transparence", en: "/transparency" },
  });
}

export default async function TransparencePage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // Refonte 2027 : nouveau corps (serveur seulement) si la clé vaut « nouvelle » ou en aperçu admin. L'ancien code suit, inchangé.
  if (await pageNouvelle("transparence", locale)) {
    const { CorpsTransparence2027 } = await import("./_v2027/Corps");
    return <CorpsTransparence2027 />;
  }
  const isFr = locale === "fr";

  const breadcrumbItems = [
    {
      href: isFr ? "/transparence" : "/transparency",
      label: isFr ? "Transparence IA" : "AI transparency",
    },
  ];

  const headline = isFr ? "Transparence IA générative" : "Generative AI transparency";
  const tagline = isFr
    ? "Conforme à l'article 50 du Règlement européen sur l'IA (AI Act 2024/1689)."
    : "Compliant with article 50 of the EU AI Act (Regulation 2024/1689).";

  const sections = [
    {
      icon: Sparkles,
      title: isFr ? "Contenus IA-assistés" : "AI-assisted content",
      body: isFr
        ? "Une partie des contenus éditoriaux du site (articles signés Williams Jullin, fiches villes, FAQ, guides) est rédigée avec l'aide de modèles d'IA (OpenAI GPT-4o pour la rédaction, Perplexity Sonar pour la vérification factuelle). Chaque contenu passe ensuite par des contrôles AUTOMATISÉS avant publication — vérification factuelle, contrôle éditorial et alignement doctrine, sans relecture humaine systématique."
        : "Part of the site's editorial content (articles signed by Williams Jullin, city pages, FAQs, guides) is written with the help of AI models (OpenAI GPT-4o for drafting, Perplexity Sonar for fact-checking). Each piece then goes through AUTOMATED checks before publication — fact-checking, editorial control and doctrine alignment, without systematic human review.",
      links: [
        {
          href: "/equipe/williams",
          label: isFr
            ? "Williams Jullin, auteur signataire des articles"
            : "Williams Jullin, signing author of the articles",
        },
      ],
    },
    {
      icon: Sparkles,
      title: isFr ? "Auteur signataire — détail éditorial" : "Signing author — editorial detail",
      body: isFr
        ? "Williams Jullin, fondateur d'Axion-IA.com, est l'auteur signataire des articles du site ; sa fiche est publiée sur /equipe/williams. La voix éditoriale des contenus est codifiée en SSOT versionné dans le repo : ton consultatif, accessible mais rigoureux, première personne du pluriel privilégiée. Sources prioritaires : INSEE, DARES, BPI France, France Num, ANSSI, CNIL, AI Act EUR-Lex. Vocabulaire canonique : « IA » (pas « AI »), « Machine Learning (ML) ». Mots interdits : « révolutionner », « disruptif », « next-gen », « game-changer », « magique », « révolutionnaire », « garanti ». Aucun prix en dur, aucun délai chiffré, aucun numéro de téléphone — contact@axion-ia.com uniquement. Cette voix est injectée dans le system prompt de chacun des 9 générateurs (blog-article, blog-from-keywords, blog-from-title, blog-from-rss, comparison, faq-standalone, guide-pilier, landing-ville, qa-derived) et fait l'objet d'un test de couverture vitest qui interdit toute régression silencieuse."
        : "Williams Jullin, founder of Axion-IA.com, is the signing author of the site's articles; his profile is published at /equipe/williams. The editorial voice of the content is codified in a versioned SSOT in the repository: consultative tone, accessible yet rigorous, first-person plural preferred. Priority sources: INSEE, DARES, BPI France, France Num, ANSSI, CNIL, AI Act EUR-Lex. Canonical vocabulary: « IA » (not « AI »), « Machine Learning (ML) ». Forbidden words: « revolutionize », « disruptive », « next-gen », « game-changer », « magical », « guaranteed ». No hardcoded prices, no quantified delays, no phone number — contact@axion-ia.com only. This voice is injected into the system prompt of each of the 9 generators and is covered by a vitest test that prevents silent regressions.",
      links: [
        {
          href: "/equipe/williams",
          label: isFr ? "Fiche de Williams Jullin" : "Williams Jullin profile",
        },
      ],
    },
    {
      icon: Users,
      title: isFr ? "Sous-processeurs IA" : "AI sub-processors",
      // Chantier visio (PR 8, T12) — bascule avec l'annonce de l'enregistrement.
      body: textesPagesIa(isFr ? "fr" : "en").trSousProcesseurs,
      links: [
        {
          href: "/sous-processeurs",
          label: isFr ? "Liste complète des sous-processeurs" : "Full sub-processors list",
        },
      ],
    },
    {
      icon: ShieldCheck,
      title: isFr ? "Classification AI Act" : "AI Act classification",
      body: isFr
        ? "Axion-IA.com opère un usage marketing B2B de l'IA générative — pas un système à haut risque au sens de l'art. 52 AI Act EU. Position downstream user de modèles à usage général (art. 53). Aucune décision automatisée affectant des droits fondamentaux (art. 26 FRIA non applicable). Documentation complète : ADR 0024."
        : "Axion-IA.com operates a B2B marketing use of generative AI — not a high-risk system under EU AI Act art. 52. Downstream user position of general-purpose AI models (art. 53). No automated decision-making affecting fundamental rights (art. 26 FRIA not applicable). Full documentation: ADR 0024.",
      links: [],
    },
    {
      icon: FileText,
      title: isFr ? "Vos droits RGPD" : "Your GDPR rights",
      body: isFr
        ? `Vous pouvez vous opposer à tout traitement de vos données par un modèle IA (RGPD art. 21) en écrivant à contact@axion-ia.com. ${textesPagesIa("fr").trDroitsIa} Droits d'accès, rectification, effacement, opposition, portabilité, limitation garantis — autorité de contrôle compétente : CNIL (France).`
        : `You may object to any processing of your data by an AI model (GDPR art. 21) by writing to contact@axion-ia.com. ${textesPagesIa("en").trDroitsIa} Rights of access, rectification, erasure, objection, portability, restriction guaranteed — competent supervisory authority: CNIL (France).`,
      links: [
        {
          href: "/politique-confidentialite",
          label: isFr ? "Politique de confidentialité complète" : "Full privacy policy",
        },
        {
          href: "/mes-donnees",
          label: isFr ? "Self-service mes données" : "My data self-service",
        },
      ],
    },
  ];

  // FAQ AEO (conformité IA Act / RGPD) — questions idéales pour citation IA :
  // « mes données dans un LLM ? », « AI Act ? », « droits RGPD ? » → /mes-donnees.
  const faqItems = isFr
    ? [
        {
          id: "donnees-llm",
          question: "Mes données vont-elles dans un LLM ?",
          answer: textesPagesIa("fr").trFaqLlm,
        },
        {
          id: "ai-act",
          question: "Êtes-vous concernés par l'AI Act ?",
          answer:
            "Oui, au titre de l'article 50 (transparence) : nos contenus éditoriaux IA-assistés sont divulgués comme tels. Nous ne sommes pas un système à haut risque (art. 52) et opérons en downstream user de modèles à usage général (art. 53). Détail : ADR 0024.",
        },
        {
          id: "droits-rgpd",
          question: "Comment exercer mes droits RGPD ?",
          answer:
            "Via notre self-service « mes données » ou en écrivant à contact@axion-ia.com. Vous disposez des droits d'accès, rectification, effacement, opposition, portabilité et limitation. Autorité de contrôle compétente : la CNIL (France).",
        },
        {
          id: "supervision-humaine",
          question: "Les contenus IA sont-ils relus par un humain ?",
          // 🔴 F62 — la réponse était « Oui ». Le worker de publication porte
          // pourtant « décision Will "full auto" — publication automatique de
          // TOUS les types de contenu, SANS relecture humaine ». Répondre oui à
          // cette question précise, sur une page dédiée à la transparence,
          // était l'écart le plus difficile à défendre de tout l'audit.
          answer:
            "Pas systématiquement. Chaque contenu passe par des contrôles automatisés avant publication (contrôle éditorial et alignement avec notre charte) ; les chiffres sont ensuite vérifiés par un modèle tiers après la mise en ligne. Une relecture humaine intervient lorsque ces contrôles bloquent un contenu, et sur signalement, mais elle n'est pas systématique sur l'ensemble de la production. Vous pouvez nous signaler toute erreur à contact@axion-ia.com : nous corrigeons sous 5 jours ouvrés.",
        },
      ]
    : [
        {
          id: "donnees-llm",
          question: "Does my data go into an LLM?",
          answer: textesPagesIa("en").trFaqLlm,
        },
        {
          id: "ai-act",
          question: "Are you subject to the EU AI Act?",
          answer:
            "Yes, under article 50 (transparency): our AI-assisted editorial content is disclosed as such. We are not a high-risk system (art. 52) and operate as a downstream user of general-purpose models (art. 53). Details: ADR 0024.",
        },
        {
          id: "droits-rgpd",
          question: "How do I exercise my GDPR rights?",
          answer:
            "Via our « my data » self-service or by writing to contact@axion-ia.com. You have rights of access, rectification, erasure, objection, portability and restriction. Competent supervisory authority: the CNIL (France).",
        },
        {
          id: "supervision-humaine",
          question: "Is AI content reviewed by a human?",
          answer:
            "Not systematically. Every AI-assisted content piece (signed by Williams Jullin) goes through automated checks before publication (editorial review and alignment with our editorial policy); figures are then fact-checked by a third-party model after it goes live. Human review applies when those checks block a piece, and when an error is reported, but it is not systematic across all production.",
        },
      ];

  // Aligné sur /charte-editoriale : publisher Organization (défaut factory) +
  // dates (freshness AEO). datePublished = création du hub (ADR 0024) ;
  // dateModified calculé par la fabrique depuis `path` (même source que le sitemap). isPartOf #website = défaut factory.
  const webPageJsonLd = buildWebPageJsonLd({
    locale: locale as Locale,
    path: isFr ? "/transparence" : "/transparency",
    name: headline,
    description: tagline,
    inLanguage: isFr ? "fr-FR" : "en-US",
    datePublished: "2026-05-18",
    about: {
      "@type": "Thing",
      name: "EU AI Act 2024/1689 transparency",
    },
    // Speakable AEO — cible le H1 (toujours présent) + les questions FAQ
    // (sélecteur data-faq-q émis par FaqAccordion). Voice assistants + Perplexity.
    speakable: {
      selectors: ["h1", "[data-faq-q]"],
    },
  });

  return (
    <>
      <Container className="border-border border-b py-3">
        <Breadcrumbs items={breadcrumbItems} />
      </Container>

      <Section
        titleAs="h1"
        eyebrow={isFr ? "AI Act EU art. 50" : "EU AI Act art. 50"}
        title={headline}
        description={tagline}
      />

      <Section>
        <Container className="grid max-w-4xl gap-8 sm:gap-10">
          {sections.map((s) => {
            const Icon = s.icon;
            return (
              <article key={s.title} className="flex gap-5 sm:gap-6">
                <Icon
                  aria-hidden="true"
                  className="text-terracotta mt-1 h-6 w-6 shrink-0"
                  strokeWidth={1.75}
                />
                <div className="flex flex-col gap-3">
                  <h2 className="text-fg text-xl font-semibold tracking-tight sm:text-2xl">
                    {s.title}
                  </h2>
                  <p className="text-fg-soft text-[15px] leading-relaxed sm:text-base">{s.body}</p>
                  {s.links.length > 0 ? (
                    <ul className="mt-1 flex flex-col gap-1.5">
                      {s.links.map((l) => (
                        <li key={l.href}>
                          <Link
                            href={l.href as never}
                            className="text-terracotta-deep hover:text-terracotta focus-visible:ring-terracotta text-sm font-medium underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
                          >
                            {l.label} →
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </article>
            );
          })}
        </Container>
      </Section>

      {/* FAQ AEO — FaqAccordion injecte buildFaqJsonLd (FAQPage + Speakable) */}
      <Section
        eyebrow={isFr ? "Questions fréquentes" : "Frequent questions"}
        title={isFr ? "FAQ — transparence & conformité" : "FAQ — transparency & compliance"}
        tone="sand"
      >
        <Container className="max-w-4xl">
          <FaqAccordion items={faqItems} className="mx-auto max-w-3xl" />
          <p className="text-fg-muted mt-10 text-sm">
            <Link
              href="/charte-editoriale"
              className="text-terracotta-deep hover:text-terracotta underline underline-offset-4"
            >
              {isFr ? "→ Consulter notre charte éditoriale" : "→ Read our editorial policy"}
            </Link>
          </p>
        </Container>
      </Section>

      <CtaBlock
        title={isFr ? "Une question sur notre usage de l'IA ?" : "A question about our AI usage?"}
        description={
          isFr
            ? "L'équipe Axion-IA.com répond directement — pas de filtre IA, pas de service client externalisé."
            : "The Axion-IA.com team replies directly — no AI filter, no outsourced customer service."
        }
        cta={
          <Cta href="/contact" size="lg">
            Contact →
          </Cta>
        }
      />

      <JsonLd data={webPageJsonLd} />
    </>
  );
}
