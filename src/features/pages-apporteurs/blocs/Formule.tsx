/** La rémunération mot pour mot, avec ses conditions toujours à côté. */
import type { ChiffresPages } from "../chiffres";
import { conditions, formuleCourte, formuleLongue } from "../formules";

export function Formule({ forme, c }: { forme: "longue" | "courte"; c: ChiffresPages }) {
  return (
    <div className="aa-formule">
      <blockquote>{forme === "longue" ? formuleLongue(c) : formuleCourte(c)}</blockquote>
      <div className="aa-cond">
        {conditions(c).map((t) => (
          <p key={t}>{t}</p>
        ))}
      </div>
    </div>
  );
}
