/**
 * Pilotage SEO — bouton « Annuler » (P13). Réservé à super_admin, admin et editor (`requireAdmin`).
 * Ne dépend pas du kill switch : un retour arrière est toujours permis.
 */
"use server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "./_auth";
import { ConflitEcritureError } from "@/server/seo-pilotage/actions/journal";
import {
  annulerModification,
  type ResultatAnnulation,
  type TxAnnulation,
} from "@/server/seo-pilotage/actions/annuler";

export type ResultatAnnulationSeo =
  | { readonly ok: true; readonly cheminsARevalider: ReadonlyArray<string> }
  | Extract<ResultatAnnulation, { ok: false }>;

export async function annulerModificationSeo(
  modificationId: string,
): Promise<ResultatAnnulationSeo> {
  const session = await requireAdmin();
  if (
    typeof modificationId !== "string" ||
    modificationId.length === 0 ||
    modificationId.length > 60
  ) {
    return { ok: false, motif: "introuvable" };
  }
  const decidePar = session.userId.slice(0, 80);
  try {
    return await prisma.$transaction(async (tx) => {
      const r = await annulerModification(tx as unknown as TxAnnulation, modificationId, decidePar);
      if (!r.ok) return r;
      // Même URL que celle revalidée à la validation (`SeoModification.url`).
      const ligne = await (
        tx as unknown as {
          seoModification: {
            findUnique(a: unknown): Promise<{ url: string | null } | null>;
          };
        }
      ).seoModification.findUnique({ where: { id: modificationId }, select: { url: true } });
      return { ok: true as const, cheminsARevalider: ligne?.url ? [ligne.url] : [] };
    });
  } catch (e) {
    if (e instanceof ConflitEcritureError) return { ok: false, motif: "conflit" };
    throw e;
  }
}
