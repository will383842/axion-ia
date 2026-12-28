/** La rémunération mot pour mot, avec ses conditions toujours à côté. */
import { PictoTrait } from "@/components/pages-2027/socle/PictoTrait";

import type { ChiffresPages } from "../chiffres";
import { ETIQUETTES_FORMULE, conditions, formuleCourte, formuleLongue } from "../formules";

export function Formule({ forme, c }: { forme: "longue" | "courte"; c: ChiffresPages }) {
  return (
    <div className="aa-formule">
      {/* Dessin : les deux montants, déjà dits par la phrase qui suit. */}
      {c.affiches ? (
        <div className="aa-tickets" aria-hidden="true">
          <p className="aa-ticket">
            <PictoTrait nom="calendrier" classe="aa-ticket-ic" />
            <b>{c.commission}&nbsp;HT</b>
            <span>{ETIQUETTES_FORMULE[0]}</span>
          </p>
          <span className="aa-filet" />
          <p className="aa-ticket aa-ticket--taux">
            <PictoTrait nom="courbe" classe="aa-ticket-ic" />
            <b>{c.taux}</b>
            <span>{ETIQUETTES_FORMULE[1]}</span>
          </p>
        </div>
      ) : null}
      <div>
        <blockquote>{forme === "longue" ? formuleLongue(c) : formuleCourte(c)}</blockquote>
        <div className="aa-cond">
          {conditions(c).map((t) => (
            <p key={t}>{t}</p>
          ))}
        </div>
      </div>
    </div>
  );
}
