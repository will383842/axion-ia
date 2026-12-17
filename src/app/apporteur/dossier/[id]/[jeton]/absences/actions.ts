/**
 * Écran « Mes absences » (lot L6) : l'apporteur donne deux dates, ou annule une absence à venir. Même garde que les
 * autres actions de l'espace (débit par IP hachée, dossier relu par son lien, statut « signé »), derrière
 * `equipe.indisponibilites`. Écriture par le dépôt de la garde (`creerIndisponibilite`, `annulerIndisponibilite`).
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { revalidatePath } from "next/cache";

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature";
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit, type RateLimitConfig } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import {
  annulerIndisponibilite,
  creerIndisponibilite,
} from "@/server/equipe/demandes/garde-repository";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

const LIMITE = {
  limit: 30,
  windowSec: 900,
  surPanne: "laisser-passer",
} as const satisfies RateLimitConfig;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const texte = (fd: FormData, nom: string, max: number): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};

async function dossierAutorise(fd: FormData) {
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  if (!(await checkRateLimit(`apporteur-demandes:absence:${ip ?? "sans-ip"}`, LIMITE)).allowed)
    return null;
  const dossier = await lireDossierParLien(texte(fd, "id", 100), texte(fd, "jeton", 100));
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") return null;
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.indisponibilites))) return null;
  return dossier;
}

export async function enregistrerAbsenceAction(fd: FormData): Promise<boolean> {
  try {
    const dossier = await dossierAutorise(fd);
    if (!dossier) return false;
    const r = await creerIndisponibilite(dossier.id, texte(fd, "debut", 10), texte(fd, "fin", 10));
    revalidatePath("/apporteur/dossier/[id]/[jeton]/absences", "page");
    return r.ok;
  } catch {
    return false;
  }
}

export async function annulerAbsenceAction(fd: FormData): Promise<boolean> {
  try {
    const dossier = await dossierAutorise(fd);
    const id = texte(fd, "absenceId", 40);
    if (!dossier || !UUID.test(id)) return false;
    const ok = await annulerIndisponibilite(dossier.id, id, new Date());
    revalidatePath("/apporteur/dossier/[id]/[jeton]/absences", "page");
    return ok;
  } catch {
    return false;
  }
}

/** Formulaires de la page : sans valeur rendue (la page se recharge). */
export async function formulaireAbsence(fd: FormData): Promise<void> {
  await enregistrerAbsenceAction(fd);
}
export async function formulaireAnnulerAbsence(fd: FormData): Promise<void> {
  await annulerAbsenceAction(fd);
}
