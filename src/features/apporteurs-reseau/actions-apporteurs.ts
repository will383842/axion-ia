"use server";

/**
 * Réseau d'apporteurs (démarrage manuel) — les actions de la FICHE APPORTEUR de la console :
 * juger une pièce, décider (contresigner, à compléter, refuser), envoyer le lien du
 * dossier, ouvrir un dossier à la main, noter, rattacher un parrain.
 *
 * Réservé aux administrateurs : ces écrans montrent des pièces d'identité et engagent la
 * Société (contresignature).
 */

import { revalidatePath } from "next/cache";
import { contratDejaSigne } from "./contrat-deja-signe";
import { lireIbanClair } from "./iban-purge";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { validerTexteLibre } from "@/lib/email/templates/texte-libre-reseau";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import {
  apercuDecision,
  apercuRenvoiContratSigne,
  appliquerDecision,
  apercuDemandePieces,
  envoyerDemandePieces,
  etatDuDossier,
  envoyerLien,
  jugerPiece,
  ouvrirDossierManuel,
  preparerLien,
  renvoyerContratSigne,
  type Decision,
} from "./verification";
import { libererSiPiecesValides } from "./commissions";
import { deposerPiece } from "./donnees";
import { MESSAGES_DEPOT, TAILLE_MAX_PIECE_MOBILE } from "@/server/pieces/depot-controle";
import { depotAutorise, MESSAGE_DOSSIER_FERME } from "./dossier-ferme";
import { ajouterMois, VIGILANCE_VALIDITE_MOIS } from "./regles";
import { apercu, type ApercuRendu } from "./apercu-envoi";
import { piecesApercuLien, type PiecesApercu } from "./pieces-apercu";
import { peutEngager, peutOuvrirDossierApporteur } from "@/server/auth/habilitations";

import { refusRattachement, type IdentiteParrainage } from "./parrainage";
import { chiffresTelephone } from "./telephone";
import { erreurNeutre } from "./nom-erreur-neutre";
import { protegerAction } from "./proteger-action";
import { signalerErreurReseau } from "./signaler";

export type Retour = { ok: true; message: string } | { ok: false; message: string };
export type RetourApercu =
  | {
      ok: true;
      email: ApercuRendu;
      dejaEnvoyeLe?: string | null;
      /** Contresignature : le nom ne correspond pas au registre, case à cocher exigée (10/10). */
      alerteNom?: string;
      /** Contresignature : registre muet et Kbis conforme, case « vérifié sur le Kbis » exigée. */
      kbisACocher?: string;
      /** Contresignature sur justificatif récent : ligne « registre public pas encore à jour ». */
      registrePasAJour?: string;
    }
  | { ok: false; message: string };

// Relecture de a1 (08/10) : la règle « contresigner » des habilitations, pas une liste de rôles
// écrite ici — un rôle ajouté ou retiré là-bas l'est aussi pour ces actions.
async function exigerAdminAvecId(): Promise<{ refus: string | null; adminId: string | null }> {
  const session = await auth();
  if (!session?.user?.id) return { refus: "Session expirée : reconnectez-vous.", adminId: null };
  const role = (session.user as { role?: string }).role ?? "";
  if (!peutEngager(role, "contresigner"))
    return { refus: "Réservé aux administrateurs.", adminId: null };
  return { refus: null, adminId: session.user.id };
}

async function exigerAdmin(): Promise<string | null> {
  return (await exigerAdminAvecId()).refus;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DECISIONS: readonly Decision[] = ["contresigner", "a_completer", "refuser"];

function rafraichir(apporteurId?: string): void {
  revalidatePath("/[locale]/[adminPrefix]/apporteurs", "page");
  if (apporteurId) revalidatePath(`/[locale]/[adminPrefix]/apporteurs/${apporteurId}`, "page");
}

const TYPES_DEPOT_ADMIN = [
  "identite",
  "rib",
  "rc_pro",
  "vigilance",
  "immatriculation",
  "autre",
  "photo",
];

function texteChamp(fd: FormData, nom: string, max: number): string {
  const v = fd.get(nom);
  return typeof v === "string"
    ? v
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .trim()
        .slice(0, max)
    : "";
}

/**
 * Dépôt ou remplacement d'une pièce par un administrateur (chantier 39, B3). Droits vérifiés ICI,
 * côté serveur, avant toute lecture ; la fiche est relue par son identifiant ; la pièce remplacée
 * (« autre ») doit appartenir à CETTE fiche (pas d'accès direct à l'objet d'un autre dossier).
 * Le RIB déposé est une pièce seule : l'IBAN de paiement ne change que par le circuit « changement
 * de compte ». Journal : type, identifiant de pièce, remplacement — jamais le nom du fichier, le
 * libellé ni le contenu ; vers Sentry, le seul nom de l'erreur.
 */
async function deposerPieceAdminActionInterne(fd: FormData): Promise<Retour> {
  const refus = await exigerAdmin();
  if (refus) return { ok: false, message: refus };
  const session = await auth();
  const adminId = session?.user?.id ?? "";
  if (!UUID.test(adminId)) return { ok: false, message: "Session expirée : reconnectez-vous." };
  const apporteurId = String(fd.get("id") ?? "").toLowerCase();
  const type = texteChamp(fd, "type", 30);
  if (!UUID.test(apporteurId)) return { ok: false, message: "Dossier inconnu." };
  if (!TYPES_DEPOT_ADMIN.includes(type)) return { ok: false, message: "Type de pièce inconnu." };
  // La photo suit le droit de VOIR les données personnelles de la fiche (celui de la page), pas
  // seulement celui d'engager : on ne dépose pas ce qu'on n'a pas le droit de voir.
  if (
    type === "photo" &&
    !peutOuvrirDossierApporteur((session?.user as { role?: string } | undefined)?.role)
  )
    return { ok: false, message: "Réservé aux administrateurs." };
  const fiche = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { id: true, statut: true },
  });
  if (!fiche) return { ok: false, message: "Dossier inconnu." };
  // Dossier fermé (décision de Williams, 04/12/2026) : pré-contrôle pour le message (la garde de `deposerPiece`, dans la transaction, fait foi), AVANT toute
  // écriture de fichier ou de base. L'interface peut masquer le bouton, elle ne protège rien.
  if (!depotAutorise(fiche.statut, type)) return { ok: false, message: MESSAGE_DOSSIER_FERME };

  const libelle = type === "autre" ? texteChamp(fd, "libelle", 120) : "";
  if (type === "autre" && libelle.length < 2)
    return { ok: false, message: "Indiquez ce que contient cette pièce (2 à 120 caractères)." };
  const remplaceId = texteChamp(fd, "remplaceId", 36).toLowerCase();
  if (remplaceId && (type !== "autre" || !UUID.test(remplaceId)))
    return { ok: false, message: "Pièce à remplacer inconnue." };

  if (type === "rib") {
    const enCours = await prisma.apporteurChangementIban.count({
      where: { apporteurId, statut: { in: ["a_confirmer", "confirmee"] } },
    });
    if (enCours > 0)
      return {
        ok: false,
        message:
          "Un changement de compte est en cours : terminez-le avant de déposer un nouveau RIB.",
      };
  }

  let expireAt: Date | null = null;
  if (type === "vigilance") {
    const v = texteChamp(fd, "dateDelivrance", 10);
    const delivree = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00.000Z`) : null;
    if (!delivree || Number.isNaN(delivree.getTime()) || delivree.getTime() > Date.now())
      return { ok: false, message: "Indiquez la date de délivrance de l'attestation." };
    expireAt = ajouterMois(delivree, VIGILANCE_VALIDITE_MOIS);
    if (expireAt.getTime() <= Date.now())
      return { ok: false, message: "Cette attestation a plus de 6 mois." };
  }

  const fichier = fd.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0)
    return { ok: false, message: "Choisissez un fichier." };
  if (fichier.size > TAILLE_MAX_PIECE_MOBILE)
    return { ok: false, message: MESSAGES_DEPOT.tailleMobile };

  try {
    const octets = new Uint8Array(await fichier.arrayBuffer());
    const r = await deposerPiece(
      apporteurId,
      type as Parameters<typeof deposerPiece>[1],
      fichier.name || "piece",
      octets,
      expireAt,
      { adminId, libelle: libelle || null, remplaceId: remplaceId || null },
    );
    if (!r.ok) return r;
    // Le dépôt est déjà enregistré : une panne du journal ne doit pas l'annoncer en échec.
    try {
      await prisma.activityLog.create({
        data: {
          adminUserId: adminId,
          action: "apporteur_reseau.piece_deposee_admin",
          targetType: "apporteur_reseau",
          targetId: apporteurId,
          changes: {
            type,
            pieceId: r.pieceId ?? null,
            remplace: (r.remplacees ?? 0) > 0,
          },
        },
      });
    } catch (err) {
      Sentry.captureException(erreurNeutre(err, "apporteurs"), {
        tags: { action: "apporteurs-piece-admin", step: "journal" },
      });
    }
    rafraichir(apporteurId);
    return {
      ok: true,
      message: type === "photo" ? "Photo enregistrée." : "Pièce enregistrée : à vérifier.",
    };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-piece-admin", step: "depot" },
    });
    return { ok: false, message: "La pièce n'a pas pu être enregistrée. Réessayez." };
  }
}

async function jugerPieceActionInterne(input: {
  apporteurId: string;
  pieceId: string;
  verdict: "conforme" | "a_retransmettre";
  motif: string | null;
}): Promise<Retour> {
  const { refus, adminId } = await exigerAdminAvecId();
  if (refus) return { ok: false, message: refus };
  if (!UUID.test(input.pieceId) || !UUID.test(input.apporteurId))
    return { ok: false, message: "Pièce inconnue." };
  const piece = await prisma.pieceApporteur.findFirst({
    where: { id: input.pieceId, apporteurId: input.apporteurId },
    select: { id: true, type: true },
  });
  if (!piece) return { ok: false, message: "Pièce inconnue." };
  // La photo ne se juge jamais et ne se redemande jamais à l'apporteur.
  if (piece.type === "photo") return { ok: false, message: "Une photo ne se vérifie pas." };
  const r = await jugerPiece(input.pieceId, input.verdict, input.motif);
  if (!r.ok) return r;
  // Le jugement est déjà enregistré : une panne du journal ne l'annule ni ne l'annonce en échec.
  // Jamais de nom de fichier ni de donnée personnelle ici : identifiants, type, verdict, motif
  // (motif = code d'une liste fermée, posé seulement pour « à retransmettre »).
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: adminId && UUID.test(adminId) ? adminId : null,
        action: "apporteur_reseau.piece_jugee",
        targetType: "apporteur_reseau",
        targetId: input.apporteurId.toLowerCase(),
        changes: {
          pieceId: input.pieceId.toLowerCase(),
          type: piece.type,
          verdict: input.verdict,
          motif: input.verdict === "a_retransmettre" ? input.motif : null,
        },
      },
    });
  } catch (err) {
    signalerErreurReseau("apporteurs-piece:journal", err);
  }
  // Pièces de vigilance conformes : les commissions en attente sont libérées TOUT DE SUITE,
  // pas au passage du lendemain.
  if (input.verdict === "conforme") {
    try {
      await libererSiPiecesValides(input.apporteurId);
    } catch (err) {
      Sentry.captureException(erreurNeutre(err, "apporteurs"), {
        tags: { action: "apporteurs-piece", step: "liberation" },
      });
    }
  }
  rafraichir(input.apporteurId);
  if (input.verdict === "conforme") return { ok: true, message: "Pièce conforme." };
  if (!r.signe)
    return {
      ok: true,
      message: "Pièce à retransmettre. Rien n'est encore parti : envoyez la demande ci-dessous.",
    };
  // Dossier signé : l'e-mail part tout seul au refus, il n'y a aucun bloc « demande ».
  return {
    ok: true,
    message: !r.envoi
      ? "Pièce refusée."
      : r.envoi === "envoye"
        ? "Pièce refusée. L'apporteur est prévenu par e-mail."
        : r.envoi === "en-validation"
          ? "Pièce refusée. L'e-mail à l'apporteur attend votre validation."
          : "Pièce refusée, mais l'e-mail à l'apporteur n'est pas parti : prévenez-le.",
  };
}

/** Aperçu de l'e-mail UNIQUE « pièces à renvoyer » (pièces à retransmettre + Kbis éventuel). */
export async function apercuDemandePiecesAction(input: {
  apporteurId: string;
  /** Mot personnel de la console (facultatif). */
  note?: string | null;
  /** Texte principal réécrit (facultatif). Jamais journalisé. */
  texte?: string | null;
}): Promise<RetourApercu> {
  const refus = await exigerAdmin();
  if (refus) return { ok: false, message: refus };
  if (!UUID.test(input.apporteurId)) return { ok: false, message: "Apporteur inconnu." };
  const texte = validerTexteLibre(input.texte);
  if (!texte.ok) return texte;
  try {
    return await apercuDemandePieces(
      input.apporteurId,
      (input.note ?? "").slice(0, 2000),
      texte.texte,
    );
  } catch (err) {
    // Ni message ni pile : une erreur de lecture peut citer une personne ou un jeton.
    Sentry.captureMessage("apporteurs-pieces: " + (err instanceof Error ? err.name : "Error"), {
      tags: { action: "apporteurs-pieces", step: "apercu" },
    });
    return { ok: false, message: "L'aperçu n'a pas pu être préparé." };
  }
}

/** Envoi au clic « Envoyer », après l'aperçu. Jamais d'envoi sans cette action. */
export async function envoyerDemandePiecesAction(input: {
  apporteurId: string;
  confirmerRenvoi?: boolean;
  /** Mot personnel de la console (facultatif), le même que dans l'aperçu. */
  note?: string | null;
  /** Texte principal réécrit : exactement celui de l'aperçu. */
  texte?: string | null;
}): Promise<Retour> {
  const refus = await exigerAdmin();
  if (refus) return { ok: false, message: refus };
  if (!UUID.test(input.apporteurId)) return { ok: false, message: "Apporteur inconnu." };
  const texte = validerTexteLibre(input.texte);
  if (!texte.ok) return texte;
  try {
    const r = await envoyerDemandePieces(
      input.apporteurId,
      input.confirmerRenvoi === true,
      (input.note ?? "").slice(0, 2000),
      texte.texte,
    );
    rafraichir(input.apporteurId);
    return r;
  } catch (err) {
    // Ni message ni pile : une erreur de lecture peut citer une personne ou un jeton.
    Sentry.captureMessage("apporteurs-pieces: " + (err instanceof Error ? err.name : "Error"), {
      tags: { action: "apporteurs-pieces", step: "envoi" },
    });
    return { ok: false, message: "La demande n'a pas pu être envoyée." };
  }
}

export async function apercuDecisionAction(input: {
  apporteurId: string;
  decision: Decision;
  note: string | null;
  /** Texte principal réécrit (facultatif). Jamais journalisé. */
  texte?: string | null;
}): Promise<RetourApercu> {
  const refus = await exigerAdmin();
  if (refus) return { ok: false, message: refus };
  if (!UUID.test(input.apporteurId) || !DECISIONS.includes(input.decision))
    return { ok: false, message: "Demande invalide." };
  const texte = validerTexteLibre(input.texte);
  if (!texte.ok) return texte;
  try {
    return await apercuDecision(
      input.apporteurId,
      input.decision,
      (input.note ?? "").slice(0, 2000),
      texte.texte,
    );
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-decision", step: "apercu" },
    });
    return { ok: false, message: "L'aperçu n'a pas pu être préparé." };
  }
}

export async function appliquerDecisionAction(input: {
  apporteurId: string;
  decision: Decision;
  note: string | null;
  /** Texte principal réécrit (facultatif). Jamais journalisé. */
  texte?: string | null;
  /** Case « J'ai vérifié : cette personne a bien le droit d'engager cette entreprise » (10/10). */
  nomVerifie?: boolean;
  /** Case « J'ai vérifié sur le Kbis… » (registre muet) ; revérifiée côté serveur (lot 39). */
  kbisVerifie?: boolean;
}): Promise<Retour> {
  const refus = await exigerAdmin();
  if (refus) return { ok: false, message: refus };
  if (!UUID.test(input.apporteurId) || !DECISIONS.includes(input.decision))
    return { ok: false, message: "Demande invalide." };
  const texte = validerTexteLibre(input.texte);
  if (!texte.ok) return texte;
  try {
    const session = await auth();
    const r = await appliquerDecision(
      input.apporteurId,
      input.decision,
      (input.note ?? "").slice(0, 2000),
      texte.texte,
      {
        nomVerifie: input.nomVerifie === true,
        kbisVerifie: input.kbisVerifie === true,
        acteurId: session?.user?.id ?? null,
      },
    );
    rafraichir(input.apporteurId);
    return r;
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-decision", step: "appliquer" },
    });
    return { ok: false, message: "La décision n'a pas pu être enregistrée." };
  }
}

async function apercuLienActionInterne(input: {
  apporteurId: string;
  mot: string | null;
  /** Texte principal réécrit (facultatif). Jamais journalisé. */
  texte?: string | null;
}): Promise<RetourApercu> {
  const refus = await exigerAdmin();
  if (refus) return { ok: false, message: refus };
  if (!UUID.test(input.apporteurId)) return { ok: false, message: "Apporteur inconnu." };
  const texte = validerTexteLibre(input.texte);
  if (!texte.ok) return texte;
  const prep = await preparerLien(input.apporteurId, input.mot, texte.texte);
  if (!prep.ok) return prep;
  // Le lien du dossier joint les annexes : leur liste vient de la règle de l'envoi, absentes comprises.
  const pieces =
    prep.envoi.gabarit === "apporteur-dossier-lien" ? await piecesApercuLien() : undefined;
  return { ok: true, email: await apercu(prep.envoi, pieces), dejaEnvoyeLe: prep.dejaEnvoyeLe };
}

/** Aperçu des pièces du renvoi du contrat signé (rien n'est envoyé). Réservé aux administrateurs. */
export async function apercuRenvoiContratSigneAction(input: {
  apporteurId: string;
}): Promise<{ ok: true; pieces: PiecesApercu } | { ok: false; message: string }> {
  const refus = await exigerAdmin();
  if (refus) return { ok: false, message: refus };
  if (!UUID.test(input.apporteurId)) return { ok: false, message: "Apporteur inconnu." };
  try {
    return await apercuRenvoiContratSigne(input.apporteurId);
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-decision", step: "apercu-renvoi-contrat" },
    });
    return { ok: false, message: "L'aperçu des pièces n'a pas pu être préparé." };
  }
}

async function envoyerLienActionInterne(input: {
  apporteurId: string;
  mot: string | null;
  /** Texte principal réécrit (facultatif). Jamais journalisé. */
  texte?: string | null;
  /** Vrai quand Will a vu « déjà envoyé le … » dans l'aperçu et confirme le renvoi. */
  confirmerRenvoi?: boolean;
}): Promise<Retour> {
  const refus = await exigerAdmin();
  if (refus) return { ok: false, message: refus };
  if (!UUID.test(input.apporteurId)) return { ok: false, message: "Apporteur inconnu." };
  const texte = validerTexteLibre(input.texte);
  if (!texte.ok) return texte;
  const r = await envoyerLien(
    input.apporteurId,
    input.mot,
    texte.texte,
    input.confirmerRenvoi === true,
  );
  rafraichir(input.apporteurId);
  return r;
}

export async function renvoyerContratSigneAction(input: { apporteurId: string }): Promise<Retour> {
  const refus = await exigerAdmin();
  if (refus) return { ok: false, message: refus };
  if (!UUID.test(input.apporteurId)) return { ok: false, message: "Apporteur inconnu." };
  try {
    const r = await renvoyerContratSigne(input.apporteurId);
    rafraichir(input.apporteurId);
    return r;
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-decision", step: "renvoi-contrat" },
    });
    return { ok: false, message: "Le renvoi n'a pas pu être préparé." };
  }
}

/**
 * PR K (2464) : l'URL d'accès en lecture aux pièces d'un apporteur RÉSILIÉ, calculée sur la
 * version courante du lien. Aucun e-mail, aucune écriture ; `message` porte l'URL.
 */
export async function lienArchiveAction(input: { apporteurId: string }): Promise<Retour> {
  const refus = await exigerAdmin();
  if (refus) return { ok: false, message: refus };
  if (!UUID.test(input.apporteurId)) return { ok: false, message: "Apporteur inconnu." };
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: input.apporteurId.toLowerCase() },
      select: { id: true, statut: true, versionLien: true },
    });
    if (!a || a.statut !== "resilie")
      return { ok: false, message: "Ce contrat n'est pas résilié." };
    // Classé (retiré du réseau) : page neutre, aucun lien d'accès aux pièces.
    const { argentEnJeu, retraitDe } = await import("./retrait");
    if (await retraitDe(a.id))
      return { ok: false, message: "Ce dossier est classé : aucun lien d'accès." };
    // Décision du dirigeant : à la fin du contrat, le lien de l'espace est coupé. Seul le
    // mode restreint garde un accès, pour déposer les attestations quand de l'argent est dû.
    if (!(await argentEnJeu(a.id)))
      return { ok: false, message: "Contrat terminé : l'accès est coupé." };
    const { urlDossier } = await import("./jeton");
    const url = urlDossier(a.id, a.versionLien);
    if (!url) return { ok: false, message: "Impossible de fabriquer le lien (secret absent)." };
    return { ok: true, message: url };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-decision", step: "lien-archive" },
    });
    return { ok: false, message: "Le lien n'a pas pu être préparé." };
  }
}

export async function revoquerEtRenvoyerLienAction(input: {
  apporteurId: string;
}): Promise<Retour> {
  const refus = await exigerAdmin();
  if (refus) return { ok: false, message: refus };
  if (!UUID.test(input.apporteurId)) return { ok: false, message: "Apporteur inconnu." };
  try {
    const session = await auth();
    const { revoquerEtRenvoyerLien } = await import("./revocation-lien");
    const r = await revoquerEtRenvoyerLien(input.apporteurId, session?.user?.id ?? "");
    rafraichir(input.apporteurId);
    return r;
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-decision", step: "revoquer-lien" },
    });
    return { ok: false, message: "Le lien n'a pas pu être révoqué." };
  }
}

export type RetourNouvelApporteur =
  | { ok: true; apporteurId: string }
  | {
      ok: false;
      message: string;
      /** Un dossier existe déjà pour cette adresse : pas de doublon, on ouvre sa fiche. */
      existant?: { apporteurId: string; statut: string; dernierLienLe: string | null };
    };

async function ouvrirDossierManuelActionInterne(input: {
  prenom: string;
  nom: string;
  email: string;
  telephone: string | null;
  submissionId?: string | null;
}): Promise<RetourNouvelApporteur> {
  const refus = await exigerAdmin();
  if (refus) return { ok: false, message: refus };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()))
    return { ok: false, message: "Adresse e-mail invalide." };
  if (input.submissionId && !UUID.test(input.submissionId))
    return { ok: false, message: "Fiche candidat inconnue." };
  const r = await ouvrirDossierManuel({
    prenom: input.prenom.slice(0, 80),
    nom: input.nom.slice(0, 80),
    email: input.email.slice(0, 200),
    telephone: input.telephone?.slice(0, 30) ?? null,
    submissionId: input.submissionId ?? null,
  });
  if (r.ok && r.existait) {
    const { statut, dernierLienLe } = await etatDuDossier(r.apporteurId);
    return {
      ok: false,
      message: `Un dossier existe déjà pour cette adresse (statut : ${statut}${dernierLienLe ? `, dernier lien envoyé le ${dernierLienLe}` : ", aucun lien envoyé"}).`,
      existant: { apporteurId: r.apporteurId, statut, dernierLienLe },
    };
  }
  rafraichir();
  if (!r.ok && r.dejaRelieA) {
    const { statut, dernierLienLe } = await etatDuDossier(r.dejaRelieA);
    return {
      ok: false,
      message: r.message,
      existant: { apporteurId: r.dejaRelieA, statut, dernierLienLe },
    };
  }
  return r.ok ? { ok: true, apporteurId: r.apporteurId } : { ok: false, message: r.message };
}

const TAILLE_PAQUET = 500;
/** Garde-fou : 40 paquets = 20 000 fiches, bien au-delà du volume réel. */
const PAQUETS_MAX = 40;

export interface CandidatTrouve {
  submissionId: string;
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  recueLe: string;
}

/**
 * « Nouvel apporteur » : les fiches de candidats apporteurs (non supprimées) dont le nom, le
 * prénom, l'adresse ou le téléphone contient la recherche. Lecture seule, 10 au plus.
 */
async function rechercherCandidatsApporteursActionInterne(
  recherche: string,
): Promise<{ ok: true; candidats: CandidatTrouve[] } | { ok: false; message: string }> {
  const refus = await exigerAdmin();
  if (refus) return { ok: false, message: refus };
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, "");
  const q = norm(recherche.slice(0, 80));
  if (q.length < 2) return { ok: true, candidats: [] };
  // Un numéro se cherche par ses CHIFFRES, quel que soit le format saisi ou stocké
  // (« 06 12 34 56 78 », « 0612345678 », « +33 6 12 34 56 78 ») — relecture de a1, 08/10.
  const qTel = chiffresTelephone(recherche.slice(0, 80));
  const { estApporteur, FILTRE_APPORTEUR_PRISMA } =
    await import("@/lib/commercial-application/est-apporteur");
  const clair = (v: string | null) => {
    try {
      return (v ? decryptPii(v) : null) ?? "";
    } catch {
      return "";
    }
  };
  const candidats: CandidatTrouve[] = [];
  // Les champs sont CHIFFRÉS : la base ne peut pas filtrer. On parcourt donc TOUTES les fiches,
  // par paquets (plus de plafond à 600, relecture de a1), jusqu'à 10 résultats.
  let curseur: string | undefined;
  for (let paquet = 0; paquet < PAQUETS_MAX && candidats.length < 10; paquet++) {
    const lignes = await prisma.submission.findMany({
      where: { deletedAt: null, ...FILTRE_APPORTEUR_PRISMA },
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
      take: TAILLE_PAQUET,
      ...(curseur ? { skip: 1, cursor: { id: curseur } } : {}),
      select: {
        id: true,
        details: true,
        contactName: true,
        contactEmail: true,
        contactPhone: true,
        submittedAt: true,
      },
    });
    if (lignes.length === 0) break;
    curseur = lignes[lignes.length - 1]!.id;
    for (const l of lignes) {
      if (!estApporteur(l.details)) continue;
      const nomComplet = clair(l.contactName);
      const email = clair(l.contactEmail);
      const telephone = clair(l.contactPhone);
      const parTexte = [nomComplet, email, telephone].some((x) => norm(x).includes(q));
      const parTel = qTel.length >= 4 && chiffresTelephone(telephone).includes(qTel);
      if (!parTexte && !parTel) continue;
      const [prenom = "", ...reste] = nomComplet.trim().split(/\s+/);
      candidats.push({
        submissionId: l.id,
        prenom,
        nom: reste.join(" "),
        email,
        telephone,
        recueLe: l.submittedAt.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }),
      });
      if (candidats.length >= 10) break;
    }
    if (lignes.length < TAILLE_PAQUET) break;
  }
  return { ok: true, candidats };
}

async function enregistrerNoteActionInterne(input: {
  apporteurId: string;
  note: string;
  /** La note telle que la page l'a lue : sert à ne jamais écraser celle d'un autre (N5). */
  noteLue: string | null;
}): Promise<Retour> {
  const refus = await exigerAdmin();
  if (refus) return { ok: false, message: refus };
  if (!UUID.test(input.apporteurId)) return { ok: false, message: "Apporteur inconnu." };
  const note = input.note.slice(0, 5000) || null;
  // Une seule écriture conditionnelle : deux enregistrements en même temps n'en font passer qu'un.
  const { count } = await prisma.apporteurReseau.updateMany({
    where: {
      id: input.apporteurId,
      ...(input.noteLue
        ? { noteInterne: input.noteLue }
        : { OR: [{ noteInterne: null }, { noteInterne: "" }] }),
    },
    data: { noteInterne: note },
  });
  if (count === 0) {
    return {
      ok: false,
      message:
        "Votre note n'est pas enregistrée : elle a été modifiée depuis l'ouverture de la page. " +
        "Copiez votre texte, rechargez la page, puis complétez la note actuelle.",
    };
  }
  rafraichir(input.apporteurId);
  return { ok: true, message: "Note enregistrée." };
}

/** Rattache un parrain (un seul niveau, jamais soi-même, jamais un filleul de soi). */
async function rattacherParrainActionInterne(input: {
  apporteurId: string;
  parrainId: string | null;
  /** Coché quand le contrat est déjà signé : « il l'avait présentée avant sa signature ». */
  presenteAvantSignature?: boolean;
}): Promise<Retour> {
  const { refus, adminId } = await exigerAdminAvecId();
  if (refus) return { ok: false, message: refus };
  if (!UUID.test(input.apporteurId)) return { ok: false, message: "Apporteur inconnu." };
  if (input.parrainId !== null) {
    if (!UUID.test(input.parrainId) || input.parrainId === input.apporteurId) {
      return { ok: false, message: "Un apporteur ne peut pas être son propre parrain." };
    }
    const choix = { siren: true, email: true, telephone: true, iban: true } as const;
    const [parrain, filleul] = await Promise.all([
      prisma.apporteurReseau.findUnique({
        where: { id: input.parrainId },
        select: { parrainId: true, statut: true, ...choix },
      }),
      prisma.apporteurReseau.findUnique({
        where: { id: input.apporteurId },
        select: choix,
      }),
    ]);
    if (!parrain) return { ok: false, message: "Parrain inconnu." };
    if (parrain.parrainId === input.apporteurId) {
      return { ok: false, message: "Ce parrain est déjà le filleul de cet apporteur." };
    }
    const identite = (a: {
      siren: string | null;
      email: string;
      telephone: string | null;
      iban: string | null;
    }): IdentiteParrainage => ({
      siren: a.siren,
      email: decryptPii(a.email) ?? null,
      telephone: decryptPii(a.telephone) ?? null,
      iban: lireIbanClair(a.iban),
    });
    const refusParrain = filleul
      ? refusRattachement({
          parrainStatut: parrain.statut,
          filleul: identite(filleul),
          parrain: identite(parrain),
        })
      : "Apporteur inconnu.";
    if (refusParrain) return { ok: false, message: refusParrain };
  }
  const avant = await prisma.apporteurReseau.findUnique({
    where: { id: input.apporteurId },
    select: { parrainId: true, statut: true, signeParApporteurAt: true },
  });
  if (!avant) return { ok: false, message: "Apporteur inconnu." };
  if (avant.parrainId === input.parrainId) return { ok: true, message: "Rien à changer." };
  const signe = contratDejaSigne(avant);
  if (signe && input.parrainId !== null && input.presenteAvantSignature !== true)
    return {
      ok: false,
      message:
        "Contrat déjà signé : cochez « Il l'avait présentée avant sa signature » (article 4.6).",
    };
  // Ce geste crée ou retire de l'argent (part du parrain) : changement et trace s'écrivent ensemble,
  // ou pas du tout.
  await prisma.$transaction(async (tx) => {
    await tx.apporteurReseau.update({
      where: { id: input.apporteurId },
      data: { parrainId: input.parrainId },
    });
    await tx.activityLog.create({
      data: {
        adminUserId: adminId && UUID.test(adminId) ? adminId : null,
        action: "apporteur_reseau.parrain_change",
        targetType: "apporteur_reseau",
        targetId: input.apporteurId.toLowerCase(),
        changes: {
          ancien: avant.parrainId,
          nouveau: input.parrainId,
          contratSigne: signe,
          presenteAvantSignature: input.presenteAvantSignature === true,
        },
      },
    });
  });
  rafraichir(input.apporteurId);
  return { ok: true, message: input.parrainId ? "Parrain rattaché." : "Parrain retiré." };
}

export async function deposerPieceAdminAction(
  ...args: Parameters<typeof deposerPieceAdminActionInterne>
): Promise<Awaited<ReturnType<typeof deposerPieceAdminActionInterne>>> {
  return (await protegerAction(
    "deposerPieceAdminAction",
    () => deposerPieceAdminActionInterne(...args),
    "La pièce n'a pas pu être enregistrée. Réessayez.",
  )) as Awaited<ReturnType<typeof deposerPieceAdminActionInterne>>;
}

export async function jugerPieceAction(
  ...args: Parameters<typeof jugerPieceActionInterne>
): Promise<Awaited<ReturnType<typeof jugerPieceActionInterne>>> {
  return (await protegerAction(
    "jugerPieceAction",
    () => jugerPieceActionInterne(...args),
    "Le jugement de la pièce n'a pas pu être enregistré. Rechargez la page pour vérifier, puis réessayez.",
  )) as Awaited<ReturnType<typeof jugerPieceActionInterne>>;
}

export async function apercuLienAction(
  ...args: Parameters<typeof apercuLienActionInterne>
): Promise<Awaited<ReturnType<typeof apercuLienActionInterne>>> {
  return (await protegerAction(
    "apercuLienAction",
    () => apercuLienActionInterne(...args),
    "L'aperçu du lien n'a pas pu être préparé. Réessayez.",
  )) as Awaited<ReturnType<typeof apercuLienActionInterne>>;
}

export async function envoyerLienAction(
  ...args: Parameters<typeof envoyerLienActionInterne>
): Promise<Awaited<ReturnType<typeof envoyerLienActionInterne>>> {
  return (await protegerAction(
    "envoyerLienAction",
    () => envoyerLienActionInterne(...args),
    "L'envoi du lien n'a pas pu être confirmé : rechargez la page pour vérifier avant de renvoyer.",
  )) as Awaited<ReturnType<typeof envoyerLienActionInterne>>;
}

export async function ouvrirDossierManuelAction(
  ...args: Parameters<typeof ouvrirDossierManuelActionInterne>
): Promise<Awaited<ReturnType<typeof ouvrirDossierManuelActionInterne>>> {
  return (await protegerAction(
    "ouvrirDossierManuelAction",
    () => ouvrirDossierManuelActionInterne(...args),
    "Le dossier n'a pas pu être ouvert. Rechargez la liste pour vérifier, puis réessayez.",
  )) as Awaited<ReturnType<typeof ouvrirDossierManuelActionInterne>>;
}

export async function enregistrerNoteAction(
  ...args: Parameters<typeof enregistrerNoteActionInterne>
): Promise<Awaited<ReturnType<typeof enregistrerNoteActionInterne>>> {
  return (await protegerAction(
    "enregistrerNoteAction",
    () => enregistrerNoteActionInterne(...args),
    "La note n'a pas pu être enregistrée. Réessayez.",
  )) as Awaited<ReturnType<typeof enregistrerNoteActionInterne>>;
}

export async function rattacherParrainAction(
  ...args: Parameters<typeof rattacherParrainActionInterne>
): Promise<Awaited<ReturnType<typeof rattacherParrainActionInterne>>> {
  return (await protegerAction(
    "rattacherParrainAction",
    () => rattacherParrainActionInterne(...args),
    "Le parrain n'a pas pu être rattaché. Réessayez.",
  )) as Awaited<ReturnType<typeof rattacherParrainActionInterne>>;
}

export async function rechercherCandidatsApporteursAction(
  ...args: Parameters<typeof rechercherCandidatsApporteursActionInterne>
): Promise<Awaited<ReturnType<typeof rechercherCandidatsApporteursActionInterne>>> {
  return (await protegerAction(
    "rechercherCandidatsApporteursAction",
    () => rechercherCandidatsApporteursActionInterne(...args),
    "La recherche n'a pas abouti. Réessayez.",
  )) as Awaited<ReturnType<typeof rechercherCandidatsApporteursActionInterne>>;
}
