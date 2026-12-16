"use server";

/**
 * Avenant « Demandes reçues par votre page » (E9a) — les actions de la CONSOLE. Même garde que l'avenant 2.8 :
 * droit « contresigner » (`peutEngager`), jamais une liste de rôles écrite ici. Les règles (éligibilité,
 * interrupteur, transitions) sont refaites côté serveur dans `proposition.ts` : l'écran ne fait que proposer.
 * Formulaires HTML sans JavaScript : les actions ne renvoient rien, la fiche se rafraîchit.
 */

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { peutEngager } from "@/server/auth/habilitations";

import { erreurNeutre } from "../nom-erreur-neutre";
import {
  proposerAvenantPage,
  proposerAvenantPageV2,
  retirerPropositionAvenantPage,
} from "./proposition";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function autorise(): Promise<boolean> {
  const session = await auth();
  if (!session?.user?.id) return false;
  const role = (session.user as { role?: string }).role ?? "";
  return peutEngager(role, "contresigner");
}

function identifiant(fd: FormData): string | null {
  const v = fd.get("apporteurId");
  return typeof v === "string" && UUID.test(v) ? v.toLowerCase() : null;
}

function rafraichir(apporteurId: string): void {
  revalidatePath("/[locale]/[adminPrefix]/apporteurs", "page");
  revalidatePath(`/[locale]/[adminPrefix]/apporteurs/${apporteurId}`, "page");
}

export async function proposerAvenantPageAction(fd: FormData): Promise<void> {
  const id = identifiant(fd);
  if (!id || !(await autorise())) return;
  try {
    const r = await proposerAvenantPage(id);
    if (r.ok) rafraichir(id);
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-avenant-page-proposer" },
    });
  }
}

export async function proposerAvenantPageV2Action(fd: FormData): Promise<void> {
  const id = identifiant(fd);
  if (!id || !(await autorise())) return;
  try {
    const r = await proposerAvenantPageV2(id);
    if (r.ok) rafraichir(id);
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-avenant-page-proposer-v2" },
    });
  }
}

export async function retirerPropositionAvenantPageAction(fd: FormData): Promise<void> {
  const id = identifiant(fd);
  if (!id || !(await autorise())) return;
  try {
    const r = await retirerPropositionAvenantPage(id);
    if (r.ok) rafraichir(id);
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-avenant-page-retirer" },
    });
  }
}
