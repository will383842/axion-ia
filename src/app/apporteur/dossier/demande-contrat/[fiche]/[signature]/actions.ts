/**
 * Le geste de la page « Recevoir votre contrat » : afficher la page n'écrit RIEN, seul l'envoi du
 * formulaire (un POST) appelle le cœur (`enregistrerDemandeContrat`). Toutes les erreurs rendent la
 * MÊME réponse neutre (« lien plus valable ») : la page ne dit jamais ce qui a échoué.
 *
 * Limite de débit par adresse IP ; indisponible → on REFUSE (le clic lève une alerte).
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { enregistrerDemandeContrat } from "@/features/commercial-application/demande-contrat";

import { TEXTES_DEMANDE_CONTRAT as T } from "./textes";

export type ResultatDemande = { ok: true; message?: string } | { ok: false };

const v = (x: FormDataEntryValue | null) => (typeof x === "string" ? x.slice(0, 200) : "");

export async function demanderContratAction(fd: FormData): Promise<ResultatDemande> {
  // Champ piège invisible : un robot le remplit, une personne jamais (réponse neutre, rien écrit).
  if (v(fd.get("site")).trim() !== "") return { ok: false };
  let ip: string | null = null;
  try {
    ip = (await getClientIp()) ?? null;
  } catch {
    ip = null;
  }
  // Sans IP : clé de repli PAR FICHE (jamais une clé unique `ip:null` partagée par tout le monde).
  const cle = ip ?? `fiche:${v(fd.get("demande")) || "inconnue"}`;
  const limite = await checkRateLimit(`apporteur:demande-contrat:${ip ? "ip" : "sans-ip"}:${cle}`, {
    limit: 10,
    windowSec: 900,
    surPanne: "refuser",
  });
  if (!limite.allowed) return { ok: false };
  try {
    const r = await enregistrerDemandeContrat({
      submissionId: v(fd.get("demande")),
      signature: v(fd.get("signature")),
    });
    if (!r.ok) return { ok: false };
    if (r.etat === "deja") return { ok: true, message: T.deja };
    if (r.etat === "deja-en-route") return { ok: true, message: T.dejaEnRoute };
    return { ok: true, message: T.merci };
  } catch {
    return { ok: false };
  }
}
