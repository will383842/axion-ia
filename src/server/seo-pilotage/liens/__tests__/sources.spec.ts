import { describe, expect, it, vi } from "vitest";

import {
  CLE_CONFIG_CSV_LIENS,
  extraireLiensInternes,
  lireCsvDepose,
  lireGrapheInterneReel,
  lireLiensEntrantsBingReel,
} from "../sources";

describe("liens/sources — extraction des liens internes", () => {
  it("garde les liens internes, retire externes, ancres, mailto et doublons", () => {
    const html =
      '<a href="/fr/a">a</a><a href="https://axion-ia.com/fr/b?x=1#h">b</a>' +
      '<a href="https://externe.example/z">z</a><a href="mailto:x@y.z">m</a>' +
      '<a href="#haut">h</a><a href="/fr/a">a2</a><a href="//cdn.example/x">c</a>';
    expect(extraireLiensInternes(html)).toEqual(["/fr/a", "/fr/b"]);
  });
});

describe("liens/sources — graphe interne", () => {
  const prisma = (chemins: string[]) =>
    ({
      siteRoute: { findMany: vi.fn(async () => chemins.map((c) => ({ pathRendered: c }))) },
    }) as never;

  it("construit le graphe depuis les routes publiques et leur HTML", async () => {
    const r = await lireGrapheInterneReel({
      prisma: prisma(["/fr", "/fr/a"]),
      lireHtml: async (u) => (u.endsWith("/fr") ? '<a href="/fr/a">a</a>' : "<p>rien</p>"),
      attendre: async () => {},
    });
    expect(r).toEqual([
      { chemin: "/fr", liens: ["/fr/a"] },
      { chemin: "/fr/a", liens: [] },
    ]);
  });

  it("aucune route ou aucune page lisible → null (jamais un graphe vide)", async () => {
    expect(
      await lireGrapheInterneReel({
        prisma: prisma([]),
        lireHtml: async () => "x",
        attendre: async () => {},
      }),
    ).toBeNull();
    expect(
      await lireGrapheInterneReel({
        prisma: prisma(["/fr"]),
        lireHtml: async () => null,
        attendre: async () => {},
      }),
    ).toBeNull();
  });

  it("s'arrête au délai global et rend ce qui est lu", async () => {
    let t = 0;
    const r = await lireGrapheInterneReel({
      prisma: prisma(["/fr", "/fr/a", "/fr/b"]),
      lireHtml: async () => "<p/>",
      attendre: async () => {},
      horloge: () => (t += 400_000),
      delaiMaxMs: 500_000,
    });
    expect(r?.length).toBe(1);
  });
});

describe("liens/sources — CSV déposé", () => {
  const prisma = (value: unknown) =>
    ({
      contentGenConfig: {
        findUnique: vi.fn(async ({ where }: { where: { key: string } }) =>
          value === undefined ? null : { key: where.key, value },
        ),
      },
    }) as never;

  it("lit une chaîne ou { csv } sous la clé dédiée", async () => {
    expect(await lireCsvDepose({ prisma: prisma("a,b\n1,2") })).toBe("a,b\n1,2");
    expect(await lireCsvDepose({ prisma: prisma({ csv: "a,b" }) })).toBe("a,b");
    expect(CLE_CONFIG_CSV_LIENS).toBe("seo_liens_csv_gsc");
  });
  it("rien de déposé ou valeur illisible → null", async () => {
    expect(await lireCsvDepose({ prisma: prisma(undefined) })).toBeNull();
    expect(await lireCsvDepose({ prisma: prisma(42) })).toBeNull();
    expect(await lireCsvDepose({ prisma: prisma("   ") })).toBeNull();
  });
});

describe("liens/sources — liens entrants Bing", () => {
  it("convertit les URL en chemins, ignore les autres hôtes", async () => {
    const r = await lireLiensEntrantsBingReel({
      lire: async () => [
        { url: "https://axion-ia.com/fr/a", liens: 4 },
        { url: "https://autre.example/x", liens: 9 },
      ],
    });
    expect(r).toEqual([{ page: "/fr/a", liens: 4 }]);
  });
  it("source indisponible → null", async () => {
    expect(await lireLiensEntrantsBingReel({ lire: async () => null })).toBeNull();
  });
});
