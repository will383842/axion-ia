#!/usr/bin/env tsx
/**
 * Porte de complétude : combien d'articles auraient été retenus, et pour quel motif.
 *
 * LECTURE SEULE. Compte dans `generation_logs` les entrées `quality_gate` « log seul » (drapeau
 * éteint) des 30 derniers jours, par motif. La session est ouverte en `default_transaction_read_only` :
 * la base refuserait toute écriture.
 *
 *   DATABASE_URL=… pnpm tsx scripts/contenu/taux-porte-qualite.ts [jours=30] [--json]
 */
import { pathToFileURL } from "node:url";
import { PrismaClient } from "../../prisma/generated/client";

export interface LigneJournal {
  readonly jobId: string;
  readonly message: string;
}

export interface TauxPorte {
  readonly entrees: number;
  readonly articles: number;
  /** Par motif, du plus fréquent au moins fréquent. */
  readonly motifs: ReadonlyArray<{
    readonly motif: string;
    readonly entrees: number;
    readonly articles: number;
  }>;
}

/** « FAQ valide insuffisante (2/4) » et « (0/4) » sont le même motif. */
const motifStable = (m: string): string => m.replace(/\s*\(\d+\/(\d+)\)/, " (sur $1)").trim();

export function compterMotifs(lignes: ReadonlyArray<LigneJournal>): TauxPorte {
  const parMotif = new Map<string, { entrees: number; jobs: Set<string> }>();
  const jobs = new Set<string>();
  let entrees = 0;
  for (const { jobId, message } of lignes) {
    const suite = /\(log seul\)\s*:\s*(.+)$/s.exec(message)?.[1];
    if (!suite) continue;
    entrees += 1;
    jobs.add(jobId);
    for (const motif of new Set(suite.split(" ; ").map(motifStable))) {
      const c = parMotif.get(motif) ?? { entrees: 0, jobs: new Set<string>() };
      c.entrees += 1;
      c.jobs.add(jobId);
      parMotif.set(motif, c);
    }
  }
  return {
    entrees,
    articles: jobs.size,
    motifs: [...parMotif]
      .map(([motif, c]) => ({ motif, entrees: c.entrees, articles: c.jobs.size }))
      .sort((a, b) => b.entrees - a.entrees || a.motif.localeCompare(b.motif, "fr")),
  };
}

/** Même base, connexion en lecture seule côté PostgreSQL. */
export function urlLectureSeule(url: string): string {
  const u = new URL(url);
  const options = u.searchParams.get("options");
  u.searchParams.set(
    "options",
    [options, "-c default_transaction_read_only=on"].filter(Boolean).join(" "),
  );
  // Prisma attend des espaces encodés en %20, pas en « + ».
  u.search = u.search.replace(/\+/g, "%20");
  return u.toString();
}

async function main(): Promise<void> {
  const url = process.env["DATABASE_URL"];
  if (!url) throw new Error("DATABASE_URL absente.");
  const args = process.argv.slice(2);
  const nombre = args.find((a) => /^\d+$/.test(a));
  const jours = nombre ? Math.min(365, Math.max(1, Number(nombre))) : 30;
  const prisma = new PrismaClient({ datasources: { db: { url: urlLectureSeule(url) } } });
  try {
    const depuis = new Date(Date.now() - jours * 86_400_000);
    const [lignes, publies] = await Promise.all([
      prisma.generationLog.findMany({
        where: {
          step: "quality_gate",
          timestamp: { gte: depuis },
          message: { contains: "log seul" },
        },
        select: { jobId: true, message: true },
      }),
      prisma.contentGenJob.count({
        where: { status: "published", completedAt: { gte: depuis } },
      }),
    ]);
    const taux = compterMotifs(lignes);
    if (args.includes("--json")) {
      console.log(JSON.stringify({ jours, publies, ...taux }, null, 2));
      return;
    }
    console.log(
      `Porte de complétude, ${jours} derniers jours : ${taux.entrees} entrée(s) « log seul », ${taux.articles} article(s) ; ${publies} article(s) terminé(s) et publié(s) sur la période.`,
    );
    for (const m of taux.motifs)
      console.log(`  ${String(m.entrees).padStart(5)}  (${m.articles} article(s))  ${m.motif}`);
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  });
}
