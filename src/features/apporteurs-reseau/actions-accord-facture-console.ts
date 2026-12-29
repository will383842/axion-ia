"use server";

/**
 * Console : l'accord « faites la facture de ma prime ». Saisir l'accord reçu par e-mail (espace fermé :
 * contrat fini) et retirer un accord, motif dans une liste fermée. Super administrateur seulement
 * (droit `valider_prime`). Aucune prime validée, aucune facture émise ici.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import {
  donnerAccord,
  MOTIFS_RETRAIT_ACCORD,
  retirerAccord,
  type MotifRetraitAccord,
} from "./accord-facture-prime";
import { signalerErreurReseau } from "./signaler";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function garde(fd: FormData) {
  const challengeId = String(fd.get("challengeId") ?? "");
  const apporteurId = String(fd.get("apporteurId") ?? "");
  const { auth } = await import("@/auth");
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;
  const adminId = session?.user?.id;
  if (!adminId || !peutEngager(role, "valider_prime")) return null;
  if (!UUID.test(challengeId) || !UUID.test(apporteurId))
    redirect(`${adminPath("fr", "apporteurs/challenges")}?erreur=accord_facture`);
  const page = adminPath("fr", `apporteurs/challenges/${challengeId}/primes`);
  return { adminId, challengeId, apporteurId, page };
}

async function tracer(action: string, g: { adminId: string; apporteurId: string }, plus: object) {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: UUID.test(g.adminId) ? g.adminId : null,
        action,
        targetType: "apporteur_reseau",
        targetId: g.apporteurId.toLowerCase(),
        changes: plus,
      },
    });
  } catch (err) {
    signalerErreurReseau("apporteurs-accord-facture-trace", err);
  }
}

export async function accordFactureRecuAction(fd: FormData): Promise<void> {
  const g = await garde(fd);
  if (!g) return;
  // Preuve en ajout seul : jamais sans la case de confirmation.
  if (fd.get("confirme") !== "oui") redirect(`${g.page}?erreur=accord_recu_case`);
  let ok = false;
  try {
    const r = await donnerAccord({
      apporteurId: g.apporteurId,
      challengeId: g.challengeId,
      canal: "courriel_archive",
      saisiPar: g.adminId,
    });
    ok = r.ok;
    if (r.ok && !r.deja)
      await tracer("apporteur_reseau.accord_facture_recu", g, { challengeId: g.challengeId });
  } catch (err) {
    signalerErreurReseau("apporteurs-accord-facture-recu", err);
  }
  revalidatePath(g.page);
  redirect(`${g.page}?${ok ? "retour=accord_facture" : "erreur=accord_facture"}`);
}

export async function retirerAccordFactureAction(fd: FormData): Promise<void> {
  const g = await garde(fd);
  if (!g) return;
  const motif = String(fd.get("motif") ?? "");
  if (!Object.hasOwn(MOTIFS_RETRAIT_ACCORD, motif))
    redirect(`${g.page}?erreur=accord_facture_retrait`);
  let ok = false;
  try {
    const r = await retirerAccord({
      apporteurId: g.apporteurId,
      challengeId: g.challengeId,
      motif: motif as MotifRetraitAccord,
      par: g.adminId,
    });
    ok = r.ok;
    if (ok)
      await tracer("apporteur_reseau.accord_facture_retire", g, {
        challengeId: g.challengeId,
        motif,
      });
  } catch (err) {
    signalerErreurReseau("apporteurs-accord-facture-retrait", err);
  }
  revalidatePath(g.page);
  redirect(`${g.page}?${ok ? "retour=accord_facture_retire" : "erreur=accord_facture_retrait"}`);
}
