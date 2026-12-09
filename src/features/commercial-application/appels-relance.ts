// « À appeler » — ÉCRITURE d'un appel de relance (noter, décider, clore). Cœur testable de
// `appels-relance-actions.ts` (qui, lui, porte les droits et la session).
//
// Règles (plan PLAN-A-APPELER, décisions de Will) :
//   · le 2e appel tranche : « Il va signer » ou « Clore », jamais un 2e rappel ;
//   · « Clore » = `retirerDuReseau` (lien fermé, aucun e-mail, rien d'effacé, rouvrable) ;
//   · les notes sont chiffrées (`encryptPii`) ; le journal d'audit ne reçoit JAMAIS notes ni nom.

import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { encryptPii } from "@/lib/pii-crypto";
import {
  decisionsPermises,
  DECISIONS_APPEL,
  jourParis,
  jourParisPlus,
} from "@/lib/commercial-application/a-appeler";
import { dernierJourDuLien, origineEnBase } from "@/features/apporteurs-reseau/expiration-lien";
import {
  MOTIF_MAX,
  MOTIF_MIN,
  retirerDuReseau,
  retraitDe,
} from "@/features/apporteurs-reseau/retrait";
import { envoyerLien } from "@/features/apporteurs-reseau/verification";

export type RetourAppel = { ok: true; message: string } | { ok: false; message: string };

const JOUR = /^\d{4}-\d{2}-\d{2}$/;

export const SchemaAppel = z.object({
  apporteurId: z.string().uuid(),
  joint: z.boolean(),
  notes: z.string().max(2000).optional(),
  decision: z.enum(DECISIONS_APPEL),
  revoirLe: z.string().regex(JOUR).optional(),
  renvoyerLien: z.boolean().optional(),
  motif: z.string().optional(),
});
export type EntreeAppel = z.infer<typeof SchemaAppel>;

export const JOURS_MAX_RAPPEL = 60;

export interface Auteur {
  readonly adminId: string;
  readonly nom: string | null;
}

function tableAbsente(err: unknown): boolean {
  return !!err && typeof err === "object" && (err as { code?: unknown }).code === "P2021";
}

function jjmm(jour: string): string {
  return `${jour.slice(8, 10)}/${jour.slice(5, 7)}`;
}

export async function noterAppel(
  brut: unknown,
  auteur: Auteur,
  maintenant: Date = new Date(),
): Promise<RetourAppel> {
  const lu = SchemaAppel.safeParse(brut);
  if (!lu.success) return { ok: false, message: "Saisie invalide : vérifiez l'appel." };
  const e = lu.data;
  const notes = (e.notes ?? "").trim();
  const motif = (e.motif ?? "").trim();

  const a = await prisma.apporteurReseau.findUnique({
    where: { id: e.apporteurId },
    select: { id: true, statut: true, signeParApporteurAt: true, submissionId: true },
  });
  if (!a) return { ok: false, message: "Dossier introuvable." };
  if (a.statut !== "dossier_en_cours" || a.signeParApporteurAt !== null) {
    return {
      ok: false,
      message: "Ce dossier n'est plus à appeler (signé ou en cours de vérification).",
    };
  }
  if (await retraitDe(a.id)) return { ok: false, message: "Ce dossier est classé." };

  let rang = 0;
  try {
    rang = await prisma.apporteurAppel.count({ where: { apporteurId: a.id } });
  } catch (err) {
    if (!tableAbsente(err)) throw err;
    return {
      ok: false,
      message:
        "L'enregistrement des appels n'est pas encore disponible. Réessayez dans un instant.",
    };
  }

  if (e.decision === "rappeler" && !decisionsPermises(rang).includes("rappeler")) {
    return { ok: false, message: "Deuxième appel : décision définitive (Il signe ou Clore)." };
  }

  let revoirLe: string | null = null;
  if (e.decision === "clore") {
    if (motif.length < MOTIF_MIN || motif.length > MOTIF_MAX) {
      return {
        ok: false,
        message: `Indiquez le motif du classement (${MOTIF_MIN} à ${MOTIF_MAX} caractères).`,
      };
    }
  } else {
    if (!e.revoirLe) return { ok: false, message: "Indiquez la date du prochain rappel." };
    const demain = jourParisPlus(maintenant, 1);
    const max = jourParisPlus(maintenant, JOURS_MAX_RAPPEL);
    if (!Number.isFinite(Date.parse(e.revoirLe)) || e.revoirLe < demain || e.revoirLe > max) {
      return {
        ok: false,
        message: `La date doit être comprise entre demain et ${JOURS_MAX_RAPPEL} jours.`,
      };
    }
    revoirLe = e.revoirLe;
  }
  const renvoyer = e.decision === "va_signer" && e.renvoyerLien === true;

  const appel = await prisma.$transaction(async (tx) => {
    const cree = await tx.apporteurAppel.create({
      data: {
        apporteurId: a.id,
        joint: e.joint,
        notes: notes ? encryptPii(notes) : null,
        decision: e.decision,
        revoirLe: revoirLe ? new Date(`${revoirLe}T00:00:00.000Z`) : null,
        lienRenvoye: renvoyer,
        parAdminId: auteur.adminId,
        parNom: auteur.nom ? auteur.nom.slice(0, 255) : null,
        appeleAt: maintenant,
      },
      select: { id: true },
    });
    // Journal d'audit : des faits, jamais le texte des notes ni le nom de la personne.
    await tx.activityLog.create({
      data: {
        adminUserId: auteur.adminId,
        action: "apporteur.appel_note",
        targetType: "apporteur_reseau",
        targetId: a.id,
        changes: {
          joint: e.joint,
          decision: e.decision,
          revoirLe,
          rang: rang + 1,
          notesSaisies: notes.length > 0,
          lienRenvoye: renvoyer,
        },
      },
    });
    return cree;
  });

  if (e.decision === "clore") {
    const r = await retirerDuReseau(a.id, auteur.adminId, motif);
    if (!r.ok)
      return { ok: false, message: `Appel noté, mais le classement a échoué : ${r.message}` };
    return { ok: true, message: "Appel noté. Dossier classé : le lien ne fonctionne plus." };
  }

  if (e.decision === "va_signer") {
    if (renvoyer) {
      const r = await envoyerLien(
        a.id,
        null,
        undefined,
        true,
        `apporteur-appel-renvoi-${appel.id}`,
      );
      if (!r.ok)
        return {
          ok: false,
          message: `Appel noté, mais le lien n'a pas pu être renvoyé : ${r.message}`,
        };
      return { ok: true, message: "Appel noté. Lien renvoyé." };
    }
    const origine = await origineEnBase(a.id, a.submissionId);
    if (origine && revoirLe && jourParis(dernierJourDuLien(origine)) < revoirLe) {
      return {
        ok: true,
        message: `Appel noté. Le lien expire le ${jjmm(jourParis(dernierJourDuLien(origine)))} : renvoyez-le.`,
      };
    }
  }
  return { ok: true, message: "Appel noté." };
}
