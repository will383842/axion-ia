import { prisma } from "@/lib/prisma";
import { traiterFusion } from "@/server/seo-pilotage/fusion-auto/journal";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return traiterFusion(req, { prisma });
}

export async function POST(req: Request) {
  return traiterFusion(req, { prisma });
}
