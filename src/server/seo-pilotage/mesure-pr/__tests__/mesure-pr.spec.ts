// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock("@/server/notifications", () => ({ notify: h.notify }));

import { gabaritsDeFichiers, estDansGabarit } from "../gabarits";
import { tacheMesurePr, mesurePrActive, verdictPr, type BaseMesurePr } from "../tache";

const ALLUME = { SEO_MESURE_PR_ENABLED: "true" };
const J = (s: string) => new Date(`${s}T12:00:00Z`);

interface Ligne {
  id: string;
  cibleType: string;
  cibleId: string;
  champ: string;
  etat: string;
  appliqueeLe: Date;
  mesureApres: unknown;
}

function base(o: {
  prs?: number[];
  creeLe?: Date;
  pages?: Array<{ date: string; chemin: string; clics: number; impressions: number }>;
  inspections?: Array<{ chemin: string; verdict: string; dernierPassageRobot: Date | null }>;
  lignes?: Ligne[];
}) {
  const lignes: Ligne[] = o.lignes ?? [];
  const config = new Map<string, unknown>();
  const prisma = {
    seoDeploiement: {
      findMany: async () =>
        o.prs ? [{ sha: "abcdef1", creeLe: o.creeLe ?? J("2026-03-01"), prs: o.prs }] : [],
    },
    seoModification: {
      findMany: async () => lignes,
      createMany: async ({ data }: { data: Array<Omit<Ligne, "id" | "mesureApres">> }) => {
        // Index unique partiel `seo_modifications_une_en_cours_key` (cible_type, cible_id).
        const cles = new Set(
          lignes.filter((l) => l.etat === "appliquee").map((l) => `${l.cibleType}|${l.cibleId}`),
        );
        for (const d of data) {
          const cle = `${d.cibleType}|${d.cibleId}`;
          if (cles.has(cle)) throw Object.assign(new Error("unique"), { code: "P2002" });
          cles.add(cle);
        }
        for (const d of data) lignes.push({ ...d, id: `m${lignes.length}`, mesureApres: null });
        return { count: data.length };
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<Ligne> }) => {
        Object.assign(
          lignes.find((l) => l.id === where.id)!,
          data,
        );
      },
    },
    gscPageJour: {
      groupBy: async ({ where }: { where: { date: { gte: Date; lte: Date } } }) => {
        const par = new Map<string, { clics: number; impressions: number; positionSum: number }>();
        for (const p of o.pages ?? []) {
          const d = new Date(`${p.date}T00:00:00Z`);
          if (d < where.date.gte || d > where.date.lte) continue;
          const s = par.get(p.chemin) ?? { clics: 0, impressions: 0, positionSum: 0 };
          s.clics += p.clics;
          s.impressions += p.impressions;
          s.positionSum += p.impressions * 5;
          par.set(p.chemin, s);
        }
        return [...par].map(([chemin, _sum]) => ({ chemin, _sum }));
      },
    },
    gscInspection: { findMany: async () => o.inspections ?? [] },
    contentGenConfig: {
      findUnique: async ({ where }: { where: { key: string } }) =>
        config.has(where.key) ? { value: config.get(where.key) } : null,
      upsert: async ({ where, create }: { where: { key: string }; create: { value: unknown } }) => {
        config.set(where.key, create.value);
      },
    },
  };
  return { prisma: prisma as unknown as BaseMesurePr, lignes, config };
}

/** `/fr/carrieres` perd clics et position après le 01/03/2026. */
function basePerte() {
  const pages: Array<{ date: string; chemin: string; clics: number; impressions: number }> = [];
  for (let d = J("2026-02-01").getTime(); d <= J("2026-03-29").getTime(); d += 864e5) {
    const date = new Date(d).toISOString().slice(0, 10);
    const apres = date > "2026-03-01";
    pages.push({ date, chemin: "/fr/carrieres/a", clics: apres ? 1 : 10, impressions: 100 });
    for (let i = 0; i < 40; i += 1)
      pages.push({ date, chemin: `/fr/blog/${i}`, clics: 2, impressions: 20 });
  }
  // position dégradée après la mise en ligne
  const b = base({ pages });
  const groupBy = b.prisma.gscPageJour.groupBy as unknown as (
    a: unknown,
  ) => Promise<Array<{ chemin: string; _sum: { positionSum: number; impressions: number } }>>;
  (b.prisma.gscPageJour as { groupBy: unknown }).groupBy = async (a: {
    where: { date: { gte: Date } };
  }) => {
    const r = await groupBy(a);
    if (a.where.date.gte > J("2026-03-01"))
      for (const x of r)
        if (x.chemin.startsWith("/fr/carrieres")) x._sum.positionSum = x._sum.impressions * 12;
    return r;
  };
  return b;
}

describe("gabarits", () => {
  it("classe les chemins SEO, ignore le reste et les tests", () => {
    expect(gabaritsDeFichiers(["src/app/[locale]/carrieres/[slug]/page.tsx"])).toEqual([
      "carrieres",
    ]);
    expect(gabaritsDeFichiers(["src/app/robots.ts", "src/lib/seo/video-jsonld.ts"])).toEqual([
      "site",
    ]);
    expect(
      gabaritsDeFichiers([
        "README.md",
        "src/server/x.ts",
        "src/app/robots.spec.ts",
        "src/app/[locale]/(admin)/a/page.tsx",
      ]),
    ).toEqual([]);
  });
  it("rattache les pages à leur gabarit", () => {
    expect(estDansGabarit("/fr/carrieres", "carrieres")).toBe(true);
    expect(estDansGabarit("/fr/carrieres/x", "carrieres")).toBe(true);
    expect(estDansGabarit("/fr/carrieres-autres", "carrieres")).toBe(false);
  });
});

describe("tacheMesurePr", () => {
  it("interrupteur éteint par défaut : rien n'est lu", async () => {
    expect(mesurePrActive({})).toBe(false);
    expect(mesurePrActive({ SEO_MESURE_PR_ENABLED: "1" })).toBe(false);
    const lire = vi.fn();
    const r = await tacheMesurePr({
      prisma: {} as BaseMesurePr,
      env: {},
      fichiersPr: lire,
    });
    expect(r).toEqual({ issue: "saute", motif: "interrupteur_eteint" });
    expect(lire).not.toHaveBeenCalled();
  });

  it("PR touchant un gabarit SEO : une ligne ; PR hors liste : rien ; pas de relecture", async () => {
    const b = base({ prs: [10, 11] });
    const fichiers = vi.fn(async (n: number) =>
      n === 10 ? ["src/app/[locale]/carrieres/page.tsx"] : ["README.md"],
    );
    const deps = {
      prisma: b.prisma,
      env: ALLUME,
      fichiersPr: fichiers,
      maintenant: () => J("2026-03-02"),
    };
    await tacheMesurePr(deps);
    await tacheMesurePr(deps);
    expect(b.lignes).toHaveLength(1);
    expect(b.lignes[0]).toMatchObject({
      cibleType: "pr",
      cibleId: "10:carrieres",
      champ: "carrieres",
    });
    expect(fichiers).toHaveBeenCalledTimes(2);
  });

  it("PR touchant deux gabarits : deux lignes, sans heurter l'index unique", async () => {
    const b = base({ prs: [10] });
    const deps = {
      prisma: b.prisma,
      env: ALLUME,
      fichiersPr: async () => ["src/app/robots.ts", "src/app/[locale]/faq/page.tsx"],
      maintenant: () => J("2026-03-02"),
    };
    await tacheMesurePr(deps);
    await tacheMesurePr(deps);
    expect(b.lignes.map((l) => [l.cibleId, l.champ])).toEqual([
      ["10:faq", "faq"],
      ["10:site", "site"],
    ]);
  });

  it("liste de fichiers illisible : la PR est reprise au passage suivant", async () => {
    const b = base({ prs: [10] });
    const deps = { prisma: b.prisma, env: ALLUME, maintenant: () => J("2026-03-02") };
    await tacheMesurePr({ ...deps, fichiersPr: async () => null });
    await tacheMesurePr({ ...deps, fichiersPr: async () => ["src/app/robots.ts"] });
    expect(b.lignes).toHaveLength(1);
  });

  it("J+7 attend les 3 jours de retard, ignore l'inspection antérieure à la mise en ligne", async () => {
    const ligne: Ligne = {
      id: "m0",
      cibleType: "pr",
      cibleId: "10:carrieres",
      champ: "carrieres",
      etat: "appliquee",
      appliqueeLe: J("2026-03-01"),
      mesureApres: null,
    };
    const b = base({
      lignes: [ligne],
      pages: [{ date: "2026-03-03", chemin: "/fr/carrieres/a", clics: 3, impressions: 30 }],
      inspections: [
        { chemin: "/fr/carrieres/a", verdict: "PASS", dernierPassageRobot: J("2026-02-20") },
        { chemin: "/fr/carrieres/b", verdict: "PASS", dernierPassageRobot: J("2026-03-05") },
      ],
    });
    const passe = (jour: string) =>
      tacheMesurePr({ prisma: b.prisma, env: ALLUME, maintenant: () => J(jour) });
    await passe("2026-03-10"); // J+9 : les données de J+7 ne sont pas encore publiées
    expect(ligne.mesureApres).toBeNull();
    await passe("2026-03-11"); // J+10
    expect(ligne.mesureApres).toMatchObject({
      releves: [
        {
          jour: 7,
          apres: { clics: 3, impressions: 30 },
          indexation: { inspectees: 1, indexees: 1 },
        },
      ],
      verdict: null,
      final: false,
    });
  });

  it("J+28 : verdict « nuisible » alerté une seule fois", async () => {
    const b = basePerte();
    b.lignes.push({
      id: "m0",
      cibleType: "pr",
      cibleId: "10:carrieres",
      champ: "carrieres",
      etat: "appliquee",
      appliqueeLe: J("2026-03-01"),
      mesureApres: null,
    });
    const alerter = vi.fn(async () => {});
    const deps = { prisma: b.prisma, env: ALLUME, alerter, maintenant: () => J("2026-04-02") };
    await tacheMesurePr(deps);
    await tacheMesurePr(deps);
    expect(b.lignes[0]).toMatchObject({ etat: "mesuree" });
    expect(b.lignes[0]!.mesureApres).toMatchObject({ verdict: "nuisible", final: true });
    expect(alerter).toHaveBeenCalledTimes(1);
    expect(alerter).toHaveBeenCalledWith({ prs: ["10"], gabarit: "carrieres" });
  });

  describe("alerte Telegram par défaut", () => {
    const ligne = (pr: number): Ligne => ({
      id: `m${pr}`,
      cibleType: "pr",
      cibleId: `${pr}:carrieres`,
      champ: "carrieres",
      etat: "appliquee",
      appliqueeLe: J("2026-03-01"),
      mesureApres: null,
    });
    const passer = (b: ReturnType<typeof base>) =>
      tacheMesurePr({ prisma: b.prisma, env: ALLUME, maintenant: () => J("2026-04-02") });
    beforeEach(() => h.notify.mockReset());

    it("plusieurs PR du même gabarit : un seul message, qui les cite toutes", async () => {
      h.notify.mockResolvedValue({ ok: true, channels: { telegram: "sent" } });
      const b = basePerte();
      b.lignes.push(ligne(10), ligne(11), ligne(12));
      await passer(b);
      expect(h.notify).toHaveBeenCalledTimes(1);
      const corps = JSON.stringify(h.notify.mock.calls[0]![0]);
      for (const pr of ["#10", "#11", "#12"]) expect(corps).toContain(pr);
      expect(b.lignes.map((l) => l.etat)).toEqual(["mesuree", "mesuree", "mesuree"]);
    });

    it.each([
      ["Telegram en panne", { ok: false, channels: { telegram: "failed" } }],
      ["plafond horaire atteint", { ok: true, rateLimited: true, channels: {} }],
    ])("%s : la ligne reste ouverte et l'alerte repart", async (_nom, echec) => {
      h.notify.mockResolvedValueOnce(echec);
      h.notify.mockResolvedValue({ ok: true, channels: { telegram: "sent" } });
      const b = basePerte();
      b.lignes.push(ligne(10));
      await passer(b);
      expect(b.lignes[0]!.etat).toBe("appliquee");
      await passer(b);
      expect(h.notify).toHaveBeenCalledTimes(2);
      expect(b.lignes[0]!.etat).toBe("mesuree");
    });
  });

  const PRS = (de: number, n: number) => Array.from({ length: n }, (_, i) => de + i);

  it("des PR illisibles ne bloquent pas la lecture des autres", async () => {
    const b = base({ prs: PRS(1, 80) });
    const lues = new Set<number>();
    const fichiersPr = async (n: number) => {
      // Les 30 premières PR n'existent plus chez GitHub, une sur deux au milieu des autres.
      if (n <= 60 && n % 2 === 0) return null;
      lues.add(n);
      return ["README.md"];
    };
    const deps = { prisma: b.prisma, env: ALLUME, fichiersPr, maintenant: () => J("2026-03-02") };
    await tacheMesurePr(deps);
    await tacheMesurePr(deps);
    expect(lues.size).toBe(50);
  });

  it("GitHub en panne : arrêt après 5 échecs de suite, reprise au passage suivant", async () => {
    const b = base({ prs: PRS(1, 40) });
    const panne = vi.fn(async () => null);
    const deps = { prisma: b.prisma, env: ALLUME, maintenant: () => J("2026-03-02") };
    await tacheMesurePr({ ...deps, fichiersPr: panne });
    expect(panne).toHaveBeenCalledTimes(5);
    const revenu = vi.fn(async () => ["README.md"]);
    await tacheMesurePr({ ...deps, fichiersPr: revenu });
    expect(revenu).toHaveBeenCalledTimes(40);
  });

  it("plus de 500 PR sur 45 jours : aucune n'est relue", async () => {
    const b = base({ prs: PRS(1, 700) });
    const lectures = new Map<number, number>();
    const fichiersPr = async (n: number) => {
      lectures.set(n, (lectures.get(n) ?? 0) + 1);
      return ["README.md"];
    };
    const deps = { prisma: b.prisma, env: ALLUME, fichiersPr, maintenant: () => J("2026-03-02") };
    for (let i = 0; i < 20; i += 1) await tacheMesurePr(deps);
    expect(lectures.size).toBe(700);
    expect(Math.max(...lectures.values())).toBe(1);
  });

  it.each([
    ["sans jeton", undefined, 50],
    ["avec jeton", "jeton-factice", 150],
  ])("quota GitHub partagé, %s : %s → %i PR lues au plus par passage", async (_n, jeton, max) => {
    vi.stubEnv("GITHUB_READ_TOKEN", jeton);
    try {
      const b = base({ prs: PRS(1, 400) });
      const fichiersPr = vi.fn(async () => ["README.md"]);
      await tacheMesurePr({
        prisma: b.prisma,
        env: ALLUME,
        fichiersPr,
        maintenant: () => J("2026-03-02"),
      });
      expect(fichiersPr).toHaveBeenCalledTimes(max);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("gabarit « site » : aucun témoin possible, verdict indéterminé", () => {
    expect(verdictPr([])).toBe("indetermine");
  });
});
