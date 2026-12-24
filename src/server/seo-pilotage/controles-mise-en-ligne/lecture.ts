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
  // Poids et en-têtes (R3) ; absents des relevés plus anciens.
  constats: z
    .array(
      z.object({
        gabarit: z.string(),
        mesure: z.enum(["html", "head", "compression", "vary", "content-type", "non_mesure"]),
        niveau: z.enum(["info", "alerte", "depasse"]),
        valeur: z.number(),
        plafond: z.number(),
      }),
    )
    .optional(),
});

export type ReleveControle = z.infer<typeof Releve>;

/**
 * Les 30 derniers, le plus récent en tête ; `[]` = pas encore de contrôle, `null` = illisible.
 * Illisible aussi quand le relevé LE PLUS RÉCENT ne se lit pas : montrer le précédent le ferait
 * passer pour l'état de la version en ligne. Une ancienne ligne illisible est seulement écartée.
 */
export async function lireJournalControles(
  prisma: Pick<PrismaClient, "setting">,
): Promise<ReleveControle[] | null> {
  try {
    const ligne = await prisma.setting.findUnique({ where: { key: CLE_JOURNAL_CONTROLES } });
    if (!ligne) return [];
    const entrees = (ligne.value as { entrees?: unknown } | null)?.entrees;
    if (!Array.isArray(entrees)) return null;
    const lus = entrees.map((e) => Releve.safeParse(e));
    if (lus[0] && !lus[0].success) return null;
    return lus.flatMap((lu) => (lu.success ? [lu.data] : [])).slice(0, CONTROLES_GARDES);
  } catch {
    return null;
  }
}
