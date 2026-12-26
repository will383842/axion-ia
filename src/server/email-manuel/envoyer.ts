/**
 * Mise en file d'un e-mail écrit à la main : envoi et rejeu.
 *
 * Le clic « Envoyer » vaut validation : l'aperçu a été relu, l'e-mail part tout de suite. Ordre :
 * droit, interrupteur, entrée, débit ; vérification du destinataire ; transaction (verrou, journal
 * d'effacement, auteur, statut, rendu, empreintes, pièces, passage `en_file`, `tentatives + 1`) ;
 * mise en file APRÈS validation. Le worker relit tout au départ.
 *
 * `tentatives` compte les MISES EN FILE : identifiant de tâche `email-manuel-<id>-<n>`, `n` dans la
 * charge, le worker ignore un `n` périmé. Une ligne n'est écrite `echec` après une mise en file
 * ratée que si la file répond qu'elle n'a PAS la tâche.
 *
 * Tout appel à la file est borné : Redis coupé, BullMQ ne rejette jamais, il attend. Délai dépassé
 * = `file_incertaine`, ligne laissée `en_file`. « Déjà parti » n'est rendu que pour CE message
 * (même empreinte que l'aperçu), et `en_file` seulement si la file confirme avoir la tâche.
 */

import { corpsSansTexte } from "@/lib/email-manuel/composeur";
import { PREFIXE_ISSUE_INCONNUE } from "@/lib/email/reponse-manuelle-etat";
import { decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { emailsQueue, enqueueEmail } from "@/server/queue/queues";

import {
  echec,
  estUuid,
  garde,
  journaliserGeste,
  type ActeurBrouillon,
  type Echec,
} from "./commun";
import { blocageEnvoi } from "./eligibilite";
import { choixDeLaFiche } from "./fiche";
import { piecesAEnvoyer, piecesJoignables } from "./pieces-envoi";
import { prestationRefusee } from "./projet";
import { empreinteApercu } from "./rendu";
import { expirerPiecesAbandonnees } from "./pieces-jointes";
import { OPTIONS_TRANSACTION, brouillonNeutralise, lireEmailVerrouille } from "./verrou-email";

export const LIMITE_ENVOIS_PAR_HEURE = 20;
export const LIMITE_ENVOIS_PAR_JOUR = 100;
/** Borne de chaque appel à la file. */
export const DELAI_FILE_MS = 5_000;
/** Double clic : le premier appel a validé la ligne et n'a pas encore ajouté la tâche. */
const RELECTURES_TACHE = 5;
const PAUSE_RELECTURE_MS = 200;

/** Lève si `promesse` ne répond pas à temps ; son issue tardive est ignorée. */
async function borne<T>(promesse: Promise<T>): Promise<T> {
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promesse,
      new Promise<never>((_resolve, rejeter) => {
        minuteur = setTimeout(() => rejeter(new DelaiFileDepasse()), DELAI_FILE_MS);
      }),
    ]);
  } finally {
    clearTimeout(minuteur);
  }
}
class DelaiFileDepasse extends Error {}

const lireTache = (jobId: string) => {
  if (!emailsQueue) return Promise.reject(new Error("file absente"));
  return borne(emailsQueue.getJob(jobId));
};

export type ResultatEnvoi = { readonly ok: true; readonly dejaParti: boolean } | Echec;

/** Identifiant de la tâche : la ligne et le numéro de mise en file (BullMQ refuse « : »). */
export const idJobEmailManuel = (emailManuelId: string, n: number): string =>
  `email-manuel-${emailManuelId}-${n}`;

/** 20 par heure et 100 par jour, par auteur ; Redis en panne : refus. */
async function debitDepasse(acteurId: string): Promise<boolean> {
  for (const [fenetre, limit, windowSec] of [
    ["heure", LIMITE_ENVOIS_PAR_HEURE, 3600],
    ["jour", LIMITE_ENVOIS_PAR_JOUR, 86_400],
  ] as const) {
    const r = await checkRateLimit(`email-manuel:envoi:${fenetre}:${acteurId}`, {
      limit,
      windowSec,
      surPanne: "refuser",
    });
    if (!r.allowed) return true;
  }
  return false;
}

const lireLigne = (id: string, acteurId: string) =>
  prisma.emailManuel.findFirst({ where: { id, ecritParId: acteurId } });
type Ligne = NonNullable<Awaited<ReturnType<typeof lireLigne>>>;

/** Le destinataire de la ligne est-il toujours sur la fiche, et peut-on lui écrire ? */
async function verifierDestinataire(ligne: Ligne): Promise<Echec | null> {
  const adresse = decryptPii(ligne.destinataireChiffre);
  if (!isDecryptedEmailUsable(adresse)) return echec("inconnu");
  const fiche = await choixDeLaFiche(ligne.entiteType, ligne.entiteId);
  if (!fiche.ok) return fiche;
  const choix = fiche.choix.find(
    (c) => c.contactId === ligne.contactId && c.empreinte === ligne.destinataireHash,
  );
  if (!choix) return echec("inconnu", "Cette adresse n'est plus sur la fiche : rien n'est parti.");
  if (await prestationRefusee(ligne.projetId, choix.clientId)) return echec("projet");
  const blocage = await blocageEnvoi({
    choix: { ...choix, adresse },
    clientId: choix.clientId,
    entiteType: ligne.entiteType,
    entiteId: ligne.entiteId,
    rendu: ligne.corpsHtml,
  });
  return blocage === null ? null : echec("bloque", blocage);
}

interface Prise {
  readonly n: number;
  readonly piecesIds: string[];
}

/** La mise en file, APRÈS la transaction. */
async function mettreEnFile(ligne: Ligne, prise: Prise): Promise<ResultatEnvoi> {
  const jobId = idJobEmailManuel(ligne.id, prise.n);
  try {
    const ajout = enqueueEmail(
      "email-manuel",
      // Aucune adresse dans Redis : le worker la relit et la déchiffre au départ.
      "",
      "fr",
      { emailManuelId: ligne.id, piecesIds: prise.piecesIds, n: prise.n },
      {
        jobId,
        // La validation EST l'aperçu : une règle « à valider » ne gare jamais cet envoi.
        bypassValidation: true,
        clientId: ligne.clientId,
        entityType: "EmailManuel",
        entityId: ligne.id,
      },
    );
    const r = await borne(ajout);
    if (r.enqueued) return { ok: true, dejaParti: false };
  } catch (e) {
    // Sans réponse : l'ajout peut encore aboutir au retour de la file.
    if (e instanceof DelaiFileDepasse) return echec("file_incertaine");
    // Sinon la suite demande à la file ce qu'il en est.
  }
  // Un ajout sans réponse peut avoir abouti : on ne dit « échec » que si la file dit ne pas l'avoir.
  try {
    if (await lireTache(jobId)) return { ok: true, dejaParti: false };
  } catch {
    return echec("file_incertaine");
  }
  await prisma.emailManuel.updateMany({
    where: { id: ligne.id, statut: "en_file", tentatives: prise.n },
    data: {
      statut: "echec",
      echecLe: new Date(),
      motif: "envoi non lancé : la file d'attente n'a pas répondu",
      modifieLe: new Date(),
    },
  });
  return echec("file");
}

/**
 * La ligne est partie de ce brouillon : « déjà parti » demande, en file, une tâche qui n'a pas
 * échoué. Tâche en échec sur une ligne restée `en_file` (clôture du worker perdue) : « incertain ».
 * Rien n'est écrit ni remis en file.
 */
async function dejaPris(id: string, statut: string, n: number): Promise<ResultatEnvoi> {
  if (statut === "envoye") return { ok: true, dejaParti: true };
  try {
    for (let essai = 0; essai < RELECTURES_TACHE; essai += 1) {
      if (essai > 0) await new Promise((r) => setTimeout(r, PAUSE_RELECTURE_MS));
      const tache = await lireTache(idJobEmailManuel(id, n));
      if (!tache) continue;
      const etat = await borne(tache.getState());
      if (etat === "failed" || etat === "unknown") return echec("file_incertaine");
      return { ok: true, dejaParti: true };
    }
  } catch {
    return echec("file_incertaine");
  }
  return echec("file_incertaine");
}

/** Réponse de la transaction quand la ligne n'est plus à prendre. */
interface DejaPris {
  readonly statut: string;
  readonly n: number;
}

export async function envoyerEmailManuel(entree: {
  readonly acteur: ActeurBrouillon;
  readonly emailManuelId: string;
  readonly empreinte: string;
}): Promise<ResultatEnvoi> {
  const refus = garde(entree.acteur);
  if (refus) return refus;
  const { acteur } = entree;
  if (!estUuid(entree.emailManuelId) || typeof entree.empreinte !== "string") {
    return echec("inconnu");
  }
  if (await debitDepasse(acteur.id)) return echec("debit");

  const ligne = await lireLigne(entree.emailManuelId, acteur.id);
  if (!ligne) return echec("inconnu");
  // Déjà en route ou partie (double clic, autre onglet) : la comparaison se fait sous le verrou.
  if (!["brouillon", "en_file", "envoye"].includes(ligne.statut)) return echec("inconnu");
  if (ligne.statut === "brouillon") {
    const bloque = await verifierDestinataire(ligne);
    if (bloque) return bloque;
  }

  // Lecture, comparaison, pièces et passage en file : une seule transaction, sous le verrou.
  const prise = await prisma.$transaction(async (tx): Promise<Prise | DejaPris | Echec> => {
    const v = await lireEmailVerrouille(tx, ligne.id);
    if (!v || v.ecrit_par_id !== acteur.id) return echec("inconnu");
    const l = await tx.emailManuel.findUnique({ where: { id: ligne.id } });
    if (!l) return echec("inconnu");
    if (v.statut === "en_file" || v.statut === "envoye") {
      const ids = (await piecesJoignables(l.id, tx)).map((p) => p.id);
      const meme =
        l.corpsHtml !== null &&
        empreinteApercu(l.objet, l.corpsHtml, l.destinataireHash, ids) === entree.empreinte;
      if (meme) return { statut: v.statut, n: l.tentatives };
      return echec(brouillonNeutralise(v) ? "neutralise" : "autre_message");
    }
    if (brouillonNeutralise(v)) return echec("neutralise");
    if (v.statut !== "brouillon") return echec("inconnu");
    // Le destinataire vérifié plus haut doit être celui de la ligne.
    if (l.destinataireHash !== ligne.destinataireHash) return echec("apercu_perime");
    if (l.corpsHtml === null || l.corpsTexte === null || l.messageId === null) {
      return echec("apercu_perime");
    }
    if (l.objet.trim().length < 2 || corpsSansTexte(l.corpsSource)) return echec("incomplet");
    await expirerPiecesAbandonnees(tx, l.id, new Date());
    const pieces = await piecesAEnvoyer(l.id, tx);
    if (pieces === null) return echec("pieces");
    const piecesIds = pieces.map((p) => p.id);
    if (empreinteApercu(l.objet, l.corpsHtml, l.destinataireHash, piecesIds) !== entree.empreinte) {
      return echec("apercu_perime");
    }
    const n = l.tentatives + 1;
    const pris = await tx.emailManuel.updateMany({
      where: { id: l.id, ecritParId: acteur.id, statut: "brouillon" },
      data: {
        statut: "en_file",
        tentatives: n,
        misEnFileLe: new Date(),
        motif: null,
        modifieLe: new Date(),
      },
    });
    if (pris.count !== 1) return echec("apercu_perime");
    await journaliserGeste(tx, "envoi", acteur.id, l.id, { exiger: true, n });
    return { n, piecesIds };
  }, OPTIONS_TRANSACTION);
  if ("ok" in prise) return prise;
  return "statut" in prise ? dejaPris(ligne.id, prise.statut, prise.n) : mettreEnFile(ligne, prise);
}

/** Une tâche de cette mise en file peut-elle encore envoyer ? Lève si la file ne répond pas. */
async function tacheVivante(jobId: string): Promise<boolean> {
  const job = await lireTache(jobId);
  if (!job) return false;
  const etat = await borne(job.getState());
  return etat !== "completed" && etat !== "failed";
}

/** « Réessayer » : depuis un échec simple seulement, par son auteur, mêmes contrôles. */
export async function rejouerEmailManuel(entree: {
  readonly acteur: ActeurBrouillon;
  readonly emailManuelId: string;
}): Promise<ResultatEnvoi> {
  const refus = garde(entree.acteur);
  if (refus) return refus;
  const { acteur } = entree;
  if (!estUuid(entree.emailManuelId)) return echec("inconnu");
  if (await debitDepasse(acteur.id)) return echec("debit");

  const ligne = await lireLigne(entree.emailManuelId, acteur.id);
  if (!ligne) return echec("inconnu");
  if (ligne.statut === "en_file" || ligne.statut === "envoye") {
    return dejaPris(ligne.id, ligne.statut, ligne.tentatives);
  }
  if (ligne.statut !== "echec") return echec("inconnu");
  if (ligne.motif?.startsWith(PREFIXE_ISSUE_INCONNUE)) return echec("issue_inconnue");
  try {
    if (await tacheVivante(idJobEmailManuel(ligne.id, ligne.tentatives))) return echec("en_cours");
  } catch {
    return echec("file_incertaine");
  }
  const bloque = await verifierDestinataire(ligne);
  if (bloque) return bloque;

  const prise = await prisma.$transaction(async (tx): Promise<Prise | DejaPris | ResultatEnvoi> => {
    const v = await lireEmailVerrouille(tx, ligne.id);
    if (!v || v.ecrit_par_id !== acteur.id) return echec("inconnu");
    if (brouillonNeutralise(v)) return echec("neutralise");
    const l = await tx.emailManuel.findUnique({ where: { id: ligne.id } });
    if (!l) return echec("inconnu");
    if (v.statut === "en_file" || v.statut === "envoye") {
      return { statut: v.statut, n: l.tentatives };
    }
    if (v.statut !== "echec") return echec("inconnu");
    // Relu sous le verrou : le worker peut avoir noté « issue inconnue » entre-temps.
    if (l.motif?.startsWith(PREFIXE_ISSUE_INCONNUE)) return echec("issue_inconnue");
    if (l.envoyeLe !== null) return { ok: true, dejaParti: true };
    if (l.destinataireHash !== ligne.destinataireHash) return echec("inconnu");
    if (l.corpsHtml === null || l.corpsTexte === null || l.messageId === null) {
      return echec("inconnu");
    }
    const pieces = await piecesAEnvoyer(l.id, tx);
    if (pieces === null) return echec("pieces");
    const n = l.tentatives + 1;
    const pris = await tx.emailManuel.updateMany({
      where: { id: l.id, ecritParId: acteur.id, statut: "echec", tentatives: l.tentatives },
      data: {
        statut: "en_file",
        tentatives: n,
        misEnFileLe: new Date(),
        echecLe: null,
        motif: null,
        modifieLe: new Date(),
      },
    });
    if (pris.count !== 1) return echec("inconnu");
    await journaliserGeste(tx, "rejeu", acteur.id, l.id, { exiger: true, n });
    return { n, piecesIds: pieces.map((p) => p.id) };
  }, OPTIONS_TRANSACTION);
  if ("ok" in prise) return prise;
  return "statut" in prise ? dejaPris(ligne.id, prise.statut, prise.n) : mettreEnFile(ligne, prise);
}
