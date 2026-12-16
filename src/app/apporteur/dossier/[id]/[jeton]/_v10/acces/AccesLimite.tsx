import { BoutonPrincipal } from "../blocs/BoutonPrincipal";
import { TEXTES_ACCES } from "../textes-v10/acces";

import { EcranAcces, LienDiscret } from "./EcranAcces";

/** « Votre accès est limité. » : mode restreint (retiré ou résilié, argent en jeu). Serveur. */
export function AccesLimite({
  hrefFactures,
  hrefAide,
}: {
  hrefFactures: string;
  hrefAide: string;
}) {
  const t = TEXTES_ACCES.limite;
  return (
    <EcranAcces titre={t.titre} phrase={t.phrase} integre>
      <BoutonPrincipal href={hrefFactures}>{t.factures}</BoutonPrincipal>
      <LienDiscret href={hrefAide}>{TEXTES_ACCES.besoinAide}</LienDiscret>
    </EcranAcces>
  );
}
