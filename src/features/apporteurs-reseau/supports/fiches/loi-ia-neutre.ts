import type { FicheTextes } from "../types";
import { ficheLoiIa } from "./loi-ia";

/**
 * La fiche Loi IA NEUTRE : exactement les textes de S04 (mêmes faits, lus dans `LOI_IA_FAITS`), mais sans
 * nom d'apporteur, sans bloc « Votre contact », sans code QR ni appel à l'action : elle porte la seule mention
 * « Axion-IA.com · AXION IA SAS » au pied. C'est la pièce jointe à l'e-mail « après notre échange » (id
 * `fiche-loi-ia`), commune à toutes les personnes. Le gabarit « document sans contact » est celui de
 * `audience: "apporteur"` (rien n'est personnalisé), pas un document destiné à l'apporteur seul.
 */
export function ficheLoiIaNeutre(): FicheTextes {
  const { appel: _appel, ...faits } = ficheLoiIa();
  return {
    ...faits,
    cle: "loi-ia-neutre",
    titreDocument: "La loi européenne sur l’IA · Axion-IA.com",
    audience: "apporteur",
  };
}
