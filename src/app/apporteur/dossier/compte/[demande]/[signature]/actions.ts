/**
 * Lot 5 : les deux gestes des liens de l'e-mail. Afficher la page n'écrit RIEN : seul l'envoi du
 * formulaire (un POST) appelle le cœur. Les erreurs rendent TOUTES la même réponse neutre,
 * sauf quand le compteur d'essais est injoignable : on invite alors à réessayer, le lien n'est pas en cause.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { getClientIp, getClientUserAgent } from "@/lib/client-ip";
import { consulterRateLimit } from "@/lib/rate-limit";
import { confirmerDemande, sOpposerALaDemande } from "@/features/apporteurs-reseau/changement-iban";

import { TEXTES_COMPTE } from "../../../[id]/[jeton]/textes-compte";

export type ResultatLien = { ok: true } | { ok: false; reessayer?: string };

/**
 * Le refus vient-il d'un compteur injoignable ? Consulte sans compter de tentative : le compteur n'est ni
 * affaibli ni consommé. Un compteur plein n'est pas une panne : la réponse reste neutre.
 */
async function apresRefus(): Promise<ResultatLien> {
  const { panne } = await consulterRateLimit("apporteur-compte:sonde", {
    limit: 1,
    windowSec: 60,
    surPanne: "refuser",
  });
  return panne ? { ok: false, reessayer: TEXTES_COMPTE.souciTechnique } : { ok: false };
}

const v = (x: FormDataEntryValue | null) => (typeof x === "string" ? x.slice(0, 200) : "");

async function ip(): Promise<string | null> {
  try {
    return (await getClientIp()) ?? null;
  } catch {
    return null;
  }
}

export async function confirmerLienAction(fd: FormData): Promise<ResultatLien> {
  let ua: string | null = null;
  try {
    ua = (await getClientUserAgent()) ?? null;
  } catch {
    ua = null;
  }
  const r = await confirmerDemande({
    demandeId: v(fd.get("demande")),
    signature: v(fd.get("signature")),
    ip: await ip(),
    userAgent: ua,
  });
  return r.ok ? { ok: true } : apresRefus();
}

export async function bloquerLienAction(fd: FormData): Promise<ResultatLien> {
  const r = await sOpposerALaDemande({
    demandeId: v(fd.get("demande")),
    signature: v(fd.get("signature")),
    ip: await ip(),
  });
  return r.ok ? { ok: true } : apresRefus();
}
