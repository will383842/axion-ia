/**
 * `/api/internal/pages-apporteurs/vagues` — ouverture automatique des pages d'apporteurs. Appelée par le worker (qui
 * ne peut pas invalider le cache de Next) et, au démarrage du site, par `instrumentation.ts`. Même secret
 * `REVALIDATE_SECRET` et même en-tête que les routes voisines.
 *
 * GET : mode, adresses ouvertes, fermées à sonder, prochaine vague, contrôle, mesure Google, contrat.
 * POST `{"action":"ouvrir"}` ou `{"action":"reconcilier"}` : invalident le cache de Next. Base illisible : 503,
 * rien n'est invalidé. POST `{"action":"purger"}`, à envoyer APRÈS leur réponse : vide Cloudflare (503 si échec).
 */
import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { checkRateLimit } from "@/lib/rate-limit";
import { ipDepuisEntetes } from "@/lib/client-ip";
import {
  etatOuverturePages,
  ouvrirProchainePages,
  purgerPages,
  reconcilierPages,
} from "@/server/pages-apporteurs/ouverture";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schemaCorps = z.object({ action: z.enum(["ouvrir", "reconcilier", "purger"]) });

const ACTIONS = {
  ouvrir: () => ouvrirProchainePages(),
  reconcilier: () => reconcilierPages(),
  purger: () => purgerPages(),
};

function egaux(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a, "utf8").digest();
  const hb = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(ha, hb);
}

async function refus(req: NextRequest): Promise<Response | null> {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return new Response("revalidate_secret_missing", { status: 503 });

  const ip = ipDepuisEntetes(req.headers);
  const rl = await checkRateLimit(`internal:pages-apporteurs-vagues:${ip}`, {
    limit: 30,
    windowSec: 60,
  });
  if (!rl.allowed) return new Response("rate_limited", { status: 429 });

  const fourni = req.headers.get("X-Revalidate-Secret");
  if (!fourni || !egaux(fourni, secret)) return new Response("unauthorized", { status: 401 });
  return null;
}

const indisponible = (err: unknown): Response => {
  console.error("[pages-apporteurs] route des vagues :", err);
  return Response.json({ erreur: "indisponible" }, { status: 503 });
};

export async function GET(req: NextRequest): Promise<Response> {
  const non = await refus(req);
  if (non) return non;
  try {
    return Response.json(await etatOuverturePages(), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return indisponible(err);
  }
}

export async function POST(req: NextRequest): Promise<Response> {
  const non = await refus(req);
  if (non) return non;
  const corps = schemaCorps.safeParse(await req.json().catch(() => null));
  if (!corps.success) return new Response("bad_request", { status: 400 });
  try {
    return Response.json(await ACTIONS[corps.data.action]());
  } catch (err) {
    return indisponible(err);
  }
}
