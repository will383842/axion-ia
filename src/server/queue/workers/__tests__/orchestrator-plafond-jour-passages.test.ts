// @vitest-environment node
/**
 * Plafond d'articles du jour sur PLUSIEURS passages : reportés, reprises et nouveaux articles
 * compris. Vrai orchestrateur, vraie reprise, vraie lecture des reportés ; seules la base, la file et
 * les places Redis sont en mémoire. L'écriture est simulée, mais chaque article passe d'abord par le
 * VRAI contrôle du worker (place du jour, puis report réel au lendemain).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";

type Ligne = Record<string, unknown>;

const h = vi.hoisted(() => ({
  jobs: [] as Ligne[],
  campagnes: [] as Ligne[],
  entrees: new Map<string, { id: string; differe: boolean; reveil?: number }>(),
  cap: 15,
  processeur: null as null | ((job: unknown) => Promise<void>),
  places: new Map<string, Set<string>>(),
  suite: 0,
}));

/** Le sous-ensemble de filtres Prisma qu'emploient ces lectures. */
function correspond(ligne: Ligne, ou: Ligne | undefined): boolean {
  if (!ou) return true;
  return Object.entries(ou).every(([cle, attendu]) => {
    if (cle === "AND") return [attendu].flat().every((c) => correspond(ligne, c as Ligne));
    if (cle === "OR") return (attendu as Ligne[]).some((c) => correspond(ligne, c));
    if (cle === "NOT") return !correspond(ligne, attendu as Ligne);
    if (cle === "campaign") {
      const c = h.campagnes.find((x) => x["id"] === ligne["campaignId"]);
      return c !== undefined && correspond(c, attendu as Ligne);
    }
    const v = ligne[cle] ?? null;
    // Filtre JSON « la charge porte ce texte » (jobs d'une campagne supprimée).
    const chemin = (attendu as { path?: string[] } | null)?.path;
    if (chemin) return typeof (v as Ligne | null)?.[chemin[0]!] === "string";
    if (attendu === null || typeof attendu !== "object" || attendu instanceof Date) {
      return v === attendu;
    }
    return Object.entries(attendu as Ligne).every(([op, x]) => {
      if (op === "in") return (x as unknown[]).includes(v);
      if (op === "notIn") return !(x as unknown[]).includes(v);
      if (op === "not") return v !== x;
      if (op === "startsWith") return typeof v === "string" && v.startsWith(x as string);
      if (v === null) return false;
      if (op === "lt") return (v as number) < (x as number);
      if (op === "lte") return (v as number) <= (x as number);
      if (op === "gt") return (v as number) > (x as number);
      if (op === "gte") return (v as number) >= (x as number);
      throw new Error(`filtre non simulé : ${op}`);
    });
  });
}

function ecrire(ligne: Ligne, data: Ligne): void {
  for (const [cle, v] of Object.entries(data)) {
    const inc = (v as { increment?: number } | null)?.increment;
    ligne[cle] = typeof inc === "number" ? (ligne[cle] as number) + inc : v;
  }
  // Comme Prisma : `@updatedAt` sauf valeur donnée.
  if (!("updatedAt" in data)) ligne["updatedAt"] = new Date();
}

vi.mock("@/lib/prisma", () => {
  const contentGenJob = {
    findMany: async ({ where, take, skip }: { where?: Ligne; take?: number; skip?: number }) =>
      h.jobs
        .filter((j) => correspond(j, where))
        .sort((a, b) => (a["updatedAt"] as Date).getTime() - (b["updatedAt"] as Date).getTime())
        .slice(skip ?? 0, (skip ?? 0) + (take ?? 10_000)),
    findUnique: async ({ where }: { where: { id: string } }) =>
      h.jobs.find((j) => j["id"] === where.id) ?? null,
    count: async ({ where }: { where?: Ligne }) =>
      h.jobs.filter((j) => correspond(j, where)).length,
    updateMany: async ({ where, data }: { where: Ligne; data: Ligne }) => {
      const cibles = h.jobs.filter((j) => correspond(j, where));
      cibles.forEach((j) => ecrire(j, data));
      return { count: cibles.length };
    },
    create: async ({ data }: { data: Ligne }) => {
      const ligne = nouvelle(`neuf-${++h.suite}`, { ...data, createdAt: new Date() });
      h.jobs.push(ligne);
      return ligne;
    },
    groupBy: async () => [],
    aggregate: async () => ({ _sum: { costUsd: 0 }, _avg: { qualityScore: 0 } }),
  };
  const prisma = {
    contentGenJob,
    reviewQueue: { updateMany: async () => ({ count: 0 }) },
    coverageCampaign: {
      findMany: async ({ where }: { where?: Ligne }) =>
        h.campagnes.filter((c) => correspond(c, where)),
      update: async ({ where, data }: { where: { id: string }; data: Ligne }) => {
        const c = h.campagnes.find((x) => x["id"] === where.id)!;
        ecrire(c, data);
        return c;
      },
    },
    cityGenerationOrder: { findMany: async () => [] },
    $transaction: async (f: (tx: unknown) => Promise<unknown>) => f(prisma),
  };
  return { prisma };
});

vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (cle: string) => {
    if (cle === "daily_generation_cap") return { maxPerDay: h.cap };
    if (cle === "policies") return { publicationSansRelectureAutorisee: true };
    if (cle === "batches") return { antiBurstEnabled: true };
    if (cle === "backlog_recovery") {
      return {
        enabled: true,
        maxPerTick: 5,
        maxPerDay: 100,
        maxRetries: 3,
        stuckAfterMinutes: 60,
      };
    }
    return {};
  },
}));
vi.mock("@/server/content-gen/config-store", () => ({
  readKillSwitchFailSafe: async () => ({ active: false }),
}));
vi.mock("@/server/content-gen/campaigns/sync-counters", () => ({
  syncCampaignCounters: async () => 0,
}));
vi.mock("@/server/content-gen/shared/content-gen-alerts", () => ({
  alertCampaignDone: async () => undefined,
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: () => undefined }));
vi.mock("bullmq", async (importOriginal) => ({
  ...(await importOriginal<typeof import("bullmq")>()),
  // Pas de `vi.fn` : `restoreAllMocks` viderait la file créée après le premier essai.
  Queue: function (nom: string) {
    return {
      getJob: async (cle: string) => {
        if (nom !== "content-gen") return undefined;
        const e = h.entrees.get(cle);
        if (!e) return undefined;
        return {
          getState: async () => (e.differe ? "delayed" : "waiting"),
          remove: async () => void h.entrees.delete(cle),
        };
      },
      add: async (
        _n: string,
        d: { contentGenJobId: string },
        o?: { jobId?: string; delay?: number },
      ) => {
        const cle = o?.jobId ?? `gen-${d.contentGenJobId}`;
        const delai = o?.delay ?? 0;
        if (!h.entrees.has(cle))
          h.entrees.set(cle, {
            id: d.contentGenJobId,
            differe: delai > 0,
            reveil: Date.now() + delai,
          });
      },
    };
  },
  Worker: vi.fn().mockImplementation((_n: string, f: (job: unknown) => Promise<void>) => {
    h.processeur = f;
    return { on: vi.fn(), close: vi.fn() };
  }),
}));

import { remettreEnFileReportes } from "@/server/content-gen/campaigns/reprise-reportes";
import { countConsumedToday } from "@/server/content-gen/recovery/backlog-recovery";
import { jourParis } from "@/server/content-gen/plan-365/jour";
import type { PortPlacesArticles } from "@/server/content-gen/queue/place-article-io";
import { lireReportesBudget } from "@/server/content-gen/queue/reportes-budget";
import { startOrchestratorWorker } from "../content-orchestrator-worker";
import { prendrePlaceArticle } from "../lib-place-article";
import { reporterBorne } from "../lib-report-borne";

const HEURE = 3_600_000;
/** Minuit de Paris du 28/12/2026 (heure d'hiver). */
const MINUIT = new Date("2026-12-27T23:00:00Z").getTime();
const heureParis = (jour: number, heure: number) => new Date(MINUIT + (jour * 24 + heure) * HEURE);

function nouvelle(id: string, extra: Ligne = {}): Ligne {
  return {
    id,
    contentType: "blog_article",
    targetSearchIntent: "informational",
    inputPayload: {},
    status: "queued",
    errorMessage: null,
    retryCount: 0,
    qualityImprovementAttempts: 0,
    idempotencyKey: null,
    createdBy: null,
    campaignId: null,
    createdAt: heureParis(-2, 12),
    updatedAt: heureParis(-1, 8),
    startedAt: null,
    completedAt: null,
    ...extra,
  };
}

const reporte = (id: string, extra: Ligne = {}) =>
  nouvelle(id, { errorMessage: "report_plafond_jour: 1", ...extra });

const places: PortPlacesArticles = {
  prendre: async (id, plafond) => {
    const jour = jourParis(new Date());
    const pris = h.places.get(jour) ?? new Set<string>();
    h.places.set(jour, pris);
    if (pris.has(id)) return { etat: "deja", jour };
    if (pris.size >= plafond) return { etat: "pleine" };
    pris.add(id);
    return { etat: "nouvelle", jour };
  },
  rendre: async (id, jour) => void h.places.get(jour)?.delete(id),
};

/** Écrit ce que la file contient sans délai ; la chaîne d'article efface le marqueur une fois sur deux. */
async function ecrireLaFile(): Promise<void> {
  for (const [cle, e] of h.entrees) {
    if (e.differe && !(e.reveil !== undefined && e.reveil <= Date.now())) continue;
    const j = h.jobs.find((x) => x["id"] === e.id)!;
    const place = await prendrePlaceArticle(
      {
        jobId: e.id,
        campaignId: j["campaignId"] as string | null,
        data: {},
        inputPayload: j["inputPayload"],
        outputJsonRaw: null,
        brouillonDejaPaye: false,
      },
      places,
    );
    if (place.retenu) {
      const report = reporterBorne(
        {
          data: {},
          updateData: async () => undefined,
          moveToDelayed: async (reveil: number) => void Object.assign(e, { differe: true, reveil }),
        } as never,
        {
          contentGenJobId: e.id,
          contentType: "blog_article",
          campaignId: j["campaignId"] as string,
          motif: "plafond_articles",
          jeton: j["startedAt"] as Date | null,
          majLe: j["updatedAt"] as Date,
        },
      );
      await expect(report).rejects.toThrow();
      continue;
    }
    ecrire(j, {
      status: "needs_review",
      startedAt: new Date(),
      ...(++h.suite % 2 === 0 ? { errorMessage: null } : {}),
    });
    h.entrees.delete(cle);
  }
}

async function passages(jour: number, de = 9, a = 23.75): Promise<void> {
  for (let heure = de; heure <= a; heure += 0.25) {
    vi.setSystemTime(heureParis(jour, heure));
    await ecrireLaFile();
    await h.processeur!({ id: "tick", data: {} } as unknown as Job);
    await ecrireLaFile();
  }
}

/** Articles lancés pendant ce jour de Paris, reportés, reprises et nouveaux confondus. */
const lances = (jour: number) =>
  h.jobs.filter((j) => {
    const s = j["startedAt"] as Date | null;
    return s !== null && s >= heureParis(jour, 0) && s < heureParis(jour + 1, 0);
  }).length;

const campagne = (): Ligne => ({
  id: "c1",
  name: "Campagne",
  status: "running",
  archivedAt: null,
  totalTargetCount: 500,
  generatedCount: 0,
  typeDistribution: { landing_ville: 100 },
  contentTypeWeights: null,
  audienceMix: { "PME:entreprise_privee": 100 },
  searchIntentMix: null,
  cityProcessingMode: "parallel",
  currentCityIndex: null,
  endDate: null,
  dailyArticles: 30,
  villeScopeMode: "custom_subset",
  customVilleSlugs: ["paris"],
  anchorVilleSlugs: [],
  anchorDepartementCodes: [],
  anchorRegionSlugs: [],
  durationMode: "fixed",
  createdAt: heureParis(-10, 0),
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  process.env.REDIS_URL = "redis://test.invalid:6379";
  h.jobs = [];
  h.campagnes = [];
  h.entrees.clear();
  h.suite = 0;
  h.places.clear();
  startOrchestratorWorker();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("plafond d'articles du jour, sur tous les passages de la journée", () => {
  it.each([1, 3, 15])(
    "plafond %i : reportés du matin écrits, puis articles figés — rien au-delà du plafond",
    async (cap) => {
      h.cap = cap;
      h.campagnes = [campagne()];
      h.jobs = [
        ...Array.from({ length: cap }, (_, i) =>
          reporte(`r${i}`, {
            status: "needs_review",
            startedAt: heureParis(0, 7.5),
            // La chaîne d'article efface le marqueur : la place reste prise quand même.
            ...(i % 2 === 0 ? { errorMessage: null } : {}),
          }),
        ),
        ...Array.from({ length: 20 }, (_, i) => nouvelle(`fige${i}`)),
      ];
      await passages(0);
      expect(lances(0)).toBe(cap);
    },
  );

  it("reportés écrits le matin et d'autres sans entrée : ces derniers attendent le lendemain", async () => {
    h.cap = 3;
    h.jobs = [
      ...[0, 1, 2].map((i) =>
        reporte(`ecrit${i}`, { status: "needs_review", startedAt: heureParis(0, 7.5) }),
      ),
      ...[0, 1, 2].map((i) => reporte(`perdu${i}`)),
    ];
    await passages(0);
    expect(lances(0)).toBe(3);
    await passages(1);
    expect(lances(1)).toBe(3);
  });

  it("reportés en attente avec leur entrée : un article figé ne prend pas leur place", async () => {
    h.cap = 3;
    h.jobs = [...[0, 1, 2].map((i) => reporte(`r${i}`)), nouvelle("fige")];
    for (const i of [0, 1, 2]) h.entrees.set(`gen-r${i}`, { id: `r${i}`, differe: true });
    await passages(0, 9, 23.75);
    for (const e of h.entrees.values()) e.differe = false;
    await ecrireLaFile();
    expect(lances(0)).toBe(3);
  });

  it("des reportés écrits puis une campagne mise en pause : leur place reste prise", async () => {
    h.cap = 3;
    h.campagnes = [{ ...campagne(), id: "pause", status: "paused" }, campagne()];
    h.jobs = [0, 1, 2].map((i) =>
      reporte(`r${i}`, {
        campaignId: "pause",
        status: "needs_review",
        startedAt: heureParis(0, 7.5),
      }),
    );
    await passages(0);
    expect(lances(0)).toBe(3);
  });

  it.each([1, 3])(
    "plafond %i : reportés sans entrée tous repris jour après jour, jamais plus que le plafond",
    async (cap) => {
      h.cap = cap;
      h.campagnes = [campagne()];
      h.jobs = Array.from({ length: 7 }, (_, i) => reporte(`r${i}`));
      for (let jour = 0; jour < 7 / cap + 1; jour++) {
        await passages(jour);
        expect(lances(jour)).toBe(cap);
      }
      expect(h.jobs.filter((j) => String(j["id"]).startsWith("r") && !j["startedAt"])).toEqual([]);
    },
  );

  it.each([
    ["créés aujourd'hui puis reportés", {}],
    [
      "d'avant, commencés aujourd'hui puis reportés",
      { createdAt: heureParis(-2, 12), startedAt: heureParis(0, 8) },
    ],
  ])("reprise avec 15 reportés du jour (%s) : jamais plus de 15 par jour", async (_cas, extra) => {
    h.cap = 15;
    h.campagnes = [campagne(), { ...campagne(), id: "c2" }];
    h.jobs = [
      // Autre campagne : reportés ce matin, leur entrée les réveille demain à 8 h.
      ...Array.from({ length: 15 }, (_, i) =>
        reporte(`jour${i}`, { campaignId: "c2", createdAt: heureParis(0, 6), ...extra }),
      ),
      // Campagne reprise : reportés d'avant, entrées retirées par la pause.
      ...Array.from({ length: 15 }, (_, i) => reporte(`avant${i}`, { campaignId: "c1" })),
    ];
    for (let i = 0; i < 15; i++) {
      h.entrees.set(`gen-jour${i}`, {
        id: `jour${i}`,
        differe: true,
        reveil: heureParis(1, 8).getTime(),
      });
    }
    vi.setSystemTime(heureParis(0, 9));
    expect(await remettreEnFileReportes("c1", new Date())).toBe(15);
    await passages(0);
    await passages(1);
    expect(lances(1)).toBe(15);
    await passages(2);
    expect(lances(2)).toBe(15);
    expect(
      h.jobs.filter((j) => /^(jour|avant)/.test(String(j["id"])) && j["status"] === "queued"),
    ).toEqual([]);
  });

  it("15 articles encore en cours à la reprise, reportés ensuite : jamais 30 le lendemain", async () => {
    h.cap = 15;
    h.campagnes = [campagne()];
    h.jobs = [
      ...Array.from({ length: 15 }, (_, i) =>
        nouvelle(`vol${i}`, {
          campaignId: "c1",
          status: "running",
          createdAt: heureParis(0, 6),
          startedAt: heureParis(0, 8),
        }),
      ),
      ...Array.from({ length: 15 }, (_, i) => reporte(`avant${i}`, { campaignId: "c1" })),
    ];
    vi.setSystemTime(heureParis(0, 9));
    expect(await remettreEnFileReportes("c1", new Date())).toBe(15);
    for (let i = 0; i < 15; i++) {
      const j = h.jobs.find((x) => x["id"] === `vol${i}`)!;
      ecrire(j, { status: "queued", errorMessage: "report_plafond_jour: 1" });
      h.entrees.set(`gen-vol${i}`, {
        id: `vol${i}`,
        differe: true,
        reveil: heureParis(1, 8).getTime(),
      });
    }
    await passages(0);
    await passages(1);
    expect(lances(1)).toBe(15);
  });

  it("30 reportés qui ont leur entrée (plafond abaissé), tous réveillés le matin : 15 écrits", async () => {
    h.cap = 15;
    h.campagnes = [campagne()];
    h.jobs = Array.from({ length: 30 }, (_, i) => reporte(`r${i}`, { campaignId: "c1" }));
    for (let i = 0; i < 30; i++) {
      h.entrees.set(`gen-r${i}`, {
        id: `r${i}`,
        differe: true,
        reveil: heureParis(0, 8).getTime(),
      });
    }
    await passages(0);
    expect(lances(0)).toBe(15);
    await passages(1);
    expect(lances(1)).toBe(15);
    expect(h.jobs.filter((j) => /^r/.test(String(j["id"])) && j["status"] === "queued")).toEqual(
      [],
    );
  });

  it("trois campagnes de 15 reprises puis remises en pause : jamais 45 le même jour", async () => {
    h.cap = 15;
    const noms = ["c1", "c2", "c3"];
    h.campagnes = noms.map((id) => ({ ...campagne(), id, status: "paused" }));
    h.jobs = noms.flatMap((id) =>
      Array.from({ length: 15 }, (_, i) => reporte(`${id}-${i}`, { campaignId: id })),
    );
    vi.setSystemTime(heureParis(0, 9));
    for (const c of h.campagnes) {
      c["status"] = "running";
      expect(await remettreEnFileReportes(c["id"] as string, new Date())).toBe(15);
      c["status"] = "paused";
    }
    // Entrées restées en file, campagnes relancées : sans le contrôle du worker, 45 écrits.
    for (const c of h.campagnes) c["status"] = "running";
    await ecrireLaFile();
    expect(lances(0)).toBe(15);
    for (const jour of [0, 1, 2]) {
      await passages(jour);
      expect(lances(jour)).toBe(15);
    }
  });

  it("article retenu : ni écrit ni consommé aujourd'hui, et une seule place prise demain", async () => {
    h.cap = 1;
    h.campagnes = [campagne()];
    h.places.set("2026-12-28", new Set(["autre"]));
    // Relancé un jour précédent : un report qui changerait `updatedAt` le compterait aujourd'hui.
    h.jobs = [reporte("r0", { campaignId: "c1", retryCount: 1 })];
    h.entrees.set("gen-r0", { id: "r0", differe: false });
    vi.setSystemTime(heureParis(0, 9));
    await ecrireLaFile();
    const debut = heureParis(0, 0);
    expect((await countConsumedToday(debut)).consumedToday).toBe(0);
    expect((await lireReportesBudget(debut)).ecrits).toBe(0);
    expect(h.jobs[0]!["errorMessage"]).toMatch(/^report_plafond_articles/);
    await passages(1);
    expect(lances(1)).toBe(1);
  });

  it("les actualités du jour ne prennent aucune place aux articles", async () => {
    h.cap = 5;
    h.campagnes = [{ ...campagne(), dailyArticles: 5 }];
    h.jobs = [0, 1].map((i) =>
      nouvelle(`actu-${i}`, {
        contentType: "blog_from_rss",
        status: "needs_review",
        createdAt: heureParis(0, 1 + i),
        updatedAt: heureParis(0, 1 + i),
      }),
    );
    await passages(0, 0);
    expect(h.jobs.filter((j) => j["campaignId"] === "c1")).toHaveLength(5);
  });

  it("été : une campagne de 15 par jour atteint 15 le jour de Paris, pas 14", async () => {
    // À Paris l'été, minuit tombe à 22 h UTC : avec les heures UTC, la courbe s'arrêtait à 21 h 45.
    const minuitEte = new Date("2027-07-13T22:00:00Z").getTime();
    h.cap = 20;
    h.campagnes = [{ ...campagne(), dailyArticles: 15 }];
    for (let quart = 0; quart < 96; quart++) {
      vi.setSystemTime(new Date(minuitEte + quart * 900_000));
      await h.processeur!({ id: "tick", data: {} } as unknown as Job);
    }
    expect(h.jobs).toHaveLength(15);
  });
});
