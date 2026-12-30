/**
 * Content Generator — Preview d'un job à relire (Fix P1-13 audit opérationnel
 * 2026-05-14).
 *
 * § 12.1 master prompt — aperçu signé (10 min) pour la review queue. Le jeton
 * passe en query param `?t=<token>`. Auth = jeton valide ; pas de RBAC
 * additionnel (le jeton est le secret).
 *
 * Le rendu vit désormais sur la page `/fr/apercu-contenu/[jobId]` (mêmes
 * composants que la page publique, qu'une route ne sait pas rendre). Cette
 * route garde ses refus puis y renvoie avec le même jeton.
 */

import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPreviewToken } from "@/server/content-gen/shared/preview-token";
import { cheminApercuContenu } from "@/lib/apercu-contenu";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> },
): Promise<Response> {
  const { jobId } = await params;
  const { searchParams } = new URL(req.url);
  const token = searchParams.get("t");
  if (!token) return new Response("missing_token", { status: 401 });

  const payload = verifyPreviewToken(token);
  if (!payload) return new Response("invalid_or_expired_token", { status: 401 });
  if (payload.jobId !== jobId) return new Response("token_jobid_mismatch", { status: 401 });

  const job = await prisma.contentGenJob.findUnique({
    where: { id: jobId },
    select: { outputJsonRaw: true },
  });
  if (!job || !job.outputJsonRaw) {
    return new Response("job_output_not_found", { status: 404 });
  }

  // Adresse relative : derrière le proxy, l'hôte de `req.url` n'est pas celui du site.
  return new Response(null, {
    status: 307,
    headers: {
      Location: cheminApercuContenu(jobId, token),
      "X-Frame-Options": "SAMEORIGIN",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
