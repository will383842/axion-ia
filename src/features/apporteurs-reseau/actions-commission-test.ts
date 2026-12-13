// Réseau d'apporteurs — action de la console « Créer la commission de test 1 € ».
//
// Super administrateur SEUL (même droit que la validation d'une prime : `valider_prime`) et interrupteur
// `APPORTEUR_COMMISSION_TEST_ENABLED` allumé. Jamais appelable par un apporteur ni en public : la session
// d'administration est relue ici, à chaque appel. Le geste est tracé au journal d'audit.

"use server";

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import {
  creerCommissionTest,
  MONTANT_COMMISSION_TEST_CENTS,
  PALIER_COMMISSION_TEST,
} from "./commission-test";
import { commissionTestActive } from "./interrupteur-commission-test";
import { erreurNeutre } from "./nom-erreur-neutre";
import type { EtatActionCommission } from "./actions-commissions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function texte(fd: FormData, cle: string): string {
  const v = fd.get(cle);
  return typeof v === "string" ? v.trim() : "";
}

export async function creerCommissionTestAction(
  _prev: EtatActionCommission,
  fd: FormData,
): Promise<EtatActionCommission> {
  const session = await auth();
  if (!session?.user?.id) return { etat: "erreur", message: "Session expirée : reconnectez-vous." };
  const role = (session.user as { role?: string }).role;
  if (!peutEngager(role, "valider_prime"))
    return {
      etat: "erreur",
      message: "Seul un super administrateur peut créer une commission de test.",
    };
  if (!commissionTestActive())
    return { etat: "erreur", message: "L'outil de commission de test est éteint." };
  const apporteurId = texte(fd, "apporteurId");
  if (!UUID.test(apporteurId)) return { etat: "erreur", message: "Choisis un apporteur." };
  if (texte(fd, "confirmer") !== "oui")
    return { etat: "erreur", message: "Confirme d'abord la création de la commission de test." };
  try {
    const r = await creerCommissionTest(apporteurId, new Date());
    if (!r.ok) return { etat: "erreur", message: r.message };
    try {
      await prisma.activityLog.create({
        data: {
          adminUserId: session.user.id,
          action: "commission.test_1eur_creee",
          targetType: "commission_apporteur",
          targetId: r.commissionId,
          changes: {
            etiquette: PALIER_COMMISSION_TEST,
            apporteurId,
            montantCents: MONTANT_COMMISSION_TEST_CENTS,
            statut: r.statut,
          },
        },
      });
    } catch (err) {
      // La trace ne fait jamais échouer le geste, mais son échec est visible.
      Sentry.captureException(erreurNeutre(err, "apporteurs"), {
        tags: { action: "apporteurs-commission-test-audit" },
      });
    }
    revalidatePath(adminPath("fr", "apporteurs/commissions"));
    return {
      etat: "ok",
      message:
        r.statut === "due"
          ? "Commission de test créée : 1,00 € HT (1,20 € TTC si l'apporteur facture la TVA), facturée au prochain passage." // price-exempt: montant d'essai fixe
          : "Commission de test de 1,00 € HT créée : elle attend les pièces de vigilance.", // price-exempt: montant d'essai fixe
    };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-commission-test" },
    });
    return { etat: "erreur", message: "Création impossible. Réessaie." };
  }
}
