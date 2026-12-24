// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { hashTexte } from "../../actions/journal";
import { chargerEssai } from "../lecture";
import { article, essai, jours } from "./essai-fabrique";

const ENV = { SEO_EXPLOREES_ENABLED: "true" };
const base = (valeur: unknown, corps: unknown[] = []) => {
  const inspections = vi.fn(async (_a: unknown) => []);
  const etat = { valeur };
  const ecrire = vi.fn(async (a: { update: { value: unknown } }) => {
    etat.valeur = structuredClone(a.update.value);
  });
  const prisma = {
    $executeRaw: vi.fn(async () => 1),
    $transaction: (f: (tx: unknown) => unknown): unknown => f(prisma),
    contentGenConfig: {
      findUnique: vi.fn(async () => (etat.valeur ? { value: structuredClone(etat.valeur) } : null)),
      upsert: ecrire,
    },
    seoRedirection: { findMany: vi.fn(async () => []) },
    gscInspection: { findMany: inspections, findFirst: vi.fn(async () => null) },
    articleTranslation: { findMany: vi.fn(async () => corps) },
  };
  return {
    prisma: prisma as never,
    inspections,
    config: prisma.contentGenConfig.findUnique,
    ecrire,
    etat,
  };
};

describe("résultat figé à J+35", () => {
  const corps = [
    { articleId: "e", slug: "e", body: "neuf" },
    { articleId: "t", slug: "t", body: "texte" },
  ];
  const depart = () => ({
    essais: [
      essai([
        article("e", { fait: "enrichi", hashCorps: hashTexte("vieux") }),
        article("t", { groupe: "temoin", hashCorps: hashTexte("texte") }),
      ]),
    ],
  });
  const resultat = async (b: ReturnType<typeof base>, j: number) => {
    const r = await chargerEssai(b.prisma, ENV, jours(j));
    if (!r || r === "aucun") throw new Error("illisible");
    return r.resultat;
  };

  it("avant J+35 : rien n'est écrit, le résultat suit les textes", async () => {
    const lignes = corps.map((c) => ({ ...c }));
    const b = base(depart(), lignes);
    expect((await resultat(b, 34)).temoins).toMatchObject({ n: 1, sortis: 0 });
    lignes[1]!.body = "modifié";
    expect((await resultat(b, 34)).temoins).toMatchObject({ n: 0, sortis: 1 });
    expect(b.ecrire).not.toHaveBeenCalled();
  });
  it("à J+35 : figé une fois ; un témoin modifié ensuite ne change plus rien", async () => {
    const lignes = corps.map((c) => ({ ...c }));
    const b = base(depart(), lignes);
    const premier = await resultat(b, 35);
    expect(premier).toMatchObject({ definitif: true, figeLe: jours(35), temoins: { n: 1 } });
    lignes[1]!.body = "modifié";
    expect(await resultat(b, 60)).toEqual(premier);
    expect(b.ecrire).toHaveBeenCalledTimes(1);
  });
  it("écriture en panne : le résultat calculé s'affiche, non figé", async () => {
    const b = base(depart(), corps);
    b.ecrire.mockRejectedValueOnce(new Error("base"));
    expect(await resultat(b, 36)).toMatchObject({ definitif: true, figeLe: null });
  });
  it("mise à jour de Google connue après coup : « perturbé » l'emporte sur le résultat figé", async () => {
    const b = base(depart(), corps);
    await resultat(b, 35);
    const maj = [
      { id: "x", nature: "fond", libelle: "x", debut: "2027-01-20", fin: "2027-01-22" } as const,
    ];
    const r = await chargerEssai(b.prisma, ENV, jours(60), maj);
    expect(r).toMatchObject({ resultat: { verdict: "perturbe", temoins: { n: 1 } } });
  });
  it("résultat figé incompris : essai illisible, jamais écrasé", async () => {
    const e = { ...depart().essais[0]!, fige: { le: "x" } };
    const b = base({ essais: [e] }, corps);
    expect(await chargerEssai(b.prisma, ENV, jours(60))).toBeNull();
    expect(b.ecrire).not.toHaveBeenCalled();
  });
});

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
