/**
 * Qualiopi — Server Actions du suivi des remboursements de la garantie Journée IA (CGV art. 47.10).
 *
 * Règle retenue : « variante brief » (demande écrite sous 30 j après le rapport ; réponse sous 15 j,
 * sinon réputée acceptée ; virement sous 30 j après l'acceptation). Demande reçue après les 30 jours : jamais d'acceptation
 * tacite, le dirigeant choisit (rembourser : virement sous 30 j après la décision ; refuser ; offrir
 * un avoir ≤ 4 470 € HT). Les échéances se CALCULENT
 * (`calculerEcheances`) : on n'écrit que des dates saisies par un humain. « Réputée acceptée » n'est
 * jamais écrite par un robot.
 *
 * Gardes : saisie de dates et archivage = `requireAdminWrite` ; décision et virement (argent) =
 * `requireHabilitation("facturer")`. Chaque écriture et sa trace `ActivityLog` partagent la même
 * transaction : sans trace, pas d'acte. Aucune suppression : on archive.
 */

"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { adminPath } from "@/lib/admin-path";
import {
  donneesJournalQualiopi,
  requireAdminWrite,
  requireHabilitation,
} from "@/server/actions/qualiopi/_guards";
import { aujourdhuiParis, jourIso } from "@/lib/garantie-journee-ia/presentation";
import {
  DECISIONS,
  etatApresAvoirRembourse,
  eurosEnCentimes,
  refusDecision,
  refusDemande,
  plafondRemboursementCents,
  refusVirement,
  refusVirementSansAvoir,
  repartirRemboursement,
  verifierMontantAvoir,
} from "@/server/garanties-journee-ia/regles";
import {
  dossiersDejaRembourses,
  lireGarantie,
  resoudreFacturesGarantie,
} from "@/server/garanties-journee-ia/lecture";
import { genererAvoirFacture } from "@/server/qualiopi/financements/facture-libre";
import { AVERTISSEMENT_PARTS_NON_RECALCULEES } from "@/server/qualiopi/financements/dossier-financement";

const SOUS_CHEMIN = "garanties-journee-ia";
const uuid = z.string().uuid();
const jour = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function liste(): string {
  return adminPath("fr", SOUS_CHEMIN);
}
function fiche(id: string): string {
  return adminPath("fr", `${SOUS_CHEMIN}/${id}`);
}
/** Redirige vers `chemin` avec le message d'erreur (jamais de redirection vers une valeur du formulaire). */
function refuser(chemin: string, message: string): never {
  redirect(`${chemin}?erreur=${encodeURIComponent(message)}`);
}
function texte(f: FormData, nom: string): string {
  const v = f.get(nom);
  return typeof v === "string" ? v.trim() : "";
}
/** Date facultative : "" → null ; invalide → undefined. */
function jourFacultatif(f: FormData, nom: string): string | null | undefined {
  const t = texte(f, nom);
  if (!t) return null;
  const ok = jour.safeParse(t).success && !Number.isNaN(Date.parse(`${t}T00:00:00Z`));
  return ok ? t : undefined;
}
/** Erreur métier levée DANS une transaction (annule tout) puis rendue à l'écran, jamais en 500. */
class ErreurGarantie extends Error {}
const enDate = (iso: string | null): Date | null => (iso ? new Date(`${iso}T00:00:00Z`) : null);

/* ── 1. Création ─────────────────────────────────────────────────────────────── */

/**
 * Crée un dossier. Si `auditMissionId` est fourni, client, date de la journée, prix et devis sont
 * repris de la mission (prérempli, jamais écrasé par une saisie vide).
 */
export async function creerGarantieJourneeIaAction(formData: FormData): Promise<void> {
  const session = await requireAdminWrite();
  const chemin = adminPath("fr", `${SOUS_CHEMIN}/nouveau`);

  const missionId = texte(formData, "auditMissionId");
  if (missionId && !uuid.safeParse(missionId).success) refuser(chemin, "Mission d'audit invalide.");
  const mission = missionId
    ? await prisma.auditMission.findUnique({
        where: { id: missionId },
        select: { clientId: true, dateDebut: true, montantHtCents: true, devisId: true },
      })
    : null;
  if (missionId && !mission) refuser(chemin, "Mission d'audit introuvable.");

  const clientId = texte(formData, "clientId") || mission?.clientId || "";
  if (!uuid.safeParse(clientId).success) refuser(chemin, "Client obligatoire.");
  const dateJournee = texte(formData, "dateJournee") || jourIso(mission?.dateDebut) || "";
  if (!jour.safeParse(dateJournee).success) refuser(chemin, "Date de la journée obligatoire.");
  const prix = texte(formData, "prixHtEuros")
    ? eurosEnCentimes(texte(formData, "prixHtEuros"))
    : (mission?.montantHtCents ?? null);
  const seuil = eurosEnCentimes(texte(formData, "seuilHtEuros"));
  if (prix === null || prix <= 0) refuser(chemin, "Prix HT invalide.");
  if (seuil === null || seuil <= 0) refuser(chemin, "Seuil HT invalide.");
  const devisId = texte(formData, "devisId") || mission?.devisId || null;
  if (devisId && !uuid.safeParse(devisId).success) refuser(chemin, "Devis invalide.");

  const client = await prisma.client.findUnique({
    where: { id: clientId },
    select: { id: true, siren: true },
  });
  if (!client) refuser(chemin, "Client introuvable.");
  if (
    missionId &&
    (await prisma.garantieJourneeIa.findUnique({
      where: { auditMissionId: missionId },
      select: { id: true },
    }))
  ) {
    refuser(chemin, "Cette mission a déjà un dossier de garantie.");
  }

  const doublons = await dossiersDejaRembourses(client.siren);
  const id = await prisma.$transaction(async (tx) => {
    const cree = await tx.garantieJourneeIa.create({
      data: {
        clientId,
        devisId,
        auditMissionId: missionId || null,
        sirenSnapshot: client.siren,
        prixHtCents: prix as number,
        seuilHtCents: seuil as number,
        dateJournee: enDate(dateJournee) as Date,
        notes: texte(formData, "notes") || null,
        creePar: session.userId,
      },
      select: { id: true },
    });
    await tx.activityLog.create({
      data: await donneesJournalQualiopi({
        action: "qualiopi.garantie_journee_ia.create",
        targetType: "GarantieJourneeIa",
        targetId: cree.id,
        changes: {
          clientId,
          dateJournee,
          prixHtCents: prix,
          seuilHtCents: seuil,
          auditMissionId: missionId || null,
        },
        session,
      }),
    });
    return cree.id;
  });
  revalidatePath(liste());
  redirect(`${fiche(id)}${doublons.length > 0 ? "?avertissement=siren" : ""}`);
}

/* ── 2. Dates saisies (rapport, demande) et notes ────────────────────────────── */

export async function enregistrerDatesGarantieJourneeIaAction(formData: FormData): Promise<void> {
  const session = await requireAdminWrite();
  const id = texte(formData, "id");
  if (!uuid.safeParse(id).success) refuser(liste(), "Dossier invalide.");
  const dossier = await lireGarantie(id);
  if (!dossier) refuser(liste(), "Dossier introuvable.");
  if (dossier.archiveLe) refuser(fiche(id), "Dossier archivé : le désarchiver d'abord.");

  const rapport = jourFacultatif(formData, "rapportRemisLe");
  const demande = jourFacultatif(formData, "demandeRecueLe");
  if (rapport === undefined || demande === undefined) refuser(fiche(id), "Date invalide.");
  const apres = { ...dossier, rapportRemisLe: rapport, demandeRecueLe: demande };
  if (dossier.virementLe && demande !== dossier.demandeRecueLe) {
    refuser(fiche(id), "Le virement est saisi : la date de la demande ne peut plus changer.");
  }
  const refus = refusDemande(apres, demande);
  if (refus) refuser(fiche(id), refus);
  if (!rapport && demande) refuser(fiche(id), "Saisir d'abord la date de remise du rapport.");

  await prisma.$transaction(async (tx) => {
    await tx.garantieJourneeIa.update({
      where: { id },
      data: {
        rapportRemisLe: enDate(rapport),
        demandeRecueLe: enDate(demande),
        notes: texte(formData, "notes") || null,
      },
    });
    await tx.activityLog.create({
      data: await donneesJournalQualiopi({
        action: "qualiopi.garantie_journee_ia.dates",
        targetType: "GarantieJourneeIa",
        targetId: id,
        changes: {
          rapportRemisLe: { avant: dossier.rapportRemisLe, apres: rapport },
          demandeRecueLe: { avant: dossier.demandeRecueLe, apres: demande },
        },
        session,
      }),
    });
  });
  revalidatePath(liste());
  redirect(`${fiche(id)}?ok=dates`);
}

/* ── 2 bis. Devis rattaché (dossier créé sans lui) ─────────────────────────────── */

/**
 * Dit de quelle commande parle un dossier existant. Le devis doit être celui du même client. Un dossier dont
 * l'avoir est émis ne change plus de commande : l'avoir a été calculé sur les factures de l'ancienne.
 */
export async function rattacherDevisGarantieJourneeIaAction(formData: FormData): Promise<void> {
  const session = await requireAdminWrite();
  const id = texte(formData, "id");
  if (!uuid.safeParse(id).success) refuser(liste(), "Dossier invalide.");
  const devisId = texte(formData, "devisId");
  if (!uuid.safeParse(devisId).success) refuser(fiche(id), "Choisir la commande (devis).");
  const dossier = await lireGarantie(id);
  if (!dossier) refuser(liste(), "Dossier introuvable.");
  if (dossier.archiveLe) refuser(fiche(id), "Dossier archivé : le désarchiver d'abord.");
  const devis = await prisma.devis.findUnique({
    where: { id: devisId },
    select: { clientId: true, journeeIa: true },
  });
  if (!devis || devis.clientId !== dossier.clientId)
    refuser(fiche(id), "Ce devis n'est pas celui du client de ce dossier.");
  // Même choix que l'écran : un devis « Journée IA », ou celui déjà rattaché.
  if (!devis.journeeIa && devisId !== dossier.devisId)
    refuser(fiche(id), "Ce devis n'est pas un devis « Journée IA ».");

  const fait = await prisma.$transaction(async (tx) => {
    // Conditionnelle : un avoir émis ou un archivage arrivé entre-temps n'est pas contourné.
    const maj = await tx.garantieJourneeIa.updateMany({
      where: { id, archiveLe: null, avoirId: null },
      data: { devisId },
    });
    if (maj.count !== 1) return false;
    await tx.activityLog.create({
      data: await donneesJournalQualiopi({
        action: "qualiopi.garantie_journee_ia.devis",
        targetType: "GarantieJourneeIa",
        targetId: id,
        changes: { devisId: { avant: dossier.devisId, apres: devisId } },
        session,
      }),
    });
    return true;
  });
  if (!fait) refuser(fiche(id), "L'avoir de ce dossier est émis : la commande ne change plus.");
  revalidatePath(liste());
  redirect(`${fiche(id)}?ok=devis`);
}

/* ── 3. Décision (argent) ────────────────────────────────────────────────────── */

const schemaDecision = z.object({
  id: uuid,
  decision: z.enum(DECISIONS),
  decisionLe: jour,
});

export async function enregistrerDecisionGarantieJourneeIaAction(
  formData: FormData,
): Promise<void> {
  const session = await requireHabilitation("facturer");
  const p = schemaDecision.safeParse({
    id: texte(formData, "id"),
    decision: texte(formData, "decision"),
    decisionLe: texte(formData, "decisionLe"),
  });
  if (!p.success) refuser(liste(), "Décision ou date invalide.");
  const { id, decision, decisionLe } = p.data;
  const dossier = await lireGarantie(id);
  if (!dossier) refuser(liste(), "Dossier introuvable.");
  if (dossier.archiveLe) refuser(fiche(id), "Dossier archivé : le désarchiver d'abord.");

  const motif = texte(formData, "motifDecision") || null;
  const refus = refusDecision(dossier, { decision, decisionLe, motif });
  if (refus) refuser(fiche(id), refus);

  let montant: number | null = null;
  if (decision === "remboursement") {
    // Montant saisi = TTC rendu au client (plafond art. 47.10 f : prix HT + TVA 20 %).
    montant = eurosEnCentimes(texte(formData, "montantRembourseEuros"));
    if (montant === null || montant <= 0) refuser(fiche(id), "Montant remboursé invalide.");
    if (montant > plafondRemboursementCents(dossier.prixHtCents))
      refuser(fiche(id), "Montant remboursé incohérent avec le prix.");
  }
  const total0 = texte(formData, "totalGainsEuros")
    ? eurosEnCentimes(texte(formData, "totalGainsEuros"))
    : null;
  // Un remboursement déjà décidé a ÉMIS un avoir : rejeu identique = rien à faire (double clic),
  // tout autre changement = refus (une pièce émise ne se supprime pas).
  const etat = etatApresAvoirRembourse(dossier, { decision, montantCents: montant });
  if (etat.type === "idempotent") {
    // Même montant : rejeu (double clic) — SAUF si la fiche a changé de date, de note ou de gains,
    // qu'on ne perd pas en silence : la décision est figée par l'avoir.
    const memeNote = (motif ?? "") === (dossier.motifDecision ?? "");
    const memeTotal = !texte(formData, "totalGainsEuros") || total0 === dossier.totalGainsCents;
    if (decisionLe !== dossier.decisionLe || !memeNote || !memeTotal)
      refuser(
        fiche(id),
        "L'avoir est émis : la date de réponse, la note et le total des gains ne se modifient plus.",
      );
    redirect(`${fiche(id)}?ok=decision`);
  }
  if (etat.type === "refus") refuser(fiche(id), etat.message);

  let montantAvoir: number | null = null;
  if (decision === "avoir") {
    const v = verifierMontantAvoir(eurosEnCentimes(texte(formData, "montantAvoirEuros")));
    if (!v.ok) refuser(fiche(id), v.message);
    montantAvoir = v.cents;
  }
  const total = texte(formData, "totalGainsEuros")
    ? eurosEnCentimes(texte(formData, "totalGainsEuros"))
    : null;
  if (texte(formData, "totalGainsEuros") && total === null)
    refuser(fiche(id), "Total des gains invalide.");

  if (decision === "remboursement") {
    // ── Remboursement : un VRAI avoir PAR facture touchée, tous émis dans UNE transaction ──
    // Le montant décidé (TTC) est réparti sur les factures du même devis : le solde d'abord, puis
    // l'acompte. C'est l'avoir (`avoirDeId`) que lit la reprise de commission (avoir-client.ts).
    // En garantie l'acompte n'est PAS « acquis » (la règle ne vaut que pour une annulation).
    // Un avoir « geste commercial » déjà lié ne se remplace pas en silence par un remboursement.
    if (dossier.decision === "avoir" && dossier.avoirId)
      refuser(
        fiche(id),
        "Un avoir « geste commercial » est déjà lié à ce dossier : le traiter d'abord (Hub factures) avant de décider un remboursement.",
      );
    const note = motif ? ` — ${motif}` : "";
    const pdfs: Array<() => Promise<string | null>> = [];
    const recalculs: Array<() => Promise<boolean>> = [];
    let erreur: string | null = null;
    try {
      await prisma.$transaction(
        async (tx) => {
          // Verrou de ligne : un second clic simultané attend la fin du premier, puis relit.
          await tx.$executeRaw`SELECT id FROM garanties_journee_ia WHERE id = ${id}::uuid FOR UPDATE`;
          const frais = await tx.garantieJourneeIa.findUnique({
            where: { id },
            select: { decision: true, avoirId: true, virementLe: true, archiveLe: true },
          });
          if (
            !frais ||
            frais.virementLe ||
            frais.archiveLe ||
            (frais.decision === "remboursement" && frais.avoirId)
          ) {
            throw new ErreurGarantie(
              "Ce dossier vient d'être modifié (avoir déjà émis, virement saisi ou archivage) : recharger la page.",
            );
          }
          // Factures et capacités RELUES sous verrou (un avoir du Hub arrivé entre-temps est vu), puis
          // répartition : tout refus ici annule la transaction et passe par la relecture « double clic ».
          const aVerrouiller = await resoudreFacturesGarantie(dossier, tx);
          if (!aVerrouiller.ok) throw new ErreurGarantie(aVerrouiller.message);
          // Toutes les factures du dossier verrouillées d'UN bloc, dans l'ordre des identifiants,
          // avant le premier avoir : un avoir du Hub ou un encaissement attend, sans interblocage.
          const verrouillees = aVerrouiller.factures.map((f) => f.id);
          await tx.$queryRaw`SELECT id FROM "factures_formation" WHERE id = ANY(${verrouillees}::uuid[]) ORDER BY id FOR UPDATE`;
          // Seconde lecture, sous verrou : c'est elle qu'on répartit.
          const cible = await resoudreFacturesGarantie(dossier, tx);
          if (!cible.ok) throw new ErreurGarantie(cible.message);
          if (cible.factures.some((f) => !verrouillees.includes(f.id)))
            throw new ErreurGarantie(
              "Les factures de ce dossier viennent de changer : recharger la page et recommencer.",
            );
          const repart = repartirRemboursement(
            cible.factures.map((f) => ({
              id: f.id,
              numero: f.numero,
              capaciteTtcCents: f.rendableTtcCents,
              atteignable: f.atteignable,
            })),
            montant as number,
          );
          if (!repart.ok) throw new ErreurGarantie(repart.message);
          // Une seule voie de création : `genererAvoirFacture`, dans CETTE transaction. Un échec sur
          // l'une des factures annule tous les avoirs (et les numéros consommés).
          const emis: Array<{
            factureId: string;
            factureNumero: string;
            avoirId: string;
            avoirNumero: string;
            htCents: number;
            ttcCents: number;
          }> = [];
          for (const part of repart.parts) {
            const r = await genererAvoirFacture(
              {
                factureId: part.id,
                montantTtcCents: part.ttcCents,
                motif: `Remboursement de la Journée IA (CGV art. 47.10)${note}`,
              },
              { tx },
            );
            if (r.produirePdf) pdfs.push(r.produirePdf);
            if (r.recalculerParts) recalculs.push(r.recalculerParts);
            emis.push({
              factureId: part.id,
              factureNumero: part.numero,
              avoirId: r.avoirId,
              avoirNumero: r.numero,
              htCents: r.montantHtCents,
              ttcCents: r.montantTtcCents,
            });
          }
          const totalTtc = emis.reduce((n, e) => n + e.ttcCents, 0);
          // Le dossier pointe sur le PREMIER avoir (le solde) ; tous figurent au journal.
          const premier = emis[0];
          if (!premier) throw new ErreurGarantie("Aucun avoir à émettre.");
          await tx.garantieJourneeIa.update({
            where: { id },
            data: {
              decision,
              decisionLe: enDate(decisionLe),
              motifDecision: motif,
              // Le TTC réellement porté par les avoirs : ce que le virement devra égaler.
              montantRembourseCents: totalTtc,
              montantAvoirHtCents: null,
              totalGainsCents: total,
              factureId: premier.factureId,
              avoirId: premier.avoirId,
              avoirEmisLe: enDate(aujourdhuiParis()),
            },
          });
          await tx.activityLog.create({
            data: await donneesJournalQualiopi({
              action: "qualiopi.garantie_journee_ia.decision",
              targetType: "GarantieJourneeIa",
              targetId: id,
              changes: {
                decision: { avant: dossier.decision, apres: decision },
                decisionLe,
                montantRembourseCents: totalTtc,
                factureId: premier.factureId,
                avoirId: premier.avoirId,
                avoirs: emis,
              },
              session,
            }),
          });
          for (const e of emis) {
            await tx.activityLog.create({
              data: await donneesJournalQualiopi({
                action: "facturation.avoir.emettre",
                targetType: "FactureFormation",
                targetId: e.factureId,
                changes: {
                  avoirId: e.avoirId,
                  avoirNumero: e.avoirNumero,
                  montantHtCents: e.htCents,
                  montantTtcCents: e.ttcCents,
                  origine: "garantie_journee_ia",
                  garantieId: id,
                },
                session,
              }),
            });
          }
        },
        // Plusieurs avoirs + lectures de facturation : au-delà des 5 s par défaut sous charge.
        { timeout: 15_000 },
      );
    } catch (e) {
      // Erreurs techniques (Prisma…) : jamais recopiées dans l'URL.
      erreur =
        e instanceof Error && !/^Prisma/.test(e.name)
          ? e.message
          : "Émission de l'avoir impossible : réessayer ou voir le journal.";
    }
    // Parts du dossier de financement, APRÈS validation : un échec ne défait aucun avoir, il se dit.
    let partsAJour = true;
    if (!erreur)
      for (const recalculer of recalculs) partsAJour = (await recalculer()) && partsAJour;
    // PDF des avoirs APRÈS validation (fail-soft : l'avoir reste émis sans PDF).
    if (!erreur) await Promise.allSettled(pdfs.map((p) => p()));
    // Double clic simultané : le premier a réussi, le second échoue sur verrou. On relit.
    if (erreur) {
      const frais = await lireGarantie(id);
      if (frais?.decision === "remboursement" && frais.avoirId) {
        // Succès seulement si CE qui vient d'être saisi est ce qui a été enregistré par l'autre clic.
        if (
          frais.montantRembourseCents === montant &&
          (!texte(formData, "totalGainsEuros") || total === frais.totalGainsCents) &&
          frais.decisionLe === decisionLe &&
          (frais.motifDecision ?? "") === (motif ?? "")
        ) {
          revalidatePath(liste());
          redirect(`${fiche(id)}?ok=decision`);
        }
        refuser(
          fiche(id),
          "L'avoir est émis avec d'autres valeurs que celles saisies : la décision ne se modifie plus.",
        );
      }
    }
    // Hors du try : `refuser` lève NEXT_REDIRECT, qu'un catch avalerait.
    if (erreur) refuser(fiche(id), erreur);
    revalidatePath(liste());
    if (!partsAJour)
      refuser(
        fiche(id),
        `Décision enregistrée et avoir émis. ${AVERTISSEMENT_PARTS_NON_RECALCULEES}`,
      );
    redirect(`${fiche(id)}?ok=decision`);
  }

  // ── Refus et « offrir un avoir » (geste commercial) : chemin INCHANGÉ ──
  const avoirEmisLe = jourFacultatif(formData, "avoirEmisLe");
  if (avoirEmisLe === undefined) refuser(fiche(id), "Date d'avoir invalide.");
  // L'identifiant saisi ne vaut que pour « offrir un avoir » ; un refus n'en porte pas.
  const avoirId = decision === "avoir" ? texte(formData, "avoirId") || null : null;
  if (avoirId && !uuid.safeParse(avoirId).success)
    refuser(fiche(id), "Identifiant d'avoir invalide.");
  // Contrat apporteur 2.8, art. 4.5 : un bon d'achat offert à titre exceptionnel ne reprend aucune
  // commission, alors qu'un avoir du Hub rattaché à une facture commissionnée la reprend
  // (`reprendreApresAvoirsClients`). Cette décision n'émet aucun avoir : on refuse donc de relier
  // un tel avoir. Même périmètre que la reprise : la commission peut être portée par une autre
  // facture du même devis (acompte / solde).
  if (avoirId) {
    const piece = await prisma.factureFormation.findUnique({
      where: { id: avoirId },
      select: {
        numero: true,
        avoirDe: { select: { id: true, numero: true, devisId: true } },
      },
    });
    if (!piece) refuser(fiche(id), "Aucune pièce de facturation ne porte cet identifiant d'avoir.");
    if (!piece.avoirDe)
      refuser(
        fiche(id),
        `La pièce ${piece.numero} n'est pas un avoir : un bon d'achat ne s'enregistre pas avec l'identifiant d'une facture.`,
      );
    const memeDevis = piece.avoirDe.devisId
      ? await prisma.factureFormation.findMany({
          where: { devisId: piece.avoirDe.devisId, avoirDeId: null },
          select: { id: true },
        })
      : [];
    const commissions = await prisma.commissionApporteur.count({
      where: {
        factureId: { in: [piece.avoirDe.id, ...memeDevis.map((f) => f.id)] },
        statut: { not: "annulee" },
      },
    });
    if (commissions > 0)
      refuser(
        fiche(id),
        `L'avoir ${piece.numero} est imputé sur la facture ${piece.avoirDe.numero}, qui porte une commission d'apporteur : cet avoir fait reprendre la commission de l'apporteur au prochain passage (contrat apporteur, art. 4.5), alors qu'un bon d'achat offert à titre exceptionnel ne reprend rien. Ne l'enregistrez pas ici et prévenez le pilote : l'avoir est déjà émis, la commission est à corriger à la main. À l'avenir, n'émettez jamais un bon d'achat comme avoir du Hub sur une facture commissionnée ; si le client est remboursé en argent, choisissez « Rembourser ».`,
      );
  }

  let conflit: string | null = null;
  try {
    await prisma.$transaction(async (tx) => {
      // Verrou + relecture : un remboursement validé entre-temps (avoirs émis) ne s'écrase jamais.
      await tx.$executeRaw`SELECT id FROM garanties_journee_ia WHERE id = ${id}::uuid FOR UPDATE`;
      const frais = await tx.garantieJourneeIa.findUnique({
        where: { id },
        select: { decision: true, avoirId: true, virementLe: true, archiveLe: true },
      });
      if (
        !frais ||
        frais.virementLe ||
        frais.archiveLe ||
        (frais.decision === "remboursement" && frais.avoirId)
      )
        throw new ErreurGarantie(
          "Ce dossier vient d'être modifié (avoir déjà émis, virement saisi ou archivage) : recharger la page.",
        );
      await tx.garantieJourneeIa.update({
        where: { id },
        data: {
          decision,
          decisionLe: enDate(decisionLe),
          motifDecision: motif,
          montantRembourseCents: null,
          montantAvoirHtCents: montantAvoir,
          totalGainsCents: total,
          avoirEmisLe: enDate(avoirEmisLe),
          avoirId,
        },
      });
      await tx.activityLog.create({
        data: await donneesJournalQualiopi({
          action: "qualiopi.garantie_journee_ia.decision",
          targetType: "GarantieJourneeIa",
          targetId: id,
          changes: {
            decision: { avant: dossier.decision, apres: decision },
            decisionLe,
            montantRembourseCents: null,
            montantAvoirHtCents: montantAvoir,
          },
          session,
        }),
      });
    });
  } catch (e) {
    if (!(e instanceof ErreurGarantie)) throw e;
    conflit = e.message;
  }
  if (conflit) refuser(fiche(id), conflit);
  revalidatePath(liste());
  redirect(`${fiche(id)}?ok=decision`);
}

/* ── 4. Virement (argent) ────────────────────────────────────────────────────── */

export async function enregistrerVirementGarantieJourneeIaAction(
  formData: FormData,
): Promise<void> {
  const session = await requireHabilitation("facturer");
  const id = texte(formData, "id");
  if (!uuid.safeParse(id).success) refuser(liste(), "Dossier invalide.");
  const virementLe = jourFacultatif(formData, "virementLe");
  if (!virementLe) refuser(fiche(id), "Date de virement invalide.");
  const dossier = await lireGarantie(id);
  if (!dossier) refuser(liste(), "Dossier introuvable.");
  if (dossier.archiveLe) refuser(fiche(id), "Dossier archivé : le désarchiver d'abord.");
  const refus = refusVirement(dossier, virementLe, aujourdhuiParis());
  if (refus) refuser(fiche(id), refus);

  // Le montant vient de l'avoir émis par la décision « Rembourser » (même pour une demande réputée
  // acceptée : un humain enregistre d'abord la décision). Une saisie ne peut que le répéter.
  let montant = dossier.montantRembourseCents;
  const saisi = texte(formData, "montantRembourseEuros");
  if (saisi) {
    montant = eurosEnCentimes(saisi);
    if (montant === null || montant <= 0) refuser(fiche(id), "Montant remboursé invalide.");
  }
  if (montant === null) refuser(fiche(id), "Saisir le montant remboursé.");
  if (montant > plafondRemboursementCents(dossier.prixHtCents))
    refuser(fiche(id), "Montant remboursé incohérent avec le prix.");
  // Pas de virement sans l'avoir qui annule la facture et fait reprendre la commission.
  const sansAvoir = refusVirementSansAvoir(dossier, montant);
  if (sansAvoir) refuser(fiche(id), sansAvoir);

  await prisma.$transaction(async (tx) => {
    await tx.garantieJourneeIa.update({
      where: { id },
      data: { virementLe: enDate(virementLe), montantRembourseCents: montant },
    });
    await tx.activityLog.create({
      data: await donneesJournalQualiopi({
        action: "qualiopi.garantie_journee_ia.virement",
        targetType: "GarantieJourneeIa",
        targetId: id,
        changes: { virementLe, montantRembourseCents: montant },
        session,
      }),
    });
  });
  revalidatePath(liste());
  redirect(`${fiche(id)}?ok=virement`);
}

/* ── 5. Archivage (jamais de suppression) ────────────────────────────────────── */

export async function archiverGarantieJourneeIaAction(formData: FormData): Promise<void> {
  const session = await requireAdminWrite();
  const id = texte(formData, "id");
  if (!uuid.safeParse(id).success) refuser(liste(), "Dossier invalide.");
  const archiver = texte(formData, "archiver") === "oui";
  const dossier = await lireGarantie(id);
  if (!dossier) refuser(liste(), "Dossier introuvable.");

  await prisma.$transaction(async (tx) => {
    await tx.garantieJourneeIa.update({
      where: { id },
      data: { archiveLe: archiver ? new Date() : null },
    });
    await tx.activityLog.create({
      data: await donneesJournalQualiopi({
        action: archiver
          ? "qualiopi.garantie_journee_ia.archive"
          : "qualiopi.garantie_journee_ia.desarchive",
        targetType: "GarantieJourneeIa",
        targetId: id,
        changes: { archiver },
        session,
      }),
    });
  });
  revalidatePath(liste());
  redirect(`${fiche(id)}?ok=${archiver ? "archive" : "desarchive"}`);
}
