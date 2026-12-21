import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { Section } from "@/components/layout/Section";
import { Cta } from "@/components/marketing/Cta";
import { CaseStudyCard } from "@/components/marketing/CaseStudyCard";
import { CtaBlock } from "@/components/sections/CtaBlock";
import { Container } from "@/components/layout/Container";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { JsonLd } from "@/components/marketing/JsonLd";
import { IMPLEMENTATIONS } from "@/content/implementation";
import { FaqAccordion } from "@/components/marketing/FaqAccordion";
import { buildProductMetadata, buildItemListJsonLd, buildFaqJsonLd, SITE_URL } from "@/lib/seo";

export const revalidate = 3600;

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (await pageNouvelle("mise-en-place-index", locale)) {
    const { metaIndex2027 } = await import("../_v2027/meta-briques-2027");
    return avecApercu("mise-en-place-index", await metaIndex2027("techno"));
  }
  if (!hasLocale(routing.locales, locale)) return {};
  return buildProductMetadata({
    locale,
    path: locale === "fr" ? "/implementation/par-techno" : "/implementation/by-technology",
    title:
      locale === "fr"
        ? "Implémentation IA par technologie · 9 offres · Axion-IA.com"
        : "AI implementation by technology · 9 services · Axion-IA.com",
    description:
      locale === "fr"
        ? "9 prestations d'implémentation IA par brique technologique : chatbot, agents autonomes, structuration, CRM/ERP, documents, intégrations, no-code, IA Custom premium."
        : "9 AI implementation services by tech building block: chatbot, autonomous agents, structuring, CRM/ERP, documents, integrations, no-code, premium custom AI.",
    alternates: {
      fr: "/implementation/par-techno",
      en: "/implementation/by-technology",
    },
  });
}

export default async function ImplementationByTechPage({ params }: Props) {
  const { locale } = await params;
  if (await pageNouvelle("mise-en-place-index", locale)) {
    setRequestLocale(locale);
    const { CorpsIndex2027 } = await import("../_v2027/CorpsIndex");
    return <CorpsIndex2027 quel="techno" />;
  }
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const loc = locale as Locale;
  const isFr = loc === "fr";

  // Breadcrumb visuel + JSON-LD intégré (composant unique). L'item "Accueil"
  // est ajouté automatiquement par le composant.
  const breadcrumbItems = [
    { href: "/implementation", label: isFr ? "Implémentation IA" : "AI implementation" },
    {
      href: isFr ? "/implementation/par-techno" : "/implementation/by-technology",
      label: isFr ? "Par technologie" : "By technology",
    },
  ];

  const faqs = isFr
    ? [
        {
          id: "q-techno-chatbot-agents",
          question: "Quelle différence entre un chatbot et un agent IA ?",
          answer:
            "Un chatbot répond à des questions sur une base documentaire (RAG). Un agent IA agit de manière autonome : il prend des décisions, exécute des tâches, appelle des APIs. Pour une FAQ ou un support client, optez pour le chatbot. Pour automatiser un process métier, optez pour les agents.",
        },
        {
          id: "q-techno-structuration",
          question: "Quand a-t-on besoin de structurer ses données avant une implémentation IA ?",
          answer:
            "Quand vos données sont non structurées (PDF, emails, notes libres) ou dispersées dans plusieurs systèmes sans API commune. La structuration préalable réduit le coût des modèles IA de 40-60 % et améliore la qualité des résultats. Si vos données sont déjà en base SQL ou exposent une API, on peut aller directement à l'implémentation.",
        },
        {
          id: "q-techno-no-code",
          question: "Vaut-il mieux partir sur du no-code ou du code custom pour une IA ?",
          answer:
            "No-code (Make, n8n, Zapier) si le besoin est simple et qu'une petite équipe doit maintenir en autonomie. Code custom si vous avez des règles métier complexes, des volumes élevés, ou des exigences de performance et de sécurité spécifiques. On vous aide à choisir lors du cadrage.",
        },
        {
          id: "q-techno-stack",
          question: "Avec quelle stack travaillez-vous ?",
          answer:
            "Next.js, Laravel, Django, Rails, FastAPI, Node.js pour le backend. OpenAI, Anthropic, Mistral pour les LLMs. Pinecone, pgvector pour les bases vectorielles. Make, n8n pour le no-code. On s'adapte à votre stack existante.",
        },
      ]
    : [
        {
          id: "q-techno-chatbot-agents",
          question: "What's the difference between a chatbot and an AI agent?",
          answer:
            "A chatbot answers questions from a document base (RAG). An AI agent acts autonomously: it makes decisions, executes tasks, calls APIs. For a FAQ or customer support, go with a chatbot. For automating a business process, go with agents.",
        },
        {
          id: "q-techno-structuration",
          question: "When do you need to structure data before an AI implementation?",
          answer:
            "When your data is unstructured (PDFs, emails, free notes) or spread across systems without a common API. Prior structuring reduces AI model costs by 40-60% and improves result quality. If your data is already in SQL or exposes an API, you can go straight to implementation.",
        },
        {
          id: "q-techno-no-code",
          question: "Is it better to start with no-code or custom code for AI?",
          answer:
            "No-code (Make, n8n, Zapier) if the need is simple and a small team needs to maintain it independently. Custom code if you have complex business rules, high volumes, or specific performance and security requirements. We help you choose during scoping.",
        },
        {
          id: "q-techno-stack",
          question: "What tech stack do you work with?",
          answer:
            "Next.js, Laravel, Django, Rails, FastAPI, Node.js for backend. OpenAI, Anthropic, Mistral for LLMs. Pinecone, pgvector for vector databases. Make, n8n for no-code. We adapt to your existing stack.",
        },
      ];

  const faqJsonLd = buildFaqJsonLd({ items: faqs });

  // ItemList JSON-LD — expose les 9 prestations IMPLEMENTATIONS au crawler
  // (AEO/GEO 2026 : LLMs résolvent « quelles prestations IA Axion-IA.com par
  // brique technologique ? » avec URL par item — chaque slug a sa page
  // dédiée /implementation/${slug}).
  const detailPath = isFr ? "/implementation/par-techno" : "/implementation/by-technology";
  const itemListJsonLd = buildItemListJsonLd({
    locale: loc,
    path: detailPath,
    name: isFr
      ? "9 prestations d'implémentation IA Axion-IA.com · par technologie"
      : "9 Axion-IA.com AI implementation services · by technology",
    items: IMPLEMENTATIONS.map((item, idx) => {
      const c = item[loc];
      return {
        position: idx + 1,
        name: c.title,
        url: `${SITE_URL}/${loc}/implementation/${item.slug}`,
        description: c.answer.slice(0, 200),
      };
    }),
  });

  return (
    <>
      <Container className="border-border border-b py-3">
        <Breadcrumbs items={breadcrumbItems} />
      </Container>
      <Section
        titleAs="h1"
        eyebrow={isFr ? "Module 3 · Approche techno" : "Module 3 · Tech-driven"}
        title={isFr ? "Implémentation IA par" : "AI implementation by"}
        titleEm={isFr ? "brique techno" : "building block"}
        description={
          isFr
            ? `Si vous raisonnez en briques techniques (chatbot, agents autonomes, structuration de données, IA Custom...), 9 prestations packagées vous attendent, chacune sur devis, livraison 2 à 12 semaines.`
            : `If you think in technical building blocks (chatbot, autonomous agents, data structuring, custom AI...), 9 packaged services are ready, each on quote, 2-12 week delivery.`
        }
      />

      <Section eyebrow={isFr ? "9 prestations packagées" : "9 packaged services"}>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {IMPLEMENTATIONS.map((item) => {
            const c = item[loc];
            return (
              <li key={item.slug}>
                <CaseStudyCard
                  href={`/implementation/${item.slug}`}
                  title={c.title}
                  excerpt={c.answer.slice(0, 160) + "…"}
                  industry={c.eyebrow}
                />
              </li>
            );
          })}
        </ul>
      </Section>

      <Section
        tone="paper"
        eyebrow={isFr ? "Vos questions" : "Your questions"}
        title={isFr ? "Réponses" : "Straight"}
        titleEm={isFr ? "directes" : "answers"}
      >
        <FaqAccordion items={faqs} className="mx-auto max-w-3xl" emitJsonLd={false} />
      </Section>

      <JsonLd data={faqJsonLd} scriptId="jsonld-par-techno-faq" />

      <CtaBlock
        eyebrow={isFr ? "Premium" : "Premium"}
        title={isFr ? "IA Custom · grands comptes" : "Custom AI · large accounts"}
        description={
          isFr
            ? "Pour les implémentations sur mesure, sur devis. Équipe dédiée, modèles fine-tuned sur vos données."
            : "For tailor-made implementations, on quote. Dedicated team, models fine-tuned on your data."
        }
        cta={
          <Cta href="/implementation/ia-custom" size="lg" track="par-techno-iacustom">
            {isFr ? "Découvrir IA Custom" : "Discover Custom AI"} →
          </Cta>
        }
        tone="dark"
      />

      <JsonLd data={itemListJsonLd} />
    </>
  );
}
