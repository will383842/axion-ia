/**
 * Les boutons « Arrêter » et « Reprendre » de l'ouverture automatique des pages d'apporteurs. N'écrit QUE le réglage
 * `apporteurs_pages.ouverture_auto` : jamais une ouverture, jamais un contrôle. Même garde que les autres réglages
 * de l'écran (super administrateur), vérifiée ICI, et même journal.
 */
"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";

import { CLE_OUVERTURE_AUTO, lireModePages } from "@/features/pages-apporteurs/vagues/etat";
import { adminPath } from "@/lib/admin-path";
import { ipVisiteurOuNull } from "@/lib/client-ip";
import { prisma } from "@/lib/prisma";
import { hashIp } from "@/lib/security/ip-hash";
import { requireAdminRead } from "@/server/actions/knowledge/_guards";
import { MOTIF_REFUS, peutEngager } from "@/server/auth/habilitations";
import { journaliser, type ContexteJournal } from "@/server/journal/journaliser";

export interface ResultatOuverturePages {
  readonly ok: boolean;
  readonly message: string;
}

const schema = z.enum(["arret", "marche"]);

const MESSAGES = {
  arret: "Ouvertures arrêtées. Les pages déjà en ligne le restent.",
  marche: "Ouvertures automatiques en marche.",
} as const;

/** Contexte du journal : IP hachée avant stockage, par les règles communes du site. */
async function contexteRequete(): Promise<ContexteJournal> {
  const h = await headers();
  return { ipAddress: hashIp(ipVisiteurOuNull(h)), userAgent: h.get("user-agent") || null };
}

export async function changerOuverturePagesAction(mode: string): Promise<ResultatOuverturePages> {
  let session;
  try {
    session = await requireAdminRead();
  } catch {
    return { ok: false, message: "Permission insuffisante." };
  }
  if (!peutEngager(session.role, "piloter_interrupteurs_apporteurs"))
    return { ok: false, message: MOTIF_REFUS.piloter_interrupteurs_apporteurs };
  const lu = schema.safeParse(mode);
  if (!lu.success) return { ok: false, message: "Choix inconnu." };

  try {
    const { userId } = session;
    const value = { mode: lu.data };
    // Une seule transaction : jamais un changement sans trace, jamais une trace sans changement.
    await prisma.$transaction(async (tx) => {
      const avant = await tx.setting.findUnique({ where: { key: CLE_OUVERTURE_AUTO } });
      await journaliser(
        tx,
        {
          action: "apporteurs_pages.ouverture_auto",
          targetType: "setting",
          changes: { avant: lireModePages(avant?.value), apres: lu.data },
          session: { userId },
        },
        { exiger: true, contexte: contexteRequete },
      );
      await tx.setting.upsert({
        where: { key: CLE_OUVERTURE_AUTO },
        create: { key: CLE_OUVERTURE_AUTO, value, updatedBy: userId },
        update: { value, updatedBy: userId },
      });
    });
  } catch {
    return { ok: false, message: "Le réglage n'a pas pu être enregistré. Réessayez." };
  }
  revalidatePath(adminPath("fr", "apporteurs/interrupteurs"));
  return { ok: true, message: MESSAGES[lu.data] };
}
