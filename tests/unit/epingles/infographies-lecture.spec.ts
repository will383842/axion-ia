import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ligneMaison, ligneTiers } from "./fixtures-affichage";

const findMany = vi.fn();
const unstableCache = vi.fn(
  (fn: (...a: unknown[]) => unknown, _cle?: string[], _opt?: unknown) => fn,
);

vi.mock("@/lib/prisma", () => ({ prisma: { epingleSurPage: { findMany } } }));
vi.mock("next/cache", () => ({
  unstable_cache: (fn: (...a: unknown[]) => unknown, cle?: string[], opt?: unknown) =>
    unstableCache(fn, cle, opt),
}));

async function lire(chemin: string) {
  const { lireInfographiesDeLaPage } = await import("../../../src/server/epingles/lecture-page");
  return lireInfographiesDeLaPage(chemin);
}

beforeEach(() => {
  vi.resetModules();
  findMany.mockReset();
  unstableCache.mockClear();
  vi.stubEnv("EPINGLES_SUR_PAGES_ENABLED", "true");
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@db.interne:5432/axion");
});
afterEach(() => vi.unstubAllEnvs());

describe("lireInfographiesDeLaPage : ce qui doit laisser la page strictement inchangée", () => {
  it("interrupteur éteint (absent, « false », « TRUE ») : [] sans toucher la base", async () => {
    for (const v of [undefined, "false", "TRUE", ""]) {
      vi.stubEnv("EPINGLES_SUR_PAGES_ENABLED", v as string);
      vi.resetModules();
      expect(await lire("/fr/secteurs/btp_immobilier")).toEqual([]);
    }
    expect(findMany).not.toHaveBeenCalled();
  });

  it("base bouchon du build (stub.invalid) : [] sans toucher la base", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    expect(await lire("/fr/secteurs/btp_immobilier")).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("chemin hors de la liste fermée : [] sans toucher la base", async () => {
    expect(await lire("/fr/contact")).toEqual([]);
    expect(await lire("/en/roi")).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("aucune image en base : []", async () => {
    findMany.mockResolvedValue([]);
    expect(await lire("/fr/roi")).toEqual([]);
  });

  it("erreur de lecture : attrapée, [] (jamais une page en erreur)", async () => {
    findMany.mockRejectedValue(new Error("connexion perdue"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await expect(lire("/fr/roi")).resolves.toEqual([]);
    err.mockRestore();
    warn.mockRestore();
    log.mockRestore();
  });
});

describe("lireInfographiesDeLaPage : la requête", () => {
  it("ne lit que les images actives de CE chemin, non retirées, les 8 plus récentes", async () => {
    findMany.mockResolvedValue([ligneMaison()]);
    const r = await lire("/fr/secteurs/btp_immobilier");
    expect(r).toHaveLength(1);
    const arg = findMany.mock.calls[0]![0];
    expect(arg.where).toMatchObject({
      chemin: "/fr/secteurs/btp_immobilier",
      retireeLe: null,
      type: "epingle",
      imageAsset: { isActive: true, deletedAt: null },
    });
    expect(arg.take).toBe(8);
    expect(arg.orderBy).toEqual([{ recueLe: "desc" }, { visuelId: "asc" }, { index: "asc" }]);
  });

  it("passe par unstable_cache, étiquette `epingles-page:<chemin>`, revalidate 3600", async () => {
    findMany.mockResolvedValue([ligneMaison()]);
    await lire("/fr/secteurs/btp_immobilier");
    const [, cle, opt] = unstableCache.mock.calls[0]!;
    expect(opt).toMatchObject({
      tags: ["epingles-page:/fr/secteurs/btp_immobilier"],
      revalidate: 3600,
    });
    expect(cle).toContain("/fr/secteurs/btp_immobilier");
  });

  it("écarte une image de tiers au crédit incomplet, garde les autres", async () => {
    const mauvaise = ligneTiers();
    mauvaise.imageAsset.photographerName = null;
    findMany.mockResolvedValue([mauvaise, ligneMaison({ visuelId: "vis_autre" })]);
    const r = await lire("/fr/roi");
    expect(r.map((i) => i.visuelId)).toEqual(["vis_autre"]);
  });
});
