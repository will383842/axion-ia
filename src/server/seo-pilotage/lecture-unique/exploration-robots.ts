/**
 * Relevé « passages des robots » (tâche `exploration`, clé `exploration_maison`) pour l'écran.
 * Lecture SEULE, tolérante : une forme inattendue rend `null` (« pas encore de relevé »), une base
 * illisible rend « illisible ». Jamais un zéro inventé : un couple robot × code absent reste absent.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { CLE_EXPLORATION, instantaneEstPerime } from "../exploration/tache";
import { JOURS_RELUS } from "../geo/robots-cloudflare";
import { ROBOTS_IA } from "../geo/robots-ia";

export interface LigneRobot {
  readonly robot: string;
  readonly total: number;
  /** Code HTTP → passages, sur les jours complets du relevé. */
  readonly parCode: Readonly<Record<string, number>>;
}

export interface VueRobots {
  /** ISO complet. */
  readonly mesureLe: string;
  readonly perime: boolean;
  /** Jours complets comptés (`AAAA-MM-JJ`). */
  readonly jours: ReadonlyArray<string>;
  /** Jours demandés à chaque relevé. */
  readonly joursDemandes: number;
  /** Jours écartés parce que la réponse de Cloudflare était tronquée. */
  readonly joursIncomplets: number;
  readonly codes: ReadonlyArray<number>;
  readonly lignes: ReadonlyArray<LigneRobot>;
}

const NOMS = new Map<string, string>([
  ["googlebot", "Googlebot"],
  ["bingbot", "Bingbot"],
  ...ROBOTS_IA.map((r): [string, string] => [r.jeton.toLowerCase(), r.jeton]),
]);

export function construireVueRobots(valeur: unknown, maintenant: Date): VueRobots | null {
  if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur)) return null;
  const o = valeur as Record<string, unknown>;
  const mesureLe = o["mesureLe"];
  if (typeof mesureLe !== "string" || Number.isNaN(Date.parse(mesureLe))) return null;
  if (!Array.isArray(o["cloudflareDeclare"]) || !Array.isArray(o["jours"])) return null;
  const robots = new Map<string, { total: number; parCode: Record<string, number> }>();
  const codes = new Set<number>();
  for (const l of o["cloudflareDeclare"] as unknown[]) {
    if (typeof l !== "object" || l === null) continue;
    const { robot, code, nombre } = l as Record<string, unknown>;
    if (typeof robot !== "string" || !Number.isInteger(code)) continue;
    if (typeof nombre !== "number" || !(nombre > 0)) continue;
    const nom = NOMS.get(robot.toLowerCase()) ?? robot;
    const r = robots.get(nom) ?? { total: 0, parCode: {} };
    r.total += nombre;
    r.parCode[String(code)] = (r.parCode[String(code)] ?? 0) + nombre;
    robots.set(nom, r);
    codes.add(code as number);
  }
  if (robots.size === 0) return null;
  const incomplets = o["joursIncomplets"];
  return {
    mesureLe,
    perime: instantaneEstPerime(mesureLe, maintenant),
    jours: (o["jours"] as unknown[])
      .filter((j): j is string => typeof j === "string" && /^\d{4}-\d{2}-\d{2}$/.test(j))
      .sort(),
    joursDemandes: JOURS_RELUS,
    joursIncomplets: typeof incomplets === "number" && incomplets > 0 ? incomplets : 0,
    codes: [...codes].sort((a, b) => a - b),
    lignes: [...robots]
      .map(([robot, r]) => ({ robot, ...r }))
      .sort((a, b) => b.total - a.total || a.robot.localeCompare(b.robot)),
  };
}

export async function lireVueRobots(
  prisma: Pick<PrismaClient, "contentGenConfig">,
  maintenant: Date,
): Promise<VueRobots | "illisible" | null> {
  try {
    const l = await prisma.contentGenConfig.findUnique({ where: { key: CLE_EXPLORATION } });
    return construireVueRobots(l?.value ?? null, maintenant);
  } catch {
    return "illisible";
  }
}
