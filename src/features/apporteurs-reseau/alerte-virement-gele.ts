// Réseau d'apporteurs — un virement GELÉ (changement de compte en cours) ne se réclame jamais « à virer » :
// une seule alerte interne par demande, avec le lien de la demande. Atteint par le WORKER : aucun `server-only`.

import { alerteInterne } from "./alerte-interne";
import { signalerErreurReseau } from "./signaler";
import { demandesQuiGelent } from "./virement-compte";

/** Alerte, une fois par demande, pour ceux des `apporteurIds` dont les virements sont gelés. Ne lève pas. */
export async function alerterVirementsGeles(
  apporteurIds: ReadonlyArray<string>,
  maintenant: Date,
): Promise<void> {
  try {
    const gels = await demandesQuiGelent([...new Set(apporteurIds)], maintenant);
    for (const [apporteurId, demande] of gels) {
      await alerteInterne({
        jobId: `apporteur-virement-gele-${demande.id}`,
        code: "apporteur_virement_gele",
        titre: "Virement gelé : décidez d'abord du changement de compte",
        message:
          "Virement gelé : décidez d'abord du changement de compte. Aucun virement n'est à faire avant votre décision.",
        cibleType: "ApporteurReseau",
        cibleId: apporteurId,
        chemin: `apporteurs/changements-de-compte/${demande.id}`,
        maintenant,
      });
    }
  } catch (err) {
    signalerErreurReseau("virement gelé : alerte", err);
  }
}
