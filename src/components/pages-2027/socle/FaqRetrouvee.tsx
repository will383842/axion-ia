import type { QuestionFaq } from "./Faq";

/**
 * « Autres questions » : questions de l'ancienne page, remises EN BAS de la page v2027 (audit GEO du 22/12/2026).
 *
 * Un seul bloc replié (`<details>` natif, clavier et lecteur d'écran sans JavaScript) : la page reste courte à l'écran,
 * tout le texte est dans le HTML servi. Chaque question est elle-même un `<details name>` (une seule ouverte à la
 * fois). Les attributs `data-faq-q` / `data-faq-a` sont ceux de la FAQ du haut : les tests « visible = FAQPage » les
 * comptent ensemble.
 *
 * Ce composant n'émet AUCUN JSON-LD : la page a déjà son `FAQPage`. C'est l'émetteur existant qui reçoit la même liste
 * (une seule `FAQPage` par page, questions visibles et balisées identiques).
 */
export function FaqRetrouvee({
  sujet,
  questions,
  id = "autres-questions",
}: {
  /** Fin du libellé : « Autres questions sur {sujet} ». */
  sujet: string;
  questions: ReadonlyArray<QuestionFaq>;
  id?: string;
}) {
  if (questions.length === 0) return null;
  const libelle = `Autres questions sur ${sujet}`;
  return (
    <section className="p27-faq-plus" id={id} aria-label={libelle} data-faq-retrouvee="">
      <div className="p27-faq-plus-in">
        <details className="p27-faq-plus-groupe">
          <summary>
            <span>{libelle}</span>
            <span className="p27-faq-plus-nb">{questions.length}</span>
          </summary>
          <div className="p27-faq-plus-liste">
            {questions.map((x) => (
              <details key={x.q} name={id}>
                <summary data-faq-q="">{x.q}</summary>
                <p data-faq-a="">{x.r}</p>
              </details>
            ))}
          </div>
        </details>
      </div>
    </section>
  );
}

/** Liste du `FAQPage` : les questions du haut, puis celles du bloc « Autres questions », sans doublon de question. */
export function avecFaqRetrouvee<T extends QuestionFaq>(
  haut: ReadonlyArray<T>,
  bas: ReadonlyArray<QuestionFaq>,
): ReadonlyArray<QuestionFaq> {
  const vues = new Set(haut.map((x) => x.q));
  return [...haut, ...bas.filter((x) => !vues.has(x.q))];
}
