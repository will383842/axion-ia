/**
 * Registre des habillages de famille (lot E0). ÉCRIT UNE FOIS : un lot de famille (E1 à E8) ne le retouche
 * jamais, il remplit seulement son fichier `<famille>.tsx`. Chaque famille y est citée par un nom stable.
 */
import type { Habillage } from "../habillage";
import type { FamilleEmail2027 } from "../interrupteur";
import { HABILLAGE_ALERTES } from "./alertes";
import { HABILLAGE_APPORTEURS } from "./apporteurs";
import { HABILLAGE_EQUIPE } from "./equipe";
import { HABILLAGE_FACTURATION } from "./facturation";
import { HABILLAGE_FORMATION } from "./formation";
import { HABILLAGE_INFORMATIF } from "./informatif";
import { HABILLAGE_RENDEZ_VOUS } from "./rendez-vous";
import { HABILLAGE_TRANSACTIONNEL } from "./transactionnel";

export const HABILLAGES: Readonly<Record<FamilleEmail2027, Habillage>> = {
  transactionnel: HABILLAGE_TRANSACTIONNEL,
  "rendez-vous": HABILLAGE_RENDEZ_VOUS,
  formation: HABILLAGE_FORMATION,
  facturation: HABILLAGE_FACTURATION,
  apporteurs: HABILLAGE_APPORTEURS,
  equipe: HABILLAGE_EQUIPE,
  alertes: HABILLAGE_ALERTES,
  informatif: HABILLAGE_INFORMATIF,
};
