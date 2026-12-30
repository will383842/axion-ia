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
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { peutEcrire } from "@/server/auth/habilitations";
import { CIBLE_JOURNAL, conditionRole, peutVoirEmailsNonRanges } from "./acces";
import { REMETTRE_A_TRAITER, ROUVRIR } from "./categories";
import { ONGLETS, ongletOuvert } from "./onglets";
import { ADRESSE_EFFACEE } from "./valeurs";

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
  /** `dossier` : celui du message, pour dire dans quel onglet il arrive. */
  readonly message: (nombre: number, demandes: number, dossier: string) => string;
  /** Vide l'identifiant du message des lignes masquées par un effacement (il peut montrer un domaine). */
  readonly videIdentifiant?: true;
}

function masqueeParEffacement(chiffre: string): boolean {
  try {
    return decryptPii(chiffre) === ADRESSE_EFFACEE;
  } catch {
    return false;
  }
}

const RIEN = { nombre: 0, dossier: "" } as const;

const arrivee = (dossier: string): string =>
  `Il est dans l'onglet « ${ONGLETS[ongletOuvert(dossier)]} ».`;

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
    const { nombre, dossier } = await prisma.$transaction(async (tx) => {
      // Lignes verrouillées AVANT d'être lues : deux gestes simultanés passent l'un après l'autre, et le second
      // ne trouve (donc ne trace) que ce qui reste à faire. Triées : deux sélections ne se bloquent pas.
      await tx.$queryRaw`
        SELECT id FROM emails_non_ranges WHERE id = ANY(${demandes}::uuid[]) ORDER BY id FOR UPDATE`;
      const lignes = await tx.emailNonRange.findMany({
        where: { id: { in: demandes }, ...condition },
        select: { id: true, dossier: true, adresseChiffree: true },
      });
      if (lignes.length === 0) return RIEN;
      const ids = lignes.map((l) => l.id);
      const { count } = await tx.emailNonRange.updateMany({
        where: { id: { in: ids }, ...condition },
        data: geste.ecrire(auteur),
      });
      if (count === 0) return RIEN;
      const masquees = geste.videIdentifiant
        ? lignes.filter((l) => masqueeParEffacement(l.adresseChiffree)).map((l) => l.id)
        : [];
      if (masquees.length > 0) {
        await tx.emailNonRange.updateMany({
          where: { id: { in: masquees } },
          data: { internetMessageId: null },
        });
      }
      await tx.activityLog.createMany({
        data: ids.map((targetId) => ({
          adminUserId: auteur,
          action: geste.trace,
          targetType: CIBLE_JOURNAL,
          targetId,
        })),
      });
      return { nombre: count, dossier: lignes[0]!.dossier };
    });
    revalidatePath(adminPath("fr", "contacts/emails-non-ranges"));
    if (nombre === 0) {
      return {
        ok: false,
        erreur: "Ce message a déjà changé, ou n'est plus disponible. Rien n'a été modifié.",
      };
    }
    return { ok: true, nombre, message: geste.message(nombre, demandes.length, dossier) };
  } catch (err) {
    Sentry.captureException(err, { tags: { action: geste.trace } });
    return { ok: false, erreur: "Une erreur est survenue. Rien n'a été modifié." };
  }
}

export async function marquerTraitesAction(ids: string[]): Promise<ResultatGeste> {
  return executer(ids, {
    trace: "emails_non_ranges.traite",
    condition: { traiteLe: null, rangeLe: null },
    videIdentifiant: true,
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
    ecrire: () => ROUVRIR,
    message: (_n, _demandes, dossier) => `Message rouvert. ${arrivee(dossier)}`,
  });
}

/** Tient quel que soit le motif du rangement : le relevé ne reprend plus un message repris à la main. */
export async function remettreATraiterAction(id: string): Promise<ResultatGeste> {
  return executer([id], {
    trace: "emails_non_ranges.remis_a_traiter",
    condition: { rangeLe: { not: null }, traiteLe: null },
    ecrire: () => REMETTRE_A_TRAITER,
    message: (_n, _demandes, dossier) => `Message remis à traiter. ${arrivee(dossier)}`,
  });
}
