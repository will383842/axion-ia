"use server";

/**
 * Console : « Accord reçu par e-mail ». Une personne dont le contrat est fini n'a plus de lien pour
 * accepter le règlement ; le super administrateur saisit l'accord reçu, tracé. Aucune prime validée.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import { enregistrerAccordRecu } from "./acceptation-reglement";
import { signalerErreurReseau } from "./signaler";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function accordRecuAction(fd: FormData): Promise<void> {
  const challengeId = String(fd.get("challengeId") ?? "");
  const apporteurId = String(fd.get("apporteurId") ?? "");
  const { auth } = await import("@/auth");
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  const adminId = session?.user?.id;
  if (!adminId || !peutEngager(role, "valider_prime")) return;
  if (!UUID.test(challengeId) || !UUID.test(apporteurId))
    redirect(`${adminPath("fr", "apporteurs/challenges")}?erreur=accord_recu`);
  const page = adminPath("fr", `apporteurs/challenges/${challengeId}/primes`);
  // Preuve en ajout seul : jamais sans la case de confirmation.
  if (fd.get("confirme") !== "oui") redirect(`${page}?erreur=accord_recu_case`);
  let ok = false;
  try {
    const r = await enregistrerAccordRecu({ challengeId, apporteurId, adminId });
    ok = r.ok;
    // Pas de seconde trace quand rien n'a été ajouté (second clic).
    if (r.ok && r.ajoute)
      await prisma.activityLog.create({
        data: {
          adminUserId: UUID.test(adminId) ? adminId : null,
          action: "apporteur_reseau.accord_recu",
          targetType: "apporteur_reseau",
          targetId: apporteurId.toLowerCase(),
          changes: { challengeId },
        },
      });
  } catch (err) {
    signalerErreurReseau("apporteurs-accord-recu", err);
  }
  revalidatePath(page);
  redirect(`${page}?${ok ? "retour=accord_recu" : "erreur=accord_recu"}`);
}
