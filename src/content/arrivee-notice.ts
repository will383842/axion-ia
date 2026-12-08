/**
 * C7d — SOURCE UNIQUE des phrases de la notice « page et canal d'arrivée » : politique de
 * confidentialité, page cookies et bannière s'y réfèrent. Un chiffre ou une formule se change ICI.
 * Verrouillé par `src/content/__tests__/notice-arrivee.spec.ts`.
 */
import { ARRIVEE_CONSERVATION_MOIS, DUREE_ARRIVEE_JOURS } from "@/lib/arrivee";

export { ARRIVEE_CONSERVATION_MOIS, DUREE_ARRIVEE_JOURS };

/** « le jour » enregistré est celui du PREMIER accord, jamais celui d'une « première visite » : rien n'est gardé avant le clic. */
export const ARRIVEE_JOUR_FR = "le jour où vous avez donné cet accord pour la première fois";
export const ARRIVEE_JOUR_EN = "the day you first gave that consent";

/** Conservation bornée : appliquée par `src/server/calendly/arrivee-purge.ts` (worker de purge). */
export const ARRIVEE_CONSERVATION_FR = `la page, le canal et le jour d'arrivée sont effacés ${ARRIVEE_CONSERVATION_MOIS} mois après leur enregistrement ; la campagne éventuelle reste enregistrée avec votre demande tant que celle-ci existe`;
export const ARRIVEE_CONSERVATION_EN = `the arrival page, channel and day are erased ${ARRIVEE_CONSERVATION_MOIS} months after they are recorded; the campaign, if any, stays recorded with your request for as long as it exists`;

/** Bannière SANS Meta (≤ 200 caractères liens compris) : l'éditeur et le transfert hors UE restent nommés. */
export const BANNIERE_SANS_META_FR =
  "Acceptez-vous Microsoft Clarity (replay anonymisé, transfert UE → États-Unis) et la mesure de votre provenance (page, canal, campagne), liée à votre contact ? ";
export const BANNIERE_SANS_META_EN =
  "Do you accept Microsoft Clarity (anonymized replay, EU → US transfer) and measurement of your origin (page, channel, campaign), tied to your contact? ";
