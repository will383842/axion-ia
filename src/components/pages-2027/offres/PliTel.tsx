import type { ReactNode } from "react";
import { buildFaqJsonLd } from "@/lib/seo";
import { Faq, type QuestionFaq } from "../socle/Faq";
import { JsonLd } from "../socle/JsonLd";

/**
 * Repli « téléphone » des maquettes du 19/12, sans JavaScript : un `<details>` natif.
 * À l'ordinateur (≥ 600 px) la feuille de la page le montre ouvert et masque son bouton ; au téléphone il reste replié,
 * le texte restant dans le HTML. Les règles sont dans les feuilles des pages (`.tel-pli`), sous `.p27`.
 */
export function PliTel({
  libelle = "Plus de questions",
  children,
}: {
  libelle?: string;
  children: ReactNode;
}) {
  return (
    <details className="tel-pli">
      <summary className="min-h-11 content-center">{libelle}</summary>
      {children}
    </details>
  );
}

/** Nombre de questions visibles au téléphone avant « Plus de questions » (maquettes). */
export const QUESTIONS_VISIBLES_TEL = 3;

/** FAQ du socle, les questions au-delà de la troisième repliées au téléphone ; un seul FAQPage (liste complète). */
export function FaqPliee({ id, questions }: { id: string; questions: ReadonlyArray<QuestionFaq> }) {
  const debut = questions.slice(0, QUESTIONS_VISIBLES_TEL);
  const suite = questions.slice(QUESTIONS_VISIBLES_TEL);
  return (
    <>
      <Faq id={id} questions={debut} jsonLd={false} />
      {suite.length > 0 ? (
        <PliTel>
          <Faq id={`${id}-suite`} questions={suite} jsonLd={false} />
        </PliTel>
      ) : null}
      <JsonLd
        graphe={[buildFaqJsonLd({ items: questions.map((x) => ({ question: x.q, answer: x.r })) })]}
      />
    </>
  );
}
