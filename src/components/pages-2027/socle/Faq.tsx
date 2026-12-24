import type { ReactNode } from "react";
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
  rendu,
  enPlus = [],
}: {
  id: string;
  questions: ReadonlyArray<QuestionFaq>;
  jsonLd?: boolean;
  premiereOuverte?: boolean;
  /** Voir `FaqListe` : nombre de questions dépliables d'emblée au téléphone. */
  autresApres?: number;
  /** `@id` de l'auteur du FAQPage : celui que la page signe. Par défaut, le fondateur (inchangé). */
  auteurId?: string;
  /** Voir `FaqListe` : mise en forme du texte affiché. Les mots restent ceux du JSON-LD. */
  rendu?: ((texte: string) => ReactNode) | undefined;
  /**
   * Questions affichées plus bas dans la page par `FaqRetrouvee` (bloc « Autres questions ») : ajoutées au MÊME
   * FAQPage, jamais affichées ici. Une seule FAQPage par page, égale à ce qui est visible.
   */
  enPlus?: ReadonlyArray<QuestionFaq>;
}) {
  return (
    <>
      <FaqListe
        id={id}
        questions={questions}
        premiereOuverte={premiereOuverte}
        autresApres={autresApres}
        rendu={rendu}
      />
      {jsonLd ? (
        <JsonLd
          graphe={[
            buildFaqJsonLd({
              items: [...questions, ...enPlus].map((x) => ({ question: x.q, answer: x.r })),
              ...(auteurId ? { authorId: auteurId } : {}),
            }),
          ]}
        />
      ) : null}
    </>
  );
}
