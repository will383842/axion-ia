// use-client: not needed — this is a Route Handler, not a React Component.
//
// P-303 — Runtime Node.js (default Next 16) au lieu de `runtime = "edge"`.
// Raison : Hetzner CPX32 self-hosted (ADR 0009) ne supporte pas Edge Runtime.
// L'annotation `edge` était trompeuse : `next start` exécutait quand même
// cette route en Node, mais avec contraintes Edge subset (pas d'`fs`).
// Désormais on assume Node.js, on valide Zod + on persiste en ndjson rotatif
// (fire-and-forget — la réponse 204 part avant l'écriture disque).
import type { NextRequest } from "next/server";
import { z } from "zod";
import { appendVitalsRecord } from "@/lib/observability/vitals-store";
import { checkRateLimit } from "@/lib/rate-limit";
import { ipDepuisEntetes } from "@/lib/client-ip-core";
import { lireCorpsBorne, TAILLE_MAX_CORPS_VITALS } from "@/lib/observability/lire-corps-borne";

const VitalsSchema = z.object({
  id: z.string().min(1).max(200), // 200 pour accepter les ID INP-attribution + LoAF suffixés
  // P1-20 — étendu pour accepter LoAF + LongTask + INP-attribution (additions
  // au standard CLS/FCP/FID/INP/LCP/TTFB qui restent supportés).
  name: z.enum(["CLS", "FCP", "FID", "INP", "LCP", "TTFB", "INP-attribution", "LoAF", "LongTask"]),
  value: z.number().finite(),
  rating: z.enum(["good", "needs-improvement", "poor"]).optional(),
  delta: z.number().finite().optional(),
  navigationType: z.string().max(40).optional(),
  href: z.string().url().max(2048).optional(),
  route: z.string().max(512).optional(),
  locale: z.string().max(10).optional(),
  effectiveType: z.string().max(10).nullable().optional(),
  deviceMemory: z.number().finite().nullable().optional(),
  // P2-30 (audit re-run 2026-05-15 AGENT 8) — enrichissement client.
  // Permet l'agrégation p75 par device + session + pageType dans le
  // dashboard /admin/web-vitals. Tous optionnels — backward-compatible.
  deviceType: z.enum(["mobile", "tablet", "desktop"]).nullable().optional(),
  userAgent: z.string().max(200).nullable().optional(),
  sessionId: z.string().max(64).nullable().optional(),
  pageType: z.string().max(40).nullable().optional(),
});

function getClientIp(req: NextRequest): string {
  return ipDepuisEntetes(req.headers);
}

export async function POST(req: NextRequest): Promise<Response> {
  // Sprint Web Vitals fix 2026-05-17 : rate-limit anti-saturation ndjson.
  // 300 req/min/IP (était 60). Justif : Web Vitals utilisateur réel peut
  // émettre 6 metrics × N nav + LoAF/LongTask × interactions. Sur console
  // admin avec tables/forms qui re-render, le seuil 60 était saturé en <2 min
  // (cf. incident Will 2026-05-17 console admin 429 retry visible DevTools).
  // 300 ≈ 5/s moyenne = couvre admin lourde + visiteurs publics. Au-delà,
  // probable bot/script malveillant, 429 légitime.
  const ip = getClientIp(req);
  //
  // 🔴 Fermée sur panne Redis (`surPanne: "refuser"`). Ouverte, une panne du
  // compteur laissait cette route publique écrire sans limite sur le disque
  // (ndjson) et dans la base. Perdre quelques mesures pendant une panne ne
  // coûte rien ; la panne reste signalée à Sentry par `checkRateLimit`.
  const rl = await checkRateLimit(`vitals:${ip}`, {
    limit: 300,
    windowSec: 60,
    surPanne: "refuser",
  });
  if (!rl.allowed) {
    return new Response(null, { status: 429 });
  }

  const texte = await lireCorpsBorne(req, TAILLE_MAX_CORPS_VITALS);
  if (texte === null) {
    return new Response(null, { status: 413 });
  }

  let raw: unknown;
  try {
    raw = JSON.parse(texte);
  } catch {
    // Bad JSON — no logging in prod, swallow silently to avoid log spam from
    // bots and broken clients. 204 keeps Cloudflare/Caddy happy.
    return new Response(null, { status: 204 });
  }

  const parsed = VitalsSchema.safeParse(raw);
  if (!parsed.success) {
    return new Response(null, { status: 204 });
  }

  // Fire-and-forget : on n'attend pas la persistance pour répondre. La cible
  // de critère 1.3 / 5.2 du prompt est < 50 ms — l'I/O ndjson est queued.
  void appendVitalsRecord(parsed.data);

  return new Response(null, { status: 204 });
}
