import { describe, expect, it, vi } from "vitest";
import { familles404Actif, gabaritDe, lireFamilles404, regrouper } from "..";

describe("drapeau", () => {
  it("éteint par défaut : seul « true » exact allume", () => {
    expect(familles404Actif({})).toBe(false);
    expect(familles404Actif({ SEO_404_FAMILLES_ENABLED: "1" })).toBe(false);
    expect(familles404Actif({ SEO_404_FAMILLES_ENABLED: "true" })).toBe(true);
  });
});

describe("gabaritDe", () => {
  it.each([
    ["/", "/"],
    ["/fr", "/fr"],
    ["/fr/blog", "/fr/blog"],
    ["/fr/blog/un-article/", "/fr/blog/*"],
    ["/fr/implantations/a/b?x=1", "/fr/implantations/*/*?…"],
    ["/ancien/page", "/ancien/*"],
    ["/fr/secret-adm/x", "/(console-admin)"],
  ])("%s → %s", (chemin, attendu) => {
    expect(gabaritDe(chemin, "secret-adm")).toBe(attendu);
  });
});

describe("regrouper", () => {
  it("par famille puis gabarit, du plus nombreux au moins nombreux, 3 exemples au plus", () => {
    const l = ["a", "b", "c", "d"].map((s) => ({ chemin: `/fr/blog/${s}`, famille: "au_plan" }));
    const r = regrouper([{ chemin: "/en/x", famille: "en" }, ...l], "adm");
    expect(r.map((g) => [g.famille, g.gabarit, g.prefixe, g.nombre])).toEqual([
      ["au_plan", "/fr/blog/*", "/fr/blog", 4],
      ["en", "/en/x", "/en/x", 1],
    ]);
    expect(r[0]!.exemples).toHaveLength(3);
  });
  it("le préfixe de la console admin ne sort jamais", () => {
    const r = regrouper([{ chemin: "/fr/secret-adm/x", famille: "a_classer" }], "secret-adm");
    expect(JSON.stringify(r)).not.toContain("secret-adm");
  });
});

function fauxPrisma(o: { dernier?: Date | null; config?: unknown; erreur?: unknown } = {}) {
  const findMany = vi.fn(async () => [{ chemin: "/fr/blog/a", famille: "au_plan" }]);
  return {
    findMany,
    prisma: {
      seoUrlConnue: {
        findFirst: vi.fn(async () => {
          if (o.erreur) throw o.erreur;
          return o.dernier === null ? null : { csvLe: o.dernier ?? new Date("2026-12-20") };
        }),
        findMany,
      },
      contentGenConfig: {
        findUnique: vi.fn(async () => (o.config ? { value: o.config } : null)),
      },
    } as never,
  };
}

describe("lireFamilles404", () => {
  it("ne lit que les adresses 404 du dernier export déposé", async () => {
    const { prisma, findMany } = fauxPrisma();
    const r = await lireFamilles404(prisma, "adm");
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { motifCsv: "introuvable_404", csvLe: new Date("2026-12-20") },
      }),
    );
    expect(r).toMatchObject({ etat: "ok", exportLe: "2026-12-20", total: 1, googlebot: null });
  });
  it("aucun export 404 : liste vide, sans date", async () => {
    const r = await lireFamilles404(fauxPrisma({ dernier: null }).prisma, "adm");
    expect(r).toMatchObject({ etat: "ok", exportLe: null, total: 0, groupes: [] });
  });
  it("reprend les 404 vus par Googlebot dans l'instantané Cloudflare existant", async () => {
    const config = {
      mesureLe: "2026-12-21T05:00:00.000Z",
      dossiers: [
        { dossier: "/fr/blog", c404: 2, passages: 9 },
        { dossier: "/fr/faq", c404: 0, passages: 5 },
        { dossier: "/fr/x", c404: 7, passages: 7 },
      ],
    };
    const r = await lireFamilles404(fauxPrisma({ config }).prisma, "adm");
    expect(r.etat === "ok" && r.googlebot).toEqual({
      mesureLe: "2026-12-21T05:00:00.000Z",
      dossiers: [
        { dossier: "/fr/x", c404: 7, passages: 7 },
        { dossier: "/fr/blog", c404: 2, passages: 9 },
      ],
    });
  });
  it("table absente : « indisponible », pas d'erreur", async () => {
    const r = await lireFamilles404(fauxPrisma({ erreur: { code: "P2021" } }).prisma, "adm");
    expect(r).toEqual({ etat: "indisponible" });
  });
});
