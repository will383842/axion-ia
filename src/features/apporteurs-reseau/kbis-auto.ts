/**
 * Réseau d'apporteurs — demande de Kbis AUTOMATIQUE et relance J+7 (chantier #39, PR 4).
 *
 * Un dossier dont le registre public est resté muet (marqueur `_registre_indisponible` de
 * `declarations`) ne peut pas être contresigné sans Kbis. Ce passage, lancé par la branche HORAIRE
 * du worker (`reseau-facturation`), pour chaque dossier concerné :
 *
 *   1. écarte les fiches retirées du réseau, refusées, résiliées, signées, et celles où un Kbis
 *      (extrait d'immatriculation) a déjà été déposé ;
 *   2. RELIT le registre : s'il répond (même pour refuser l'admission), il n'y a plus de Kbis à
 *      demander : le marqueur est retiré et rien ne part (Williams voit le refus dans la fiche) ;
 *   3. sinon envoie UNE demande (`apporteur-kbis-<id>`), puis UNE relance à J+7
 *      (`apporteur-kbis-relance-<id>`), jamais de seconde.
 *
 * Idempotence : la clé d'envoi (`jobId`) est lue dans `EmailLog` (`dejaEnvoye`), comme les autres
 * relances du réseau, et BullMQ déduplique aussi sur elle. Aucune colonne, aucune migration.
 *
 * Historique de la fiche : les envois passent par `envoyer()` → `enqueueEmail`, qui pose la ligne
 * `EmailLog` au destinataire de l'apporteur ; `lireHistoriqueEmailsApporteur` la lit par adresse.
 *
 * Journaux et Sentry : IDENTIFIANTS et COMPTEURS seulement, jamais d'adresse, d'URL ni de jeton.
 * Plafond : 50 actions (envois ou marqueurs retirés) ET 50 lectures du registre par passage ; le
 * reste attend le passage suivant (1 h).
 * Un Kbis ne lève qu'UNE raison : `indisponible` (registre muet). `introuvable` ou `siren_invalide`
 * sont des réponses du registre : un Kbis n'y changerait rien, le dossier est écarté sans envoi.
 *
 * ⚠️ Atteint par le WORKER (tsx, hors Next) : aucun `server-only` ici (verrouillé par
 * `le-worker-n-importe-pas-server-only.spec.ts`).
 */

import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { lireRegistre } from "./annuaire";
import { dejaEnvoye } from "./commissions";
import { envoyer } from "./envois";
import { urlDossier } from "./jeton";
import { kbisAutoActif } from "./interrupteur-kbis-auto";
import { retraitDe } from "./retrait";
import { siretDe } from "./siret-apporteur";
import { signalerErreurReseau } from "./signaler";
import {
  CLE_KBIS_DEMANDE_AT,
  CLE_REGISTRE_INDISPONIBLE,
  CLE_REGISTRE_RAISON,
  registreIndisponibleMarque,
} from "./marqueur-registre";

export const PLAFOND_KBIS_AUTO = 50;
/** Plafond des LECTURES du registre par passage (un dossier écarté ou revenu en coûte une aussi). */
export const PLAFOND_LECTURES_REGISTRE = 50;
/** Une seule relance, sept jours après la demande. */
export const DELAI_RELANCE_KBIS_JOURS = 7;
/** Dossier encore « en cours » ou « à compléter » dont le marqueur a plus de 60 jours : on n'y touche pas. */
export const ANCIENNETE_MAX_MARQUEUR_JOURS = 60;

const JOUR_MS = 86_400_000;
export const PIECE_REDEMANDEE =
  "Justificatif d'immatriculation de moins de 3 mois (Kbis, extrait RNE ou avis de situation SIRENE). Pour une société, envoyez un Kbis ou un extrait RNE (ils listent les dirigeants) ; l'avis SIRENE suffit pour une entreprise individuelle.";

export const jobIdKbis = (apporteurId: string): string => `apporteur-kbis-${apporteurId}`;
export const jobIdKbisRelance = (apporteurId: string): string =>
  `apporteur-kbis-relance-${apporteurId}`;

export interface BilanKbisAuto {
  /** Interrupteur éteint : rien n'a été lu ni envoyé. */
  suspendu: boolean;
  examines: number;
  demandes: number;
  relances: number;
  registreRevenu: number;
  ecartes: number;
  erreurs: number;
  /** Lectures du registre faites pendant ce passage (plafonnées). */
  lectures: number;
}

const vide = (suspendu: boolean): BilanKbisAuto => ({
  suspendu,
  examines: 0,
  demandes: 0,
  relances: 0,
  registreRevenu: 0,
  ecartes: 0,
  erreurs: 0,
  lectures: 0,
});

interface Candidat {
  id: string;
  statut: string;
  prenom: string;
  nom: string;
  email: string;
  siren: string | null;
  versionLien: number;
  declarations: unknown;
}

function declarationsDe(d: unknown): Record<string, unknown> {
  return d && typeof d === "object" && !Array.isArray(d)
    ? { ...(d as Record<string, unknown>) }
    : {};
}

/** Le marqueur est-il assez récent pour un dossier encore ouvert ? (`a_verifier` : toujours.) */
function marqueurRattrapable(c: Candidat, maintenant: Date): boolean {
  if (c.statut === "a_verifier") return true;
  const pose = Date.parse(String(declarationsDe(c.declarations)[CLE_REGISTRE_INDISPONIBLE] ?? ""));
  if (Number.isNaN(pose)) return true;
  return maintenant.getTime() - pose <= ANCIENNETE_MAX_MARQUEUR_JOURS * JOUR_MS;
}

/**
 * Retire le marqueur « registre muet ». Lecture et écriture dans UNE transaction, et l'écriture ne
 * passe que si `majAt` n'a pas bougé : une saisie concurrente de la fiche n'est jamais écrasée.
 */
async function retirerMarqueur(apporteurId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const lu = await tx.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { declarations: true, majAt: true },
    });
    if (!lu) return;
    const declarations = declarationsDe(lu.declarations);
    if (!(CLE_REGISTRE_INDISPONIBLE in declarations) && !(CLE_REGISTRE_RAISON in declarations))
      return;
    delete declarations[CLE_KBIS_DEMANDE_AT];
    delete declarations[CLE_REGISTRE_INDISPONIBLE];
    delete declarations[CLE_REGISTRE_RAISON];
    await tx.apporteurReseau.updateMany({
      where: { id: apporteurId, majAt: lu.majAt },
      data: { declarations: declarations as never },
    });
  });
}

type Issue = "demande" | "relance" | "registre-revenu" | "ecarte" | "rien";

async function traiterUn(c: Candidat, maintenant: Date, bilan: BilanKbisAuto): Promise<Issue> {
  if (await retraitDe(c.id)) return "ecarte";
  // Un Kbis déjà déposé (jugé ou non) : la suite est entre les mains de Williams.
  const depose = await prisma.pieceApporteur.count({
    where: { apporteurId: c.id, type: "immatriculation", remplaceeAt: null },
  });
  if (depose > 0) return "ecarte";

  // L'e-mail groupé « pièces + Kbis » de la console vaut demande de Kbis : rien à redemander ici
  // (ni demande, ni relance, ni lecture du registre). La suite est entre les mains de Williams.
  if (CLE_KBIS_DEMANDE_AT in declarationsDe(c.declarations)) return "ecarte";

  // Déjà demandé : seule la relance (unique, à J+7) reste possible. Tant qu'elle n'est pas due, ou
  // si elle est partie, on ne relit même pas le registre (le dossier ne coûte plus rien au passage).
  const jobDemande = jobIdKbis(c.id);
  const jobRelance = jobIdKbisRelance(c.id);
  const demande = await prisma.emailLog.findFirst({
    where: { jobId: jobDemande, status: { not: "failed" } },
    orderBy: { createdAt: "asc" },
    select: { createdAt: true, bounceType: true },
  });
  if (demande) {
    // La demande a rebondi : l'adresse ne reçoit rien, une relance ne ferait que rebondir encore.
    if (demande.bounceType) return "ecarte";
    if (await dejaEnvoye(jobRelance)) return "rien"; // une seule relance, jamais de J+14
    if (maintenant.getTime() - demande.createdAt.getTime() < DELAI_RELANCE_KBIS_JOURS * JOUR_MS) {
      return "rien";
    }
  }

  // Avec un SIRET (plusieurs activités), c'est l'ÉTABLISSEMENT qui compte.
  const identifiant = (await siretDe(c.id)) ?? c.siren;
  if (!identifiant) return "ecarte";
  bilan.lectures += 1;
  const registre = await lireRegistre(identifiant);
  if (registre.ok) {
    // Le registre répond : plus de Kbis à demander. Un refus d'admission reste à la décision de
    // Williams (garde de contresignature) : on ne lui écrit pas.
    await retirerMarqueur(c.id);
    return "registre-revenu";
  }
  // Un Kbis ne lève que « registre muet » : toute autre raison est une réponse, pas une panne.
  if (registre.raison !== "indisponible") return "ecarte";
  // Règle de fer : le dossier doit être marqué « indisponible » (ou ancien marqueur sans raison).
  // Un dossier marqué « introuvable » n'a jamais de Kbis demandé, même si le registre est en panne
  // à CE passage.
  if (!registreIndisponibleMarque(declarationsDe(c.declarations))) return "ecarte";

  const adresse = decryptPii(c.email);
  if (!adresse) return "ecarte";
  const dossierUrl = urlDossier(c.id, c.versionLien);
  const contactName = [decryptPii(c.prenom), decryptPii(c.nom)].filter(Boolean).join(" ");
  const base = {
    gabarit: "apporteur-kbis-a-deposer" as const,
    destinataire: adresse,
    entityType: "ApporteurReseau" as const,
    entityId: c.id,
  };
  const charge = {
    contactName,
    ...(dossierUrl ? { dossierUrl } : {}),
    // Compatible avec le repli : un worker antérieur rend « dossier à compléter » avec cette pièce.
    piecesARetransmettre: [PIECE_REDEMANDEE],
    gabaritRepli: "apporteur-dossier-a-completer",
  };

  if (!demande) {
    const r = await envoyer({ ...base, jobId: jobDemande, payload: charge });
    return r === "envoye" ? "demande" : "rien";
  }
  const r = await envoyer({ ...base, jobId: jobRelance, payload: { ...charge, relance: 1 } });
  return r === "envoye" ? "relance" : "rien";
}

export async function passerKbisAuto(maintenant: Date = new Date()): Promise<BilanKbisAuto> {
  if (!kbisAutoActif()) return vide(true);
  const bilan = vide(false);
  const lignes = await prisma.apporteurReseau.findMany({
    where: {
      statut: { in: ["dossier_en_cours", "a_completer", "a_verifier"] },
      refuseAt: null,
      resilieAt: null,
    },
    orderBy: { creeAt: "asc" },
    select: {
      id: true,
      statut: true,
      prenom: true,
      nom: true,
      email: true,
      siren: true,
      versionLien: true,
      declarations: true,
    },
  });
  // Le filtre reste large : un dossier « introuvable » repasse pour retirer le marqueur si le
  // registre répond de nouveau. Les vrais « indisponible » passent d'abord sous le plafond.
  const candidats = (lignes as Candidat[])
    .filter(
      (c) =>
        CLE_REGISTRE_INDISPONIBLE in declarationsDe(c.declarations) &&
        marqueurRattrapable(c, maintenant),
    )
    .map((c, i) => ({
      c,
      i,
      rang: registreIndisponibleMarque(declarationsDe(c.declarations)) ? 0 : 1,
    }))
    .sort((a, b) => a.rang - b.rang || a.i - b.i)
    .map((x) => x.c);
  // Le plafond compte les ACTIONS (envois, marqueurs retirés), pas les dossiers examinés : les
  // premiers dossiers déjà servis ne doivent pas affamer les suivants.
  for (const c of candidats) {
    if (bilan.demandes + bilan.relances + bilan.registreRevenu >= PLAFOND_KBIS_AUTO) break;
    if (bilan.lectures >= PLAFOND_LECTURES_REGISTRE) break;
    bilan.examines += 1;
    try {
      const issue = await traiterUn(c, maintenant, bilan);
      if (issue === "demande") bilan.demandes += 1;
      else if (issue === "relance") bilan.relances += 1;
      else if (issue === "registre-revenu") bilan.registreRevenu += 1;
      else if (issue === "ecarte") bilan.ecartes += 1;
    } catch (err) {
      bilan.erreurs += 1;
      // Nom de l'erreur seulement (via signaler) : le message peut citer une adresse.
      signalerErreurReseau("kbis auto", err);
    }
  }
  return bilan;
}
