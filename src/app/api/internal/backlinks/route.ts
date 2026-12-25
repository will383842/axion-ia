/**
 * Réception de la copie de la console backlinks (outil local).
 *
 * `POST /api/internal/backlinks`, en-tête `x-backlinks-secret`.
 *
 * Ordre des refus (figé par les tests) :
 *   503 build hors ligne → 503 sans secret → 429 débit → 401 secret → 413 taille
 *   → 400 contenu → 409 date → 409 nombre de sites.
 *
 * Ni le contenu reçu ni le secret ne sont écrits au journal. Toute réponse porte
 * `Cache-Control: no-store`.
 */

import crypto from "node:crypto";
import type { NextRequest } from "next/server";

import { ipDepuisEntetes } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { vueBacklinksSchema } from "@/server/backlinks/schema";
import { enregistrerVueBacklinks, lireVueBacklinks } from "@/server/backlinks/vue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** La chaîne magique du build hors ligne (ADR 0026). Ne pas la changer sans la propager. */
const HOTE_DE_BUILD = "stub.invalid";

const ENTETE_DU_SECRET = "x-backlinks-secret";
const ENTETE_DE_REMPLACEMENT = "x-backlinks-remplacer";
const SECRET_LONGUEUR_MIN = 32;
const PLAFOND_PAR_MINUTE = 10;
const CORPS_MAX_OCTETS = 1_500_000;
const AVANCE_MAX_MS = 10 * 60_000;

const SANS_CACHE = { "Cache-Control": "no-store" } as const;

function json(corps: unknown, status = 200, plus: Record<string, string> = {}): Response {
  return Response.json(corps, { status, headers: { ...SANS_CACHE, ...plus } });
}

/** Comparaison à temps constant sur deux empreintes SHA-256 de même taille. */
function egalesATempsConstant(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a, "utf8").digest();
  const hb = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(ha, hb);
}

/**
 * Lit le corps en comptant les octets réellement reçus : `Content-Length` peut manquer
 * ou mentir. Rend `null` dès que le plafond est dépassé.
 */
async function lireCorpsBorne(req: Request): Promise<string | null> {
  if (!req.body) return "";
  const lecteur = req.body.getReader();
  const morceaux: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    total += value.byteLength;
    if (total > CORPS_MAX_OCTETS) {
      await lecteur.cancel();
      return null;
    }
    morceaux.push(value);
  }
  return Buffer.concat(morceaux).toString("utf8");
}

export async function POST(req: NextRequest | Request): Promise<Response> {
  if (process.env.DATABASE_URL?.includes(HOTE_DE_BUILD)) {
    return json({ error: "build_stub" }, 503);
  }

  const secret = process.env.BACKLINKS_SYNC_SECRET;
  if (!secret || secret.length < SECRET_LONGUEUR_MIN) {
    return json({ error: "not_configured" }, 503);
  }

  // Débit AVANT la comparaison du secret (sinon : essais en force brute non bornés).
  const ip = ipDepuisEntetes(req.headers);
  const debit = await checkRateLimit(`backlinks:sync:${ip}`, {
    limit: PLAFOND_PAR_MINUTE,
    windowSec: 60,
  });
  if (!debit.allowed) {
    return json({ error: "rate_limited" }, 429, { "Retry-After": "60" });
  }

  const presente = req.headers.get(ENTETE_DU_SECRET);
  if (!presente || !egalesATempsConstant(presente, secret)) {
    return json({ error: "unauthorized" }, 401);
  }

  let brut: string | null;
  try {
    brut = await lireCorpsBorne(req);
  } catch {
    return json({ error: "invalid_request" }, 400);
  }
  if (brut === null) {
    return json({ error: "payload_too_large" }, 413);
  }

  let corps: unknown;
  try {
    corps = JSON.parse(brut);
  } catch {
    return json({ error: "invalid_request" }, 400);
  }
  const lue = vueBacklinksSchema.safeParse(corps);
  if (!lue.success) {
    return json({ error: "invalid_request" }, 400);
  }
  const vue = lue.data;

  const enregistree = await lireVueBacklinks();
  const generee = Date.parse(vue.genereLe);
  if (
    generee > Date.now() + AVANCE_MAX_MS ||
    (enregistree && generee < Date.parse(enregistree.genereLe))
  ) {
    return json({ error: "stale_or_future" }, 409);
  }
  // Sortie voulue si une copie gonflée a été enregistrée ; ne lève jamais la garde de date.
  const remplacer = req.headers.get(ENTETE_DE_REMPLACEMENT) === "OUI";
  if (!remplacer && enregistree && vue.sites.length < enregistree.sites.length / 2) {
    return json({ error: "too_few_sites" }, 409);
  }

  await enregistrerVueBacklinks(vue);
  return json({
    sites: vue.sites.length,
    contenus: vue.sites.reduce((total, s) => total + s.contenus.length, 0),
    genereLe: vue.genereLe,
  });
}

function refuserLeVerbe(): Response {
  return new Response(null, { status: 405, headers: { ...SANS_CACHE, Allow: "POST" } });
}

export const GET = refuserLeVerbe;
export const HEAD = refuserLeVerbe;
export const PUT = refuserLeVerbe;
export const PATCH = refuserLeVerbe;
export const DELETE = refuserLeVerbe;
export const OPTIONS = refuserLeVerbe;
