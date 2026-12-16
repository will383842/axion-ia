/**
 * `POST /api/internal/revalider-equipe` — revalidation des pages qui listent des collaborateurs, appelée
 * par `deploy-coolify.yml` après chaque mise en ligne (job `warm`).
 *
 * Pourquoi : le build tourne sur la base factice (`stub.invalid`), donc `/fr/equipe` et les pages région /
 * département / ville des implantations sortent pré-rendues avec une liste vide, et le restent jusqu'à la
 * régénération horaire. Les chemins sont calculés ici depuis la base réelle (voir `revaliderPagesEquipeApresMiseEnLigne`).
 *
 * Auth : en-tête `X-Revalidate-Secret` égal à `REVALIDATE_SECRET`, comparaison à temps constant.
 * Variable absente = refus TOUJOURS (401). Sans corps.
 */
import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { revaliderPagesEquipeApresMiseEnLigne } from "@/lib/equipe/revalider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function egaux(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a, "utf8").digest();
  const hb = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(ha, hb);
}

export async function POST(req: NextRequest): Promise<Response> {
  const secret = process.env.REVALIDATE_SECRET;
  const fourni = req.headers.get("X-Revalidate-Secret");
  if (!secret || !fourni || !egaux(fourni, secret)) {
    return new Response("unauthorized", { status: 401 });
  }
  try {
    const r = await revaliderPagesEquipeApresMiseEnLigne();
    return Response.json({
      revalidated: { paths: r.cheminsRevalides },
      edge: { configured: r.edgeConfigure, purged: r.urlsPurgees.length, skipped: r.urlsEcartees },
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "equipe_revalidation_miseenligne_echec",
        erreur: err instanceof Error ? err.message : String(err),
      }),
    );
    return Response.json({ erreur: "revalidation" }, { status: 500 });
  }
}
