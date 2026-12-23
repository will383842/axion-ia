import { prisma } from "@/lib/prisma";
import { traiterRapport } from "@/server/seo-pilotage/equipe/routes";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return traiterRapport(req, { prisma });
}
