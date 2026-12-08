import { FONDATEUR_V8, type QrFondateur } from "@/content/equipe/fondateur-v8";
import { T_CORPS } from "@/components/recrutement/rejoindre/echelle";
import { CLASSE_H2, SectionFondateur } from "./briques";

/** FAQ en `<details>` (aucun JS) ; le FAQPage du JSON-LD reçoit EXACTEMENT la même liste. */
export function FaqFondateur({ faq }: { faq: ReadonlyArray<QrFondateur> }) {
  return (
    <SectionFondateur titreId="t-faq" fond="blanc" bloc="faq">
      <h2 id="t-faq" className={CLASSE_H2}>
        {FONDATEUR_V8.faqTitre}
      </h2>
      {faq.map((q) => (
        <details key={q.id} id={`faq-${q.id}`} className="border-border-strong border-b py-2.5">
          <summary className={`min-h-12 cursor-pointer py-2 ${T_CORPS} font-bold`}>
            {q.question}
          </summary>
          <p className={`mt-1.5 mb-0 max-w-[68ch] ${T_CORPS}`}>{q.reponse}</p>
        </details>
      ))}
    </SectionFondateur>
  );
}
