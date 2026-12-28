/** La tête d'une section. La première reçoit l'illustration de la page : à droite du titre, dessous au téléphone. */
import type { ReactNode } from "react";

import type { SectionPage } from "../types";
import { Titre } from "./Titre";

export function Tete({ section: s, visuel }: { section: SectionPage; visuel?: ReactNode }) {
  const tete = (
    <div className="aa-tete">
      <Titre niveau={2} id={`${s.id}-titre`} texte={s.intertitre} accent={s.accent} />
      {s.chapo ? <p className="aa-chapo">{s.chapo}</p> : null}
    </div>
  );
  if (!visuel) return tete;
  return (
    <div className="aa-tete-v">
      {tete}
      <div className="aa-sec-visuel">{visuel}</div>
    </div>
  );
}
