import { BoutonPrincipal } from "../blocs/BoutonPrincipal";
import { LienDiscret } from "../../_communs/LienDiscret";
import { TEXTES_ACCES } from "../../_communs/textes-acces";

import { EcranAcces } from "./EcranAcces";

/** « Cette page s'ouvre bientôt. » (contrat non signé) ou « Bientôt disponible. ». Serveur. */
export function PageBientot({
  variante,
  hrefAccueil,
  hrefAide,
}: {
  variante: "reserve" | "bientot";
  hrefAccueil: string;
  hrefAide: string;
}) {
  const t = TEXTES_ACCES[variante];
  return (
    <EcranAcces titre={t.titre} phrase={t.phrase} integre>
      <BoutonPrincipal href={hrefAccueil}>{TEXTES_ACCES.bientot.accueil}</BoutonPrincipal>
      <LienDiscret href={hrefAide}>{TEXTES_ACCES.besoinAide}</LienDiscret>
    </EcranAcces>
  );
}
