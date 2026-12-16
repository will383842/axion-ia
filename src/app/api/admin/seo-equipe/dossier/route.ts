import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { traiterDossier } from "@/server/seo-pilotage/equipe/routes";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return traiterDossier(req, { prisma, redis });
}
