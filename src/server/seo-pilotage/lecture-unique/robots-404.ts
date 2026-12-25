/**
 * 404 servis aux robots d'IA, par robot et par forme d'adresse (clé `robots_ia_404`, tâche `robots-ia`).
 * Lecture SEULE, tolérante : une forme inattendue rend `null` (« pas encore de relevé »), une base illisible
 * rend « illisible ». Un relevé sans aucune 404 est un vrai zéro : il est dit comme tel.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { instantaneEstPerime } from "../exploration/tache";
import { CLE_404_ROBOTS_IA } from "../geo/robots-cloudflare";
import type { Robot404 } from "../geo/robots-404";
import { ROBOTS_IA } from "../geo/robots-ia";

export interface VueRobots404 {
  readonly mesureLe: string;
  readonly perime: boolean;
  /** Jours lus en entier (`AAAA-MM-JJ`). */
  readonly jours: readonly string[];
  readonly joursIncomplets: number;
  readonly robots: readonly Robot404[];
}

const NOMS = new Map(ROBOTS_IA.map((r) => [r.jeton.toLowerCase(), r.jeton]));
const positif = (n: unknown): n is number => typeof n === "number" && n > 0;

export function construireVueRobots404(valeur: unknown, maintenant: Date): VueRobots404 | null {
  if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur)) return null;
  const v = valeur as Record<string, unknown>;
  const mesureLe = v["mesureLe"];
  if (typeof mesureLe !== "string" || Number.isNaN(Date.parse(mesureLe))) return null;
  if (!Array.isArray(v["jours"]) || !Array.isArray(v["robots"])) return null;
  const jours = (v["jours"] as unknown[])
    .filter((j): j is string => typeof j === "string" && /^\d{4}-\d{2}-\d{2}$/.test(j))
    .sort();
  if (jours.length === 0) return null;
  const robots = (v["robots"] as Array<Record<string, unknown> | null>).flatMap((r) => {
    if (typeof r?.["robot"] !== "string" || !positif(r["total"]) || !Array.isArray(r["gabarits"]))
      return [];
    const gabarits = (r["gabarits"] as Array<Record<string, unknown> | null>).flatMap((g) =>
      typeof g?.["gabarit"] === "string" && positif(g["nombre"])
        ? [{ gabarit: g["gabarit"], nombre: g["nombre"] }]
        : [],
    );
    return [{ robot: NOMS.get(r["robot"]) ?? r["robot"], total: r["total"], gabarits }];
  });
  const incomplets = v["joursIncomplets"];
  return {
    mesureLe,
    perime: instantaneEstPerime(mesureLe, maintenant),
    jours,
    joursIncomplets: positif(incomplets) ? incomplets : 0,
    robots,
  };
}

export async function lireVueRobots404(
  prisma: Pick<PrismaClient, "contentGenConfig">,
  maintenant: Date,
): Promise<VueRobots404 | "illisible" | null> {
  try {
    const l = await prisma.contentGenConfig.findUnique({ where: { key: CLE_404_ROBOTS_IA } });
    return construireVueRobots404(l?.value ?? null, maintenant);
  } catch {
    return "illisible";
  }
}
