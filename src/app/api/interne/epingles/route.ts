/**
 * `POST` / `DELETE /api/interne/epingles` — réception signée des images d'épingle du Studio
 * (lot S-2, plan infographies § 2.2). ÉTEINT par défaut (`EPINGLES_SUR_PAGES_ENABLED`).
 *
 * Jamais statique : le drapeau est lu au runtime (incident P3-01). Aucune migration, aucune
 * tâche BullMQ, le worker n'est pas concerné.
 */
import { after, type NextRequest } from "next/server";
import { controlerEntree } from "@/server/videos/entree";
import { apresReception, type EffetEpingle } from "@/server/epingles/apres-reception";
import { epinglesSurPagesActives, secretsEpingles } from "@/server/epingles/config";
import { recevoirEpingle, retirerEpingle } from "@/server/epingles/reception";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CHEMIN_EPINGLES = "/api/interne/epingles";
const OPTIONS = {
  drapeau: epinglesSurPagesActives,
  secrets: () => secretsEpingles(),
  prefixeDebit: "internal:epingles",
  corpsMaxOctets: 32 * 1024,
} as const;

/** `after()` dans une requête ; sinon (tests) tout de suite. Les échecs sont journalisés, jamais remontés. */
function planifier(effet: EffetEpingle): void {
  const tache = async (): Promise<void> => {
    await apresReception(effet);
  };
  try {
    after(tache);
  } catch {
    void tache().catch((err: unknown) => console.error("[epingles] suite de réception :", err));
  }
}

export async function POST(req: NextRequest): Promise<Response> {
  const entree = await controlerEntree(req, {
    methode: "POST",
    chemin: CHEMIN_EPINGLES,
    ...OPTIONS,
  });
  if (!entree.ok) return entree.reponse;
  const { reponse, effet } = await recevoirEpingle(entree);
  if (effet) planifier(effet);
  return reponse;
}

export async function DELETE(req: NextRequest): Promise<Response> {
  const entree = await controlerEntree(req, {
    methode: "DELETE",
    chemin: CHEMIN_EPINGLES,
    ...OPTIONS,
  });
  if (!entree.ok) return entree.reponse;
  const { reponse, effet } = await retirerEpingle(entree);
  if (effet) planifier(effet);
  return reponse;
}
