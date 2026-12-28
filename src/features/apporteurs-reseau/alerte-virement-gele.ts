// Réseau d'apporteurs — un virement GELÉ (changement de compte en cours) ne se réclame jamais « à virer » :
// une alerte interne par demande, avec le lien de la demande, puis une SECONDE, une fois, quand la date limite
// du virement est à 5 jours ou moins (ou dépassée). Atteint par le WORKER : aucun `server-only`.

import { alerteInterne } from "./alerte-interne";
import { etatGelDesLignes, joursRestants, type LigneGelee } from "./gel-virements-regles";
import { signalerErreurReseau } from "./signaler";
import { demandesQuiGelent } from "./virement-compte";

const jourLong = (d: Date) =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

/**
 * Alertes, une fois par demande, pour ceux des `apporteurIds` dont les virements sont gelés. `lignes` : les
 * sommes à virer (jamais une pièce à ne pas virer), qui datent la seconde alerte. Ne lève pas.
 */
export async function alerterVirementsGeles(
  apporteurIds: ReadonlyArray<string>,
  maintenant: Date,
  lignes: ReadonlyArray<LigneGelee & { readonly apporteurId: string }>,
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
      const etat = etatGelDesLignes(
        demande,
        lignes.filter((l) => l.apporteurId === apporteurId),
        maintenant,
      );
      if (!etat?.rouge) continue;
      const le = jourLong(etat.plusProcheEcheance);
      const passee = joursRestants(etat.plusProcheEcheance, maintenant) < 0;
      await alerteInterne({
        jobId: `apporteur-virement-gele-echeance-${demande.id}`,
        code: "apporteur_virement_gele_echeance",
        titre: `Virement gelé, date limite le ${le}`,
        message: `Virement gelé : la date limite du virement ${passee ? "était" : "est"} le ${le}. Validez ou refusez le changement de compte ${passee ? "maintenant" : "avant cette date"}, puis faites le virement.`,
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
