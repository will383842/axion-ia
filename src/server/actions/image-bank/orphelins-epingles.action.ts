"use server";

// Lot S-7 — retrait des orphelins des épingles (plan § 2.3). JAMAIS automatique : une action
// admin, déclenchée à la main. ESSAI par défaut ; le retrait réel exige l'interrupteur
// `EPINGLES_ORPHELINS_RETRAIT_ENABLED` ET une case de confirmation explicite.
import { z } from "zod";

import { auth } from "@/auth";
import { retraitOrphelinsActif } from "@/server/epingles/config";
import { retirerOrphelins, type RapportOrphelins } from "@/server/epingles/orphelins";

export type OrphelinsEpinglesEtat =
  { ok: null } | { ok: true; rapport: RapportOrphelins } | { ok: false; error: string };

const Schema = z.object({ mode: z.enum(["essai", "retirer"]).default("essai") });

export async function orphelinsEpinglesAction(
  _prev: OrphelinsEpinglesEtat,
  formData: FormData,
): Promise<OrphelinsEpinglesEtat> {
  const session = await auth();
  const role = session?.user?.role;
  if (role !== "admin" && role !== "super_admin") return { ok: false, error: "forbidden" };

  const parsed = Schema.safeParse({ mode: formData.get("mode") ?? undefined });
  if (!parsed.success) return { ok: false, error: "Mode invalide." };

  const retirer = parsed.data.mode === "retirer";
  if (retirer) {
    if (!retraitOrphelinsActif()) {
      return {
        ok: false,
        error: "Retrait désactivé : l'interrupteur EPINGLES_ORPHELINS_RETRAIT_ENABLED est éteint.",
      };
    }
    if (formData.get("confirmer") !== "oui") {
      return { ok: false, error: "Cochez la confirmation pour retirer." };
    }
  }

  try {
    const rapport = await retirerOrphelins({
      essai: !retirer,
      adminUserId: session?.user?.id ?? null,
    });
    return { ok: true, rapport };
  } catch (err) {
    console.error("[orphelinsEpinglesAction]", err);
    return {
      ok: false,
      error:
        "Le retrait a échoué en cours de route : une partie a pu être supprimée. Consultez le journal d'activité (image_bank.epingles.orphelins_retires) puis relancez un essai.",
    };
  }
}
