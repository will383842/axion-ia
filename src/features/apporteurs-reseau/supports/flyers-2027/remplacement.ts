/**
 * Quand le flyer 2027 « La Journée IA » prend la place de l'ancienne affiche : une seule règle, pour « Mes
 * supports » et pour l'accueil.
 */
import { CLE_AFFICHE_JOURNEE_IA } from "../catalogue";
import { flyersPrixActifs } from "../interrupteur-flyers-prix";
import { flyerVisible, telephoneFlyer, type Flyer2027 } from "./modele";

/** Sans téléphone, ni aperçu ni PDF à son nom : l'affiche, si elle est allumée, reste proposée. */
export const flyerPropose = (cle: string, aUnTelephone: boolean, afficheAllumee: boolean) =>
  cle !== CLE_AFFICHE_JOURNEE_IA || aUnTelephone || !afficheAllumee;

/** Le flyer qui remplace l'affiche pour cette personne ; `null` : on garde l'affiche. */
export const flyerALaPlaceDeLAffiche = (telephone: string | null | undefined): Flyer2027 | null =>
  telephoneFlyer(telephone) ? flyerVisible(CLE_AFFICHE_JOURNEE_IA, flyersPrixActifs()) : null;
