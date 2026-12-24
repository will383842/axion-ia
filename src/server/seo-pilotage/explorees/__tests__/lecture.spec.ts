// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { hashTexte } from "../../actions/journal";
import { chargerEssai } from "../lecture";
import { article, essai, jours } from "./essai-fabrique";

const ENV = { SEO_EXPLOREES_ENABLED: "true" };
const base = (valeur: unknown, corps: unknown[] = []) => {
  const inspections = vi.fn(async (_a: unknown) => []);
  const prisma = {
    contentGenConfig: { findUnique: vi.fn(async () => (valeur ? { value: valeur } : null)) },
    seoRedirection: { findMany: vi.fn(async () => []) },
    gscInspection: { findMany: inspections, findFirst: vi.fn(async () => null) },
    articleTranslation: { findMany: vi.fn(async () => corps) },
  };
  return { prisma: prisma as never, inspections, config: prisma.contentGenConfig.findUnique };
};

describe("chargerEssai", () => {
  it("éteint : undefined, aucune lecture", async () => {
    const b = base(null);
    expect(await chargerEssai(b.prisma, {}, jours(1))).toBeUndefined();
    expect(b.config).not.toHaveBeenCalled();
  });
  it("jamais d'essai : « aucun » ; valeur incomprise ou panne : null", async () => {
    expect(await chargerEssai(base(null).prisma, ENV, jours(1))).toBe("aucun");
    expect(await chargerEssai(base({ essais: "x" }).prisma, ENV, jours(1))).toBeNull();
    const b = base(null);
    b.config.mockRejectedValueOnce(new Error("base"));
    expect(await chargerEssai(b.prisma, ENV, jours(1))).toBeNull();
  });
  it("compare les textes actuels ; un article qui a changé d'adresse sort du compte", async () => {
    const h = hashTexte("texte");
    const e = essai([
      article("e", { fait: "enrichi", hashCorps: hashTexte("vieux") }),
      article("t1", { groupe: "temoin", hashCorps: h }),
      article("t2", { groupe: "temoin", hashCorps: h }),
    ]);
    const corps = [
      { articleId: "e", slug: "e", body: "neuf" },
      { articleId: "t1", slug: "t1", body: "texte" },
      { articleId: "t2", slug: "renomme", body: "texte" },
    ];
    const b = base({ essais: [e] }, corps);
    const r = await chargerEssai(b.prisma, ENV, jours(60));
    expect(r).toMatchObject({
      resultat: { enrichis: { n: 1, sortis: 0 }, temoins: { n: 1, sortis: 1 } },
    });
    // Lu à J+35 du dernier geste, pas aujourd'hui.
    expect(b.inspections.mock.calls[0]![0]).toMatchObject({
      where: { inspecteLe: { lte: jours(35) } },
    });
  });
});
