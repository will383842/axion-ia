/**
 * Journal des contrôles après mise en ligne (P-obs-2), rempli par
 * `/api/internal/controle-mise-en-ligne` dans la table `settings`. Lecture seule.
 */
import { z } from "zod";
import type { PrismaClient } from "../../../../prisma/generated/client";

export const CLE_JOURNAL_CONTROLES = "seo_controles_mise_en_ligne";
export const CONTROLES_GARDES = 30;

const Releve = z.object({
  le: z.string(),
  sha: z.string(),
  shaPrecedent: z.string().nullable(),
  ecarts: z.array(
    z.object({
      gabarit: z.string(),
      mesure: z.enum(["non200", "noindex"]),
      avant: z.number(),
      apres: z.number(),
      total: z.number(),
      nouveau: z.boolean().optional(),
    }),
  ),
  favicon: z.object({ ecarts: z.array(z.string()), changee: z.boolean() }),
});

export type ReleveControle = z.infer<typeof Releve>;

/** Les 30 derniers, le plus récent en tête ; `[]` = pas encore de contrôle, `null` = illisible. */
export async function lireJournalControles(
  prisma: Pick<PrismaClient, "setting">,
): Promise<ReleveControle[] | null> {
  try {
    const ligne = await prisma.setting.findUnique({ where: { key: CLE_JOURNAL_CONTROLES } });
    const entrees = (ligne?.value as { entrees?: unknown } | null)?.entrees;
    if (!Array.isArray(entrees)) return [];
    return entrees
      .flatMap((e) => {
        const lu = Releve.safeParse(e);
        return lu.success ? [lu.data] : [];
      })
      .slice(0, CONTROLES_GARDES);
  } catch {
    return null;
  }
}
