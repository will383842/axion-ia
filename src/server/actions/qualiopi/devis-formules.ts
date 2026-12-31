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
import { anneePiece } from "@/lib/dates-pieces";
import { prisma } from "@/lib/prisma";
import { requireAdminWrite, logQualiopiActivity } from "@/server/actions/qualiopi/_guards";
import { formulesActives } from "@/server/qualiopi/devis/interrupteur-formules";
import { dateValiditeParDefaut } from "@/server/qualiopi/devis/date-validite";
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

const modifierSchema = z.object({
  id: z.string().uuid(),
  /** Valeur `updatedAt` (ISO) lue au chargement de la page : la version qu'on croit modifier. */
  attenduMajLe: z.string().datetime(),
  offre: z.unknown(),
  refClient: z.string().trim().min(1).max(120).nullable().optional(),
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
    select: { clientId: true, client: { select: { type: true } } },
  });
  if (!(await formulesActives(undefined, { clientId: existant?.clientId ?? null }))) {
    return { error: MSG_ETEINT };
  }
  const d = deriver(p.data.offre);
  if (!d.ok) return { error: d.error };

  // Un e-mail de ce devis attend validation : le client recevrait un devis périmé.
  if (await emailDevisEnAttente(prisma, p.data.id, { envoiSeul: true }))
    return { error: MSG_EMAIL_EN_ATTENTE_MODIF };

  // D4/D6 côté serveur : le type du client est lu AVANT toute écriture (devis absent → refus).
  if (!existant) return { error: "Devis introuvable" };
  const refus = refusReglesFormules(d.offre, existant.client.type);
  if (refus) return { error: refus };

  const { count } = await prisma.devis.updateMany({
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
  return { data: { id: p.data.id } };
}

const creerSchema = z.object({
  clientId: z.string().uuid(),
  offre: z.unknown(),
  activite: z.enum(["implementation", "site_web"]),
  refClient: z.string().trim().min(1).max(120).optional(),
  /** Projet d'où le devis est ouvert : seul le LIEN `projet_devis` est écrit. */
  projetId: z.string().uuid().optional(),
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
  const dateValidite = dateValiditeParDefaut();
  const year = anneePiece(new Date());

  const created = await withNumberRetry(() =>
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
      return devis;
    }),
  );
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
  return { data: { id: created.id, numero: created.numero } };
}
