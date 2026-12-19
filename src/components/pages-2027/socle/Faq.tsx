import { buildFaqJsonLd } from "@/lib/seo";
import { JsonLd } from "./JsonLd";

export interface QuestionFaq {
  q: string;
  r: string;
}

/**
 * FAQ visible = FAQPage : le JSON-LD est construit depuis la MÊME liste que le texte affiché.
 * `<details name>` natif : accordéon exclusif, 0 JavaScript. `jsonLd={false}` si la page porte déjà son FAQPage.
 * `premiereOuverte` : la 1re question ouverte à toutes les largeurs (grille 9,5, A3).
 */
export function Faq({
  id,
  questions,
  jsonLd = true,
  premiereOuverte = false,
}: {
  id: string;
  questions: ReadonlyArray<QuestionFaq>;
  jsonLd?: boolean;
  premiereOuverte?: boolean;
}) {
  return (
    <>
      <div className="p27-faq" id={id}>
        {questions.map((x, i) => (
          <details key={x.q} name={id} open={premiereOuverte && i === 0 ? true : undefined}>
            <summary data-faq-q>{x.q}</summary>
            <p className="p27-rep" data-faq-a>
              {x.r}
            </p>
          </details>
        ))}
      </div>
      {jsonLd ? (
        <JsonLd
          graphe={[
            buildFaqJsonLd({ items: questions.map((x) => ({ question: x.q, answer: x.r })) }),
          ]}
        />
      ) : null}
    </>
  );
}
