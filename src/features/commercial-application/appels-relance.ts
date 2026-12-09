// « À appeler » — ÉCRITURE d'un appel de relance (noter, décider, clore). Cœur testable de
// `appels-relance-actions.ts` (qui, lui, porte les droits et la session).
//
// Règles (plan PLAN-A-APPELER, décisions de Will) :
//   · le 2e appel tranche : « Il va signer » ou « Clore », jamais un 2e rappel ;
//   · « Clore » = classement du dossier (lien fermé, aucun e-mail, rien d'effacé, rouvrable), fait
//     DANS la transaction qui écrit l'appel : jamais de ligne « clore » sans classement ;
//   · un verrou de transaction par dossier (`pg_advisory_xact_lock`) sérialise les appels : le
//     décompte et les contrôles sont refaits sous le verrou (deux administrateurs simultanés ne
//     contournent pas la règle du 2e appel) ;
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
  apresClassement,
  classerDansTransaction,
  MOTIF_MAX,
  MOTIF_MIN,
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

/**
 * Fenêtre de reprise : le même administrateur qui note la même décision sur le même dossier dans
 * ce délai REPREND l'appel déjà écrit (échec du renvoi du lien, double clic) : aucune nouvelle ligne.
 */
export const FENETRE_REPRISE_MS = 10 * 60_000;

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
    select: {
      id: true,
      statut: true,
      signeParApporteurAt: true,
      submissionId: true,
      effaceLe: true,
    },
  });
  if (!a) return { ok: false, message: "Dossier introuvable." };
  const refusEtat = refusDossier(a);
  if (refusEtat) return { ok: false, message: refusEtat };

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

  type Issue = { refus: string } | { appelId: string; reprise: boolean; classe: boolean };
  let issue: Issue;
  try {
    issue = await prisma.$transaction(async (tx): Promise<Issue> => {
      // Le verrou tient jusqu'à la fin de la transaction : tout est relu et recompté dessous.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apporteur_appel:${a.id}`}))`;
      const frais = await tx.apporteurReseau.findUnique({
        where: { id: a.id },
        select: { statut: true, signeParApporteurAt: true, effaceLe: true },
      });
      if (!frais) return { refus: "Dossier introuvable." };
      const refus = refusDossier(frais);
      if (refus) return { refus };
      // Le retrait est relu ICI, sous le verrou : un classement posé entre la lecture de la fiche et
      // l'écriture de l'appel (autre administrateur, autre onglet) est vu, jamais écrasé.
      const retrait = await tx.apporteurReseauRetrait.findUnique({
        where: { apporteurId: a.id },
        select: { remisLe: true },
      });
      if (retrait && !retrait.remisLe) return { refus: "Ce dossier est classé." };

      // Reprise : même administrateur, même décision, moins de 10 minutes → on n'écrit rien de plus.
      const recent = await tx.apporteurAppel.findFirst({
        where: {
          apporteurId: a.id,
          parAdminId: auteur.adminId,
          decision: e.decision,
          appeleAt: { gte: new Date(maintenant.getTime() - FENETRE_REPRISE_MS) },
        },
        orderBy: { appeleAt: "desc" },
        select: { id: true, revoirLe: true },
      });
      if (recent) {
        // Une reprise ne réécrit rien : une date de rappel différente ne peut donc pas être prise en
        // compte. On le dit, au lieu de répondre « Appel déjà noté » en gardant l'ancienne date.
        const ancienne = recent.revoirLe ? recent.revoirLe.toISOString().slice(0, 10) : null;
        if (revoirLe && ancienne !== revoirLe) {
          return {
            refus: `Cet appel vient d'être noté (moins de 10 minutes) avec un rappel le ${
              ancienne ? jjmm(ancienne) : "—"
            } : la nouvelle date n'a pas été enregistrée. Réessayez dans quelques minutes.`,
          };
        }
        return { appelId: recent.id, reprise: true, classe: false };
      }

      const rang = await tx.apporteurAppel.count({ where: { apporteurId: a.id } });
      if (e.decision === "rappeler" && !decisionsPermises(rang).includes("rappeler")) {
        return { refus: "Deuxième appel : décision définitive (Il signe ou Clore)." };
      }

      // « Clore » : le classement d'abord, dans cette transaction. S'il est refusé, rien n'est écrit.
      if (e.decision === "clore") {
        const c = await classerDansTransaction(tx, a.id, auteur.adminId, motif);
        if (!c.ok) return { refus: `Le classement a échoué : ${c.message}` };
      }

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
      return { appelId: cree.id, reprise: false, classe: e.decision === "clore" };
    });
  } catch (err) {
    if (!tableAbsente(err)) throw err;
    return {
      ok: false,
      message:
        "L'enregistrement des appels n'est pas encore disponible. Réessayez dans un instant.",
    };
  }
  if ("refus" in issue) return { ok: false, message: issue.refus };
  const appel = { id: issue.appelId };

  if (e.decision === "clore") {
    if (issue.classe) await apresClassement(a.id);
    return { ok: true, message: "Appel noté. Dossier classé : le lien ne fonctionne plus." };
  }

  if (e.decision === "va_signer") {
    if (renvoyer) {
      // Clé fixe par appel : réessayer après un échec ne crée ni nouvelle ligne ni second envoi.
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
          message: `Appel noté, mais le lien n'a pas pu être renvoyé : ${r.message} Réessayez : l'appel ne sera pas noté une seconde fois.`,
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
  return { ok: true, message: issue.reprise ? "Appel déjà noté." : "Appel noté." };
}

/** Le dossier peut-il encore être appelé ? `null` = oui. */
function refusDossier(a: {
  statut: string;
  signeParApporteurAt: Date | null;
  effaceLe: Date | null;
}): string | null {
  if (a.effaceLe) return "Ce dossier a été effacé : il ne s'appelle plus.";
  if (a.statut !== "dossier_en_cours" || a.signeParApporteurAt !== null) {
    return "Ce dossier n'est plus à appeler (signé ou en cours de vérification).";
  }
  return null;
}
