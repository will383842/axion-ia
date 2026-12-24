import { describe, expect, it, vi } from "vitest";
import { appliquerReleves, dateAmorcage, type Releve } from "../suivi";

interface Ligne {
  chemin: string;
  sousPlan: string | null;
  empreinte: string;
  empreinteCandidate: string | null;
  candidateLe: Date | null;
  modifieeLe: Date;
  origineDate: string;
  verifieeLe: Date;
}

function faux(initial: Ligne[] = [], tableAbsente = false) {
  const t = new Map(initial.map((l) => [l.chemin, { ...l }]));
  const prisma = {
    seoPageEmpreinte: {
      findMany: vi.fn(async (a: { where: { chemin: { in: string[] } } }) => {
        if (tableAbsente) throw Object.assign(new Error("x"), { code: "P2021" });
        return a.where.chemin.in.flatMap((c) => (t.has(c) ? [t.get(c)!] : []));
      }),
      createMany: vi.fn(async (a: { data: Array<Partial<Ligne> & { chemin: string }> }) => {
        for (const d of a.data)
          if (!t.has(d.chemin))
            t.set(d.chemin, { empreinteCandidate: null, candidateLe: null, ...d } as Ligne);
        return {};
      }),
      update: vi.fn(async (a: { where: { chemin: string }; data: Partial<Ligne> }) => {
        Object.assign(t.get(a.where.chemin)!, a.data);
        return {};
      }),
      groupBy: vi.fn(
        async (a: {
          by: ["sousPlan"];
          where?: {
            candidateLe: { lt: Date };
            empreinteCandidate: { not: null };
            verifieeLe?: { gte: Date };
          };
        }) => {
          const n = new Map<string | null, number>();
          for (const l of t.values()) {
            if (
              a.where &&
              (l.empreinteCandidate === null ||
                !(l.candidateLe! < a.where.candidateLe.lt) ||
                (a.where.verifieeLe !== undefined && !(l.verifieeLe >= a.where.verifieeLe.gte)))
            )
              continue;
            n.set(l.sousPlan, (n.get(l.sousPlan) ?? 0) + 1);
          }
          return [...n].map(([sousPlan, c]) => ({ sousPlan, _count: { _all: c } }));
        },
      ),
      aggregate: vi.fn(async (a: { where: { verifieeLe: { lt: Date } } }) => {
        const l = [...t.values()].filter((x) => x.verifieeLe < a.where.verifieeLe.lt);
        const max = l.length > 0 ? Math.max(...l.map((x) => x.verifieeLe.getTime())) : null;
        return { _max: { verifieeLe: max === null ? null : new Date(max) } };
      }),
      updateMany: vi.fn(
        async (a: {
          where: { chemin: { in: string[] }; verifieeLe: { lt: Date } };
          data: { verifieeLe: Date };
        }) => {
          for (const c of a.where.chemin.in) {
            const l = t.get(c);
            if (l && l.verifieeLe < a.where.verifieeLe.lt) l.verifieeLe = a.data.verifieeLe;
          }
          return {};
        },
      ),
    },
  };
  // Cumul du jour (ContentGenConfig) : une seule ligne, comme en base.
  const config = new Map<string, { key: string; value: unknown }>();
  const contentGenConfig = {
    findUnique: vi.fn(async (a: { where: { key: string } }) => config.get(a.where.key) ?? null),
    upsert: vi.fn(
      async (a: {
        where: { key: string };
        create: { key: string; value: unknown };
        update: { value: unknown };
      }) => {
        config.set(a.where.key, { key: a.where.key, value: a.update.value });
        return {};
      },
    ),
  };
  return { prisma: { ...prisma, contentGenConfig } as never, t };
}

const J1 = new Date("2026-12-08T00:00:00Z");
const J2 = new Date("2026-12-09T00:00:00Z");
const J3 = new Date("2026-12-10T00:00:00Z");
const maint = (j: Date) => new Date(j.getTime() + 3 * 3_600_000);
const rel = (chemin: string, empreinte: string, extra: Partial<Releve> = {}): Releve => ({
  chemin,
  sousPlan: "/sitemaps/pages.xml",
  empreinte,
  lastmodAnnonce: null,
  ...extra,
});

describe("amorçage", () => {
  it("date = lastmod annoncé s'il est passé, sinon le début du jour : jamais now à la seconde", async () => {
    const { prisma, t } = faux();
    await appliquerReleves(
      prisma,
      [
        rel("/fr/a", "h1", { lastmodAnnonce: "2026-11-01T10:20:30Z" }),
        rel("/fr/b", "h2"),
        rel("/fr/c", "h3", { lastmodAnnonce: "2027-01-01T00:00:00Z" }),
      ],
      { jour: J1, maintenant: maint(J1) },
    );
    expect(t.get("/fr/a")!.modifieeLe.toISOString()).toBe("2026-11-01T10:20:30.000Z");
    expect(t.get("/fr/b")!.modifieeLe.toISOString()).toBe("2026-12-08T00:00:00.000Z");
    expect(t.get("/fr/c")!.modifieeLe.toISOString()).toBe("2026-12-08T00:00:00.000Z");
    expect(t.get("/fr/a")!.origineDate).toBe("amorcage");
    expect(dateAmorcage(null, J1, maint(J1))).toBe(J1);
  });
});

describe("candidate, confirmation, oscillation", () => {
  it("changement non confirmé ⇒ date inchangée ; confirmé au relevé suivant ⇒ date = jour du premier relevé", async () => {
    const { prisma, t } = faux();
    await appliquerReleves(prisma, [rel("/fr/a", "A")], { jour: J1, maintenant: maint(J1) });
    const date0 = t.get("/fr/a")!.modifieeLe.getTime();
    const r1 = await appliquerReleves(prisma, [rel("/fr/a", "B")], {
      jour: J2,
      maintenant: maint(J2),
    });
    expect(r1).toMatchObject({ candidates: 1, confirmees: 0 });
    expect(t.get("/fr/a")).toMatchObject({ empreinte: "A", empreinteCandidate: "B" });
    expect(t.get("/fr/a")!.modifieeLe.getTime()).toBe(date0);
    const r2 = await appliquerReleves(prisma, [rel("/fr/a", "B")], {
      jour: J3,
      maintenant: maint(J3),
    });
    expect(r2).toMatchObject({ confirmees: 1 });
    expect(t.get("/fr/a")).toMatchObject({
      empreinte: "B",
      empreinteCandidate: null,
      origineDate: "empreinte",
    });
    expect(t.get("/fr/a")!.modifieeLe.toISOString()).toBe(maint(J2).toISOString());
  });

  it("oscillation A/B/A : jamais datée", async () => {
    const { prisma, t } = faux();
    await appliquerReleves(prisma, [rel("/fr/a", "A")], { jour: J1, maintenant: maint(J1) });
    const date0 = t.get("/fr/a")!.modifieeLe.getTime();
    await appliquerReleves(prisma, [rel("/fr/a", "B")], { jour: J2, maintenant: maint(J2) });
    const r = await appliquerReleves(prisma, [rel("/fr/a", "A")], {
      jour: J3,
      maintenant: maint(J3),
    });
    expect(r).toMatchObject({ retablies: 1, confirmees: 0 });
    expect(t.get("/fr/a")).toMatchObject({ empreinte: "A", empreinteCandidate: null });
    expect(t.get("/fr/a")!.modifieeLe.getTime()).toBe(date0);
  });

  it("un second relevé le MÊME jour ne confirme pas", async () => {
    const { prisma, t } = faux();
    await appliquerReleves(prisma, [rel("/fr/a", "A")], { jour: J1, maintenant: maint(J1) });
    await appliquerReleves(prisma, [rel("/fr/a", "B")], { jour: J2, maintenant: maint(J2) });
    const r = await appliquerReleves(prisma, [rel("/fr/a", "B")], {
      jour: J2,
      maintenant: maint(J2),
    });
    expect(r).toMatchObject({ confirmees: 0 });
    expect(t.get("/fr/a")!.empreinte).toBe("A");
  });

  it("verifieeLe suit le jour du relevé", async () => {
    const { prisma, t } = faux();
    await appliquerReleves(prisma, [rel("/fr/a", "A")], { jour: J1, maintenant: maint(J1) });
    await appliquerReleves(prisma, [rel("/fr/a", "A")], { jour: J2, maintenant: maint(J2) });
    expect(t.get("/fr/a")!.verifieeLe).toEqual(J2);
  });
});

describe("garde gabarit", () => {
  const sp = (n: number, nom: string, e: string) =>
    Array.from({ length: n }, (_, i) => rel(`/fr/${nom}/${i}`, e, { sousPlan: nom }));

  it("25 % d'un sous-plan (≥ 30 pages) confirme le même jour ⇒ aucune date ne bouge, une alerte", async () => {
    const { prisma, t } = faux();
    const tous = [...sp(120, "A", "v1"), ...sp(80, "B", "v1")];
    await appliquerReleves(prisma, tous, { jour: J1, maintenant: maint(J1) });
    const avant = new Map([...t].map(([k, v]) => [k, v.modifieeLe.getTime()]));
    // Nuit 2 : 30 pages sur 120 du sous-plan A changent (25 %).
    const nuit = (e: string) =>
      tous.map((r, i) => (r.sousPlan === "A" && i < 30 ? { ...r, empreinte: e } : r));
    await appliquerReleves(prisma, nuit("v2"), { jour: J2, maintenant: maint(J2) });
    const r = await appliquerReleves(prisma, nuit("v2"), { jour: J3, maintenant: maint(J3) });
    expect(r).toMatchObject({ confirmees: 0, gabarit: { pages: 30, sousPlans: ["A"] } });
    for (const [k, v] of t) expect(v.modifieeLe.getTime()).toBe(avant.get(k));
    expect(t.get("/fr/A/0")!.empreinte).toBe("v2");
  });

  it("sous le seuil : les changements confirmés sont datés", async () => {
    const { prisma, t } = faux();
    const tous = sp(100, "A", "v1");
    await appliquerReleves(prisma, tous, { jour: J1, maintenant: maint(J1) });
    const nuit = tous.map((r, i) => (i < 10 ? { ...r, empreinte: "v2" } : r));
    await appliquerReleves(prisma, nuit, { jour: J2, maintenant: maint(J2) });
    const r = await appliquerReleves(prisma, nuit, { jour: J3, maintenant: maint(J3) });
    expect(r).toMatchObject({ confirmees: 10, gabarit: null });
    expect(t.get("/fr/A/0")!.modifieeLe.toISOString()).toBe(maint(J2).toISOString());
  });

  it("plus de 300 pages en tout ⇒ gabarit même si aucun sous-plan ne dépasse 20 %", async () => {
    const { prisma, t } = faux();
    const tous = Array.from({ length: 20 }, (_, k) => sp(100, `S${k}`, "v1")).flat(); // 2 000 pages
    await appliquerReleves(prisma, tous, { jour: J1, maintenant: maint(J1) });
    const nuit = tous.map((r, i) => (i % 6 === 0 ? { ...r, empreinte: "v2" } : r)); // ~16 % par sous-plan, 334 pages
    await appliquerReleves(prisma, nuit, { jour: J2, maintenant: maint(J2) });
    const r = await appliquerReleves(prisma, nuit, { jour: J3, maintenant: maint(J3) });
    expect(r).toMatchObject({ confirmees: 0 });
    expect(r.issue === "fait" && r.gabarit?.pages).toBeGreaterThan(300);
    expect(t.get("/fr/S0/0")!.origineDate).toBe("amorcage");
  });
});

describe("garde gabarit comptée PAR JOUR (plusieurs passages dans la nuit)", () => {
  const sp = (n: number, nom: string, e: string) =>
    Array.from({ length: n }, (_, i) => rel(`/fr/${nom}/${i}`, e, { sousPlan: nom }));

  it("350 pages changent, réparties sur 2 passages de 175 : aucune n'est datée (seuil 300 par JOUR)", async () => {
    const { prisma, t } = faux();
    const tous = Array.from({ length: 20 }, (_, k) => sp(100, `S${k}`, "v1")).flat(); // 2 000 pages
    await appliquerReleves(prisma, tous, { jour: J1, maintenant: maint(J1) });
    // 350 pages changent (jamais plus de 17,5 % d'un sous-plan), toutes réparties sur la nuit.
    const nuit = tous.map((r, i) =>
      i % 20 < 3 || (i % 20 === 3 && i % 40 < 20) ? { ...r, empreinte: "v2" } : r,
    );
    const changees = nuit.filter((r, i) => r.empreinte !== tous[i]!.empreinte).length;
    expect(changees).toBeGreaterThan(300);
    await appliquerReleves(prisma, nuit, { jour: J2, maintenant: maint(J2) }); // candidates posées
    const avant = new Map([...t].map(([k, v]) => [k, v.modifieeLe.getTime()]));
    // Nuit 3 : deux passages (tranches) le MÊME jour.
    const p1 = await appliquerReleves(prisma, nuit.slice(0, 1000), {
      jour: J3,
      maintenant: maint(J3),
    });
    const p2 = await appliquerReleves(prisma, nuit.slice(1000), {
      jour: J3,
      maintenant: maint(J3),
    });
    expect(p1).toMatchObject({ confirmees: 0 });
    expect(p2).toMatchObject({ confirmees: 0 });
    for (const [k, v] of t) expect(v.modifieeLe.getTime()).toBe(avant.get(k));
    expect([...t.values()].filter((l) => l.origineDate === "empreinte")).toHaveLength(0);
  });

  it("des candidates « mortes » (pages plus relevées) ne bloquent pas la datation des vraies", async () => {
    const mortes: Ligne[] = Array.from({ length: 400 }, (_, i) => ({
      chemin: `/fr/morte/${i}`,
      sousPlan: "/sitemaps/mort.xml",
      empreinte: "a",
      empreinteCandidate: "b",
      candidateLe: new Date("2026-11-20T03:00:00Z"),
      modifieeLe: new Date("2026-11-01T00:00:00Z"),
      origineDate: "amorcage",
      verifieeLe: new Date("2026-11-20T00:00:00Z"),
    }));
    const { prisma } = faux(mortes);
    const tous = sp(100, "A", "v1");
    await appliquerReleves(prisma, tous, { jour: J1, maintenant: maint(J1) });
    const nuit = tous.map((r, i) => (i < 5 ? { ...r, empreinte: "v2" } : r));
    await appliquerReleves(prisma, nuit, { jour: J2, maintenant: maint(J2) });
    const r = await appliquerReleves(prisma, nuit, { jour: J3, maintenant: maint(J3) });
    expect(r).toMatchObject({ confirmees: 5, gabarit: null });
  });

  it("un autre jour repart de zéro : le cumul d'hier ne pèse pas", async () => {
    const { prisma } = faux();
    const tous = sp(100, "A", "v1");
    await appliquerReleves(prisma, tous, { jour: J1, maintenant: maint(J1) });
    const nuit = tous.map((r, i) => (i < 5 ? { ...r, empreinte: "v2" } : r));
    await appliquerReleves(prisma, nuit, { jour: J2, maintenant: maint(J2) });
    const r = await appliquerReleves(prisma, nuit, { jour: J3, maintenant: maint(J3) });
    expect(r).toMatchObject({ confirmees: 5, gabarit: null });
  });
});

describe("garde gabarit : relevé manquant pendant un changement de gabarit (« nuit sautée »)", () => {
  const sp = (n: number, nom: string, e: string) =>
    Array.from({ length: n }, (_, i) => rel(`/fr/${nom}/${i}`, e, { sousPlan: nom }));
  const jour = (n: number) => new Date(J1.getTime() + n * 24 * 3_600_000);
  type Base = ReturnType<typeof faux>;
  /** Une nuit : les pages lues, en passages de `tranche`. */
  const nuit = async (p: Base["prisma"], j: Date, l: Releve[], tranche = 200) => {
    for (let i = 0; i < l.length; i += tranche)
      await appliquerReleves(p, l.slice(i, i + tranche), { jour: j, maintenant: maint(j) });
  };
  const datees = (t: Base["t"]) => [...t.values()].filter((l) => l.origineDate === "empreinte");
  const plan = (e: string) => Array.from({ length: 20 }, (_, k) => sp(100, `S${k}`, e)).flat();

  it.each([
    ["une nuit", 3],
    ["dix nuits", 12],
  ])("%s sans relevé : aucune des 2 000 pages n'est datée", async (_nom, reprise) => {
    const { prisma, t } = faux();
    await nuit(prisma, jour(0), plan("v1"));
    await nuit(prisma, jour(1), plan("v2"));
    await nuit(prisma, jour(reprise), plan("v2"));
    expect(datees(t)).toHaveLength(0);
    expect(t.get("/fr/S0/0")!.empreinte).toBe("v2");
  });

  it("nuit incomplète, puis reprise par petits passages : les pages non lues comptent aussi", async () => {
    const { prisma, t } = faux();
    await nuit(prisma, jour(0), plan("v1"));
    await nuit(prisma, jour(1), plan("v2"));
    await nuit(prisma, jour(2), plan("v2").slice(0, 200));
    await nuit(prisma, jour(3), plan("v2"), 50);
    expect(datees(t)).toHaveLength(0);
  });

  it("queue d'une nuit incomplète : confirmée après les autres, jamais datée", async () => {
    const { prisma, t } = faux();
    await nuit(prisma, jour(0), sp(1000, "A", "v1"));
    await nuit(prisma, jour(1), sp(1000, "A", "v2").slice(0, 900)); // 100 pages non lues
    await nuit(prisma, jour(2), sp(1000, "A", "v2")); // 900 ignorées, 100 candidates
    await nuit(prisma, jour(3), sp(1000, "A", "v2")); // 10 % seulement : sous le seuil
    expect(datees(t)).toHaveLength(0);
  });

  it("après un changement de gabarit, une vraie modification est datée", async () => {
    const { prisma, t } = faux();
    const modifiee = sp(100, "A", "v2").map((r, i) => (i < 5 ? { ...r, empreinte: "v3" } : r));
    await nuit(prisma, jour(0), sp(100, "A", "v1"));
    await nuit(prisma, jour(1), sp(100, "A", "v2"));
    await nuit(prisma, jour(2), sp(100, "A", "v2"));
    await nuit(prisma, jour(3), modifiee);
    await nuit(prisma, jour(4), modifiee);
    expect(datees(t)).toHaveLength(5);
  });

  it("nuit sautée sans changement de gabarit : les vraies modifications restent datées", async () => {
    const { prisma, t } = faux();
    const modifiee = sp(100, "A", "v1").map((r, i) => (i < 5 ? { ...r, empreinte: "v2" } : r));
    await nuit(prisma, jour(0), sp(100, "A", "v1"));
    await nuit(prisma, jour(1), modifiee);
    await nuit(prisma, jour(3), modifiee);
    expect(datees(t)).toHaveLength(5);
    expect(t.get("/fr/A/0")!.modifieeLe).toEqual(maint(jour(1)));
  });
});

describe("table absente", () => {
  it("saute, sans erreur", async () => {
    const { prisma } = faux([], true);
    expect(
      await appliquerReleves(prisma, [rel("/fr/a", "A")], { jour: J1, maintenant: maint(J1) }),
    ).toEqual({
      issue: "saute",
      motif: "table_absente",
    });
  });
});
