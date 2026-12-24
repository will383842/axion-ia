/**
 * Lecture des relevés montrés à l'écran (lot C) : redirections en écart, rendu par gabarit (sondes) et
 * PageSpeed bureau. LECTURE SEULE. `null` = jamais relevé, illisible ou mal formé : jamais un zéro.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import type { Ecart } from "../redirections-declarees/sonde";
import type { MotifRendu } from "../sondes/rendu";
import { CLE_CONFIG_SONDES } from "../sondes/tache";

/** Écrite par `content-psi-monitor-worker` (relevé bureau, `PSI_BUREAU_ENABLED`). */
export const CLE_PSI_BUREAU = "seo:psi-bureau";

type Prisma = { readonly contentGenConfig: Pick<PrismaClient["contentGenConfig"], "findUnique"> };

export interface ReleveSondesEcran {
  /** `null` = pas encore mesuré. */
  readonly redirections: {
    readonly releveLe: string;
    readonly controlees: number;
    readonly nonLues: number;
    /** Tous les écarts ; `ecarts` est coupé à 50. */
    readonly totalEcarts: number;
    readonly ecarts: ReadonlyArray<Ecart>;
  } | null;
  readonly gabarits: ReadonlyArray<{
    readonly gabarit: string;
    readonly chemin: string;
    readonly releveLe: string;
    readonly motifs: ReadonlyArray<MotifRendu>;
  }> | null;
}

export interface PsiBureau {
  readonly leJour: string;
  readonly pages: ReadonlyArray<{
    readonly url: string;
    readonly lcp: number | null;
    readonly tbt: number | null;
    readonly cls: number | null;
  }>;
}

async function valeur(prisma: Prisma, key: string): Promise<unknown> {
  try {
    return (await prisma.contentGenConfig.findUnique({ where: { key } }))?.value ?? null;
  } catch {
    return null;
  }
}

export async function lireReleveSondes(prisma: Prisma): Promise<ReleveSondesEcran | null> {
  const v = (await valeur(prisma, CLE_CONFIG_SONDES)) as {
    releveLe?: unknown;
    redirectionsDeclarees?: {
      controleLe?: unknown;
      controlees?: unknown;
      nonLues?: unknown;
      parMotif?: unknown;
      ecarts?: unknown;
    };
    rendu?: { parGabarit?: Record<string, unknown> };
  } | null;
  if (!v || typeof v.releveLe !== "string") return null;
  const r = v.redirectionsDeclarees;
  const redirections =
    r && typeof r.controlees === "number" && Array.isArray(r.ecarts)
      ? {
          releveLe: typeof r.controleLe === "string" ? r.controleLe : v.releveLe,
          controlees: r.controlees,
          nonLues: typeof r.nonLues === "number" ? r.nonLues : 0,
          totalEcarts: Math.max(
            r.ecarts.length,
            Object.values((r.parMotif ?? {}) as Record<string, number>).reduce((n, x) => n + x, 0),
          ),
          ecarts: r.ecarts as Ecart[],
        }
      : null;
  const lignes = Object.entries(v.rendu?.parGabarit ?? {}).flatMap(([gabarit, brut]) => {
    const g = brut as { chemin?: unknown; releveLe?: unknown; motifs?: unknown } | null;
    return g &&
      typeof g.chemin === "string" &&
      typeof g.releveLe === "string" &&
      Array.isArray(g.motifs)
      ? [{ gabarit, chemin: g.chemin, releveLe: g.releveLe, motifs: g.motifs as MotifRendu[] }]
      : [];
  });
  return {
    redirections,
    gabarits: lignes.length > 0 ? lignes.sort((a, b) => a.gabarit.localeCompare(b.gabarit)) : null,
  };
}

export async function lirePsiBureau(prisma: Prisma): Promise<PsiBureau | null> {
  const v = (await valeur(prisma, CLE_PSI_BUREAU)) as {
    leJour?: unknown;
    mesures?: unknown;
  } | null;
  if (!v || typeof v.leJour !== "string" || !Array.isArray(v.mesures)) return null;
  const pages = new Map<string, Map<string, number>>();
  for (const m of v.mesures as Array<{ url?: unknown; metrique?: unknown; valeur?: unknown }>) {
    if (typeof m?.url !== "string" || typeof m.metrique !== "string") continue;
    if (typeof m.valeur !== "number" || !Number.isFinite(m.valeur)) continue;
    const p = pages.get(m.url) ?? new Map<string, number>();
    p.set(m.metrique, m.valeur);
    pages.set(m.url, p);
  }
  if (pages.size === 0) return null;
  return {
    leJour: v.leJour,
    pages: [...pages].map(([url, p]) => ({
      url,
      lcp: p.get("LCP") ?? null,
      tbt: p.get("TBT") ?? null,
      cls: p.get("CLS") ?? null,
    })),
  };
}
