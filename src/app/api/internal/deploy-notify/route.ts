/**
 * Notification de déploiement — route interne appelée par GitHub Actions
 * (`.github/workflows/deploy-coolify.yml`, job `notify`). 2026-07-29.
 *
 * POURQUOI PASSER PAR L'APPLICATION plutôt que d'appeler Telegram depuis le
 * workflow :
 *
 *   1. AUCUN NOUVEAU SECRET. `REVALIDATE_SECRET` est déjà configuré côté
 *      GitHub Actions ET côté conteneur — le premier jet demandait de poser
 *      `TELEGRAM_BOT_TOKEN` dans GitHub, donc de dupliquer un secret et
 *      d'attendre une action humaine avant que quoi que ce soit fonctionne.
 *   2. Les catégories `DEPLOY_SUCCESS` / `DEPLOY_FAILED` existaient depuis
 *      l'origine sans aucun émetteur. Elles sont enfin ÉMISES, par le hub —
 *      donc avec le routage vers le groupe « 🔔 Système », la déduplication et
 *      le rate-limit, ce qu'un `curl` direct dans le workflow n'aurait pas eu.
 *   3. Le format des messages reste celui de `format.ts`, cohérent avec toutes
 *      les autres alertes.
 *
 * Auth : header `X-Revalidate-Secret`, comparaison constante-temps — même
 * posture que `api/internal/revalidate`. Sans secret en env → 503.
 *
 * ⚠️ Cette route ne DÉCIDE de rien : elle rapporte le résultat que GitHub lui
 * transmet. C'est volontaire — l'application n'a aucun moyen de savoir si le
 * conteneur qui répond est l'ancien ou le nouveau.
 */

import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { notify } from "@/server/notifications";
import { checkRateLimit } from "@/lib/rate-limit";
import { ipDepuisEntetes } from "@/lib/client-ip";
import { prisma } from "@/lib/prisma";
import { BodySchema } from "./schema";
import { enregistrerDeploiement } from "@/server/deploiement/journal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Comparaison constante-temps (anti-timing), longueurs égalisées par SHA-256. */
function constantTimeEquals(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a, "utf8").digest();
  const hb = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(ha, hb);
}

export async function POST(req: NextRequest): Promise<Response> {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return new Response("revalidate_secret_missing", { status: 503 });

  const ip = ipDepuisEntetes(req.headers);
  // Plafond bas : un déploiement légitime appelle cette route UNE fois.
  const rl = await checkRateLimit(`internal:deploy-notify:${ip}`, { limit: 10, windowSec: 60 });
  if (!rl.allowed) return new Response("rate_limited", { status: 429 });

  const headerSecret = req.headers.get("X-Revalidate-Secret");
  if (!headerSecret || !constantTimeEquals(headerSecret, secret)) {
    return new Response("unauthorized", { status: 401 });
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return new Response("invalid_json", { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return new Response("invalid_payload", { status: 400 });

  const d = parsed.data;
  // Un écart relevé par le job `warm` (sha « -warm ») n'est pas un échec de déploiement : le site
  // est en ligne, le titre de l'alerte doit le dire.
  const category = d.success
    ? "DEPLOY_SUCCESS"
    : d.sha?.endsWith("-warm")
      ? "CONTROLE_MISE_EN_LIGNE"
      : "DEPLOY_FAILED";

  // En cas d'échec, on porte les conclusions GitHub dans `error` : c'est le
  // champ que le formateur met en avant, et savoir LEQUEL des deux jobs a
  // lâché oriente immédiatement le diagnostic (build ≠ deploy).
  const error = d.success
    ? undefined
    : `build=${d.buildResult ?? "?"} · deploy=${d.deployResult ?? "?"}`;

  // `silencieux` : la panne est déjà annoncée (scripts/ci/alerte-deploiement.sh) ; seul le journal suit.
  // Sinon, un écart est envoyé en ATTENDANT la réponse : `livree` dit au workflow s'il doit
  // passer par sa voie directe.
  const attendre = !d.success || d.retour === true;
  const envoi = d.silencieux
    ? null
    : await notify({
        category,
        ...(attendre ? { sync: true } : {}),
        payload: {
          sha: d.sha ?? "inconnu",
          ...(d.branch ? { branch: d.branch } : {}),
          ...(d.actor ? { actor: d.actor } : {}),
          ...(d.subject ? { subject: d.subject } : {}),
          ...(d.runUrl ? { runUrl: d.runUrl } : {}),
          ...(error ? { error } : {}),
        },
        // Dédup sur le SHA : un workflow relancé sur le même commit ne re-sonne
        // pas. Fenêtre courte — un vrai re-déploiement plus tard reste annonçable.
        dedupKey: `deploy-${d.success ? "ok" : "ko"}-${d.sha ?? "unknown"}`,
        dedupTtlSec: 600,
      });

  // P-obs-3a : journal en base, derrière SEO_JOURNAL_DEPLOIEMENTS_ENABLED (éteint). Idempotent ; jamais bloquant.
  // Ne sont pas des déploiements : l'alerte du job `warm` (sha suffixé « -warm ») et l'alerte du
  // précontrôle « plusieurs migrations » (deploy-coolify.yml, jobs `warm` et `precheck`).
  // Un run `skip_deploy` rend success:true + deployResult « skipped » : rien n'a été déployé.
  const estDeploiement =
    !!d.sha &&
    !d.sha.endsWith("-warm") &&
    d.deployResult !== "plusieurs migrations" &&
    d.deployResult !== "skipped";
  if (d.sha && estDeploiement) {
    try {
      await enregistrerDeploiement(prisma, {
        sha: d.sha,
        success: d.success,
        cible: d.cible,
        runId: d.runId,
        prs: d.prs,
        branch: d.branch,
      });
    } catch {
      // le journal ne doit jamais faire échouer la notification ; aucune donnée dans le message
      console.warn("[deploy-notify] journal des déploiements indisponible");
    }
  }

  const livree = !envoi || !attendre || !!envoi.deduped || envoi.channels?.telegram === "sent";
  return Response.json({ ok: true, notified: category, livree });
}
