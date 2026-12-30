"use server";

// Effacer un apporteur, et retirer les numéros vérifiés trop anciens. Super administrateur SEUL, réglage allumé,
// deux confirmations : tout est contrôlé ICI, l'écran ne fait que proposer. Formulaires sans JavaScript.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as Sentry from "@sentry/nextjs";

import { auth } from "@/auth";
import { adminPath } from "@/lib/admin-path";
import { prisma } from "@/lib/prisma";
import { MOTIF_REFUS, peutEngager } from "@/server/auth/habilitations";
import { journaliser } from "@/server/journal/journaliser";

import { effacerDepuisLaConsole } from "./effacement-console";
import { effacementConsoleActif } from "./interrupteur-effacement-console";
import { requeteScellee } from "./message-scelle";
import { erreurNeutre } from "./nom-erreur-neutre";
import { limiteDesNumeros, lireNumerosAnciens, retirerNumerosAnciens } from "./numeros-anciens";
import type { Issue } from "./retrait";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refus = (message: string): Issue => ({ ok: false, message });

const champ = (fd: FormData, nom: string, max: number): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.slice(0, max) : "";
};

async function executer(etape: string, geste: (adminId: string) => Promise<Issue>): Promise<Issue> {
  if (!effacementConsoleActif()) return refus("Ce geste est éteint.");
  const session = await auth();
  if (!session?.user?.id) return refus("Session expirée : reconnectez-vous.");
  const role = (session.user as { role?: string }).role ?? null;
  if (!peutEngager(role, "effacer_apporteur")) return refus(MOTIF_REFUS.effacer_apporteur);
  try {
    return await geste(session.user.id);
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteur-effacement", step: etape },
    });
    return refus(
      "L'opération s'est arrêtée en route : une partie a pu être faite. Relisez l'écran, puis recommencez.",
    );
  }
}

const adresse = (chemin: string, r: Issue): string =>
  `${adminPath("fr", chemin)}?${requeteScellee(r.ok ? "retour" : "erreur", r.message)}`;

export async function effacerApporteurFormAction(fd: FormData): Promise<void> {
  const brut = champ(fd, "apporteurId", 64);
  const id = UUID.test(brut) ? brut.toLowerCase() : null;
  const version = champ(fd, "version", 10);
  const r = await executer("effacer", async (adminId) => {
    if (!id || !/^\d+$/.test(version)) return refus("Demande illisible. Rien n'a été effacé.");
    if (fd.get("lu") !== "oui" || fd.get("compris") !== "oui")
      return refus("Cochez les deux confirmations. Rien n'a été effacé.");
    return effacerDepuisLaConsole({
      apporteurId: id,
      adminId,
      nomTape: champ(fd, "nomTape", 200),
      version: Number(version),
    });
  });
  revalidatePath("/[locale]/[adminPrefix]/apporteurs", "layout");
  redirect(adresse(id ? `apporteurs/${id}/effacement` : "apporteurs", r));
}

export async function retirerNumerosAnciensFormAction(fd: FormData): Promise<void> {
  const r = await executer("numeros-anciens", async (adminId) => {
    if (fd.get("lu") !== "oui" || fd.get("compris") !== "oui")
      return refus("Cochez les deux confirmations. Rien n'a été retiré.");
    const limite = new Date(champ(fd, "limite", 40));
    if (Number.isNaN(limite.getTime()) || limite > limiteDesNumeros(new Date()))
      return refus("Date refusée. Rien n'a été retiré.");
    // Avant : sans trace possible, on ne retire rien.
    await journaliser(
      prisma,
      {
        action: "apporteur.numeros_verifies_retires",
        targetType: "apporteur_verifications",
        targetId: null,
        changes: {
          nombre: (await lireNumerosAnciens(limite)).nombre,
          avant: limite.toISOString(),
        },
        session: { userId: adminId },
      },
      { exiger: true },
    );
    const nombre = await retirerNumerosAnciens(limite);
    return { ok: true, message: `Numéros retirés : ${nombre}. Les réponses et les dates restent.` };
  });
  redirect(adresse("apporteurs/numeros-anciens", r));
}
