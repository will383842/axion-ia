import type { ReactNode } from "react";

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
export function FaqRetrouvee<T extends QuestionFaq>({
  sujet,
  questions,
  id = "autres-questions",
  reponse,
}: {
  /** Fin du libellé : « Autres questions sur {sujet} ». */
  sujet: string;
  questions: ReadonlyArray<T>;
  id?: string;
  /** Réponse avec ses liens (même texte que `r`, celui du JSON-LD) ; par défaut, `r` tel quel. */
  reponse?: (x: T) => ReactNode;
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
                <p data-faq-a="">{reponse ? reponse(x) : x.r}</p>
              </details>
            ))}
          </div>
        </details>
      </div>
    </section>
  );
}

/** Questions montrées d'emblée dans la FAQ de la page quand le bloc « Autres questions » du bas porte la suite. */
export const QUESTIONS_D_EMBLEE = 3;

/** Même question à la casse, à la ponctuation, aux espaces et aux apostrophes près. */
export function cleQuestion(q: string): string {
  return q.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

/**
 * Un seul bloc replié par page : les premières questions restent dans la FAQ, toutes les suivantes rejoignent celles du
 * bloc « Autres questions » du bas. Aucune question n'est rendue deux fois ; `haut` puis `bas` = la liste du `FAQPage`.
 */
export function repartirFaq<H extends QuestionFaq, B extends QuestionFaq>(
  page: ReadonlyArray<H>,
  retrouvees: ReadonlyArray<B>,
): { haut: ReadonlyArray<H>; bas: ReadonlyArray<H | B> } {
  const haut = page.slice(0, QUESTIONS_D_EMBLEE);
  const vues = new Set(haut.map((x) => cleQuestion(x.q)));
  const bas = [...page.slice(QUESTIONS_D_EMBLEE), ...retrouvees].filter((x) => {
    const cle = cleQuestion(x.q);
    if (vues.has(cle)) return false;
    vues.add(cle);
    return true;
  });
  return { haut, bas };
}
