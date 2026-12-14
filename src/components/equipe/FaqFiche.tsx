import type { ReactNode } from "react";

export interface QuestionFaqFiche {
  id: string;
  question: string;
  answer: string;
}

/**
 * FAQ de la fiche (maquette v4 : cartes blanches, plus rond coloré qui pivote à l'ouverture) :
 * `details/summary`, zéro JavaScript, TOUS fermés dans le HTML. `ouvrirPremiere` : la première question (classe `q1`) s'affiche ouverte sur ordinateur seulement (CSS, `::details-content`) ; sur téléphone toutes restent fermées.
 * Le texte de chaque réponse est celui du `FAQPage` du `@graph` (la route l'émet, ce composant
 * non). Questions en H3 ; l'`id` de la question est l'ancre du `details`. `data-faq-q` et
 * `data-faq-a` sont lus par le `speakable` du `FAQPage` ; pas de `data-answer` (réservé au héros).
 * `encart` : bloc « Une autre question ? » à droite de la liste (sous la liste sur mobile).
 */
export function FaqFiche({
  items,
  questionsEnTitre = true,
  encart,
  ouvrirPremiere = false,
}: {
  items: ReadonlyArray<QuestionFaqFiche>;
  /** `false` (fiches v2) : la question reste dans le `summary`, sans titre `h3`. */
  questionsEnTitre?: boolean;
  encart?: ReactNode;
  /** Maquette v4 : la première question est affichée ouverte sur ordinateur (≥ 600 px) ; fermée sur téléphone. */
  ouvrirPremiere?: boolean;
}) {
  if (items.length === 0) return null;
  const Question = questionsEnTitre ? "h3" : "span";
  return (
    <div className="fqg">
      <ul role="list" className="fq">
        {items.map((item, i) => (
          <li key={item.id} className={ouvrirPremiere && i === 0 ? "q1" : undefined}>
            <details id={item.id}>
              <summary>
                <Question data-faq-q>{item.question}</Question>
                <span className="pl" aria-hidden="true">
                  +
                </span>
              </summary>
              <p data-faq-a>{item.answer}</p>
            </details>
          </li>
        ))}
      </ul>
      {encart}
    </div>
  );
}
