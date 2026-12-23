/**
 * `POST /api/internal/revalidate/epingles` — préchauffage des pages qui portent une épingle
 * (lot S-5, plan § 2.5). Appelée par le job `warm` de `deploy-coolify.yml` après chaque mise en
 * ligne ; sans corps. Même secret `REVALIDATE_SECRET` et même en-tête que la route voisine.
 *
 * Éteinte avec l'interrupteur des épingles : réponse 200 `actif:false`, rien n'est lu (le job
 * `warm` ne doit pas voir d'avertissement tant que la fonction est éteinte).
 */
import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { ipDepuisEntetes } from "@/lib/client-ip";
import { epinglesSurPagesActives } from "@/server/epingles/config";
import { lireCheminsActifs, prechaufferEpingles } from "@/server/epingles/prechauffage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function egaux(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a, "utf8").digest();
  const hb = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(ha, hb);
}

export async function POST(req: NextRequest): Promise<Response> {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return new Response("revalidate_secret_missing", { status: 503 });

  const ip = ipDepuisEntetes(req.headers);
  const rl = await checkRateLimit(`internal:revalidate-epingles:${ip}`, {
    limit: 10,
    windowSec: 60,
  });
  if (!rl.allowed) return new Response("rate_limited", { status: 429 });

  const fourni = req.headers.get("X-Revalidate-Secret");
  if (!fourni || !egaux(fourni, secret)) return new Response("unauthorized", { status: 401 });

  if (!epinglesSurPagesActives()) {
    return Response.json({ actif: false, chemins: 0, paquets: 0 });
  }

  let chemins: string[];
  try {
    chemins = await lireCheminsActifs();
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "epingles_prechauffage_lecture_echec",
        erreur: err instanceof Error ? err.message : String(err),
      }),
    );
    return Response.json({ actif: true, erreur: "lecture-chemins" }, { status: 500 });
  }

  const bilan = await prechaufferEpingles({ lireChemins: async () => chemins });
  return Response.json({ actif: true, ...bilan });
}
