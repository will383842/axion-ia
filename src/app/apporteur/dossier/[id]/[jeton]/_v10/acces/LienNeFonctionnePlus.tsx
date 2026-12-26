import { LienExpire } from "../../LienExpire";
import { MAILTO_CONTACT } from "../../_communs/LienDiscret";
import { TEXTES_ACCES } from "../../_communs/textes-acces";

import { TEXTES_ACCES_V10 } from "../textes-v10/acces";

import { BoutonSecondaire, EcranAcces } from "./EcranAcces";

/**
 * « Ce lien ne fonctionne plus » : lien VALIDE mais ancien. Le bouton est le formulaire existant
 * (`demanderNouveauLien`, qui revérifie le jeton) : ni jeton ni adresse n'est lu ici. Serveur.
 */
export function LienNeFonctionnePlus({ id, jeton }: { id: string; jeton: string }) {
  const t = TEXTES_ACCES.expire;
  return (
    <EcranAcces titre={t.titre} phrase={t.phrase}>
      <p className="text-fg-soft text-[18px] leading-relaxed">{TEXTES_ACCES_V10.conservees}</p>
      <LienExpire id={id} jeton={jeton} integre />
      <BoutonSecondaire href={MAILTO_CONTACT}>{TEXTES_ACCES.nousEcrire}</BoutonSecondaire>
      <p className="text-fg-soft mt-2 text-[18px] leading-relaxed">{t.astuce}</p>
    </EcranAcces>
  );
}
