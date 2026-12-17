/**
 * [DEM-1e] L'action « J'ai rappelé le client ».
 *
 * Même garde que `actions-declaration.ts` : limite de débit par IP hachée, puis dossier relu PAR SON
 * LIEN (jeton HMAC) ET statut « signé ». Elle n'écrit QU'UNE colonne (`rappelPersonneAt`, un fait,
 * jamais une mesure) et un événement de journal : ni présentation, ni déclaration, ni e-mail, ni
 * Telegram. Le clic est définitif ; une erreur se corrige par Axion-IA.com, qui peut toujours rappeler.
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
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { REGIME_GARDE } from "@/server/equipe/demandes/garde-repository";
import {
  ISSUES_CLIC,
  enregistrerClicGarde,
  type IssueClic,
} from "@/server/equipe/demandes/garde-clic";

import { TEXTES_DEMANDES as T } from "./textes-demandes";

export type ResultatRappelPersonne = { ok: true } | { ok: false; message: string };

const LIMITE = {
  limit: 30,
  windowSec: 900,
  surPanne: "laisser-passer",
} as const satisfies RateLimitConfig;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const refus = (message: string): ResultatRappelPersonne => ({ ok: false, message });

async function debitAutorise(): Promise<boolean> {
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null; // sel absent : jamais d'IP en clair
  }
  return (await checkRateLimit(`apporteur-demandes:rappel:${ip ?? "sans-ip"}`, LIMITE)).allowed;
}

const texte = (fd: FormData, nom: string, max: number): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};

export async function indiquerRappelPersonneAction(fd: FormData): Promise<ResultatRappelPersonne> {
  try {
    if (!(await debitAutorise())) return refus(T.refus);
    const dossier = await lireDossierParLien(texte(fd, "id", 100), texte(fd, "jeton", 100));
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") {
      return refus(T.refus);
    }
    const demandeId = texte(fd, "demandeId", 40);
    if (!UUID.test(demandeId)) return refus(T.refus);

    const ligne = await prisma.teamMemberDemande.findFirst({
      where: { id: demandeId, apporteurId: dossier.id, informe: "avec_coordonnees" },
      select: { id: true, memberId: true, regime: true },
    });
    if (!ligne) return refus(T.refus);

    // Régime garde (lot L3) : le bouton historique vaut « Je l'ai eu », avec le refus après l'heure limite (audit,
    // constat 8). Le régime a ses propres interrupteurs, lus dans `enregistrerClicGarde`.
    if (ligne.regime === REGIME_GARDE) {
      const r = await enregistrerClicGarde({ demandeId, apporteurId: dossier.id, issue: "joint" });
      revalidatePath("/apporteur/dossier/[id]/[jeton]/demandes", "page");
      return r.ok ? { ok: true } : refus(r.message);
    }
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.fenetreRappel))) return refus(T.nonDisponible);

    const n = await prisma.teamMemberDemande.updateMany({
      where: {
        id: demandeId,
        apporteurId: dossier.id,
        informe: "avec_coordonnees",
        rappelPersonneAt: null,
        rappelAxionAt: null,
      },
      data: { rappelPersonneAt: new Date() },
    });
    if (n.count === 1) {
      try {
        await prisma.teamMemberEvent.create({
          data: {
            memberId: ligne.memberId,
            action: "demande.rappel_personne",
            actor: "collaborateur",
            details: { demandeId },
          },
        });
      } catch {
        // La trace manque, le fait est écrit : on ne défait rien.
      }
    }
    revalidatePath("/apporteur/dossier/[id]/[jeton]/demandes", "page");
    return { ok: true };
  } catch {
    return refus(T.refus);
  }
}

/**
 * Régime garde : les boutons « Je l'ai eu » et « Pas de réponse, j'ai laissé un message », puis « Toujours pas
 * joint ». Même garde que l'action historique : limite de débit, dossier relu par son lien ET signé. Refusé après
 * l'heure limite, côté serveur. Derrière `equipe.garde_demandes`.
 */
export async function indiquerClicGardeAction(fd: FormData): Promise<ResultatRappelPersonne> {
  try {
    if (!(await debitAutorise())) return refus(T.refus);
    const dossier = await lireDossierParLien(texte(fd, "id", 100), texte(fd, "jeton", 100));
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") {
      return refus(T.refus);
    }
    const demandeId = texte(fd, "demandeId", 40);
    const issue = texte(fd, "issue", 20);
    if (!UUID.test(demandeId) || !(ISSUES_CLIC as readonly string[]).includes(issue)) {
      return refus(T.refus);
    }
    const r = await enregistrerClicGarde({
      demandeId,
      apporteurId: dossier.id,
      issue: issue as IssueClic,
    });
    revalidatePath("/apporteur/dossier/[id]/[jeton]/demandes", "page");
    return r.ok ? { ok: true } : refus(r.message);
  } catch {
    return refus(T.refus);
  }
}

/** Pour le formulaire de la page : même action, sans valeur rendue (la page se recharge). */
export async function formulaireRappelPersonne(fd: FormData): Promise<void> {
  await indiquerRappelPersonneAction(fd);
}

export async function formulaireClicGarde(fd: FormData): Promise<void> {
  await indiquerClicGardeAction(fd);
}
