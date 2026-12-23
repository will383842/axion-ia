import { prisma } from "@/lib/prisma";
import { traiterDepense } from "@/server/seo-pilotage/equipe/routes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return traiterDepense(req, { prisma });
}
