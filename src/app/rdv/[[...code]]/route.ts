// Lien personnel de réservation d'une déclaration d'apporteur — /rdv/<code> → 302 vers /appel.
//
// Éteint (APPORTEURS_LIEN_RESERVATION_ENABLED ≠ "true") : 404, comme avant l'existence de la route.
// Allumé : toute adresse (`/rdv/x`, `/rdv/x/y`) mène au calendrier du Diagnostic ; un code conforme y ajoute
// `depuis=decl-<code>` (il repart chez Calendly dans `utm_term`). Aucune lecture en base, aucune écriture, aucun
// journal : on ne trace pas qui clique. Redirection SERVEUR 302, `no-store`, `noindex`, hors sitemap.
//
// ⚠️ Route racine NON localisée : `rdv/` est exclu du matcher de `src/proxy.ts` (sinon la règle « 0bis » la
// renverrait en 301 vers `/fr/rdv/...`, puis 404). Le proxy ne passant plus, la route pose ses propres en-têtes.

import { lienReservationActif } from "@/features/apporteurs-reseau/interrupteur-lien-reservation";
import { cibleLienReservation } from "@/features/apporteurs-reseau/lien-reservation";
import { SITE_URL } from "@/lib/site-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ENTETES = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
} as const;

async function repondre(
  _req: Request,
  ctx: { params: Promise<{ code?: string[] }> },
): Promise<Response> {
  if (!lienReservationActif()) return new Response(null, { status: 404, headers: ENTETES });
  const { code } = await ctx.params;
  return new Response(null, {
    status: 302,
    headers: {
      Location: `${SITE_URL.replace(/\/+$/, "")}${cibleLienReservation(code ?? [])}`,
      ...ENTETES,
    },
  });
}

export { repondre as GET, repondre as HEAD };
