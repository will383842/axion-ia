/** Porte apporteur v2027 : la carte commune, le formulaire « retrouver mon espace » existant inchangé. */
import { CartePorte2027 } from "@/components/pages-2027/portes/CartePorte2027";

import { FormulaireRetrouver } from "../FormulaireRetrouver";

import { AIDE, DECONNECTE, H1, H1_DECONNECTE, KICK, PHRASE } from "./contenu-2027";

export function PorteApporteur2027({ deconnecte }: { deconnecte: boolean }) {
  return (
    <CartePorte2027
      cle="porte-apporteur"
      kick={KICK}
      titre={deconnecte ? H1_DECONNECTE : H1}
      phrase={PHRASE}
      alerte={deconnecte ? DECONNECTE : null}
      aide={AIDE}
    >
      <FormulaireRetrouver />
    </CartePorte2027>
  );
}
