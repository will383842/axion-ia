/**
 * Consignes éditoriales des rôles de la chaîne (LOT 2, futurs articles seulement).
 *
 * Module PUR : aucune lecture d'environnement ici. L'interrupteur `CONTENU_GUIDE_CONVICTION_V1`
 * (valeur exactement « true ») est lu PAR L'APPELANT, à chaque contenu (`creerPortsChaine`), puis
 * passé en donnée. Sans consignes (champ absent) ou avec `conviction: false` et registre
 * « direct », le prompt système est rendu tel quel, octet pour octet.
 */

import { CONSIGNE_FORMULES_REFUSEES } from "../../brand/formules-refusees";
import { CONSIGNE_CONVICTION, MARQUEUR_GUIDE_CONVICTION } from "../../brand/guide-conviction";

export { MARQUEUR_GUIDE_CONVICTION };

export interface ConsignesRedaction {
  /** Guide de conviction actif (interrupteur lu par l'appelant). */
  readonly conviction: boolean;
  /** « direct » : voix de la marque telle quelle ; « presse » : texte destiné à la presse. */
  readonly registre: "direct" | "presse";
}

/**
 * Bloc à ajouter au prompt système. Vide si la conviction est éteinte ET le registre direct.
 * Sinon : la consigne de conviction (seulement si elle est allumée) puis les formules refusées.
 */
export function blocConsignes(c: ConsignesRedaction): string {
  if (!c.conviction && c.registre === "direct") return "";
  const parties = c.conviction
    ? [CONSIGNE_CONVICTION, CONSIGNE_FORMULES_REFUSEES]
    : [CONSIGNE_FORMULES_REFUSEES];
  return parties.join("\n\n");
}

/**
 * Ajoute le bloc à la fin d'un prompt système. Idempotent PAR PARTIE : chaque partie (guide, formules
 * refusées) n'est ajoutée que si elle manque, même si le prompt repasse par ici (réécriture ciblée). Sans consignes, ou bloc
 * vide : `system` inchangé.
 */
export function avecConsignes(system: string, consignes?: ConsignesRedaction): string {
  if (consignes === undefined) return system;
  const parties: string[] = [];
  if (consignes.conviction && !system.includes(MARQUEUR_GUIDE_CONVICTION)) {
    parties.push(CONSIGNE_CONVICTION);
  }
  if (blocConsignes(consignes) !== "" && !system.includes(CONSIGNE_FORMULES_REFUSEES)) {
    parties.push(CONSIGNE_FORMULES_REFUSEES);
  }
  if (parties.length === 0) return system;
  return `${system}\n\n${parties.join("\n\n")}`;
}
