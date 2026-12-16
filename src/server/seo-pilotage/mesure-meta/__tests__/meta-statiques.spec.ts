import { describe, expect, it, vi } from "vitest";

import { lireRegistre } from "../registre";
import { tacheMetaStatiques, type BaseMetaStatiques } from "../tache";

const VALIDE = {
  url: "/fr/a-propos",
  champ: "title",
  avant: "Ancien titre",
  apres: "Nouveau titre",
  misEnLigneLe: "2026-11-20",
  pr: 2501,
};

function fauxPrisma() {
  const lignes: Array<Record<string, unknown>> = [];
  const prisma = {
    seoModification: {
      findMany: async (a: { where: { cibleId: { in: string[] } } }) =>
        lignes.filter((l) => a.where.cibleId.in.includes(l["cibleId"] as string)),
      create: async (a: { data: Record<string, unknown> }) => {
        lignes.push(a.data);
        return a.data;
      },
    },
  } as unknown as BaseMetaStatiques;
  return { prisma, lignes };
}

describe("registre des méta des pages statiques", () => {
  it("accepte une entrée valide et normalise le chemin", () => {
    const r = lireRegistre([{ ...VALIDE, url: "/FR/A-propos/" }]);
    expect(r.entrees).toHaveLength(1);
    expect(r.entrees[0]!.chemin).toBe("/fr/a-propos");
    expect(r.ignorees).toBe(0);
  });

  it("ignore proprement tout ce qui est invalide, sans lever", () => {
    const mauvaises = [
      { ...VALIDE, url: "https://exemple.org/fr/x" },
      { ...VALIDE, url: "//exemple.org/fr/x" },
      { ...VALIDE, url: "https://axion-ia.com/fr/x" },
      { ...VALIDE, url: "/en/about" },
      { ...VALIDE, champ: "h1" },
      { ...VALIDE, misEnLigneLe: "20/11/2026" },
      { ...VALIDE, misEnLigneLe: "2026-02-31" },
      { ...VALIDE, pr: -1 },
      { ...VALIDE, pr: 1.5 },
      { ...VALIDE, apres: "" },
      { ...VALIDE, url: `/fr/${"a".repeat(200)}` },
      "texte",
      null,
    ];
    const r = lireRegistre([VALIDE, ...mauvaises]);
    expect(r.entrees).toHaveLength(1);
    expect(r.ignorees).toBe(mauvaises.length);
    for (const brut of [null, undefined, {}, "x", 42]) {
      expect(lireRegistre(brut)).toEqual({ entrees: [], ignorees: 0 });
    }
  });

  it("chaque entrée du registre versionné est valide, sans doublon url+champ+pr", async () => {
    const { REGISTRE_META, EntreeMetaSchema } = await import("../registre");
    for (const entree of REGISTRE_META) {
      expect(EntreeMetaSchema.safeParse(entree).success, JSON.stringify(entree)).toBe(true);
    }
    const cles = REGISTRE_META.map((x) => EntreeMetaSchema.parse(x)).map(
      (e) => `${e.url}|${e.champ}|${e.pr}`,
    );
    expect(new Set(cles).size).toBe(cles.length);
  });
});

describe("tâche meta-statiques", () => {
  it("transforme une entrée en ligne SeoModification appliquée", async () => {
    const { prisma, lignes } = fauxPrisma();
    const r = await tacheMetaStatiques({ prisma, registre: [VALIDE] });
    expect(r).toMatchObject({ issue: "fait", creees: 1, dejaLa: 0, ignorees: 0 });
    expect(lignes).toHaveLength(1);
    const l = lignes[0]!;
    expect(l).toMatchObject({
      cibleType: "page_statique",
      url: "/fr/a-propos",
      champ: "title",
      origine: "seo-meta",
      etat: "appliquee",
      avant: { valeur: "Ancien titre" },
      apres: { valeur: "Nouveau titre" },
    });
    expect((l["appliqueeLe"] as Date).toISOString()).toBe("2026-11-20T00:00:00.000Z");
    expect(l["hashAvant"]).toMatch(/^[0-9a-f]{64}$/);
    expect(l["hashApres"]).toMatch(/^[0-9a-f]{64}$/);
    expect(l["hashAvant"]).not.toBe(l["hashApres"]);
    // L'index unique partiel (cible_type, cible_id) interdit deux lignes appliquées par chemin.
    expect(String(l["cibleId"]).startsWith("/fr/a-propos")).toBe(true);
    expect(String(l["cibleId"]).length).toBeLessThanOrEqual(120);
  });

  it("title et description d'une même page : deux lignes distinctes", async () => {
    const { prisma, lignes } = fauxPrisma();
    await tacheMetaStatiques({
      prisma,
      registre: [VALIDE, { ...VALIDE, champ: "description" }],
    });
    expect(lignes).toHaveLength(2);
    expect(new Set(lignes.map((l) => l["cibleId"])).size).toBe(2);
  });

  it("idempotente : relancée, aucun doublon", async () => {
    const { prisma, lignes } = fauxPrisma();
    await tacheMetaStatiques({ prisma, registre: [VALIDE] });
    const r = await tacheMetaStatiques({ prisma, registre: [VALIDE] });
    expect(r).toMatchObject({ issue: "fait", creees: 0, dejaLa: 1 });
    expect(lignes).toHaveLength(1);
  });

  it("registre vide : rien n'est écrit", async () => {
    const { prisma, lignes } = fauxPrisma();
    const r = await tacheMetaStatiques({ prisma, registre: [] });
    expect(r).toMatchObject({ issue: "fait", creees: 0 });
    expect(lignes).toHaveLength(0);
  });

  it("registre invalide : entrées ignorées, les valides passent", async () => {
    const { prisma, lignes } = fauxPrisma();
    const r = await tacheMetaStatiques({
      prisma,
      registre: [{ ...VALIDE, url: "https://exemple.org/x" }, VALIDE, 12],
    });
    expect(r).toMatchObject({ creees: 1, ignorees: 2 });
    expect(lignes).toHaveLength(1);
  });

  it("une violation d'unicité concurrente est tenue pour « déjà là »", async () => {
    const { prisma } = fauxPrisma();
    (prisma.seoModification as unknown as { create: unknown }).create = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error("dup"), { code: "P2002" }));
    const r = await tacheMetaStatiques({ prisma, registre: [VALIDE] });
    expect(r).toMatchObject({ creees: 0, dejaLa: 1 });
  });
});

describe("champ alt (lot 28)", () => {
  it("le registre accepte `alt`, mesuré comme page_statique", async () => {
    const { CHAMPS_META, lireRegistre } = await import("../registre");
    expect([...CHAMPS_META]).toContain("alt");
    const r = lireRegistre([
      {
        url: "/fr/galerie",
        champ: "alt",
        avant: "",
        apres: "Atelier IA",
        misEnLigneLe: "2026-12-01",
        pr: 7,
      },
    ]);
    expect(r.entrees).toHaveLength(1);
    expect(r.ignorees).toBe(0);
  });
});
