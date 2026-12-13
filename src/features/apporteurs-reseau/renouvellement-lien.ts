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

/** Clé d'alerte : UNE seule par dossier et par jour, quelle que soit la voie ou la nature. */
function cleAlerteDuJour(id: string, maintenant: Date): string {
  return `apporteur-lien-demande-${id}-${maintenant.toISOString().slice(0, 10)}`;
}

async function alerter(
  id: string,
  maintenant: Date,
  code: string,
  titre: string,
  message: string,
): Promise<void> {
  await alerteInterne({
    jobId: cleAlerteDuJour(id, maintenant),
    code,
    titre,
    message,
    cibleType: "ApporteurReseau",
    cibleId: id,
    chemin: `apporteurs/${id}`,
    maintenant,
  });
}

/** Demande refusée par le quota : l'administrateur est prévenu (au plus une alerte par jour). */
export async function alerterDemandeLienRefusee(
  id: string,
  maintenant: Date = new Date(),
): Promise<void> {
  await alerter(
    id,
    maintenant,
    "apporteur_lien_demande_refusee",
    "Demande de nouveau lien refusée : trop de demandes",
    `Une demande de nouveau lien pour la fiche ${id} a été refusée : trop de demandes sur ce dossier (console › Apporteurs › fiche).`,
  );
}

/**
 * Demande de lien refusée parce qu'une contestation « sans retour » est active (l'adresse de la fiche est douteuse) :
 * rien n'est envoyé, l'administrateur est prévenu (au plus une alerte par jour).
 */
export async function alerterLienBloqueParContestation(
  id: string,
  maintenant: Date = new Date(),
): Promise<void> {
  await alerter(
    id,
    maintenant,
    "apporteur_lien_bloque_contestation",
    "Demande de lien d'accès bloquée : adresse contestée à vérifier",
    `Une demande de lien d'accès pour la fiche ${id} a été reçue alors qu'une contestation de changement d'adresse est à vérifier : aucun lien n'a été envoyé. Rappeler l'apporteur au numéro de sa fiche, puis utiliser « Adresse vérifiée par appel » (console › Apporteurs › fiche).`,
  );
}

/**
 * Renouvelle un lien expiré : nouvelle version (révoque l'ancien), journal, envoi à l'adresse
 * ENREGISTRÉE sur la fiche, alerte interne. `versionVue` garde contre deux demandes concurrentes.
 * Les contrôles de `preparerLien` (fiche retirée, statut, secret) passent AVANT la version : un
 * refus n'incrémente rien et l'ancien lien reste en l'état.
 */
export async function renouvelerLienExpire(
  id: string,
  versionVue: number,
  maintenant: Date = new Date(),
): Promise<ResultatRenouvellement> {
  const controle = await preparerLien(id, null);
  if (!controle.ok) return "rien";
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
  // Relu APRÈS l'incrément : l'adresse du lien porte la NOUVELLE version.
  const prep = await preparerLien(id, null);
  if (!prep.ok) {
    await alerter(
      id,
      maintenant,
      "apporteur_lien_renouvele_echec",
      "Échec d'envoi du nouveau lien de dossier",
      `Le lien du dossier de la fiche ${id} a été renouvelé mais l'e-mail n'a pas pu être préparé : renvoyez le lien depuis la fiche (console › Apporteurs › fiche).`,
    );
    return "rien";
  }
  const r = await envoyer({
    ...prep.envoi,
    payload: { ...prep.envoi.payload, nouveauLien: true },
    jobId: `lien-renouvele-${id}-${version}`,
  });
  if (r === "envoye") {
    await alerter(
      id,
      maintenant,
      "apporteur_lien_renouvele",
      "Un candidat a redemandé son lien de dossier (lien expiré)",
      `Le lien du dossier de la fiche ${id} avait expiré (30 jours) : un nouveau lien vient de partir à l'adresse enregistrée (console › Apporteurs › fiche).`,
    );
  } else {
    await alerter(
      id,
      maintenant,
      "apporteur_lien_renouvele_echec",
      "Échec d'envoi du nouveau lien de dossier",
      `Le lien du dossier de la fiche ${id} a été renouvelé mais l'e-mail n'est pas parti : renvoyez le lien depuis la fiche (console › Apporteurs › fiche).`,
    );
  }
  await noterConnexionDeLaRequete(id, "lien_renouvele", version);
  return r === "envoye" ? "envoye" : "rien";
}
