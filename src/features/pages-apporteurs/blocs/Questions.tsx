/** Questions repliables (`<details>` natif). Les données structurées sont posées par `gabarits/Page.tsx`. */
import { FaqListe } from "@/components/pages-2027/socle/FaqListe";

import { Titre } from "./Titre";

export function Questions({
  intertitre,
  questions,
}: {
  intertitre: string;
  questions: ReadonlyArray<{ question: string; reponse: string }>;
}) {
  if (questions.length === 0) return null;
  return (
    <section className="aa-sec" aria-labelledby="questions">
      <div className="p27-in">
        <Titre niveau={2} id="questions" texte={intertitre} />
        <FaqListe id="aa-faq" questions={questions.map((q) => ({ q: q.question, r: q.reponse }))} />
      </div>
    </section>
  );
}
