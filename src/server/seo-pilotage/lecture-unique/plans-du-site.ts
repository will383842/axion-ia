/**
 * Lecteur du bloc « Plans du site » (P-sitemap-1 à 3 et 7) : dernier relevé du remplissage de chaque plan et
 * constats sur l'index. Lecture seule, aucun appel externe. `null` = illisible ou jamais écrit : jamais un zéro.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { dateAvant80, palierDe, type Palier, type Releve } from "../plans-du-site/mesure";
import { CLE_CONFIG_PLANS_INDEX } from "../plans-du-site/index-tache";
import { CLE_CONFIG_PLANS } from "../plans-du-site/tache";

export interface LignePlan {
  readonly chemin: string;
  /** Part de la limite la plus proche (1 = atteinte) ; `null` = jamais mesuré. */
  readonly part: number | null;
  readonly palier: Palier;
  readonly date80: string | null;
  readonly constats: ReadonlyArray<string>;
}

export interface VuePlans {
  readonly leJour: string | null;
  readonly lignes: ReadonlyArray<LignePlan>;
}

export type LecteurPlans = {
  readonly contentGenConfig: Pick<PrismaClient["contentGenConfig"], "findUnique">;
};

const objet = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

export async function lirePlansDuSite(prisma: LecteurPlans): Promise<VuePlans | null> {
  try {
    const [mesure, index] = await Promise.all(
      [CLE_CONFIG_PLANS, CLE_CONFIG_PLANS_INDEX].map(async (key) =>
        objet((await prisma.contentGenConfig.findUnique({ where: { key } }))?.value),
      ),
    );
    const plans = objet(mesure!["plans"]);
    const constats = new Map<string, string[]>();
    for (const c of Array.isArray(index!["constats"]) ? index!["constats"] : []) {
      const { chemin, libelle } = objet(c);
      if (typeof chemin !== "string" || typeof libelle !== "string") continue;
      constats.set(chemin, [...(constats.get(chemin) ?? []), libelle]);
    }
    const chemins = new Set([...Object.keys(plans), ...constats.keys()]);
    if (chemins.size === 0) return null;
    const lignes = [...chemins].map((chemin): LignePlan => {
      const p = objet(plans[chemin]);
      const releves = (Array.isArray(p["releves"]) ? p["releves"] : []).filter(
        (r): r is Releve => typeof r?.jour === "string" && typeof r?.part === "number",
      );
      const part = releves.at(-1)?.part ?? null;
      return {
        chemin,
        part,
        // La mesure du jour, pas `palierAlerte` (mémoire des alertes parties).
        palier: part === null ? "ok" : palierDe(part),
        date80: dateAvant80(releves),
        constats: constats.get(chemin) ?? [],
      };
    });
    lignes.sort((a, b) => (b.part ?? -1) - (a.part ?? -1) || a.chemin.localeCompare(b.chemin));
    const leJour = mesure!["leJour"] ?? index!["leJour"];
    return { leJour: typeof leJour === "string" ? leJour : null, lignes };
  } catch {
    return null;
  }
}
