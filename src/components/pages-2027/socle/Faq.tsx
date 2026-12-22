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
  autresApres,
  auteurId,
}: {
  id: string;
  questions: ReadonlyArray<QuestionFaq>;
  jsonLd?: boolean;
  premiereOuverte?: boolean;
  /**
   * Au téléphone, seules les `autresApres` premières questions sont dépliables d'emblée ; les suivantes sont rangées
   * dans « Plus de questions » (maquette). À partir de 768 px le groupe est ouvert et son titre caché : toutes les
   * questions sont visibles, dans le HTML à toutes les largeurs (le FAQPage les porte toutes).
   */
  autresApres?: number;
  /** `@id` de l'auteur du FAQPage : celui que la page signe. Par défaut, le fondateur (inchangé). */
  auteurId?: string;
}) {
  const coupe =
    autresApres !== undefined && autresApres < questions.length ? autresApres : questions.length;
  const premieres = questions.slice(0, coupe);
  const autres = questions.slice(coupe);
  const ligne = (x: QuestionFaq, i: number) => (
    <details key={x.q} name={id} open={premiereOuverte && i === 0 ? true : undefined}>
      <summary data-faq-q>{x.q}</summary>
      <p className="p27-rep" data-faq-a>
        {x.r}
      </p>
    </details>
  );
  return (
    <>
      <div className="p27-faq" id={id}>
        {premieres.map(ligne)}
        {autres.length > 0 ? (
          <details className="p27-faq-autres">
            <summary>Plus de questions</summary>
            {autres.map((x, i) => ligne(x, i + coupe))}
          </details>
        ) : null}
      </div>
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
