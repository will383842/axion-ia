/**
 * ImplementationFaq — FAQ 8+ questions levée d'objections.
 *
 * Sprint A · Phase 2 Extract-3 (Will 2026-05-25) — extrait depuis
 * `src/app/[locale]/implementation/page.tsx` (l.1276-1287). Levée d'objections
 * principales : prix, arrêt, délai, données, garantie, prérequis,
 * taille. `FaqAccordion` auto-émet le FAQPage JSON-LD ; on injecte en plus une
 * SpeakableSpecification ciblée sur questions/réponses (AEO 2026). Si
 * `villeContext` est fourni, intercale 1-2 FAQs ville-spécifiques en tête.
 */

import type { ReactNode } from "react";
import { Section } from "@/components/layout/Section";
import { FaqAccordion } from "@/components/marketing/FaqAccordion";
import { faqItems } from "@/content/questions-reference";
import { DELAI_MISE_EN_PLACE_FR } from "@/content/faits-reference";
import { JsonLd } from "@/components/marketing/JsonLd";
import { buildSpeakableSpecification } from "@/lib/seo/speakable-universal";
import type { VilleContext } from "@/components/services/types";

interface FaqItem {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
}

export interface ImplementationFaqProps {
  readonly isFr: boolean;
  readonly villeContext?: VilleContext;
  /** FAQs ville-spécifiques intercalées en tête (optionnel). */
  readonly villeSpecificFaqs?: ReadonlyArray<{ readonly q: string; readonly a: string }>;
}

export function ImplementationFaq({
  isFr,
  villeContext,
  villeSpecificFaqs,
}: ImplementationFaqProps): ReactNode {
  const baseFaqs: ReadonlyArray<FaqItem> = isFr
    ? [
        ...faqItems(["ref-automatisation-prix"]).map(({ id, question, answer }) => ({
          id,
          question,
          answer,
        })),
        {
          id: "q-arret",
          question: "Et si je veux arrêter ?",
          answer:
            "Les conditions d'arrêt sont écrites dans votre devis, en clair, avant que vous signiez. Vos données vous sont remises.",
        },
        {
          id: "q-donnees",
          question: "Mes données sont-elles en sécurité ?",
          answer:
            "Vos données restent à vous. Elles sont gardées en Europe, et rien ne part chez un client sans votre accord.",
        },
        {
          id: "q-delai",
          question: "Combien de temps avant que ça tourne chez moi ?",
          answer: DELAI_MISE_EN_PLACE_FR,
        },
        {
          id: "q-garantie",
          question: "Et si je ne suis pas satisfait à la livraison ?",
          answer:
            "Sprints courts avec démos régulières : vous validez à chaque étape, pas de mauvaise surprise à la fin. Si une fonctionnalité livrée ne correspond pas au cahier des charges signé, on la corrige sans surcoût.",
        },
        {
          id: "q-prerequis",
          question: "Faut-il déjà avoir une culture IA ou une équipe data en interne ?",
          answer:
            "Non. On part de votre niveau réel — vos outils actuels, vos vraies tâches répétitives, votre quotidien. Aucune compétence technique n'est requise pour démarrer. On choisit ensemble des cas d'usage simples et tangibles, on construit la trajectoire à votre rythme, et la formation incluse à la livraison rend vos équipes autonomes. Si vous n'avez jamais touché à l'IA, c'est même souvent plus simple — pas d'habitudes à défaire.",
        },
        {
          id: "q-taille",
          question: "C'est adapté à une entreprise comme la mienne ?",
          answer:
            "Oui, une mise en place d'IA convient à une entreprise comme la vôtre dès qu'il y a une tâche répétitive ou un agacement quotidien. Nous travaillons avec les PME d'abord, puis les TPE, les ETI, les grands groupes et les administrations : de l'artisan (devis, suivi clients) au grand groupe (assistant juridique, agents internes). Si vous hésitez, un audit cadre le projet et priorise ce qui rapporte le plus vite.",
        },
        ...faqItems(["ref-automatiser-premier"]).map(({ id, question, answer }) => ({
          id,
          question,
          answer,
        })),
      ]
    : [
        {
          id: "q-prix",
          question: "How does it work, budget-wise?",
          answer:
            "Always on a written quote, agreed before any kick-off. The amount depends on scope — from a simple automation to several connected automations or custom AI for mid-caps and enterprise. We scope it together in a first chat, no commitment.",
        },
        {
          id: "q-arret",
          question: "What if I want to stop?",
          answer:
            "The terms for stopping are written in your quote, in plain words, before you sign. Your data is handed back to you.",
        },
        {
          id: "q-donnees",
          question: "Is my data safe?",
          answer:
            "Your data stays yours. It is kept in Europe, and nothing goes to a client without your approval.",
        },
        {
          id: "q-delai",
          question: "How long before it runs at my place?",
          answer:
            "Fast lead times: from a few days for a simple project to several months for a complex integration. The lead time is stated in your quote.",
        },
        {
          id: "q-garantie",
          question: "What if I'm not satisfied at delivery?",
          answer:
            "Short sprints with regular demos: you validate at every step, no bad surprise at the end. If a delivered feature doesn't match the signed scope, we fix it at no extra cost.",
        },
        {
          id: "q-prerequis",
          question: "Do I need an existing AI culture or in-house data team to start?",
          answer:
            "No. We start from your actual level — your current tools, your real repetitive tasks, your daily reality. No technical skill is required to begin. We pick simple, tangible use cases together, we build the trajectory at your pace, and the included training at delivery makes your teams autonomous. If you've never touched AI, it's often even simpler — no habits to undo.",
        },
        {
          id: "q-taille",
          question: "Is this fit for a company like mine?",
          answer:
            "Yes, as long as there is a repetitive task or daily annoyance. We cover trades (quoting, follow-up) through to enterprise (legal assistant, internal agents). If unsure, an audit frames the project and prioritises what pays off fastest.",
        },
      ];

  // Intercale les FAQ ville-spécifiques en tête si fournies.
  const cityFaqs: ReadonlyArray<FaqItem> = (villeSpecificFaqs ?? []).map((item, i) => ({
    id: `q-ville-${i + 1}`,
    question: item.q,
    answer: item.a,
  }));

  const allFaqs: ReadonlyArray<FaqItem> = [...cityFaqs, ...baseFaqs];

  // Speakable AEO — ciblage data-faq-q + data-faq-a émis par FaqAccordion.
  const speakableSelectors = ["[data-faq-q]", "[data-faq-a]"] as const;
  const speakableJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPageElement",
    speakable: buildSpeakableSpecification({ selectors: [...speakableSelectors] }),
  } as const;

  return (
    <Section
      eyebrow={isFr ? "Vos questions" : "Your questions"}
      title={isFr ? "On" : "We"}
      titleEm={isFr ? "lève toutes vos objections" : "lift every objection"}
      description={
        isFr
          ? "Les vraies questions des dirigeants avant de signer. Si la vôtre n'est pas listée, posez-la directement."
          : "The real questions executives ask before signing. If yours is not listed, ask it directly."
      }
    >
      <FaqAccordion items={allFaqs} className="mx-auto max-w-3xl" />
      <JsonLd
        data={speakableJsonLd}
        scriptId={
          villeContext
            ? `jsonld-impl-faq-speakable-${villeContext.villeSlug}`
            : "jsonld-impl-faq-speakable"
        }
      />
    </Section>
  );
}
