"use server";

/**
 * Devis à formules (A achat / B mise en place + abonnement) — création et édition d'un BROUILLON.
 *
 * INERTE tant que `qualiopi.devis_formules.actif` est éteint : chaque action le lit d'abord et
 * refuse, sans lire ni écrire en base. Aucun e-mail, aucune facture, aucune migration.
 *
 * Édition : `updateMany` conditionnel sur (statut brouillon, offre déjà posée, version `updatedAt`
 * lue par l'onglet). Deux onglets sur la même version : le premier enregistre et fait bouger
 * `updatedAt`, le second reçoit un refus explicite. Un devis envoyé ne se modifie pas : on le révise.
 *
 * Montants : UN seul point d'entrée, `montantsDevis` (une formule → lignes + total de sa partie
 * ponctuelle ; deux formules → lignes vides et total 0 jusqu'au choix du client).
 */

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminWrite, logQualiopiActivity } from "@/server/actions/qualiopi/_guards";
import { formulesActives } from "@/server/qualiopi/devis/interrupteur-formules";
import type { ActiviteDevis } from "@/server/qualiopi/devis/deduction-journee-ia/regle";
import {
  actionAuditDeduction,
  DeductionRefusee,
  enregistrerDeductionDuDevis,
  type GesteDeduction,
} from "@/server/qualiopi/devis/deduction-journee-ia/application";
import {
  deductionActivePourClient,
  jourDeParis,
} from "@/server/qualiopi/devis/deduction-journee-ia/branchement";
import { montantsDevis } from "@/server/qualiopi/devis/montants-devis";
import { sha256Offre } from "@/server/qualiopi/devis/offre-calculs";
import { offreDevisV1, type OffreDevisV1 } from "@/server/qualiopi/devis/offre-devis";
import { refusReglesFormules } from "@/server/qualiopi/devis/regles-commerciales";
import { lierDevisAuProjet, projetOuvrableDuClient } from "@/server/qualiopi/crm/devis-projet";
import { nextNumero } from "@/server/qualiopi/numbering/allocate";
import { withNumberRetry } from "@/server/qualiopi/numbering/retry";
import { getQualiopiConfig } from "@/server/qualiopi/config/site-settings";
import { LEGAL_MENTIONS } from "@/server/qualiopi/legal/legal-mentions";
import { regimeTvaDepuisConfig, mentionTva } from "@/server/qualiopi/legal/tva";

import {
  emailDevisEnAttente,
  MSG_EMAIL_EN_ATTENTE_MODIF,
} from "@/server/qualiopi/devis/email-devis-en-attente";

type ActionResult<T> = { data: T } | { error: string };

const MSG_ETEINT = "Le devis à formules n'est pas activé.";

/** Lignes, total et empreinte dérivés de l'offre, ou un message de refus. */
function deriver(offreBrute: unknown):
  | {
      ok: true;
      offre: OffreDevisV1;
      sha: string;
      lignes: ReturnType<typeof montantsDevis>["lignes"];
      total: number;
    }
  | { ok: false; error: string } {
  const p = offreDevisV1.safeParse(offreBrute);
  if (!p.success) {
    return { ok: false, error: `Offre invalide : ${p.error.issues[0]?.message ?? "inconnue"}` };
  }
  try {
    const m = montantsDevis({ offre: p.data, lignes: [], montantTotalHtCents: 0 });
    return {
      ok: true,
      offre: p.data,
      sha: sha256Offre(p.data),
      lignes: m.lignes,
      total: m.montantTotalHtCents,
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Montants impossibles" };
  }
}

/**
 * Déduction de la Journée IA demandée pour un devis à formules : CONDITIONNELLE (le seuil s'apprécie
 * à la signature, sur la formule choisie). `montantCents` absent = le montant proposé par la règle.
 * `null` = retirer (motif obligatoire) ; clé absente = ne rien changer.
 */
const demandeDeductionSchema = z.object({
  journeeDevisId: z.string().uuid(),
  montantCents: z.number().int().positive().optional(),
  motif: z.string().max(500).optional(),
  /** Journée sans date : date saisie par l'admin (`AAAA-MM-JJ`), jamais celle du jour. */
  dateJourneeSaisie: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});
/** Retirer la déduction : le motif est obligatoire (contrôlé par `enregistrerDeductionDuDevis`). */
const retraitDeductionSchema = z.object({ retirer: z.literal(true), motif: z.string().max(500) });
const deductionSchema = z.union([demandeDeductionSchema, retraitDeductionSchema]);

/**
 * Écrit la déduction CONDITIONNELLE d'un devis à formules : la ligne de `deductions_journee_ia`
 * (aucune ligne négative dans `lignes` : elle ne s'imprime qu'au choix retenu, via `montantsDevis`).
 * `null` retire la déduction : refusé sans motif (le geste se trace).
 */
async function enregistrerDeductionConditionnelle(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  a: {
    devisId: string;
    clientId: string;
    activite: ActiviteDevis | null;
    offre: OffreDevisV1;
    demande: z.infer<typeof deductionSchema>;
    active: boolean;
    creePar: string | null;
  },
): Promise<GesteDeduction | null> {
  const d = a.demande;
  return enregistrerDeductionDuDevis(tx, {
    devisId: a.devisId,
    clientId: a.clientId,
    activite: a.activite,
    journeeIa: false,
    lignes: [],
    offre: a.offre,
    replacesDevisId: null,
    demande:
      "retirer" in d
        ? null
        : {
            journeeDevisId: d.journeeDevisId,
            // Montant absent : celui que propose la règle.
            montantRetenuCents: d.montantCents ?? null,
            motif: d.motif ?? null,
            dateJourneeSaisie: d.dateJourneeSaisie ?? null,
          },
    motifRetrait: "retirer" in d ? d.motif : null,
    aujourdhuiParis: jourDeParis(),
    interrupteurActif: a.active,
    creePar: a.creePar,
  });
}

const modifierSchema = z.object({
  id: z.string().uuid(),
  /** Valeur `updatedAt` (ISO) lue au chargement de la page : la version qu'on croit modifier. */
  attenduMajLe: z.string().datetime(),
  offre: z.unknown(),
  refClient: z.string().trim().min(1).max(120).nullable().optional(),
  deductionJourneeIa: deductionSchema.optional(),
});

export async function modifierDevisBrouillonAction(
  input: z.infer<typeof modifierSchema>,
): Promise<ActionResult<{ id: string }>> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible pendant le build" };
  }
  const session = await requireAdminWrite();
  const p = modifierSchema.safeParse(input);
  if (!p.success) return { error: "Données invalides" };
  // Lecture seule AVANT la garde : la cible de l'interrupteur est le client du devis.
  const existant = await prisma.devis.findUnique({
    where: { id: p.data.id },
    select: { clientId: true, activite: true, client: { select: { type: true } } },
  });
  if (!(await formulesActives(undefined, { clientId: existant?.clientId ?? null }))) {
    return { error: MSG_ETEINT };
  }
  const d = deriver(p.data.offre);
  if (!d.ok) return { error: d.error };

  // Un e-mail de ce devis attend validation : le client recevrait un devis périmé.
  if (await emailDevisEnAttente(prisma, p.data.id)) return { error: MSG_EMAIL_EN_ATTENTE_MODIF };

  // D4/D6 côté serveur : le type du client est lu AVANT toute écriture (devis absent → refus).
  if (!existant) return { error: "Devis introuvable" };
  const refus = refusReglesFormules(d.offre, existant.client.type);
  if (refus) return { error: refus };

  const ecrire = (db: Pick<typeof prisma, "devis">) =>
    db.devis.updateMany({
      where: {
        id: p.data.id,
        statut: "brouillon",
        // Seul un devis déjà créé en mode formules s'édite ici : un devis classique ne
        // voit jamais ses lignes réécrites depuis cet écran.
        offreSha256: { not: null },
        updatedAt: new Date(p.data.attenduMajLe),
      },
      data: {
        offre: d.offre as never,
        offreSha256: d.sha,
        lignes: d.lignes as never,
        montantTotalHtCents: d.total,
        ...(p.data.refClient !== undefined ? { refClient: p.data.refClient } : {}),
      },
    });
  // Déduction de la Journée IA (clé absente = on ne touche à rien : chemin historique, inchangé).
  const demandeDeduction = p.data.deductionJourneeIa;
  let count: number;
  let gesteDeduction: GesteDeduction | null = null;
  if (demandeDeduction === undefined || existant === null) {
    count = (await ecrire(prisma)).count;
  } else {
    const active = await deductionActivePourClient(existant.clientId);
    try {
      count = await prisma.$transaction(async (tx) => {
        const r = await ecrire(tx);
        if (r.count === 0) return 0;
        gesteDeduction = await enregistrerDeductionConditionnelle(tx, {
          devisId: p.data.id,
          clientId: existant.clientId,
          activite: existant.activite,
          offre: d.offre,
          demande: demandeDeduction,
          active,
          creePar: session.userId,
        });
        return r.count;
      });
    } catch (err) {
      if (err instanceof DeductionRefusee) return { error: err.message };
      throw err;
    }
  }
  if (count === 0) {
    const actuel = await prisma.devis.findUnique({
      where: { id: p.data.id },
      select: { statut: true },
    });
    if (!actuel) return { error: "Devis introuvable" };
    if (actuel.statut !== "brouillon") {
      return {
        error: "Un devis envoyé ne se modifie pas : créez une révision (nouvelle version).",
      };
    }
    return {
      error: "Ce brouillon a été modifié ailleurs (autre onglet) : rechargez la page.",
    };
  }
  await logQualiopiActivity({
    action: "qualiopi.devis.modifier_brouillon",
    targetType: "Devis",
    targetId: p.data.id,
    changes: { offreSha256: d.sha, montantTotalHtCents: d.total },
    session,
  });
  const geste_gesteDeduction = gesteDeduction as GesteDeduction | null;
  if (geste_gesteDeduction) {
    await logQualiopiActivity({
      action: actionAuditDeduction(geste_gesteDeduction),
      targetType: "Devis",
      targetId: p.data.id,
      changes: { ...geste_gesteDeduction },
      session,
    });
  }
  return { data: { id: p.data.id } };
}

const creerSchema = z.object({
  clientId: z.string().uuid(),
  offre: z.unknown(),
  activite: z.enum(["implementation", "site_web"]),
  refClient: z.string().trim().min(1).max(120).optional(),
  /** Projet d'où le devis est ouvert : seul le LIEN `projet_devis` est écrit. */
  projetId: z.string().uuid().optional(),
  deductionJourneeIa: deductionSchema.optional(),
});

/** Crée un brouillon à formules (activité implémentation ou site web, client professionnel). */
export async function creerDevisFormulesAction(
  input: z.infer<typeof creerSchema>,
): Promise<ActionResult<{ id: string; numero: string }>> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible pendant le build" };
  }
  const session = await requireAdminWrite();
  const p = creerSchema.safeParse(input);
  if (!p.success) return { error: "Données invalides" };
  if (!(await formulesActives(undefined, { clientId: p.data.clientId }))) {
    return { error: MSG_ETEINT };
  }
  const d = deriver(p.data.offre);
  if (!d.ok) return { error: d.error };

  // Le client est lu AVANT toute écriture : un identifiant inexistant donnerait sinon une
  // violation de clé étrangère brute, et l'offre est réservée aux professionnels.
  const client = await prisma.client.findUnique({
    where: { id: p.data.clientId },
    select: { type: true },
  });
  if (!client) return { error: "Client introuvable : sélectionnez un client existant." };
  if (client.type !== "entreprise") {
    return {
      error: "Le devis à formules est réservé aux clients professionnels (entreprise).",
    };
  }
  const refus = refusReglesFormules(d.offre, client.type);
  if (refus) return { error: refus };
  if (
    p.data.projetId !== undefined &&
    !(await projetOuvrableDuClient(prisma, p.data.projetId, p.data.clientId))
  ) {
    return { error: "Ce projet n'appartient pas à ce client (ou a été fusionné)." };
  }

  const regime = await getQualiopiConfig("regime_tva");
  const mention = mentionTva(regimeTvaDepuisConfig(regime)) ?? LEGAL_MENTIONS.factureTvaAssujetti;
  const dateValidite = new Date();
  dateValidite.setDate(dateValidite.getDate() + 30);
  const year = new Date().getFullYear();

  const deductionActive =
    p.data.deductionJourneeIa !== undefined
      ? await deductionActivePourClient(p.data.clientId)
      : false;
  let created: { id: string; numero: string };
  let gesteCreation: GesteDeduction | null = null;
  try {
    created = await withNumberRetry(() =>
      prisma.$transaction(async (tx) => {
        const numero = await nextNumero("devis", year, (prefixe) =>
          tx.devis.findMany({
            where: { numero: { startsWith: prefixe } },
            select: { numero: true },
          }),
        );
        const devis = await tx.devis.create({
          data: {
            numero,
            clientId: p.data.clientId,
            lignes: d.lignes as never,
            montantTotalHtCents: d.total,
            mentionTva: mention,
            statut: "brouillon",
            dateValidite,
            activite: p.data.activite,
            offre: d.offre as never,
            offreSha256: d.sha,
            ...(p.data.refClient !== undefined ? { refClient: p.data.refClient } : {}),
          },
          select: { id: true, numero: true },
        });
        if (p.data.projetId !== undefined) {
          await lierDevisAuProjet(tx, {
            devisId: devis.id,
            projetId: p.data.projetId,
            clientId: p.data.clientId,
            lieParId: session.userId,
          });
        }
        if (p.data.deductionJourneeIa !== undefined) {
          gesteCreation = await enregistrerDeductionConditionnelle(tx, {
            devisId: devis.id,
            clientId: p.data.clientId,
            activite: p.data.activite,
            offre: d.offre,
            demande: p.data.deductionJourneeIa,
            active: deductionActive,
            creePar: session.userId,
          });
        }
        return devis;
      }),
    );
  } catch (err) {
    if (err instanceof DeductionRefusee) return { error: err.message };
    throw err;
  }
  await logQualiopiActivity({
    action: "qualiopi.devis.create_formules",
    targetType: "Devis",
    targetId: created.id,
    changes: {
      numero: created.numero,
      offreSha256: d.sha,
      ...(p.data.projetId !== undefined ? { projetId: p.data.projetId } : {}),
    },
    session,
  });
  const geste_gesteCreation = gesteCreation as GesteDeduction | null;
  if (geste_gesteCreation) {
    await logQualiopiActivity({
      action: actionAuditDeduction(geste_gesteCreation),
      targetType: "Devis",
      targetId: created.id,
      changes: { ...geste_gesteCreation },
      session,
    });
  }
  return { data: { id: created.id, numero: created.numero } };
}
