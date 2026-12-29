// La garde commune des images et de l'archive de « Mes outils » (seul moteur) : interrupteur allumé, nouvel
// espace, lien personnel valide, dossier signé, hors mode restreint, débit limité. Tout autre cas : réponse neutre.

import "server-only";

import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { outilsUnifiesActifs } from "@/features/apporteurs-reseau/supports/interrupteur-outils-communication";

export const ENTETES_PRIVES = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "same-origin",
} as const;

const refus = (statut: number, texte: string): Response =>
  new Response(texte, {
    status: statut,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...ENTETES_PRIVES },
  });

export const introuvable = (): Response => refus(404, "Page introuvable.");

/** `null` = accès ouvert ; sinon la réponse de refus à renvoyer telle quelle. */
export async function refusOutils(id: string, jeton: string): Promise<Response | null> {
  if (!outilsUnifiesActifs()) return introuvable();
  let ip: string | null = null;
  try {
    ip = hashIp(await getClientIp());
  } catch {
    ip = null;
  }
  const debit = await checkRateLimit(`apporteur-dossier:outils:${ip ?? "sans-ip"}`, {
    limit: 60,
    windowSec: 900,
    surPanne: "laisser-passer",
  });
  if (!debit.allowed) return refus(429, "Trop de demandes");
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) return introuvable();
  const dossier = await lireDossierParLien(id, jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
    return introuvable();
  return espaceV10Pour(dossier.id) ? null : introuvable();
}
