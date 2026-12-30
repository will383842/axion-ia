/** Ce que les onglets de « Mes entreprises » montrent, le même sur chacun de ses écrans. Serveur. */

import { annuaireOuvert } from "@/features/apporteurs-reseau/annuaire/ouverture";
import { carnetOuvertPour } from "@/features/apporteurs-reseau/carnet/ouverture";
import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";

import { existeDemandeAppel, gardeAllumee } from "../../demandes/garde-lecture";
import { fenetreRappelAllumee } from "../../demandes/lecture";
import { lireAccueilAppel } from "../../demandes/lecture-accueil-appel";
import type { ContexteEspace } from "../../_vues/contexte";

/**
 * Une demande d'appel déjà reçue, l'offre de priorité allumée ou une offre déjà posée ouvre l'onglet
 * « Demandes reçues », même fenêtre de rappel éteinte : la page l'ouvre aussi.
 */
export async function lireOnglets(
  dossier: DossierVue,
  contexte: ContexteEspace,
): Promise<{ avecDemandes: boolean; avecTrouver: boolean; avecCarnet: boolean }> {
  return {
    // « Mon carnet » : l'apporteur lui-même, jamais en emprunt ni en vue administrateur.
    avecCarnet:
      contexte.mode === "apporteur" &&
      contexte.jeton !== JETON_EMPRUNT &&
      (await carnetOuvertPour(dossier.id)),
    avecDemandes:
      (await fenetreRappelAllumee()) ||
      (await existeDemandeAppel(dossier.id)) ||
      (await gardeAllumee()) ||
      (await lireAccueilAppel(dossier.id, new Date())).rubrique,
    avecTrouver: await annuaireOuvert(dossier),
  };
}
