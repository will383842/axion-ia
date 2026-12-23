/**
 * `GET /api/interne/epingles/etat` — liste signée des images actives (plan § 2.5), lue par la
 * tâche quotidienne du Studio pour détecter les écarts. ÉTEINT par défaut.
 */
import type { NextRequest } from "next/server";
import { controlerEntree } from "@/server/videos/entree";
import { epinglesSurPagesActives, secretsEpingles } from "@/server/epingles/config";
import { etatEpingles } from "@/server/epingles/reception";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<Response> {
  const entree = await controlerEntree(req, {
    methode: "GET",
    chemin: "/api/interne/epingles/etat",
    drapeau: epinglesSurPagesActives,
    secrets: () => secretsEpingles(),
    prefixeDebit: "internal:epingles",
    corpsMaxOctets: 32 * 1024,
  });
  if (!entree.ok) return entree.reponse;
  return etatEpingles(entree);
}
