/**
 * Geste de l'administrateur « C'est fait » (V4-2) : il a cliqué « Valider la correction » dans la
 * Search Console pour un motif. Toutes les corrections « corrigée » de ce motif passent à
 * `validee_gsc`. Garde de concurrence : `WHERE etat = 'corrigee'` (une autre décision n'est pas écrasée).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { estActionIndexation } from "./comparer";
import { CLE_CONFIG_SUIVI, lireSuivi, type EtatChantier } from "./tache";

type Deps = Pick<PrismaClient, "seoOpportunite" | "contentGenConfig">;
const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** `motif` = code canonique, ou null pour « motif non précisé ». Rend le nombre de corrections validées. */
export async function validerMotifGsc(prisma: Deps, motif: string | null): Promise<number> {
  const lignes = await prisma.seoOpportunite.findMany({
    where: { etat: "corrigee" },
    take: 1000,
    select: { id: true, details: true },
  });
  const ids = lignes
    .filter((l) => {
      const d = estObjet(l.details) ? l.details : null;
      const s = d ? lireSuivi(d["suivi"]) : null;
      return (
        d !== null && s !== null && estActionIndexation(d["action"]) && (s.motif ?? null) === motif
      );
    })
    .map((l) => l.id);
  let n = 0;
  if (ids.length > 0) {
    const r = await prisma.seoOpportunite.updateMany({
      where: { id: { in: ids }, etat: "corrigee" },
      data: { etat: "validee_gsc" },
    });
    n += r.count;
  }
  const stamp = await prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_SUIVI } });
  const v = estObjet(stamp?.value) ? stamp.value : null;
  if (v && estObjet(v["chantiers"])) {
    const chantiers = { ...(v["chantiers"] as unknown as Record<string, EtatChantier>) };
    let change = 0;
    for (const [id, c] of Object.entries(chantiers)) {
      if (c.etat === "corrigee" && (lireSuivi(c.suivi)?.motif ?? null) === motif) {
        chantiers[id] = { ...c, etat: "validee_gsc" };
        change++;
      }
    }
    if (change > 0) {
      await prisma.contentGenConfig.upsert({
        where: { key: CLE_CONFIG_SUIVI },
        create: { key: CLE_CONFIG_SUIVI, value: { ...v, chantiers } as never },
        update: { value: { ...v, chantiers } as never },
      });
      n += change;
    }
  }
  return n;
}
