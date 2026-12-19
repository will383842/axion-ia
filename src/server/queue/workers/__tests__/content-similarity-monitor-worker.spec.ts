/**
 * Sprint S+5 P2-10 sub-agent C — Tests Vitest worker Similarity monitor.
 *
 * Stratégie : mock BullMQ `Worker` ctor pour capter le processor au moment de
 * `startSimilarityMonitorWorker()`, puis l'invoquer directement.
 *
 * Couvre :
 *  1. Happy path : 2 docs très similaires (Jaccard >= 0.5) → 1 paire détectée
 *     écrite dans similarity_pairs.
 *  2. Failure path : la lecture Prisma throw → propage l'erreur (BullMQ retry).
 *  3. Edge case low similarity : 2 docs Jaccard < 0.5 → 0 paire écrite (write
 *     quand même appelé avec liste vide top-100 = []).
 *  4. Kill switch actif → early-return, 0 Prisma read, 0 write config.
 *  5. (boucle des tâches planifiées) Même classement que l'ancien algorithme
 *     « tout accumuler, trier, couper » sur un jeu avec égalités et titres absents.
 *  6. `outputJsonRaw` entier n'est jamais demandé : titre lu en SQL paramétré.
 *  7. `maxStartedAttempts` posé sur le Worker.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";

const {
  findManyMock,
  queryRawMock,
  readConfigMock,
  writeConfigMock,
  workerCtorMock,
  capturedProcessor,
} = vi.hoisted(() => {
  const captured: { fn: ((job: Job) => Promise<void>) | null } = { fn: null };
  return {
    findManyMock: vi.fn(),
    queryRawMock: vi.fn(),
    readConfigMock: vi.fn(),
    writeConfigMock: vi.fn().mockResolvedValue(undefined),
    workerCtorMock: vi.fn((_name: string, fn: (job: Job) => Promise<void>) => {
      captured.fn = fn;
      return {
        on: vi.fn(),
        close: vi.fn().mockResolvedValue(undefined),
      };
    }),
    capturedProcessor: captured,
  };
});

vi.mock("bullmq", () => ({
  Worker: workerCtorMock,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { findMany: findManyMock },
    $queryRaw: queryRawMock,
  },
}));

vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: readConfigMock,
}));

// L'écriture passe par `config-store` (module nu) et non par la Server Action
// `_settings`, dont le guard admin throw hors requête HTTP (bug `headers` 2026-07-16).
vi.mock("@/server/content-gen/config-store", () => ({
  persistContentGenConfig: writeConfigMock,
}));

vi.mock("@/server/queue/lib/sentry-worker", () => ({
  captureWorkerError: vi.fn(),
}));

async function getProcessor(): Promise<(job: Job) => Promise<void>> {
  vi.resetModules();
  capturedProcessor.fn = null;
  process.env.REDIS_URL = "redis://test:6379";
  const mod = await import("../content-similarity-monitor-worker");
  mod.startSimilarityMonitorWorker();
  if (!capturedProcessor.fn) throw new Error("processor not captured");
  return capturedProcessor.fn;
}

function fakeJob(): Job<{ readonly trigger: string }> {
  return { data: { trigger: "cron" }, id: "sim-1" } as unknown as Job<{ readonly trigger: string }>;
}

interface Ligne {
  id: string;
  contentType: string;
  anchorVilleSlug: string | null;
  title: string | null;
}

type Paire = {
  jobIdA: string;
  jobIdB: string;
  titleA: string;
  titleB: string;
  jaccard: number;
  detectedAt?: string;
};

// ── Référence : l'ancien algorithme, recopié tel quel (accumuler, trier, couper) ──
function tokenizeRef(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .replace(/[^a-zà-ÿ0-9\s]/gi, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 3),
  );
}
function jaccardRef(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}
function referenceAncienne(lignes: ReadonlyArray<Ligne>): { top: Paire[]; total: number } {
  const docs = lignes
    .filter((l) => typeof l.title === "string" && l.title.length >= 5)
    .map((l) => ({ id: l.id, title: l.title as string, tokens: tokenizeRef(l.title as string) }));
  const pairs: Paire[] = [];
  for (let i = 0; i < docs.length; i++) {
    for (let j = i + 1; j < docs.length; j++) {
      const score = jaccardRef(docs[i]!.tokens, docs[j]!.tokens);
      if (score >= 0.5) {
        pairs.push({
          jobIdA: docs[i]!.id,
          jobIdB: docs[j]!.id,
          titleA: docs[i]!.title,
          titleB: docs[j]!.title,
          jaccard: score,
        });
      }
    }
  }
  pairs.sort((p1, p2) => p2.jaccard - p1.jaccard);
  return { top: pairs.slice(0, 100), total: pairs.length };
}

/** Jeu fixe : beaucoup d'égalités de score, des titres absents / trop courts / non-chaîne. */
function jeuFixe(): Ligne[] {
  const mots = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot"];
  const lignes: Ligne[] = [];
  for (let i = 0; i < 70; i++) {
    lignes.push({
      id: `job-${i}`,
      contentType: "blog_from_rss",
      anchorVilleSlug: i % 2 === 0 ? "lyon" : null,
      title: `audit conformité cabinet ${mots[i % 6]} ${mots[(i * 5) % 6]}`,
    });
    if (i % 9 === 0)
      lignes.push({ id: `abs-${i}`, contentType: "x", anchorVilleSlug: null, title: null });
    if (i % 11 === 0)
      lignes.push({ id: `vide-${i}`, contentType: "x", anchorVilleSlug: null, title: "" });
    if (i % 13 === 0)
      lignes.push({ id: `court-${i}`, contentType: "x", anchorVilleSlug: null, title: "abc" });
  }
  return lignes;
}

describe("content-similarity-monitor-worker — Sprint S+5 P2-10 sub-agent C", () => {
  beforeEach(() => {
    findManyMock.mockReset();
    queryRawMock.mockReset();
    readConfigMock.mockReset();
    readConfigMock.mockResolvedValue({ active: false });
    writeConfigMock.mockClear();
    workerCtorMock.mockClear();
  });

  it("happy path — 2 docs très similaires (Jaccard >= 0.5) → 1 paire détectée", async () => {
    // 2 titres avec énormément de tokens en commun → Jaccard high
    queryRawMock.mockResolvedValue([
      {
        id: "job-A",
        contentType: "blog_from_rss",
        anchorVilleSlug: null,
        title: "Audit IA pour cabinet B2B premium 2026",
      },
      {
        id: "job-B",
        contentType: "blog_from_rss",
        anchorVilleSlug: null,
        title: "Audit IA pour cabinet B2B premium 2026 édition",
      },
    ]);

    const processor = await getProcessor();
    await processor(fakeJob());

    expect(writeConfigMock).toHaveBeenCalledTimes(1);
    const args = writeConfigMock.mock.calls[0];
    expect(args?.[0]).toBe("similarity_pairs");
    const pairs = args?.[1] as ReadonlyArray<{ jobIdA: string; jobIdB: string; jaccard: number }>;
    expect(pairs.length).toBe(1);
    expect(pairs[0]?.jobIdA).toBe("job-A");
    expect(pairs[0]?.jobIdB).toBe("job-B");
    expect(pairs[0]?.jaccard).toBeGreaterThanOrEqual(0.5);
  });

  it("failure path — la lecture Prisma throw → propage erreur (retry BullMQ)", async () => {
    queryRawMock.mockRejectedValue(new Error("DB connection refused"));

    const processor = await getProcessor();
    await expect(processor(fakeJob())).rejects.toThrow("DB connection refused");

    expect(writeConfigMock).not.toHaveBeenCalled();
  });

  it("edge case low similarity — 2 docs Jaccard < 0.5 → 0 paire (liste vide écrite)", async () => {
    queryRawMock.mockResolvedValue([
      {
        id: "job-X",
        contentType: "interventions_formations",
        anchorVilleSlug: "paris",
        title: "Formation IA générative pour avocats fiscalistes",
      },
      {
        id: "job-Y",
        contentType: "implementations",
        anchorVilleSlug: "lyon",
        title: "Déploiement RAG documentaire entrepôt logistique",
      },
    ]);

    const processor = await getProcessor();
    await processor(fakeJob());

    expect(writeConfigMock).toHaveBeenCalledTimes(1);
    const pairs = writeConfigMock.mock.calls[0]?.[1] as ReadonlyArray<unknown>;
    expect(pairs.length).toBe(0);
  });

  it("kill switch actif → early-return, 0 Prisma read, 0 write config", async () => {
    readConfigMock.mockResolvedValue({ active: true });

    const processor = await getProcessor();
    await processor(fakeJob());

    expect(queryRawMock).not.toHaveBeenCalled();
    expect(findManyMock).not.toHaveBeenCalled();
    expect(writeConfigMock).not.toHaveBeenCalled();
  });

  it("même classement que l'ancien algorithme (égalités, titres absents, > 100 paires)", async () => {
    const lignes = jeuFixe();
    const attendu = referenceAncienne(lignes);
    // Le jeu doit vraiment dépasser 100 paires, sinon la coupe n'est pas éprouvée.
    expect(attendu.total).toBeGreaterThan(100);
    queryRawMock.mockResolvedValue(lignes);

    const processor = await getProcessor();
    await processor(fakeJob());

    const obtenu = writeConfigMock.mock.calls[0]?.[1] as Paire[];
    expect(obtenu).toHaveLength(100);
    const cle = (p: Paire) => [p.jobIdA, p.jobIdB, p.titleA, p.titleB, p.jaccard];
    expect(obtenu.map(cle)).toEqual(attendu.top.map(cle));
    // Aucune ligne au titre absent / vide / trop court dans le résultat.
    expect(obtenu.some((p) => /^(abs|vide|court)-/.test(p.jobIdA + p.jobIdB))).toBe(false);
  });

  it("moins de 100 paires, scores variés : même ordre qu'un tri complet", async () => {
    // Ensembles de mots emboîtés de tailles diverses : scores de Jaccard variés (1, 0.9, 0.8, …).
    const mots = [
      "alpha",
      "bravo",
      "charlie",
      "delta",
      "echo",
      "foxtrot",
      "golf",
      "hotel",
      "india",
      "juliet",
    ];
    const tailles = [5, 6, 7, 8, 9, 10, 5, 7, 9, 6, 8, 10];
    const lignes: Ligne[] = tailles.map((n, i) => ({
      id: `var-${i}`,
      contentType: "blog_from_rss",
      anchorVilleSlug: null,
      title: mots.slice(0, n).join(" "),
    }));
    const attendu = referenceAncienne(lignes);
    expect(attendu.total).toBeGreaterThan(5);
    expect(attendu.total).toBeLessThan(100);
    expect(new Set(attendu.top.map((p) => p.jaccard)).size).toBeGreaterThan(3);
    queryRawMock.mockResolvedValue(lignes);

    const processor = await getProcessor();
    await processor(fakeJob());

    const obtenu = writeConfigMock.mock.calls[0]?.[1] as Paire[];
    expect(obtenu).toHaveLength(attendu.total);
    const cle = (p: Paire) => [p.jobIdA, p.jobIdB, p.titleA, p.titleB, p.jaccard];
    expect(obtenu.map(cle)).toEqual(attendu.top.map(cle));
  });

  it("outputJsonRaw entier jamais demandé : titre lu en SQL paramétré, findMany jamais appelé", async () => {
    queryRawMock.mockResolvedValue([]);

    const processor = await getProcessor();
    await processor(fakeJob());

    expect(findManyMock).not.toHaveBeenCalled();
    expect(queryRawMock).toHaveBeenCalledTimes(1);
    const [strings, ...valeurs] = queryRawMock.mock.calls[0] as [
      TemplateStringsArray,
      ...unknown[],
    ];
    const sql = strings.join("?");
    // Le JSON n'est jamais sélectionné en entier : seulement son champ `title`.
    expect(sql).not.toMatch(/"outputJsonRaw"\s*(,|AS|\s+FROM)/);
    expect(sql).toContain(`"outputJsonRaw" ->> 'title'`);
    expect(sql).toContain("LIMIT");
    // Tri explicite : Prisma l'ajoutait d'office avec `take`, sans lui LIMIT n'est pas déterministe.
    expect(sql).toMatch(/ORDER BY "id" ASC\s+LIMIT/);
    // Paramétré : statut, date et limite passés en valeurs, pas concaténés.
    expect(valeurs).toContain("published");
    expect(valeurs).toContain(2000);
    expect(valeurs.some((v) => v instanceof Date)).toBe(true);
  });

  it("maxStartedAttempts: 3 posé sur le Worker", async () => {
    await getProcessor();
    const appel = workerCtorMock.mock.calls[0] as unknown as [
      string,
      unknown,
      { maxStartedAttempts?: number },
    ];
    expect(appel[2].maxStartedAttempts).toBe(3);
  });
});
