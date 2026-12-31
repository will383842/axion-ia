import { describe, expect, it } from "vitest";

import {
  declarationsGalerie,
  declarationsRetraits,
  depuisRegles,
  fusionner,
} from "../declarations";
import { sondeRedirectionsDeclarees } from "../sonde";

type Rep = { s: number; loc?: string; corps?: string; h?: Record<string, string> };

function faux(table: Record<string, Rep>): typeof fetch {
  return (async (url: string) => {
    const r = table[new URL(url).pathname];
    if (!r) return new Response("", { status: 404 });
    const h = new Headers(r.h ?? {});
    if (r.loc) h.set("location", r.loc);
    return new Response(r.corps ?? "", { status: r.s, headers: h });
  }) as unknown as typeof fetch;
}

const decl = (source: string, destination: string, statut: 301 | 302 = 301) => ({
  sondables: [{ source, destination, statut, origine: "test" } as const],
  nonSondees: 0,
});

const sonde = (table: Record<string, Rep>, d = decl("/ancien", "/fr/nouveau")) =>
  sondeRedirectionsDeclarees({ fetcher: faux(table), hote: "exemple.test", declarations: d });

describe("R8 · redirections déclarées", () => {
  it("1 saut vers une cible 200 indexable : ok", async () => {
    const r = await sonde({ "/ancien": { s: 301, loc: "/fr/nouveau" }, "/fr/nouveau": { s: 200 } });
    expect(r).toMatchObject({ statut: "ok", controlees: 1, ecarts: [] });
  });

  it("429 (débit limité), sur la source ou la cible : non lue, jamais un écart", async () => {
    const d = {
      sondables: [
        { source: "/a", destination: "/fr/x", statut: 301, origine: "test" } as const,
        { source: "/b", destination: "/fr/y", statut: 301, origine: "test" } as const,
        { source: "/c", destination: "/fr/z", statut: 301, origine: "test" } as const,
      ],
      nonSondees: 0,
    };
    const r = await sonde(
      {
        "/a": { s: 429 },
        "/b": { s: 301, loc: "/fr/y" },
        "/fr/y": { s: 429 },
        "/c": { s: 301, loc: "/fr/z" },
        "/fr/z": { s: 200 },
      },
      d,
    );
    expect(r).toMatchObject({ statut: "ok", nonLues: 2, ecarts: [] });
  });

  it("chaîne à 2 sauts : alerte « chaine »", async () => {
    const r = await sonde({
      "/ancien": { s: 301, loc: "/fr/nouveau" },
      "/fr/nouveau": { s: 301, loc: "/fr/final" },
    });
    expect(r).toMatchObject({
      statut: "signale",
      ecarts: [{ source: "/ancien", motif: "chaine" }],
    });
  });

  it("cible noindex (en-tête ou balise) : « cible_noindex »", async () => {
    const a = await sonde({
      "/ancien": { s: 301, loc: "/fr/nouveau" },
      "/fr/nouveau": { s: 200, h: { "x-robots-tag": "noindex" } },
    });
    const b = await sonde({
      "/ancien": { s: 301, loc: "/fr/nouveau" },
      "/fr/nouveau": { s: 200, corps: '<meta name="robots" content="noindex,follow">' },
    });
    for (const r of [a, b]) expect(r).toMatchObject({ ecarts: [{ motif: "cible_noindex" }] });
  });

  it("directives exactes : « max-image-preview:none » n'est pas un noindex ; meta « none » contenu d'abord en est un", async () => {
    const a = await sonde({
      "/ancien": { s: 301, loc: "/fr/nouveau" },
      "/fr/nouveau": { s: 200, h: { "x-robots-tag": "max-image-preview:none" } },
    });
    expect(a).toMatchObject({ statut: "ok", ecarts: [] });
    const b = await sonde({
      "/ancien": { s: 301, loc: "/fr/nouveau" },
      "/fr/nouveau": { s: 200, corps: '<meta content="none" name="googlebot">' },
    });
    expect(b).toMatchObject({ ecarts: [{ motif: "cible_noindex" }] });
  });

  it("même chemin sur un autre hôte : « destination » ; en http : second saut, « chaine »", async () => {
    const cas = [
      ["https://ailleurs.test/fr/nouveau", "destination"],
      ["http://exemple.test/fr/nouveau", "chaine"],
    ] as const;
    for (const [loc, motif] of cas) {
      const r = await sonde({ "/ancien": { s: 301, loc }, "/fr/nouveau": { s: 200 } });
      expect(r).toMatchObject({ ecarts: [{ motif }] });
    }
  });

  it("302 au lieu du 301 déclaré, mauvaise destination, source encore servie, cible 404", async () => {
    expect(await sonde({ "/ancien": { s: 302, loc: "/fr/nouveau" } })).toMatchObject({
      ecarts: [{ motif: "statut" }],
    });
    expect(await sonde({ "/ancien": { s: 301, loc: "/fr/autre" } })).toMatchObject({
      ecarts: [{ motif: "destination" }],
    });
    expect(await sonde({ "/ancien": { s: 200 } })).toMatchObject({
      ecarts: [{ motif: "non_appliquee" }],
    });
    expect(await sonde({ "/ancien": { s: 301, loc: "/fr/nouveau" } })).toMatchObject({
      ecarts: [{ motif: "cible_absente" }],
    });
  });

  it("un 5xx n'est jamais compté comme conforme : tout illisible → indisponible", async () => {
    const r = await sonde({ "/ancien": { s: 503 } });
    expect(r).toEqual({ statut: "indisponible", motif: "aucune_lecture" });
  });

  it("aucune déclaration : indisponible, jamais « ok »", async () => {
    const r = await sonde({}, { sondables: [], nonSondees: 3 });
    expect(r.statut).toBe("indisponible");
  });
});

describe("R8 · déclarations", () => {
  it("ne garde que les sources à chemin exact, sans condition", () => {
    const d = depuisRegles(
      [
        { source: "/a", destination: "/b", statusCode: 301 },
        { source: "/:locale(fr|en)/a", destination: "/:locale/b", statusCode: 301 },
        { source: "/c", destination: "/d", permanent: true },
        { source: "/e", destination: "/f", statusCode: 301, has: [{ type: "host" }] },
        { source: "/g", destination: "https://ailleurs.test", statusCode: 301 },
      ],
      "next",
    );
    expect(d.sondables.map((x) => [x.source, x.statut])).toEqual([
      ["/a", 301],
      ["/c", 308],
    ]);
    expect(d.nonSondees).toBe(3);
  });

  it("fusionner dédoublonne par source", () => {
    const a = depuisRegles([{ source: "/a", destination: "/b", statusCode: 301 }], "x");
    expect(fusionner(a, a).sondables).toHaveLength(1);
  });
});

describe("pages retirées", () => {
  it("déclare les adresses retirées en 301, sans doublon ni motif", () => {
    const { sondables } = declarationsRetraits();
    const sources = sondables.map((d) => d.source);
    expect(sources).toContain("/fr/pour/eti");
    expect(sources).toContain("/fr/audit/strategique-eti");
    expect(new Set(sources).size).toBe(sources.length);
    expect(sources.every((s) => s.startsWith("/") && !/[:*(]/.test(s))).toBe(true);
    expect(sondables.every((d) => d.statut === 301)).toBe(true);
  });
});

describe("R8 · destinations en noindex voulues (liste fermée)", () => {
  const cible = { s: 200, h: { "x-robots-tag": "noindex" } };
  const essai = (source: string) =>
    sonde(
      { [source]: { s: 301, loc: "/fr/nouveau" }, "/fr/nouveau": cible },
      decl(source, "/fr/nouveau"),
    );

  it("adresses nommées, et anciennes images de galerie des tables : pas d'écart", async () => {
    const galerie = declarationsGalerie().sondables[0]!.source;
    for (const source of [
      "/facebook/merci",
      "/apporteur-affaires/merci",
      "/fr/appel/tour-de-france-ia",
      galerie,
    ]) {
      expect(await essai(source)).toMatchObject({ statut: "ok" });
    }
  });

  it("hors liste : toujours un écart", async () => {
    for (const source of ["/facebook/merci-bis", "/fr/galerie/image-inventee"]) {
      expect(await essai(source)).toMatchObject({ ecarts: [{ source, motif: "cible_noindex" }] });
    }
  });
});
