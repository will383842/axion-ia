// Retirer un apporteur du réseau, l'y remettre, ou supprimer DÉFINITIVEMENT un dossier
// jamais engagé (décision de Will, 2026-10-07).
//
// ── Retirer / Remettre (tout apporteur) ───────────────────────────────────
// Retirer : la fiche sort des listes par défaut (onglet « Retirés » pour la revoir) et le
// lien personnel du dossier cesse de fonctionner (`versionLien` + 1). RIEN n'est effacé :
// contrat, pièces, commissions, autofactures, journal. L2 (2026-11-25) : le geste, rebaptisé
// « Classer le dossier (non signé) », est REFUSÉ pour un apporteur sous contrat (`signe`,
// `a_verifier`) ; il exige un motif, tracé dans la ligne et dans le journal. Seule la
// résiliation (préavis de 30 jours, art. 11.1) met fin à un contrat.
// Remettre : la fiche revient dans les listes avec un NOUVEAU lien (`versionLien` + 1),
// qui n'est pas envoyé.
//
// ── Supprimer définitivement (dossier jamais engagé) ──────────────────────
// Seulement si le dossier n'a JAMAIS été signé et n'a ni commission (donc ni autofacture),
// ni présentation d'entreprise, ni filleul. Les contrôles sont refaits DANS la transaction
// qui supprime : un dossier signé entre l'affichage et le clic n'est pas supprimé. Le
// dossier et ses pièces partent (le contenu des pièces suit en cascade) ; la fiche
// CANDIDAT reste (règle de Will : ne jamais perdre un contact, sauf un doublon). Une ligne
// de journal est conservée.
//
// ── La table `apporteur_reseau_retrait` ───────────────────────────────────
// Séparée, à dessein (voir le schéma). Avant que la migration soit jouée — le worker et
// l'app tournent le nouveau code jusqu'à ~50 min avant elle —, la LECTURE rend « personne
// n'est retiré » au lieu de lever : une liste ne doit pas tomber pour un état accessoire.

import { Prisma } from "../../../prisma/generated/client";
import { prisma } from "@/lib/prisma";
import { ecrireTrace, preparerTrace } from "@/server/email-manuel/trace-effacement";
import { decryptPii } from "@/lib/pii-crypto";
import { neutraliserRappelGarde } from "@/server/equipe/demandes/rappel-garde";
import { ERASED_PLACEHOLDER } from "@/lib/rgpd-erase";

import { neutraliserChangementsEmail } from "./changement-email-effacement";
import { retirerPageEquipeDeLApporteur } from "./page-equipe-retrait";

/** Statuts d'un dossier ENGAGÉ : signé par l'apporteur, ou au-delà. */
const STATUTS_ENGAGES = new Set(["a_verifier", "signe", "resilie"]);

/** La table n'existe pas encore (migration pas jouée) : Prisma P2021. */
function tableAbsente(err: unknown): boolean {
  return !!err && typeof err === "object" && (err as { code?: unknown }).code === "P2021";
}

/** Les identifiants des apporteurs retirés. Vide si la table n'existe pas encore. */
export async function idsRetires(): Promise<Set<string>> {
  try {
    const lignes = await prisma.apporteurReseauRetrait.findMany({
      where: { remisLe: null },
      select: { apporteurId: true },
    });
    return new Set(lignes.map((l) => l.apporteurId));
  } catch (err) {
    if (tableAbsente(err)) return new Set();
    throw err;
  }
}

/** La date de retrait d'un apporteur, ou `null`. `null` aussi si la table n'existe pas encore. */
export async function retraitDe(apporteurId: string): Promise<Date | null> {
  try {
    const l = await prisma.apporteurReseauRetrait.findUnique({
      where: { apporteurId },
      select: { retireAt: true, remisLe: true },
    });
    return l && !l.remisLe ? l.retireAt : null;
  } catch (err) {
    if (tableAbsente(err)) return null;
    throw err;
  }
}

export type Issue = { ok: true; message: string } | { ok: false; message: string };

export const MOTIF_MIN = 3;
export const MOTIF_MAX = 500;

/**
 * Le motif est un texte libre : on masque e-mails, IBAN et téléphones avant de l'écrire en colonne
 * (le journal d'audit, conservé, ne reçoit jamais le texte). Ordre : e-mail, IBAN, puis téléphone.
 */
export function masquerCoordonnees(texte: string): string {
  return texte
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[e-mail masqué]")
    .replace(/\b[A-Za-z]{2}\d{2}(?:[ ]?[A-Za-z0-9]{3,4}){3,8}\b/g, "[IBAN masqué]")
    .replace(/(?:\+|00)?\d(?:[\s.\-]?\d){7,}/g, "[téléphone masqué]");
}

/** Refus d'un dossier sous contrat (L2, B2). `null` si le statut permet le classement. */
export function refusClassement(statut: string): string | null {
  if (statut === "signe") {
    return "Contrat en cours : le classement n'est pas possible. Pour mettre fin au contrat, utilisez « Résilier le contrat » (article 11).";
  }
  if (statut === "a_verifier") {
    return "Contrat signé par l'apporteur, en attente de votre contresignature : refusez le dossier ou contresignez-le.";
  }
  return null;
}

/**
 * Classer un dossier NON SIGNÉ (ex-« Retirer du réseau »). Refusé pour un apporteur sous
 * contrat (`signe`, `a_verifier`) : seule la résiliation (préavis de 30 jours) y met fin.
 * Motif obligatoire, écrit dans la ligne et dans le journal, dans la même transaction.
 * Un dossier `resilie` reste classable : son contrat est fini, le geste range la fiche.
 */
export async function retirerDuReseau(
  apporteurId: string,
  adminId: string,
  motifBrut?: string,
): Promise<Issue> {
  const motif = typeof motifBrut === "string" ? motifBrut.trim() : "";
  const issue = await prisma.$transaction((tx) =>
    classerDansTransaction(tx, apporteurId, adminId, motif),
  );
  if (issue.ok) await apresClassement(apporteurId);
  return issue;
}

/**
 * Lot 39, PR 5 : un apporteur retiré du réseau perd sa page « Équipe » TOUT DE SUITE. Bloc séparé :
 * le classement est fait ; une erreur ici est reprise par le rattrapage du passage quotidien.
 * À appeler APRÈS la validation de la transaction qui a classé.
 */
export async function apresClassement(apporteurId: string): Promise<void> {
  await retirerPageEquipeDeLApporteur(apporteurId, "retrait_reseau").catch(() => undefined);
}

type Tx = Prisma.TransactionClient;

/**
 * Le classement, dans la transaction de l'appelant : « À appeler » classe et note l'appel dans la
 * même transaction (jamais d'appel « Clore » écrit sans classement). Appeler ensuite `apresClassement`.
 */
export async function classerDansTransaction(
  tx: Tx,
  apporteurId: string,
  adminId: string,
  motif: string,
): Promise<Issue> {
  {
    const a = await tx.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { id: true, statut: true },
    });
    if (!a) return { ok: false, message: "Dossier introuvable." };
    const sousContrat = refusClassement(a.statut);
    if (sousContrat) return { ok: false, message: sousContrat };
    if (motif.length < MOTIF_MIN || motif.length > MOTIF_MAX) {
      return {
        ok: false,
        message: `Indiquez le motif du classement (${MOTIF_MIN} à ${MOTIF_MAX} caractères).`,
      };
    }
    const deja = await tx.apporteurReseauRetrait.findUnique({ where: { apporteurId } });
    if (deja && !deja.remisLe) return { ok: false, message: "Ce dossier est déjà classé." };
    const motifMasque = masquerCoordonnees(motif);
    if (deja) {
      // Plan 39-2 : une fiche remise puis reclassée garde sa ligne (aucune suppression).
      // La condition sur `remisLe` ne laisse passer qu'un seul de deux clics simultanés.
      const { count } = await tx.apporteurReseauRetrait.updateMany({
        where: { apporteurId, remisLe: { not: null } },
        data: {
          retireAt: new Date(),
          retirePar: adminId,
          motif: motifMasque,
          remisLe: null,
          remisPar: null,
        },
      });
      if (count === 0) return { ok: false, message: "Ce dossier est déjà classé." };
    } else {
      await tx.apporteurReseauRetrait.create({
        data: { apporteurId, retirePar: adminId, motif: motifMasque },
      });
    }
    await tx.apporteurReseau.update({
      where: { id: apporteurId },
      data: { versionLien: { increment: 1 } },
      select: { id: true },
    });
    await tx.activityLog.create({
      data: {
        adminUserId: adminId,
        action: "apporteur.retire_du_reseau",
        targetType: "apporteur_reseau",
        targetId: apporteurId,
        changes: { statut: a.statut, lienDesactive: true, motifSaisi: true },
      },
    });
    return {
      ok: true,
      message: "Dossier classé et lien du dossier désactivé. Rien n'a été effacé.",
    };
  }
}

export async function remettreDansLeReseau(apporteurId: string, adminId: string): Promise<Issue> {
  return prisma.$transaction(async (tx) => {
    // Plan 39-2 (§3.3 c, point 4) : un dossier EFFACÉ n'est jamais remis : il réapparaîtrait vide.
    const cible = await tx.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { effaceLe: true },
    });
    if (cible?.effaceLe) {
      return {
        ok: false,
        message: `Ce dossier a été effacé le ${jourFr(cible.effaceLe)} : il ne peut pas être remis dans le réseau.`,
      };
    }
    // Plan 39-2 : la remise est DATÉE, la ligne (et son motif) est gardée.
    const { count } = await tx.apporteurReseauRetrait.updateMany({
      where: { apporteurId, remisLe: null },
      data: { remisLe: new Date(), remisPar: adminId },
    });
    if (count === 0) return { ok: false, message: "Cette fiche n'est pas retirée du réseau." };
    await tx.apporteurReseau.update({
      where: { id: apporteurId },
      data: { versionLien: { increment: 1 } },
      select: { id: true },
    });
    await tx.activityLog.create({
      data: {
        adminUserId: adminId,
        action: "apporteur.remis_dans_le_reseau",
        targetType: "apporteur_reseau",
        targetId: apporteurId,
        changes: { nouveauLien: true, lienEnvoye: false },
      },
    });
    return {
      ok: true,
      message:
        "Fiche remise dans le réseau. Un nouveau lien de dossier a été créé ; il n'a pas été envoyé.",
    };
  });
}

function jourFr(d: Date): string {
  return d.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
}

/** Ce qui décide si un dossier peut être supprimé définitivement. Pure. */
export interface EtatSuppression {
  readonly statut: string;
  readonly signeParApporteurAt: Date | null;
  readonly signeParSocieteAt: Date | null;
  readonly commissions: number;
  readonly presentations: number;
  readonly filleuls: number;
  /**
   * Une fiche CANDIDAT (non effacée) porte-t-elle le contact ? Un dossier créé par
   * « Nouvel apporteur » sans fiche candidat est le SEUL endroit où vivent le nom,
   * l'adresse et le téléphone : le supprimer perdrait le contact (règle de Will).
   */
  readonly ficheCandidat: boolean;
  /** Date d'effacement du dossier (plan 39-2), ou `null`. Un dossier effacé ne s'efface pas deux fois. */
  readonly effaceLe?: Date | null;
}

/** `null` si la suppression est permise ; sinon la phrase qui dit pourquoi elle ne l'est pas. */
export function refusSuppression(e: EtatSuppression): string | null {
  if (e.effaceLe) return `Dossier déjà effacé le ${jourFr(e.effaceLe)}.`;
  if (e.signeParApporteurAt || e.signeParSocieteAt || STATUTS_ENGAGES.has(e.statut)) {
    return e.statut === "signe" || e.statut === "a_verifier"
      ? "Contrat signé : conservation légale. Pour y mettre fin, utilisez « Résilier le contrat »."
      : "Contrat signé : conservation légale. Utilisez « Classer le dossier ».";
  }
  if (e.commissions > 0) {
    return "Commissions enregistrées : conservation légale. Utilisez « Classer le dossier ».";
  }
  if (e.presentations > 0) {
    return "Entreprises présentées : conservation de l'historique. Utilisez « Classer le dossier ».";
  }
  if (e.filleuls > 0) {
    return "Cet apporteur est le parrain d'autres apporteurs. Utilisez « Classer le dossier ».";
  }
  if (!e.ficheCandidat) {
    return "Aucune fiche candidat ne conserve ce contact : le supprimer le ferait perdre. Utilisez « Classer le dossier ».";
  }
  return null;
}

/** « Jean Dupont » → « jean dupont », sans accents : ce que l'on demande de retaper. */
export function nomAConfirmer(v: string): string {
  return v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

type Lecteur = Pick<typeof prisma, "apporteurReseau" | "submission">;

async function lireEtat(
  db: Lecteur,
  apporteurId: string,
): Promise<
  | (EtatSuppression & {
      prenom: string;
      nom: string;
      emailHash: string;
      submissionId: string | null;
      pieces: number;
    })
  | null
> {
  const a = await db.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: {
      statut: true,
      prenom: true,
      nom: true,
      emailHash: true,
      submissionId: true,
      effaceLe: true,
      signeParApporteurAt: true,
      signeParSocieteAt: true,
      _count: { select: { commissions: true, presentations: true, filleuls: true, pieces: true } },
    },
  });
  if (!a) return null;
  const fiche = a.submissionId
    ? await db.submission.findFirst({
        where: { id: a.submissionId, deletedAt: null },
        select: { id: true },
      })
    : null;
  return {
    statut: a.statut,
    signeParApporteurAt: a.signeParApporteurAt,
    signeParSocieteAt: a.signeParSocieteAt,
    commissions: a._count.commissions,
    presentations: a._count.presentations,
    filleuls: a._count.filleuls,
    ficheCandidat: fiche !== null,
    prenom: a.prenom,
    nom: a.nom,
    emailHash: a.emailHash,
    submissionId: a.submissionId,
    effaceLe: a.effaceLe,
    pieces: a._count.pieces,
  };
}

export async function etatSuppression(apporteurId: string): Promise<EtatSuppression | null> {
  return lireEtat(prisma, apporteurId);
}

/** Levée pour annuler la transaction : la ligne a changé entre le contrôle et la suppression. */
class DossierModifie extends Error {}

export async function supprimerDefinitivement(
  apporteurId: string,
  adminId: string,
  nomTape: string,
): Promise<Issue> {
  const issue = await supprimerLeDossier(apporteurId, adminId, nomTape);
  if (issue.ok) {
    // Lot 39, PR 5 : un dossier supprimé ne laisse aucune fiche « Équipe » liée (improbable : un dossier non
    // signé n'a pas de page ; le rattrapage du passage quotidien n'a plus d'apporteur à regarder).
    await retirerPageEquipeDeLApporteur(apporteurId, "retrait_reseau").catch(() => undefined);
  }
  return issue;
}

async function supprimerLeDossier(
  apporteurId: string,
  adminId: string,
  nomTape: string,
): Promise<Issue> {
  // Ménage : aucune trace, sauf si la personne est déjà opposée ou effacée (le ménage couperait les
  // liens qui portent son refus). Lue avant la transaction.
  const trace = await preparerTrace(
    { fiches: [{ entiteType: "ApporteurReseau", entiteId: apporteurId }] },
    { regle: "si_interdite", origine: "dossier_apporteur", cibleId: apporteurId },
  );
  try {
    return await prisma.$transaction(async (tx) => {
      // 🔴 VERROU sur la ligne AVANT tout contrôle : une signature qui arrive pendant la
      // suppression attend la fin de la transaction (elle ne peut pas se glisser entre le
      // contrôle et l'effacement).
      await tx.$queryRaw`SELECT id FROM apporteurs_reseau WHERE id = ${apporteurId}::uuid FOR UPDATE`;
      const a = await lireEtat(tx, apporteurId);
      if (!a) return { ok: false, message: "Dossier introuvable." };
      const refus = refusSuppression(a);
      if (refus) return { ok: false, message: refus };
      const attendu = nomAConfirmer(`${decryptPii(a.prenom) ?? ""} ${decryptPii(a.nom) ?? ""}`);
      if (!attendu || nomAConfirmer(nomTape) !== attendu) {
        return { ok: false, message: "Le nom tapé ne correspond pas : rien n'a été effacé." };
      }
      const maintenant = new Date();
      // Plan 39-2 : AUCUNE suppression. Octets des pièces vidés, pièces marquées purgées ; les objets
      // de stockage éventuels sont CONSERVÉS (décision du 03/12/2026).
      await tx.pieceApporteurContenu.updateMany({
        where: { piece: { apporteurId } },
        data: { octets: Buffer.alloc(0) },
      });
      await tx.pieceApporteur.updateMany({
        where: { apporteurId, purgeeAt: null },
        data: { nomFichier: ERASED_PLACEHOLDER, libelle: null, purgeeAt: maintenant },
      });
      // Second filet : la neutralisation elle-même est CONDITIONNÉE à l'absence de signature.
      const { count } = await tx.apporteurReseau.updateMany({
        where: {
          id: apporteurId,
          effaceLe: null,
          signeParApporteurAt: null,
          signeParSocieteAt: null,
          statut: { notIn: ["a_verifier", "signe", "resilie"] },
        },
        data: {
          prenom: ERASED_PLACEHOLDER,
          nom: ERASED_PLACEHOLDER,
          email: ERASED_PLACEHOLDER,
          emailHash: `erased:${apporteurId}`, // libère l'unicité : la personne peut recandidater
          submissionId: null, // libère l'unicité : la fiche candidat reste, réutilisable
          telephone: null,
          adresse: null,
          iban: null,
          siren: null,
          denomination: null,
          numeroTva: null,
          codeNaf: null,
          statutJuridique: null,
          regimeTva: null,
          declarations: Prisma.DbNull,
          dernierMessage: null,
          noteInterne: null,
          parrainId: null,
          statut: "refuse",
          refuseAt: maintenant,
          versionLien: { increment: 1 },
          effaceLe: maintenant,
        },
      });
      if (count !== 1) throw new DossierModifie();
      await ecrireTrace(tx, trace);
      // « Présenté par » : la candidature reste, le lien y revient ; un nouveau dossier pourra s'y rattacher.
      await tx.presentationContact.updateMany({
        where: { presenteId: apporteurId, submissionId: { not: null } },
        data: { presenteId: null },
      });
      // Changements d'adresse e-mail (plan 2026-12-12) : les adresses des lignes sont vidées (ancienne et nouvelle,
      // chiffrées et masquées), la ligne reste (preuve de sécurité). Dans la transaction : tout ou rien. La table
      // existe : le socle (lot 1) est en ligne avant ce code.
      await neutraliserChangementsEmail(tx, apporteurId, maintenant);
      // Choix « rappel avant la fin d'une offre » : neutralisé (jamais supprimé), le passage planifié ne l'envoie plus.
      await neutraliserRappelGarde(tx, apporteurId);
      // Marque de classement : upsert (jamais de suppression) ; le dossier sort des listes par défaut.
      const MOTIF = "Dossier effacé (jamais engagé)";
      await tx.apporteurReseauRetrait.upsert({
        where: { apporteurId },
        create: { apporteurId, retirePar: adminId, motif: MOTIF },
        update: {
          retireAt: maintenant,
          retirePar: adminId,
          motif: MOTIF,
          remisLe: null,
          remisPar: null,
        },
      });
      await tx.activityLog.create({
        data: {
          adminUserId: adminId,
          action: "apporteur.dossier_efface",
          targetType: "apporteur_reseau",
          targetId: apporteurId,
          // Aucune donnée personnelle en clair : l'empreinte et le lien vers la fiche candidat.
          changes: {
            statut: a.statut,
            emailHash: a.emailHash,
            submissionId: a.submissionId,
            piecesNeutralisees: a.pieces,
          },
        },
      });
      return {
        ok: true,
        message:
          "Données personnelles du dossier et contenu des pièces effacés. La ligne est gardée, datée, et la fiche candidat est conservée.",
      };
    });
  } catch (err) {
    if (err instanceof DossierModifie) {
      return {
        ok: false,
        message:
          "Le dossier vient de changer (signature ?) : rien n'a été effacé. Rechargez la page.",
      };
    }
    throw err;
  }
}

/**
 * De l'ARGENT est-il encore en jeu pour cet apporteur ? Commission à qualifier, due ou en
 * attente des pièces de vigilance. Un apporteur retiré dans ce cas garde un MODE RESTREINT
 * de sa page (dépôt des attestations de vigilance) et reçoit les e-mails liés à l'argent :
 * sans cela, une commission en attente de vigilance serait confisquée de fait.
 */
export async function argentEnJeu(apporteurId: string): Promise<boolean> {
  const n = await prisma.commissionApporteur.count({
    where: { apporteurId, statut: { in: ["a_qualifier", "due", "en_attente_vigilance"] } },
  });
  return n > 0;
}

/** Gabarits liés à l'ARGENT : les seuls qui partent encore vers un apporteur retiré. */
export const GABARITS_ARGENT: ReadonlySet<string> = new Set([
  "apporteur-vigilance",
  "apporteur-commande-signee",
  // Contrat 2.6 : une commande non attribuée touche une commission attendue.
  "apporteur-commande-non-attribuee",
  "apporteur-releve",
  "apporteur-releve-mensuel",
  "apporteur-virement-fait",
  // La prime validée : de l'argent, et parfois une facture à envoyer.
  "apporteur-prime-validee",
  // Changement de compte bancaire (plan §6.1) : un apporteur retiré du réseau les reçoit encore (c'est SON argent).
  "apporteur-compte-a-confirmer",
  "apporteur-compte-demande-bloquee",
  "apporteur-compte-change",
  "apporteur-compte-refuse",
  "apporteur-compte-expire",
  // Le lien neuf qui suit une validation ou une opposition : l'accès à SON espace, donc à son argent (lot 9).
  "apporteur-lien-espace",
  // Une commission suspendue puis libérée reste de l'argent dû : l'apporteur retiré est prévenu.
  "apporteur-commission-suspension",
  // Le régime de TVA détermine ses autofactures : l'apporteur retiré en est informé.
  "apporteur-regime-tva",
  // Un manquement (art. 4.5 bis) entraîne des reprises : l'apporteur retiré en est informé.
  "apporteur-manquement",
  // Résiliation (L1a, émise depuis L1b) : l'apporteur résilié ET retiré reçoit quand même
  // la notification de sa propre résiliation.
  "apporteur-resiliation-notifiee",
  "apporteur-resiliation-effective",
  // Une commission facturée annulée après l'avoir du client (art. 4.5) : de l'argent.
  "apporteur-commission-avoir-client",
  // A1.7 : la constatation qu'un produit n'est pas commissionné concerne de l'argent attendu.
  "apporteur-non-commissionne",
]);
