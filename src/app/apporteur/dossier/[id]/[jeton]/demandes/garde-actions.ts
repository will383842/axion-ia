/**
 * Les deux boutons de la carte « demande gardée » (lot L6) : « Je l'ai eu » et « Pas de réponse, j'ai laissé un
 * message ». Même garde que `actions.ts` : limite de débit par IP hachée, dossier relu PAR SON LIEN et statut « signé »,
 * demande relue sur CET apporteur. L'écriture passe par `changerEtatGarde` (dépôt de la garde) : transitions fermées,
 * verrou optimiste. Le refus après l'heure limite est fait ICI, côté serveur, même si le passage n'a pas encore eu lieu.
 * Le clic est définitif (l'annulation de 10 s, si elle existe, est côté écran seulement).
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { revalidatePath } from "next/cache";

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature";
import { getClientIp } from "@/lib/client-ip";
import { finSecondEssai } from "@/lib/equipe/garde-demande";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, type RateLimitConfig } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import {
  changerEtatGarde,
  lireGarde,
  REGIME_GARDE,
} from "@/server/equipe/demandes/garde-repository";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import { TEXTES_GARDE as T } from "./textes-garde";

export type ResultatGarde = { ok: true } | { ok: false; message: string };

const LIMITE = {
  limit: 30,
  windowSec: 900,
  surPanne: "laisser-passer",
} as const satisfies RateLimitConfig;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refus = (message: string): ResultatGarde => ({ ok: false, message });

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

export async function cliquerGardeAction(fd: FormData): Promise<ResultatGarde> {
  try {
    if (!(await debitAutorise())) return refus(T.refus);
    const dossier = await lireDossierParLien(texte(fd, "id", 100), texte(fd, "jeton", 100));
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
      return refus(T.refus);
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes))) return refus(T.nonDisponible);
    const demandeId = texte(fd, "demandeId", 40);
    const choix = texte(fd, "choix", 20);
    if (!UUID.test(demandeId) || (choix !== "joint" && choix !== "message_laisse"))
      return refus(T.refus);

    const propre = await prisma.teamMemberDemande.findFirst({
      where: { id: demandeId, apporteurId: dossier.id },
      select: { id: true },
    });
    if (!propre) return refus(T.refus);

    const maintenant = new Date();
    const g = await lireGarde(demandeId);
    if (!g || g.regime !== REGIME_GARDE || g.etat !== "GARDEE") return refus(T.refus);
    if (!g.gardeJusquAt || maintenant.getTime() >= g.gardeJusquAt.getTime()) {
      return refus(T.heurePasseeRefus);
    }

    const r =
      choix === "joint"
        ? await changerEtatGarde(demandeId, "RESERVEE", {
            rappelPersonneAt: maintenant,
            rappelPersonneIssue: "joint",
          })
        : await changerEtatGarde(demandeId, "RESERVEE_MESSAGE", {
            rappelPersonneAt: maintenant,
            rappelPersonneIssue: "message_laisse",
            secondEssaiAvantAt: finSecondEssai(maintenant, null),
          });
    if (!r.ok) return refus(T.refus);
    revalidatePath("/apporteur/dossier/[id]/[jeton]/demandes", "page");
    return { ok: true };
  } catch {
    return refus(T.refus);
  }
}

/** Pour le formulaire de la carte : même action, sans valeur rendue (la page se recharge). */
export async function formulaireGarde(fd: FormData): Promise<void> {
  await cliquerGardeAction(fd);
}
