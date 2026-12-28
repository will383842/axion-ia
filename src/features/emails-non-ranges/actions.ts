"use server";
/**
 * Les trois gestes de l'écran « E-mails non rangés ». Chacun refait le contrôle du rôle et de la
 * catégorie réservée, ne touche jamais une ligne mise à l'écart, et laisse une trace sans aucun texte
 * du message. Rien ne part : ni e-mail, ni notification, ni appel à Zoho.
 */
import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { Prisma } from "../../../prisma/generated/client";
import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { peutEcrire } from "@/server/auth/habilitations";
import { conditionRole, peutVoirEmailsNonRanges } from "./acces";

export type ResultatGeste =
  | { readonly ok: true; readonly nombre: number; readonly message: string }
  | { readonly ok: false; readonly erreur: string };

/** Une page entière au plus (`PAR_PAGE`). */
const schemaIds = z.array(z.string().uuid()).min(1).max(50);

interface Geste {
  readonly trace: string;
  /** L'état exigé AVANT le geste : un message déjà changé par quelqu'un d'autre n'est pas repris. */
  readonly condition: Prisma.EmailNonRangeWhereInput;
  readonly ecrire: (auteur: string) => Prisma.EmailNonRangeUpdateManyMutationInput;
  readonly message: (nombre: number, demandes: number) => string;
}

async function executer(brut: unknown, geste: Geste): Promise<ResultatGeste> {
  const session = await auth();
  const auteur = session?.user?.id;
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!auteur) {
    return { ok: false, erreur: "Votre session a expiré. Reconnectez-vous puis recommencez." };
  }
  if (!peutVoirEmailsNonRanges(role) || !peutEcrire(role)) {
    return { ok: false, erreur: "Votre rôle ne permet pas ce geste. Rien n'a été modifié." };
  }
  const lus = schemaIds.safeParse(brut);
  if (!lus.success) {
    return { ok: false, erreur: "La sélection n'est pas valable. Rien n'a été modifié." };
  }
  const demandes = [...new Set(lus.data)];
  const condition = { ...geste.condition, ecarteLe: null, ...conditionRole(role) };

  try {
    // Le geste et sa trace vont ensemble : l'un ne s'écrit pas sans l'autre.
    const nombre = await prisma.$transaction(async (tx) => {
      const lignes = await tx.emailNonRange.findMany({
        where: { id: { in: demandes }, ...condition },
        select: { id: true },
      });
      if (lignes.length === 0) return 0;
      const ids = lignes.map((l) => l.id);
      const { count } = await tx.emailNonRange.updateMany({
        where: { id: { in: ids }, ...condition },
        data: geste.ecrire(auteur),
      });
      if (count === 0) return 0;
      await tx.activityLog.createMany({
        data: ids.map((targetId) => ({
          adminUserId: auteur,
          action: geste.trace,
          targetType: "EmailNonRange",
          targetId,
        })),
      });
      return count;
    });
    revalidatePath(adminPath("fr", "contacts/emails-non-ranges"));
    if (nombre === 0) {
      return {
        ok: false,
        erreur: "Ce message a déjà changé, ou n'est plus disponible. Rien n'a été modifié.",
      };
    }
    return { ok: true, nombre, message: geste.message(nombre, demandes.length) };
  } catch (err) {
    Sentry.captureException(err, { tags: { action: geste.trace } });
    return { ok: false, erreur: "Une erreur est survenue. Rien n'a été modifié." };
  }
}

export async function marquerTraitesAction(ids: string[]): Promise<ResultatGeste> {
  return executer(ids, {
    trace: "emails_non_ranges.traite",
    condition: { traiteLe: null, rangeLe: null },
    ecrire: (auteur) => ({ traiteLe: new Date(), traitePar: auteur }),
    message: (n, demandes) =>
      (n > 1 ? `${n} messages marqués comme traités.` : "1 message marqué comme traité.") +
      (n < demandes ? " Les autres avaient déjà changé." : "") +
      " Pour revenir en arrière : onglet « Traités », bouton « Rouvrir ».",
  });
}

export async function rouvrirAction(id: string): Promise<ResultatGeste> {
  return executer([id], {
    trace: "emails_non_ranges.rouvert",
    condition: { traiteLe: { not: null } },
    ecrire: () => ({ traiteLe: null, traitePar: null }),
    message: () => "Message rouvert.",
  });
}

/**
 * `situation: "connu"` : le relevé ne le rangera plus au seul motif que l'expéditeur a une fiche.
 * Refusé pour `message-range` : le message EST dans une fiche, le passage suivant le rangerait à nouveau.
 */
export async function remettreATraiterAction(id: string): Promise<ResultatGeste> {
  return executer([id], {
    trace: "emails_non_ranges.remis_a_traiter",
    condition: {
      rangeLe: { not: null },
      traiteLe: null,
      OR: [{ rangeMotif: null }, { rangeMotif: { not: "message-range" } }],
    },
    ecrire: () => ({ rangeLe: null, rangeMotif: null, situation: "connu" }),
    message: () => "Message remis à traiter.",
  });
}
