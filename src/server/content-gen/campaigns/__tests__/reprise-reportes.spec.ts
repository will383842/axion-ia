// @vitest-environment node
/**
 * Reprise d'une campagne : ses articles reportés pour budget reviennent en file, sans doublon
 * d'entrée ni dépassement du plafond d'articles d'un jour.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  jobs: [] as Array<Record<string, unknown>>,
  cap: 3,
  consommes: 0,
  autres: 0,
  ecrits: 0,
  commences: new Set<string>(),
  duJour: [] as string[],
  entrees: new Map<string, string>(),
  poses: [] as Array<{ jobId: string; delay: number }>,
  retires: [] as string[],
  statut: "running",
  archivee: null as Date | null,
  addEchoue: "",
  fileMuette: false,
  lecture: undefined as unknown,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: {
      findMany: async (args: unknown) => {
        h.lecture = args;
        return h.jobs;
      },
    },
    coverageCampaign: {
      // Rythme propre de 1 : il ne doit pas freiner l'étalement.
      findUnique: async () => ({ dailyArticles: 1, status: h.statut, archivedAt: h.archivee }),
    },
  },
}));
vi.mock("@/server/actions/content-gen/_settings", () => ({
  readContentGenConfig: async (cle: string) =>
    cle === "daily_generation_cap"
      ? { maxPerDay: h.cap }
      : { publicationSansRelectureAutorisee: true },
}));
vi.mock("@/server/content-gen/recovery/backlog-recovery", () => ({
  countConsumedToday: async () => ({ consumedToday: h.consommes }),
}));
vi.mock("@/server/content-gen/queue/reportes-budget", () => ({
  // Comme la vraie lecture : seuls les articles d'avant aujourd'hui (Paris) comptent.
  lireReportesBudget: async (debut: Date) => {
    const propres = (h.jobs ?? []).filter((j) => (j["createdAt"] as Date) < debut);
    const enAttente = new Set(
      propres.map((j) => j["id"] as string).filter((id) => !h.commences.has(id)),
    );
    // Les « autres » : d'abord les commencés aujourd'hui, le reste en attente.
    const commencesAilleurs = h.ecrits - (propres.length - enAttente.size);
    for (let i = 0; i < h.autres - commencesAilleurs; i++) enAttente.add(`autre${i}`);
    return { total: propres.length + h.autres, parType: {}, ecrits: h.ecrits, enAttente };
  },
  lireReveilsDuLendemain: async () => h.duJour,
}));
vi.mock("bullmq", () => ({
  Queue: vi.fn().mockImplementation(() => ({
    getJob: async (cle: string) => {
      if (h.fileMuette) return new Promise(() => undefined);
      const etat = h.entrees.get(cle);
      if (!etat) return undefined;
      return { getState: async () => etat, remove: async () => void h.retires.push(cle) };
    },
    add: async (_n: string, _d: unknown, o: { jobId: string; delay?: number }) => {
      if (o.jobId === h.addEchoue) throw new Error("file");
      h.poses.push({ jobId: o.jobId, delay: o.delay ?? 0 });
      h.entrees.set(o.jobId, "waiting");
    },
  })),
}));

import { etalementReveilMinutes } from "@/server/content-gen/queue/reports-et-reservation";
import { remettreEnFileReportes } from "../reprise-reportes";

const MAINTENANT = new Date("2026-12-28T10:00:00Z");
const article = (n: number) => ({
  id: `j${n}`,
  contentType: "blog_article",
  targetSearchIntent: "informational",
  inputPayload: {},
  createdAt: new Date("2026-12-26T10:00:00Z"),
  updatedAt: new Date("2026-12-27T10:00:00Z"),
  retryCount: 0,
  qualityImprovementAttempts: 0,
});
const immediats = () => h.poses.filter((p) => p.delay === 0).length;

beforeEach(() => {
  process.env.REDIS_URL = "redis://test.invalid:6379";
  h.jobs = Array.from({ length: 7 }, (_, i) => article(i + 1));
  h.cap = 3;
  h.consommes = 0;
  h.autres = 0;
  h.ecrits = 0;
  h.commences.clear();
  h.duJour = [];
  h.entrees.clear();
  h.poses.length = 0;
  h.retires.length = 0;
  h.statut = "running";
  h.archivee = null;
  h.addEchoue = "";
  h.fileMuette = false;
});

/** Jour de Paris du réveil, 0 = aujourd'hui. */
const jourDe = (delai: number) =>
  Math.floor((MAINTENANT.getTime() + delai - Date.parse("2026-12-27T23:00:00Z")) / 86_400_000);

/**
 * Reprises successives ; rend le nombre d'articles par jour. `duJour` : créés puis reportés le jour
 * même, leur entrée les réveille demain matin.
 */
async function articlesParJour(g: {
  cap: number;
  consommes: number;
  duJour: number;
  avant: number;
  reprises: number;
}): Promise<Map<number, number>> {
  h.cap = g.cap;
  h.consommes = g.consommes;
  h.duJour = Array.from({ length: g.duJour }, (_, i) => `jour${i}`);
  h.autres = 0;
  h.entrees.clear();
  const parJour = new Map<number, number>(g.duJour > 0 ? [[1, g.duJour]] : []);
  for (let c = 0; c < g.reprises; c++) {
    h.jobs = Array.from({ length: g.avant }, (_, i) => article(c * 100 + i));
    h.poses.length = 0;
    expect(await remettreEnFileReportes(`c${c}`, MAINTENANT)).toBe(g.avant);
    for (const p of h.poses) parJour.set(jourDe(p.delay), (parJour.get(jourDe(p.delay)) ?? 0) + 1);
    h.autres += g.avant;
  }
  return parJour;
}

describe("articles par jour après une reprise, plafond 15", () => {
  const grille = [0, 10, 15, 20].flatMap((consommes) =>
    [0, 5, 15]
      .filter((duJour) => duJour <= consommes)
      .flatMap((duJour) =>
        [0, 15, 30].flatMap((avant) =>
          [1, 2, 3].map((reprises) => ({ consommes, duJour, avant, reprises })),
        ),
      ),
  );

  it.each(grille)(
    "consommés $consommes, reportés du jour $duJour, d'avant $avant, $reprises reprise(s)",
    async (g) => {
      const parJour = await articlesParJour({ cap: 15, ...g });
      for (const [jour, n] of parJour) {
        expect(n, `jour ${jour}`).toBeLessThanOrEqual(
          jour === 0 ? Math.max(0, 15 - g.consommes) : 15,
        );
      }
      // Aucun article perdu.
      const total = [...parJour.values()].reduce((a, b) => a + b, 0);
      expect(total).toBe(g.duJour + g.avant * g.reprises);
    },
  );

  it("la campagne reprise a des articles commencés aujourd'hui puis reportés", async () => {
    h.cap = 15;
    h.jobs = Array.from({ length: 15 }, (_, i) => article(i));
    for (let i = 0; i < 15; i++) h.commences.add(`j${i}`);
    h.duJour = [...h.commences];
    // Une autre campagne a déjà 15 reportés en attente : ils prennent demain.
    h.autres = 15;
    h.ecrits = 15;
    await remettreEnFileReportes("c1", MAINTENANT);
    expect(h.poses).toHaveLength(15);
    expect(new Set(h.poses.map((p) => jourDe(p.delay)))).toEqual(new Set([2]));
  });
});

describe("remettreEnFileReportes", () => {
  it("7 reportés, plafond 3 : 3 tout de suite, le reste les jours suivants, 3 par jour", async () => {
    expect(await remettreEnFileReportes("c1", MAINTENANT)).toBe(7);
    expect(immediats()).toBe(3);
    const jours = h.poses.slice(3).map((p) => Math.floor(p.delay / 86_400_000));
    expect(jours).toEqual([0, 0, 0, 1]);
    expect(h.poses.slice(3).every((p) => p.delay > 12 * 3_600_000)).toBe(true);
  });

  it("déjà consommés et reportés des autres campagnes retirés de la place du jour", async () => {
    h.consommes = 1;
    h.autres = 1;
    await remettreEnFileReportes("c1", MAINTENANT);
    expect(immediats()).toBe(1);
  });

  it.each([2, 3])(
    "%i campagnes de 15 reportés reprises le même jour, plafond 15 : jamais plus de 15 par jour",
    async (nombre) => {
      h.cap = 15;
      h.consommes = 15;
      const debutJour = new Date("2026-12-27T23:00:00Z").getTime();
      const parJour = new Map<number, number>();
      for (let c = 0; c < nombre; c++) {
        h.jobs = Array.from({ length: 15 }, (_, i) => article(c * 100 + i));
        // Les reportés des campagnes déjà reprises attendent encore.
        h.autres = c * 15;
        h.poses.length = 0;
        expect(await remettreEnFileReportes(`c${c}`, MAINTENANT)).toBe(15);
        for (const p of h.poses) {
          const reveil = MAINTENANT.getTime() + p.delay;
          const jour = Math.floor((reveil - debutJour) / 86_400_000);
          parJour.set(jour, (parJour.get(jour) ?? 0) + 1);
        }
      }
      expect([...parJour.entries()].sort((a, b) => a[0] - b[0])).toEqual(
        Array.from({ length: nombre }, (_, i) => [i + 1, 15]),
      );
    },
  );

  it("les reportés d'une autre campagne prennent aussi les jours SUIVANTS", async () => {
    // Plafond atteint, et un jour entier de reportés d'une autre campagne déjà repris.
    h.consommes = 3;
    h.autres = 3;
    await remettreEnFileReportes("c1", MAINTENANT);
    // Rien demain : les 7 partent à partir d'après-demain, 3 par jour.
    const jours = h.poses.map((p) => Math.floor((p.delay - 20 * 3_600_000) / 86_400_000) + 1);
    expect(jours).toEqual([2, 2, 2, 3, 3, 3, 4]);
  });

  it("un reporté déjà commencé aujourd'hui n'est retiré qu'une fois, et pas de demain", async () => {
    h.autres = 1;
    h.ecrits = 1;
    await remettreEnFileReportes("c1", MAINTENANT);
    expect(immediats()).toBe(2);
    expect(h.poses.filter((p) => p.delay > 0 && p.delay < 36 * 3_600_000)).toHaveLength(3);
  });

  it("plafond 1 : un seul article aujourd'hui", async () => {
    h.cap = 1;
    await remettreEnFileReportes("c1", MAINTENANT);
    expect(immediats()).toBe(1);
  });

  it("entrée déjà vivante (génération ou réécriture) : aucun doublon, sa place reste prise", async () => {
    h.entrees.set("gen-j1", "delayed");
    h.entrees.set("content-gen-improve-0-j2", "waiting");
    expect(await remettreEnFileReportes("c1", MAINTENANT)).toBe(5);
    expect(h.poses.map((p) => p.jobId)).not.toContain("gen-j1");
    expect(h.poses.map((p) => p.jobId)).not.toContain("gen-j2");
    expect(immediats()).toBe(1);
  });

  it("entrée terminée : retirée puis reposée", async () => {
    h.entrees.set("gen-j1", "failed");
    expect(await remettreEnFileReportes("c1", MAINTENANT)).toBe(7);
    expect(h.retires).toEqual(["gen-j1"]);
  });

  it("base ou file en panne : la reprise n'échoue pas", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    h.jobs = null as never;
    await expect(remettreEnFileReportes("c1", MAINTENANT)).resolves.toBe(0);
  });

  it("ne lit que les articles reportés pour budget, en attente, de CETTE campagne", async () => {
    await remettreEnFileReportes("c1", MAINTENANT);
    expect((h.lecture as { where: unknown }).where).toEqual({
      campaignId: "c1",
      status: "queued",
      errorMessage: { startsWith: "report_plafond_" },
    });
  });

  it("article créé aujourd'hui : déjà compté, il ne prend pas une seconde place", async () => {
    h.jobs = [{ ...article(1), createdAt: MAINTENANT }, article(2), article(3), article(4)];
    h.consommes = 1;
    await remettreEnFileReportes("c1", MAINTENANT);
    expect(immediats()).toBe(3);
  });

  it("une erreur sur un article n'arrête pas les suivants", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    h.addEchoue = "gen-j1";
    expect(await remettreEnFileReportes("c1", MAINTENANT)).toBe(6);
  });

  it.each([
    ["veille ordinaire", "2026-12-28T10:00:00Z", "2026-12-29T06:00:00Z"],
    ["passage à l'heure d'été", "2027-03-27T10:00:00Z", "2027-03-28T05:00:00Z"],
    ["passage à l'heure d'hiver", "2027-10-30T10:00:00Z", "2027-10-31T06:00:00Z"],
  ])("réveil à 7 h de Paris (%s)", async (_cas, maintenant, septHeures) => {
    h.cap = 1;
    h.jobs = [article(1), article(2)].map((j) => ({ ...j, createdAt: new Date("2026-12-01") }));
    await remettreEnFileReportes("c1", new Date(maintenant));
    const reveil = new Date(maintenant).getTime() + h.poses[1]!.delay;
    const ecart = reveil - new Date(septHeures).getTime();
    expect(ecart).toBeGreaterThanOrEqual(0);
    // L'étalement du réveil ne dépasse pas deux heures.
    expect(ecart).toBeLessThan(2 * 3_600_000);
    expect(ecart).toBe(etalementReveilMinutes("j2") * 60_000);
  });

  it.each(["paused", "cancelled"])(
    "campagne %s pendant la reprise : entrées retirées",
    async (s) => {
      h.statut = s;
      await remettreEnFileReportes("c1", MAINTENANT);
      expect(h.retires).toHaveLength(7);
    },
  );

  it("campagne archivée pendant la reprise : entrées retirées", async () => {
    h.statut = "completed";
    h.archivee = MAINTENANT;
    await remettreEnFileReportes("c1", MAINTENANT);
    expect(h.retires).toHaveLength(7);
  });

  it.each(["running", "completed"])("campagne %s à la fin : entrées gardées", async (s) => {
    h.statut = s;
    await remettreEnFileReportes("c1", MAINTENANT);
    expect(h.retires).toEqual([]);
  });

  it("file muette : l'écran n'attend pas plus de dix secondes", async () => {
    vi.useFakeTimers();
    h.fileMuette = true;
    let rendu: number | undefined;
    void remettreEnFileReportes("c1", MAINTENANT).then((n) => (rendu = n));
    await vi.advanceTimersByTimeAsync(10_000);
    vi.useRealTimers();
    expect(rendu).toBe(0);
  });
});
