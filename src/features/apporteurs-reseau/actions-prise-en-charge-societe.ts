"use server";

// « Prise en charge par Axion IA » (contrat 2.8, art. 3.5) : la Société prend une entreprise en
// charge pour 60 jours, dans les mêmes bornes qu'un apporteur. Réservé aux ADMINISTRATEURS.
// Le refus ne révèle jamais qui occupe l'entreprise : « déjà prise », sans identité.

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { sirenValide } from "@/lib/siret";

import type { EtatAction } from "./actions-presentations";
import { siretNet } from "./etablissement-presentation";
import { prendreEnCharge } from "./prise-en-charge-societe";

const ROLES = new Set(["super_admin", "admin"]);

function texte(fd: FormData, cle: string): string {
  const v = fd.get(cle);
  return typeof v === "string" ? v.trim() : "";
}

export async function prendreEnChargeAction(_prev: EtatAction, fd: FormData): Promise<EtatAction> {
  const session = await auth();
  if (!session?.user?.id) return { etat: "erreur", message: "Session expirée : reconnectez-vous." };
  const role = (session.user as { role?: string }).role ?? "";
  if (!ROLES.has(role)) return { etat: "erreur", message: "Réservé aux administrateurs." };
  const siren = texte(fd, "siren").replace(/\s+/g, "");
  if (!sirenValide(siren)) return { etat: "erreur", message: "SIREN invalide (9 chiffres)." };
  const siretBrut = texte(fd, "siret");
  const siret = siretNet(siretBrut || null);
  if (siretBrut && !siret) return { etat: "erreur", message: "SIRET invalide (14 chiffres)." };
  const motif = texte(fd, "motif").slice(0, 1000) || null;
  try {
    const r = await prendreEnCharge(siren, siret, session.user.id, motif, new Date());
    if (!r.ok) {
      return {
        etat: "erreur",
        message:
          r.motif === "occupee"
            ? "Cette entreprise est déjà prise : la Société ne peut pas la prendre en charge."
            : "Un apporteur en attente au premier rang dispose encore de quinze jours.",
      };
    }
    revalidatePath(adminPath("fr", "apporteurs/entreprises/file-attente"));
    await prisma.activityLog.create({
      data: {
        adminUserId: session.user.id,
        action: "prise_en_charge_societe",
        targetType: "prise_en_charge_societe",
        targetId: r.id,
        changes: { siren, siret, motif } as object,
      },
    });
    return { etat: "ok", message: "Entreprise prise en charge par Axion IA pour 60 jours." };
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "prise-en-charge-societe" } });
    return { etat: "erreur", message: "La prise en charge a échoué. Réessayez dans un instant." };
  }
}
