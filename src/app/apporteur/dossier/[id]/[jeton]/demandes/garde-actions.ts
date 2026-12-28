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
import { redirect } from "next/navigation";

import { refusActeEnEmprunt } from "@/features/apporteurs-reseau/emprunt/garde-acte";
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

import { existeDemandeAppel, rappelAppelAllume } from "./garde-lecture";
import { adresseRetourDemandes } from "./retour-geste";
import { TEXTES_GARDE as T } from "./textes-garde";

type ResultatGarde = { ok: true } | { ok: false; message: string; code: string };

const LIMITE = {
  limit: 30,
  windowSec: 900,
  surPanne: "laisser-passer",
} as const satisfies RateLimitConfig;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// `code` vide = refus NEUTRE (lien qui n'ouvre rien, demande qui n'est pas la sienne) : aucun retour d'information,
// jamais un identifiant étranger repris dans une adresse. Un code connu = refus du moteur, affiché dans la carte.
const refus = (message: string, code = ""): ResultatGarde => ({ ok: false, message, code });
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

/** Dossier relu par son lien, signé, non restreint. `null` sinon. La limite de débit est vérifiée AVANT, par l'appelant. */
async function dossierSigne(fd: FormData) {
  const dossier = await lireDossierParLien(texte(fd, "id", 100), texte(fd, "jeton", 100));
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") return null;
  return dossier;
}

/**
 * Même chose, et un rappel peut partir (case de rappel : sinon rien n'est écrit) : offre de priorité allumée, ou
 * e-mails d'appel allumés pour un apporteur qui a une demande d'appel.
 */
async function dossierAutorise(fd: FormData) {
  const dossier = await dossierSigne(fd);
  if (!dossier) return null;
  if (await interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes)) return dossier;
  if ((await rappelAppelAllume()) && (await existeDemandeAppel(dossier.id))) return dossier;
  return null;
}

const CODE_PAR_RAISON: Record<string, string> = {
  apres_heure: "heure",
  non_reservable: "non_reservable",
  indisponible: "indisponible",
  refus: "refus",
};
const SEGMENT = /^[A-Za-z0-9_-]{1,100}$/;

async function prendreDemandeAction(fd: FormData): Promise<ResultatGarde> {
  try {
    // Trop d'essais : pas un lien faux, on le dit (code « technique »).
    if (!(await debitAutorise())) return refus(T.refus, "technique");
    // Pas d'interrupteur ici (décision A) : une offre DÉJÀ posée reste prenable jusqu'à son heure limite, même
    // interrupteur éteint. `enregistrerClicGarde` n'accepte qu'une offre posée et encore ouverte.
    const dossier = await dossierSigne(fd);
    if (!dossier) return refus(T.refus);
    const demandeId = texte(fd, "demandeId", 40);
    if (!UUID.test(demandeId)) return refus(T.refus);
    // « Agir comme lui » : l'acceptation vaut déclaration de l'apporteur, l'administrateur ne la fait pas à sa place.
    const interdit = await refusActeEnEmprunt(
      dossier.id,
      texte(fd, "jeton", 100),
      "acceptation_offre",
    );
    if (interdit) return refus(interdit, "emprunt");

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
    return r.ok ? { ok: true } : refus(r.message, CODE_PAR_RAISON[r.raison] ?? "refus");
  } catch {
    return refus(T.refus, "technique");
  }
}

async function rappelAction(fd: FormData): Promise<ResultatGarde> {
  try {
    if (!(await debitAutorise())) return refus(T.refus, "technique");
    // Lien faux ou rappel éteint : la case n'est pas proposée, réponse neutre (code vide).
    const dossier = await dossierAutorise(fd);
    if (!dossier) return refus(T.refus);
    // Case non cochée = le navigateur n'envoie rien : décocher supprime le choix.
    const actif = fd.get("rappel") === "1";
    const ok = await choisirRappelGarde(dossier.id, actif);
    revalidatePath(PAGE, "page");
    return ok ? { ok: true } : refus(T.refus, "technique");
  } catch {
    return refus(T.refus, "technique");
  }
}

/** Pour le formulaire de la carte : même action, sans valeur rendue (la page se recharge). */
export async function formulaireGarde(fd: FormData): Promise<void> {
  const r = await prendreDemandeAction(fd);
  if (r.ok || !r.code) return;
  // Le refus s'affiche en une phrase dans la carte : retour à la page avec le CODE du refus (jamais un texte libre).
  const id = texte(fd, "id", 100);
  const jeton = texte(fd, "jeton", 100);
  const demandeId = texte(fd, "demandeId", 40);
  if (!SEGMENT.test(id) || !SEGMENT.test(jeton) || !UUID.test(demandeId)) return;
  if (r.code === "technique") {
    const adresse = adresseRetourDemandes(id, jeton, { code: "geste_refuse", demandeId });
    if (adresse) redirect(adresse);
    return;
  }
  redirect(
    `/apporteur/dossier/${id}/${jeton}/demandes?refus=${encodeURIComponent(r.code)}&demande=${demandeId}#demande-${demandeId}`,
  );
}

/** Pour la case de rappel de la page des demandes : dit si le choix est enregistré. */
export async function formulaireRappelGarde(fd: FormData): Promise<void> {
  const r = await rappelAction(fd);
  if (!r.ok && !r.code) return;
  const adresse = adresseRetourDemandes(texte(fd, "id", 100), texte(fd, "jeton", 100), {
    code: r.ok ? "rappel_enregistre" : "rappel_echec",
  });
  if (adresse) redirect(adresse);
}
