"use server";

/**
 * Avenant « option d'appel » — les actions de la CONSOLE (fiche de l'apporteur).
 *
 * Proposer et enregistrer la fin : SUPER ADMINISTRATEUR seulement (`estSuperAdmin`). Retirer une proposition
 * et renvoyer la confirmation : droit « contresigner » (`peutEngager`), comme l'avenant de la page. Les règles
 * (interrupteur, éligibilité, ligne active, transitions) sont refaites côté serveur dans `proposition-appel.ts`.
 * Trace au journal d'activité : le geste, la version et l'initiative de fin, jamais un nom, un e-mail ni le motif.
 * Chaque geste rend une phrase d'écran (réussite ou refus) que le bloc affiche à côté du bouton.
 */

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { estSuperAdmin, peutEngager } from "@/server/auth/habilitations";

import { erreurNeutre } from "../nom-erreur-neutre";
import {
  enregistrerFinAvenantAppel,
  proposerAvenantAppel,
  renvoyerConfirmationAvenantAppel,
  retirerPropositionAvenantAppel,
} from "./proposition-appel";
import { messagePourEcran, TEXTES_GESTE_APPEL, type EtatGesteAppel } from "./retour-geste-appel";
import { VERSION_AVENANT_APPEL } from "./texte-option-appel";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Niveau = "super_admin" | "contresigner";

async function session(niveau: Niveau): Promise<{ adminId: string } | null> {
  const s = await auth();
  if (!s?.user?.id) return null;
  const role = (s.user as { role?: string }).role ?? "";
  const ok = niveau === "super_admin" ? estSuperAdmin(role) : peutEngager(role, "contresigner");
  return ok ? { adminId: s.user.id } : null;
}

function identifiant(fd: FormData): string | null {
  const v = fd.get("apporteurId");
  return typeof v === "string" && UUID.test(v) ? v.toLowerCase() : null;
}

function rafraichir(apporteurId: string): void {
  revalidatePath("/[locale]/[adminPrefix]/apporteurs", "page");
  revalidatePath(`/[locale]/[adminPrefix]/apporteurs/${apporteurId}`, "page");
}

/** Trace sans nom ni e-mail ni motif : le geste, la version, l'initiative de fin. */
async function tracer(
  adminId: string,
  apporteurId: string,
  geste: "proposer" | "retirer" | "renvoyer" | "finir",
  extra: Record<string, string> = {},
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: UUID.test(adminId) ? adminId : null,
        action: `apporteur_reseau.avenant_appel_${geste}`,
        targetType: "apporteur_reseau",
        targetId: apporteurId,
        changes: { version: VERSION_AVENANT_APPEL, ...extra },
      },
    });
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-avenant-appel-trace" },
    });
  }
}

async function geste(
  fd: FormData,
  niveau: Niveau,
  nom: "proposer" | "retirer" | "renvoyer" | "finir",
  faire: (id: string) => Promise<{ ok: boolean; message: string; initiative?: string }>,
): Promise<EtatGesteAppel> {
  const id = identifiant(fd);
  if (!id) return { etat: "refus", message: TEXTES_GESTE_APPEL.demande };
  const s = await session(niveau);
  if (!s) return { etat: "refus", message: TEXTES_GESTE_APPEL.droit };
  try {
    const r = await faire(id);
    if (!r.ok) {
      // Un refus laisse aussi une ligne au journal d'activité : le geste et « refuse », jamais le texte ni un nom.
      await tracer(s.adminId, id, nom, { issue: "refuse" });
      return { etat: "refus", message: messagePourEcran(r.message) };
    }
    await tracer(s.adminId, id, nom, r.initiative ? { initiative: r.initiative } : {});
    rafraichir(id);
    return { etat: "ok", message: messagePourEcran(r.message) };
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: `apporteurs-avenant-appel-${nom}` },
    });
    return { etat: "refus", message: TEXTES_GESTE_APPEL.panne };
  }
}

export async function proposerAvenantAppelAction(
  _etat: EtatGesteAppel,
  fd: FormData,
): Promise<EtatGesteAppel> {
  return geste(fd, "super_admin", "proposer", (id) => proposerAvenantAppel(id));
}

export async function retirerPropositionAvenantAppelAction(
  _etat: EtatGesteAppel,
  fd: FormData,
): Promise<EtatGesteAppel> {
  return geste(fd, "contresigner", "retirer", (id) => retirerPropositionAvenantAppel(id));
}

export async function renvoyerConfirmationAvenantAppelAction(
  _etat: EtatGesteAppel,
  fd: FormData,
): Promise<EtatGesteAppel> {
  return geste(fd, "contresigner", "renvoyer", (id) => renvoyerConfirmationAvenantAppel(id));
}

export async function enregistrerFinAvenantAppelAction(
  _etat: EtatGesteAppel,
  fd: FormData,
): Promise<EtatGesteAppel> {
  return geste(fd, "super_admin", "finir", (id) =>
    enregistrerFinAvenantAppel(id, {
      initiative: fd.get("initiative"),
      motif: typeof fd.get("motif") === "string" ? String(fd.get("motif")).slice(0, 2000) : "",
    }),
  );
}
