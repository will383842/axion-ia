"use server";

/**
 * Avenant « Demandes reçues par votre page » (E9a) — les actions de la CONSOLE. Même garde que l'avenant 2.8 :
 * droit « contresigner » (`peutEngager`), jamais une liste de rôles écrite ici. Les règles (éligibilité,
 * interrupteur, transitions) sont refaites côté serveur dans `proposition.ts` : l'écran ne fait que proposer.
 * Chaque geste rend une phrase d'écran (réussite ou refus), affichée à côté du bouton ; un refus est aussi tracé.
 */

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { peutEngager } from "@/server/auth/habilitations";

import { erreurNeutre } from "../nom-erreur-neutre";
import { TEXTES_GESTE_APPEL, type EtatGesteAppel } from "./retour-geste-appel";
import { proposerAvenantPage, retirerPropositionAvenantPage } from "./proposition";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function autorise(): Promise<string | null> {
  const session = await auth();
  if (!session?.user?.id) return null;
  const role = (session.user as { role?: string }).role ?? "";
  return peutEngager(role, "contresigner") ? session.user.id : null;
}

function identifiant(fd: FormData): string | null {
  const v = fd.get("apporteurId");
  return typeof v === "string" && UUID.test(v) ? v.toLowerCase() : null;
}

function rafraichir(apporteurId: string): void {
  revalidatePath("/[locale]/[adminPrefix]/apporteurs", "page");
  revalidatePath(`/[locale]/[adminPrefix]/apporteurs/${apporteurId}`, "page");
}

async function tracer(
  adminId: string,
  apporteurId: string,
  geste: "proposer" | "retirer",
  issue: "ok" | "refuse",
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: UUID.test(adminId) ? adminId : null,
        action: `apporteur_reseau.avenant_page_${geste}`,
        targetType: "apporteur_reseau",
        targetId: apporteurId,
        changes: { issue },
      },
    });
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-avenant-page-trace" },
    });
  }
}

async function geste(
  fd: FormData,
  nom: "proposer" | "retirer",
  faire: (id: string) => Promise<{ ok: boolean; message: string }>,
): Promise<EtatGesteAppel> {
  const id = identifiant(fd);
  if (!id) return { etat: "refus", message: TEXTES_GESTE_APPEL.demande };
  const adminId = await autorise();
  if (!adminId) return { etat: "refus", message: TEXTES_GESTE_APPEL.droit };
  try {
    const r = await faire(id);
    if (!r.ok) {
      await tracer(adminId, id, nom, "refuse");
      return { etat: "refus", message: r.message };
    }
    rafraichir(id);
    return { etat: "ok", message: r.message };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: `apporteurs-avenant-page-${nom}` },
    });
    return { etat: "refus", message: TEXTES_GESTE_APPEL.panne };
  }
}

export async function proposerAvenantPageAction(
  _etat: EtatGesteAppel,
  fd: FormData,
): Promise<EtatGesteAppel> {
  return geste(fd, "proposer", (id) => proposerAvenantPage(id));
}

export async function retirerPropositionAvenantPageAction(
  _etat: EtatGesteAppel,
  fd: FormData,
): Promise<EtatGesteAppel> {
  return geste(fd, "retirer", (id) => retirerPropositionAvenantPage(id));
}
