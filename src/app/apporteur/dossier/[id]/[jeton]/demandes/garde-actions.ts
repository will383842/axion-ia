/**
 * Les deux formulaires de la page des demandes (offre de priorité, décision du 17/12/2026) :
 *  · « Je prends cette demande » : l'acceptation vaut déclaration et crée la réservation provisoire, par
 *    `enregistrerClicGarde` (jamais par `changerEtatGarde`). Le refus après l'heure limite est fait côté serveur ;
 *  · la case « Recevoir un rappel une heure avant la fin d'une offre », non cochée par défaut (`choisirRappelGarde`).
 * Même garde que `actions.ts` : limite de débit par IP hachée, dossier relu PAR SON LIEN et statut « signé ».
 * Le clic est définitif.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { revalidatePath } from "next/cache";

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature";
import { getClientIp } from "@/lib/client-ip";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, type RateLimitConfig } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { enregistrerClicGarde } from "@/server/equipe/demandes/garde-clic";
import { ISSUE_ACCEPTEE } from "@/server/equipe/demandes/garde-repository";
import { choisirRappelGarde } from "@/server/equipe/demandes/rappel-garde";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import { TEXTES_GARDE as T } from "./textes-garde";

type ResultatGarde = { ok: true } | { ok: false; message: string };

const LIMITE = {
  limit: 30,
  windowSec: 900,
  surPanne: "laisser-passer",
} as const satisfies RateLimitConfig;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refus = (message: string): ResultatGarde => ({ ok: false, message });
const PAGE = "/apporteur/dossier/[id]/[jeton]/demandes";

async function debitAutorise(): Promise<boolean> {
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null; // sel absent : jamais d'IP en clair
  }
  return (await checkRateLimit(`apporteur-demandes:garde:${ip ?? "sans-ip"}`, LIMITE)).allowed;
}

const texte = (fd: FormData, nom: string, max: number): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};

/** Dossier relu par son lien, signé, non restreint. `null` sinon. */
async function dossierSigne(fd: FormData) {
  if (!(await debitAutorise())) return null;
  const dossier = await lireDossierParLien(texte(fd, "id", 100), texte(fd, "jeton", 100));
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") return null;
  return dossier;
}

/** Même chose, fonction allumée en plus (case de rappel : plus aucun rappel ne part interrupteur éteint). */
async function dossierAutorise(fd: FormData) {
  const dossier = await dossierSigne(fd);
  if (!dossier) return null;
  if (!(await interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes))) return null;
  return dossier;
}

async function prendreDemandeAction(fd: FormData): Promise<ResultatGarde> {
  try {
    // Pas d'interrupteur ici (décision A) : une offre DÉJÀ posée reste prenable jusqu'à son heure limite, même
    // interrupteur éteint. `enregistrerClicGarde` n'accepte qu'une offre posée et encore ouverte.
    const dossier = await dossierSigne(fd);
    if (!dossier) return refus(T.refus);
    const demandeId = texte(fd, "demandeId", 40);
    if (!UUID.test(demandeId)) return refus(T.refus);

    const propre = await prisma.teamMemberDemande.findFirst({
      where: { id: demandeId, apporteurId: dossier.id },
      select: { id: true },
    });
    if (!propre) return refus(T.refus);

    const r = await enregistrerClicGarde({
      demandeId,
      apporteurId: dossier.id,
      issue: ISSUE_ACCEPTEE,
    });
    revalidatePath(PAGE, "page");
    return r.ok ? { ok: true } : refus(r.message);
  } catch {
    return refus(T.refus);
  }
}

async function rappelAction(fd: FormData): Promise<ResultatGarde> {
  try {
    const dossier = await dossierAutorise(fd);
    if (!dossier) return refus(T.refus);
    // Case non cochée = le navigateur n'envoie rien : décocher supprime le choix.
    const actif = fd.get("rappel") === "1";
    const ok = await choisirRappelGarde(dossier.id, actif);
    revalidatePath(PAGE, "page");
    return ok ? { ok: true } : refus(T.refus);
  } catch {
    return refus(T.refus);
  }
}

/** Pour le formulaire de la carte : même action, sans valeur rendue (la page se recharge). */
export async function formulaireGarde(fd: FormData): Promise<void> {
  await prendreDemandeAction(fd);
}

/** Pour la case de rappel de la page des demandes. */
export async function formulaireRappelGarde(fd: FormData): Promise<void> {
  await rappelAction(fd);
}
