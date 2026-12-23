/**
 * Avenant « Demandes reçues par votre page » (E9a) — ce que l'e-mail « Votre page est en ligne » dit des
 * demandes reçues par la page. Remplace la valeur fixe de la première version.
 *
 * - `equipe.informer_collaborateur` éteint → « aucune » (l'e-mail ne parle pas des demandes) ;
 * - sinon, `equipe.fenetre_declaration_page` allumé ET avenant de la personne accepté → « avec_avenant » ;
 * - sinon → « sans_avenant ».
 *
 * ⚠️ Aucun `server-only` : lu par le worker comme par l'app.
 */

import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { avenantPageAccepte } from "./depot";

export type InformationDemandes = "aucune" | "sans_avenant" | "avec_avenant";

export async function informationDemandesDe(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<InformationDemandes> {
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.informerCollaborateur))) return "aucune";
  const avecAvenant =
    (await interrupteurEquipeActif(CLES_EQUIPE.fenetreDeclarationPage)) &&
    (await avenantPageAccepte(apporteurId, maintenant)) !== null;
  return avecAvenant ? "avec_avenant" : "sans_avenant";
}
