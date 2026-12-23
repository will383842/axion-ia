import { prisma } from "@/lib/prisma";
import { traiterVerrou } from "@/server/seo-pilotage/equipe/routes";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return traiterVerrou(req, { prisma });
}
