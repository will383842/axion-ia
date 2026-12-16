/**
 * Lot 3 du changement d'e-mail : les deux gestes des liens de l'e-mail (« Confirmer » et « Ce n'est pas moi »).
 * Afficher la page n'écrit RIEN : seul l'envoi du formulaire (un POST) appelle le cœur (lot 2). Toute erreur rend
 * la même réponse neutre `{ ok: false }` (lien rejoué, expiré, mal signé, service fermé).
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { getClientIp, getClientUserAgent } from "@/lib/client-ip";
import {
  confirmerChangementEmail,
  opposerChangementEmail,
} from "@/features/apporteurs-reseau/changement-email";

export type ResultatLienEmail = { ok: true; message?: string } | { ok: false; reessayer?: string };

const v = (x: FormDataEntryValue | null) => (typeof x === "string" ? x.slice(0, 200) : "");

async function ip(): Promise<string | null> {
  try {
    return (await getClientIp()) ?? null;
  } catch {
    return null;
  }
}

async function ua(): Promise<string | null> {
  try {
    return (await getClientUserAgent()) ?? null;
  } catch {
    return null;
  }
}

export async function confirmerLienEmailAction(fd: FormData): Promise<ResultatLienEmail> {
  const r = await confirmerChangementEmail({
    demandeId: v(fd.get("demande")),
    signature: v(fd.get("signature")),
    ip: await ip(),
    userAgent: await ua(),
  });
  return { ok: r.ok };
}

export async function opposerLienEmailAction(fd: FormData): Promise<ResultatLienEmail> {
  const r = await opposerChangementEmail({
    demandeId: v(fd.get("demande")),
    signature: v(fd.get("signature")),
    ip: await ip(),
    userAgent: await ua(),
  });
  // Panne technique du compteur : on dit de réessayer (le lien reste valable) au lieu de « lien périmé ».
  if (!r.ok) return r.code === "technique" ? { ok: false, reessayer: r.message } : { ok: false };
  return "message" in r && r.message ? { ok: true, message: r.message } : { ok: true };
}
