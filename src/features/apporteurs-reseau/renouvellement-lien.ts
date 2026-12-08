/**
 * Renouvellement d'un lien de dossier EXPIRÉ (voir `expiration-lien.ts`). Séparé des règles pures :
 * il tire l'envoi d'e-mails, que le passage quotidien n'a pas à charger pour lire une date.
 */

import { prisma } from "@/lib/prisma";

import { alerteInterne } from "./alerte-interne";
import { envoyer } from "./envois";
import { noterConnexionDeLaRequete } from "./journal-connexions-requete";
import { preparerLien } from "./verification";

export type ResultatRenouvellement = "envoye" | "rien";

/**
 * Renouvelle un lien expiré : nouvelle version (révoque l'ancien), journal, envoi à l'adresse
 * ENREGISTRÉE sur la fiche, alerte interne. `versionVue` garde contre deux demandes concurrentes.
 */
export async function renouvelerLienExpire(
  id: string,
  versionVue: number,
  maintenant: Date = new Date(),
): Promise<ResultatRenouvellement> {
  const version = versionVue + 1;
  const compte = await prisma.$transaction(async (tx) => {
    const r = await tx.apporteurReseau.updateMany({
      where: {
        id,
        statut: "dossier_en_cours",
        signeParApporteurAt: null,
        versionLien: versionVue,
      },
      data: { versionLien: { increment: 1 } },
    });
    if (r.count !== 1) return 0;
    await tx.activityLog.create({
      data: {
        action: "apporteur.lien_renouvele_par_apporteur",
        targetType: "apporteur_reseau",
        targetId: id,
        changes: { versionLien: version },
      },
    });
    return 1;
  });
  if (compte !== 1) return "rien";
  const prep = await preparerLien(id, null);
  if (!prep.ok) return "rien";
  const r = await envoyer({
    ...prep.envoi,
    payload: { ...prep.envoi.payload, nouveauLien: true },
    jobId: `lien-renouvele-${id}-${version}`,
  });
  await alerteInterne({
    jobId: `apporteur-lien-renouvele-${id}-${version}`,
    code: "apporteur_lien_renouvele",
    titre: "Un candidat a redemandé son lien de dossier (lien expiré)",
    message: `Le lien du dossier de la fiche ${id} avait expiré (30 jours) : un nouveau lien vient de partir à l'adresse enregistrée (console › Apporteurs › fiche).`,
    cibleType: "ApporteurReseau",
    cibleId: id,
    chemin: `apporteurs/${id}`,
    maintenant,
  });
  await noterConnexionDeLaRequete(id, "lien_renouvele", version);
  return r === "envoye" ? "envoye" : "rien";
}
