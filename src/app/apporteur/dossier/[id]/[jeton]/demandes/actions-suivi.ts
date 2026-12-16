/**
 * [Partie B, PR 12] « Où en est cette entreprise ? » : la personne note UN geste (joint, pas joint, je rappellerai),
 * un choix, une note de 280 caractères et, si elle le souhaite, le SIRET de l'entreprise.
 *
 * Même garde que `actions.ts` : limite de débit par IP hachée, puis dossier relu PAR SON LIEN ET statut « signé ».
 * Rien n'est obligatoire, aucune durée n'est mesurée. Interrupteur `equipe.suivi_demande_page` éteint : refus neutre.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature";
import {
  enregistrerGeste,
  enregistrerSiretSeul,
  LIBELLE_REFUS_SUIVI,
  suiviAllume,
} from "@/features/apporteurs-reseau/suivi-demande-page";
import { fromParisLocalInput } from "@/lib/calendar-grid";
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit, type RateLimitConfig } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";

import { COOKIE_SAISIE_SUIVI, DUREE_SAISIE_SUIVI_S, encoderSaisieSuivi } from "./saisie-suivi";

export type ResultatSuivi =
  { ok: true } | { ok: false; message: string; motif?: keyof typeof LIBELLE_REFUS_SUIVI };

const LIMITE = {
  limit: 30,
  windowSec: 900,
  surPanne: "laisser-passer",
} as const satisfies RateLimitConfig;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REFUS_NEUTRE = "Cette action n'est pas disponible.";
const refus = (message: string): ResultatSuivi => ({ ok: false, message });

const texte = (fd: FormData, nom: string, max: number): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};

async function debitAutorise(): Promise<boolean> {
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  return (await checkRateLimit(`apporteur-demandes:suivi:${ip ?? "sans-ip"}`, LIMITE)).allowed;
}

export async function noterSuiviAction(fd: FormData): Promise<ResultatSuivi> {
  try {
    if (!(await debitAutorise())) return refus(REFUS_NEUTRE);
    const dossier = await lireDossierParLien(texte(fd, "id", 100), texte(fd, "jeton", 100));
    if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") {
      return refus(REFUS_NEUTRE);
    }
    if (!(await suiviAllume())) return refus(REFUS_NEUTRE);
    const demandeId = texte(fd, "demandeId", 40);
    if (!UUID.test(demandeId)) return refus(REFUS_NEUTRE);

    // Demande sans SIRET : formulaire réduit au seul SIRET (aucun geste).
    if (texte(fd, "siretSeul", 1) === "1") {
      const rs = await enregistrerSiretSeul({
        demandeId,
        apporteurId: dossier.id,
        siret: texte(fd, "siret", 30) || null,
      });
      if (!rs.ok) return { ok: false, message: LIBELLE_REFUS_SUIVI[rs.motif], motif: rs.motif };
      revalidatePath("/apporteur/dossier/[id]/[jeton]/demandes", "page");
      return { ok: true };
    }

    const rappel = texte(fd, "rappelPrevu", 16);
    // `<input type="datetime-local">` : heure de Paris, sans fuseau.
    const rappelPrevuAt = rappel ? fromParisLocalInput(rappel) : null;
    // La note n'est PAS rognée ici : une note trop longue est refusée, jamais coupée en silence.
    const noteBrute = fd.get("note");
    const r = await enregistrerGeste({
      demandeId,
      apporteurId: dossier.id,
      geste: texte(fd, "geste", 12),
      choix: texte(fd, "choix", 40) || null,
      note: typeof noteBrute === "string" ? noteBrute : null,
      rappelPrevuAt,
      siret: texte(fd, "siret", 30) || null,
    });
    if (!r.ok) return { ok: false, message: LIBELLE_REFUS_SUIVI[r.motif], motif: r.motif };
    revalidatePath("/apporteur/dossier/[id]/[jeton]/demandes", "page");
    return { ok: true };
  } catch {
    return refus(REFUS_NEUTRE);
  }
}

/**
 * Pour le formulaire de la page : même action. Un refus RECHARGE la page avec son code (`?suivi=…&d=<demande>`), que
 * l'écran traduit en phrase près du formulaire ; sinon la page se recharge telle quelle (la saisie est notée).
 * Un refus NEUTRE (limite de débit, lien expiré, fonction éteinte) a lui aussi son code, `indisponible` : jamais un
 * rechargement muet. La saisie (geste, choix, note) est rendue par un cookie court : une erreur n'efface rien.
 */
export async function formulaireSuivi(fd: FormData): Promise<void> {
  const r = await noterSuiviAction(fd);
  if (r.ok) return;
  const motif = r.motif ?? "indisponible";
  const id = texte(fd, "id", 100);
  const jeton = texte(fd, "jeton", 100);
  const demandeId = texte(fd, "demandeId", 40);
  if (!UUID.test(id) || !/^[A-Za-z0-9_.-]{1,100}$/.test(jeton) || !UUID.test(demandeId)) return;
  const noteBrute = fd.get("note");
  try {
    (await cookies()).set(
      COOKIE_SAISIE_SUIVI,
      encoderSaisieSuivi({
        demandeId,
        geste: texte(fd, "geste", 12) || null,
        choix: texte(fd, "choix", 40) || null,
        note: typeof noteBrute === "string" && noteBrute.trim() ? noteBrute : null,
      }),
      {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        maxAge: DUREE_SAISIE_SUIVI_S,
        path: `/apporteur/dossier/${id}/${jeton}/demandes`,
      },
    );
  } catch {
    // Sans cookie, le message s'affiche quand même ; seule la saisie est perdue.
  }
  redirect(`/apporteur/dossier/${id}/${jeton}/demandes?suivi=${motif}&d=${demandeId}`);
}
