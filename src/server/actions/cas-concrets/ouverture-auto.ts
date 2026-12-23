/**
 * Le bouton de la console « ouverture automatique des vagues ». N'écrit QUE le réglage
 * `cas_concrets.ouverture_auto` : jamais une ouverture, jamais un contrôle. Rôle `super_admin` ou `admin`.
 */
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { auth } from "@/auth";
import { CLE_OUVERTURE_AUTO, lireMode } from "@/lib/cas-concrets/ouverture-etat";
import { adminPath } from "@/lib/admin-path";
import { getClientIp } from "@/lib/client-ip";
import { prisma } from "@/lib/prisma";

export interface ResultatOuvertureAuto {
  readonly ok: boolean;
  readonly message: string;
}

const schema = z.enum(["arret", "essai", "marche"]);

const MESSAGES = {
  arret: "Ouvertures arrêtées. Les pages déjà en ligne le restent.",
  essai: "Mode essai : tout est contrôlé, rien ne sera ouvert.",
  marche: "Ouvertures automatiques en marche.",
} as const;

export async function changerOuvertureAutoAction(mode: string): Promise<ResultatOuvertureAuto> {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  if (!session?.user?.id || (role !== "super_admin" && role !== "admin")) {
    return { ok: false, message: "Permission insuffisante." };
  }
  const lu = schema.safeParse(mode);
  if (!lu.success) return { ok: false, message: "Choix inconnu." };

  try {
    const avant = await prisma.setting.findUnique({ where: { key: CLE_OUVERTURE_AUTO } });
    const value = { mode: lu.data };
    await prisma.$transaction([
      prisma.setting.upsert({
        where: { key: CLE_OUVERTURE_AUTO },
        create: { key: CLE_OUVERTURE_AUTO, value, updatedBy: session.user.id },
        update: { value, updatedBy: session.user.id },
      }),
      prisma.activityLog.create({
        data: {
          adminUserId: session.user.id,
          action: "cas_concrets.ouverture_auto",
          targetType: "setting",
          changes: { avant: lireMode(avant?.value), apres: lu.data },
          ipAddress: await getClientIp(),
        },
      }),
    ]);
  } catch {
    return { ok: false, message: "Le réglage n'a pas pu être enregistré. Réessayez." };
  }
  revalidatePath(adminPath("fr", "case-studies"));
  return { ok: true, message: MESSAGES[lu.data] };
}
