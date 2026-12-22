import { buildFaqJsonLd } from "@/lib/seo";
import { FaqListe, type QuestionFaq } from "./FaqListe";
import { JsonLd } from "./JsonLd";

export type { QuestionFaq };

/**
 * FAQ visible = FAQPage : le JSON-LD est construit depuis la MÊME liste que le texte affiché.
 * La liste visible est `FaqListe` (`<details name>` natif, 0 JavaScript). `jsonLd={false}` si la page porte déjà son
 * FAQPage ; une page qui n'en émet aucun importe `FaqListe` directement.
 */
export function Faq({
  id,
  questions,
  jsonLd = true,
  premiereOuverte = false,
  autresApres,
  auteurId,
}: {
  id: string;
  questions: ReadonlyArray<QuestionFaq>;
  jsonLd?: boolean;
  premiereOuverte?: boolean;
  /** Voir `FaqListe` : nombre de questions dépliables d'emblée au téléphone. */
  autresApres?: number;
  /** `@id` de l'auteur du FAQPage : celui que la page signe. Par défaut, le fondateur (inchangé). */
  auteurId?: string;
}) {
  return (
    <>
      <FaqListe
        id={id}
        questions={questions}
        premiereOuverte={premiereOuverte}
        autresApres={autresApres}
      />
      {jsonLd ? (
        <JsonLd
          graphe={[
            buildFaqJsonLd({
              items: questions.map((x) => ({ question: x.q, answer: x.r })),
              ...(auteurId ? { authorId: auteurId } : {}),
            }),
          ]}
        />
      ) : null}
    </>
  );
}
