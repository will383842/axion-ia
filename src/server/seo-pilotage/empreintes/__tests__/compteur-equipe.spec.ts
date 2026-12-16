import { describe, expect, it, vi } from "vitest";

import {
  compterGroupe,
  lireCompteursEquipe,
  semaineDe,
  tacheCompteurEquipe,
} from "../compteur-equipe";

const H = "https://axion-ia.com";
const plan = (...c: string[]) =>
  `<urlset>${c.map((x) => `<url><loc>${H}${x}</loc></url>`).join("")}</urlset>`;
const planImg = (...c: string[]) =>
  `<urlset>${c.map((x) => `<url><loc>${H}${x}</loc><image:image><image:loc>${H}/equipe/photo/a</image:loc></image:image></url>`).join("")}</urlset>`;

function deps(
  over: {
    xmlPlan?: string | null;
    xmlImg?: string | null;
    rows?: unknown[] | Error;
    fiches?: Array<{ slug: string; category: string }> | Error;
  } = {},
) {
  const upsert = vi.fn(async () => ({}));
  const rows = over.rows ?? [];
  return {
    upsert,
    d: {
      env: { SEO_EMPREINTES_ENABLED: "true" },
      maintenant: () => new Date("2026-12-14T10:00:00Z"),
      lireFiches:
        over.fiches instanceof Error
          ? vi.fn().mockRejectedValue(over.fiches)
          : vi.fn(async () => over.fiches ?? [{ slug: "b", category: "apporteur" }]),
      lireTexte: async (u: string) =>
        u.includes("images-equipe")
          ? over.xmlImg === undefined
            ? planImg("/fr/equipe/a")
            : over.xmlImg
          : over.xmlPlan === undefined
            ? plan("/fr/equipe", "/fr/equipe/a", "/fr/equipe/b")
            : over.xmlPlan,
      prisma: {
        contentGenConfig: { upsert },
        seoPageEmpreinte: {
          findMany:
            rows instanceof Error ? vi.fn().mockRejectedValue(rows) : vi.fn(async () => rows),
        },
      },
    } as never,
  };
}

describe("compterGroupe", () => {
  it("compte photo, empreinte et doublons (tolérés, comptés)", () => {
    const g = compterGroupe({
      pages: ["/a", "/b", "/c"],
      photos: new Set(["/a"]),
      empreintes: new Map([
        ["/a", "x"],
        ["/b", "x"],
        ["/c", "y"],
      ]),
    });
    expect(g).toEqual({
      pages: 3,
      avecPhoto: 1,
      avecEmpreinte: 3,
      pagesEnDoublon: 2,
      groupesDoublons: 1,
    });
  });
  it("source non lue : null, jamais zéro", () => {
    const g = compterGroupe({ pages: ["/a"], photos: null, empreintes: null });
    expect(g.avecPhoto).toBeNull();
    expect(g.pagesEnDoublon).toBeNull();
  });
});

describe("semaineDe", () => {
  it("semaine ISO AAAA-SNN", () => {
    expect(semaineDe(new Date("2026-12-14T10:00:00Z"))).toBe("2026-S51");
    expect(semaineDe(new Date("2027-01-01T10:00:00Z"))).toBe("2026-S53");
  });
});

describe("tacheCompteurEquipe", () => {
  it("interrupteur éteint : aucune lecture ni écriture", async () => {
    const { d, upsert } = deps();
    const r = await tacheCompteurEquipe({ ...(d as object), env: {} } as never);
    expect(r).toEqual({ issue: "saute", motif: "desactive" });
    expect(upsert).not.toHaveBeenCalled();
  });
  it("compte équipe (hub exclu) et apporteurs, couverture, nombres seulement", async () => {
    const { d, upsert } = deps({
      rows: [
        { chemin: "/fr/equipe/a", empreinte: "x" },
        { chemin: "/fr/equipe/b", empreinte: "x" },
      ],
    });
    const r = await tacheCompteurEquipe(d);
    if (r.issue !== "fait") throw new Error("attendu fait");
    // `b` est un apporteur (catégorie de la fiche) : ventilé hors du groupe équipe.
    expect(r.compteur.equipe).toMatchObject({ pages: 1, avecPhoto: 1, pagesEnDoublon: 0 });
    expect(r.compteur.apporteurs).toMatchObject({ pages: 1, avecPhoto: 0, avecEmpreinte: 1 });
    expect(r.compteur.couvertureImagesPct).toBe(100);
    const ecrit = JSON.stringify((upsert.mock.calls[0] as unknown as [object])[0]);
    expect(ecrit).not.toContain("/fr/equipe/a");
    expect(ecrit).not.toContain('"x"');
  });
  it("fiche inconnue de la liste (fondateur statique) : groupe équipe, jamais apporteurs", async () => {
    const { d } = deps({ fiches: [] });
    const r = await tacheCompteurEquipe(d);
    if (r.issue !== "fait") throw new Error("attendu fait");
    expect(r.compteur.equipe.pages).toBe(2);
    expect(r.compteur.apporteurs.pages).toBe(0);
  });
  it("liste des fiches illisible : rien d'écrit (relevé précédent gardé), issue visible", async () => {
    const { d, upsert } = deps({ fiches: new Error("base") });
    expect(await tacheCompteurEquipe(d)).toEqual({
      issue: "illisible",
      motif: "fiches_illisibles",
    });
    expect(upsert).not.toHaveBeenCalled();
  });
  it("plan des pages illisible : sauté, rien d'écrit", async () => {
    const { d, upsert } = deps({ xmlPlan: null });
    expect(await tacheCompteurEquipe(d)).toEqual({ issue: "saute", motif: "plan_illisible" });
    expect(upsert).not.toHaveBeenCalled();
  });
  it("plan d'images illisible ou table absente : null, pas zéro", async () => {
    const { d } = deps({ xmlImg: null, rows: Object.assign(new Error("x"), { code: "P2021" }) });
    const r = await tacheCompteurEquipe(d);
    if (r.issue !== "fait") throw new Error("attendu fait");
    expect(r.compteur.equipe.avecPhoto).toBeNull();
    expect(r.compteur.equipe.avecEmpreinte).toBeNull();
    expect(r.compteur.couvertureImagesPct).toBeNull();
  });
});

describe("lireCompteursEquipe", () => {
  it("lit, trie, ignore les lignes invalides ; base illisible = null", async () => {
    const g = { pages: 2, avecPhoto: 1, avecEmpreinte: 2, pagesEnDoublon: 0, groupesDoublons: 0 };
    const v = (s: string) => ({
      key: `seo:empreintes-equipe:${s}`,
      value: { calculeLe: "", equipe: g, apporteurs: g, couvertureImagesPct: 50 },
    });
    const r = await lireCompteursEquipe({
      contentGenConfig: {
        findMany: async () => [
          v("2026-S50"),
          v("2026-S51"),
          { key: "seo:empreintes-equipe:zz", value: {} },
        ],
      },
    } as never);
    expect(r!.map((x) => x.semaine)).toEqual(["2026-S51", "2026-S50"]);
    expect(
      await lireCompteursEquipe({
        contentGenConfig: { findMany: vi.fn().mockRejectedValue(new Error()) },
      } as never),
    ).toBeNull();
  });
});
