/**
 * Webhook ENTRANT du CRM — réseau d'apporteurs (`reseau_apporteur_changed`, CRM12).
 *
 * POST /api/internal/crm-reseau-webhook
 *
 * Même authentification que `crm-webhook` : `X-Crm-Timestamp` + `X-Crm-Signature`
 * (HMAC-SHA256 de `<horodatage>.<corps brut>`, `SITE_SYNC_HMAC_SECRET`).
 * Contrat et règles : `@/server/crm-sync/retour-reseau`.
 *
 * Réponses : 200 `{ ok, outcome }` (applied, duplicate, ignored, no_match) · 401 signature ·
 * 429 débit · 422 contrat · 503 drapeau fermé ou table absente (le CRM réessaie) ·
 * 500 secret absent ou panne.
 *
 * 🔴 ANTI-BOUCLE : aucune fonction `sync*ToCrm` n'est appelée ici.
 */

import { NextResponse } from "next/server";

import { ipDepuisEntetes } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { estTableAbsente } from "@/lib/commercial-application/reponse-entrante";
import { isCrmInboundReseauEnabled } from "@/server/crm-sync/config";
import { verifyInboundRequest } from "@/server/crm-sync/inbound";
import { appliquerRetourReseau, lireChangementReseau } from "@/server/crm-sync/retour-reseau";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<NextResponse> {
  // Plafond large par origine : les rafales du CRM passent. Compteur en panne : on laisse passer.
  const debit = await checkRateLimit(`crm-reseau-webhook:${ipDepuisEntetes(req.headers)}`, {
    limit: 1200,
    windowSec: 60,
  });
  if (!debit.allowed) {
    return NextResponse.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }

  const rawBody = await req.text();

  const failure = verifyInboundRequest({
    rawBody,
    timestamp: req.headers.get("x-crm-timestamp"),
    signature: req.headers.get("x-crm-signature"),
  });
  if (failure === "missing_secret") {
    return NextResponse.json({ error: "server_misconfigured" }, { status: 500 });
  }
  if (failure !== null) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  if (!isCrmInboundReseauEnabled()) {
    return NextResponse.json({ error: "closed" }, { status: 503 });
  }

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 422 });
  }
  const msg = lireChangementReseau(json);
  if (msg === null) return NextResponse.json({ error: "contract_violation" }, { status: 422 });

  try {
    const outcome = await appliquerRetourReseau(msg);
    return NextResponse.json({ ok: true, outcome }, { status: 200 });
  } catch (error) {
    if (estTableAbsente(error)) return NextResponse.json({ error: "closed" }, { status: 503 });
    console.error("[crm-sync][retour-reseau] traitement échoué :", (error as Error).name);
    return NextResponse.json({ error: "processing_failed" }, { status: 500 });
  }
}
