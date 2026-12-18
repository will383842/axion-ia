/**
 * POST « équipe » du questionnaire de pré-audit (PR 1b, 2026-12-18) : le dirigeant déclare son
 * équipe, le serveur rend le code personnel de chaque collaborateur et RETIENT une invitation par
 * personne dans la corbeille « E-mails à valider » (voir `equipe.ts`).
 *
 * Où la route vit (choix documenté) : la page est servie en bac à sable (`connect-src 'self'`,
 * origine opaque) sous `/questionnaire/preaudit/<id>/<jeton>/`. La page fait `POST ./equipe`,
 * relatif à cette adresse AVEC barre finale : la route principale est donc
 * `app/questionnaire/preaudit/[id]/[jeton]/equipe/route.ts` (même origine que la page, donc
 * `connect-src 'self'` suffit). Un alias `app/api/questionnaire-preaudit/[id]/[jeton]/equipe/` sert
 * le même gestionnaire : la page y accède aussi par son `endpoint` (`CONFIG`), comme le brouillon
 * et l'ouverture, si l'adresse relative ne se résout pas (page ouverte sans barre finale). Les
 * deux répondent en CORS à l'origine `null` (bac à sable).
 *
 * Même doctrine que les autres routes de l'outil : jeton faux, interrupteur éteint, questionnaire
 * non envoyé ou clos = 404 neutre ; débit limité (IP puis lien) ; corps plafonné ; `?essai=1` :
 * on valide et on rend les codes, rien n'est écrit ni mis en file.
 */

import { NextResponse } from "next/server";

import { refusReel } from "./config";
import { lireCorpsPlafonne } from "./corps";
import { ENTETES_CORS_PREAUDIT } from "./entetes";
import { inviterCollaborateurs } from "./equipe";
import { accepteDesReponses, essaiPermis, lireParJeton } from "./serveur";
import { ipVisiteurOuNull } from "@/lib/client-ip-core";
import { checkRateLimit, type RateLimitConfig } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";

/** Corps plafonné : 60 personnes de quelques centaines d'octets ; 64 Ko laissent large. */
export const CORPS_EQUIPE_MAX_OCTETS = 64_000;

/** Par IP : un bureau entier derrière la même adresse. */
export const LIMITE_EQUIPE_PAR_IP: RateLimitConfig = {
  limit: 150,
  windowSec: 900,
  surPanne: "laisser-passer",
};
/** Par lien : la page n'envoie la liste qu'à la validation du dirigeant, pas à chaque frappe. */
export const LIMITE_EQUIPE_PAR_LIEN: RateLimitConfig = {
  limit: 40,
  windowSec: 3600,
  surPanne: "laisser-passer",
};

const ENTETES = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex",
  ...ENTETES_CORS_PREAUDIT,
} as const;

type Ctx = { params: Promise<{ id: string; jeton: string }> };

const reponse = (status: number, corps: Record<string, unknown>): Response =>
  NextResponse.json(corps, { status, headers: ENTETES });

function empreinteIp(req: Request): string {
  try {
    return hashIp(ipVisiteurOuNull(req.headers)) ?? "sans-ip";
  } catch {
    return "sans-sel";
  }
}

export function optionsEquipe(): Response {
  return new Response(null, { status: 204, headers: ENTETES });
}

export async function postEquipe(req: Request, ctx: Ctx): Promise<Response> {
  const { id, jeton } = await ctx.params;
  const parIp = await checkRateLimit(
    `questionnaire-preaudit-equipe:ip:${empreinteIp(req)}`,
    LIMITE_EQUIPE_PAR_IP,
  );
  if (!parIp.allowed) return reponse(429, { ok: false });

  const q = await lireParJeton(id, jeton);
  if (q === null) return reponse(404, { ok: false });
  const parLien = await checkRateLimit(
    `questionnaire-preaudit-equipe:lien:${q.id}`,
    LIMITE_EQUIPE_PAR_LIEN,
  );
  if (!parLien.allowed) return reponse(429, { ok: false });

  // Le même 404 neutre pour : interrupteur éteint, non envoyé, clos ou expiré. L'essai (bouton de
  // la console) reste permis tant que le lien n'est ni clos ni expiré, comme pour la page.
  const essai = new URL(req.url).searchParams.get("essai") === "1";
  if (essai ? !essaiPermis(q) : refusReel() !== null || !accepteDesReponses(q)) {
    return reponse(404, { ok: false });
  }

  const corps = await lireCorpsPlafonne(req, CORPS_EQUIPE_MAX_OCTETS);
  if (corps === null) {
    return reponse(413, {
      ok: false,
      motif: "charge_trop_grosse",
      plafond: CORPS_EQUIPE_MAX_OCTETS,
    });
  }
  try {
    const r = await inviterCollaborateurs({ questionnaire: q, corps, essai });
    if (!r.ok) return reponse(400, { ok: false, motif: r.motif });
    return reponse(200, { ok: true, ...(r.essai ? { essai: true } : {}), equipe: r.equipe });
  } catch {
    // Rien n'est journalisé ici (ni corps, ni adresses). La page garde la liste et peut réessayer :
    // les invitations déjà réservées ne repartent jamais.
    return reponse(503, { ok: false, motif: "indisponible" });
  }
}
