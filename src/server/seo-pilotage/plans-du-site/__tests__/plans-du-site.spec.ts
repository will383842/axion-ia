import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { SITEMAP_CHUNK_SIZE } from "@/server/image-bank/constants";
import {
  PLAFONDS_INTERNES,
  compterPlan,
  dateAvant80,
  evaluer,
  messagePalier,
  palierDe,
  type Releve,
} from "../mesure";

type Alerte = { titre: string; detail: string; cle: string };
import { plansDuSiteActif, tachePlansDuSite } from "../tache";

const ENV = { SEO_PLANS_DU_SITE_ENABLED: "true", CONTENT_PILOTAGE_SEO: "true" };

describe("palierDe / evaluer", () => {
  it("paliers à 60 % et 80 %", () => {
    expect(palierDe(0.59)).toBe("ok");
    expect(palierDe(0.6)).toBe("attention");
    expect(palierDe(0.8)).toBe("urgent");
  });
  it("retient le plafond interne du plan, plus bas que celui de Google", () => {
    const e = evaluer({ urls: 750, octets: 1000, imagesMax: 0 }, "/sitemap-images-blog.xml");
    expect(e.limite.source).toBe("interne");
    expect(e.limite.id).toBe("urls");
    expect(e.part).toBeCloseTo(0.75);
    expect(e.palier).toBe("attention");
  });
  it("sans plafond interne, seules les limites de Google comptent", () => {
    expect(evaluer({ urls: 1_000, octets: 10, imagesMax: 0 }, "/sitemap/x.xml").palier).toBe("ok");
    expect(evaluer({ urls: 10, octets: 1000, imagesMax: 700 }).limite.id).toBe("images");
    expect(evaluer({ urls: 10, octets: 38 * 1024 * 1024, imagesMax: 1 }).limite.id).toBe("octets");
  });
  it("signale la coupe quand le plafond interne est atteint", () => {
    const e = evaluer({ urls: 1_000, octets: 10, imagesMax: 0 }, "/sitemaps/images-fr.xml");
    expect(messagePalier("/sitemaps/images-fr.xml", e, null).detail).toContain(
      "plafond est atteint",
    );
  });
  it("la table suit les constantes du code", () => {
    const lire = (fichier: string, nom: string): number => {
      const m = readFileSync(fichier, "utf8").match(new RegExp(`const ${nom} = ([0-9_]+);`));
      return Number(m?.[1]?.replace(/_/g, ""));
    };
    expect(PLAFONDS_INTERNES).toEqual({
      "/sitemap-images-blog.xml": lire("src/app/sitemap-images-blog.xml/route.ts", "MAX_URLS"),
      "/sitemaps/images-fr.xml": SITEMAP_CHUNK_SIZE,
      "/sitemap-news-evergreen.xml": lire(
        "src/app/sitemap-news-evergreen.xml/route.ts",
        "MAX_URLS",
      ),
      "/sitemap-news.xml": lire("src/app/sitemap-news.xml/route.ts", "NEWS_SITEMAP_MAX_URLS"),
      "/sitemap-blog.xml": lire("src/app/sitemap.ts", "BLOG_SITEMAP_MAX_URLS"),
      "/sitemap-knowledge.xml": lire(
        "src/app/sitemap-knowledge.xml/route.ts",
        "KB_SITEMAP_MAX_URLS",
      ),
    });
  });
});

describe("compterPlan", () => {
  it("compte les adresses et le maximum d'images par page", () => {
    const xml = `<urlset><url><loc>https://exemple.test/a</loc><image:image><image:loc>x</image:loc></image:image><image:image><image:loc>y</image:loc></image:image></url><url><loc>https://exemple.test/b</loc></url></urlset>`;
    expect(compterPlan(xml)).toEqual({ urls: 2, imagesMax: 2 });
  });
});

describe("dateAvant80", () => {
  const serie = (n: number, depart: number, pas: number): Releve[] =>
    Array.from({ length: n }, (_, i) => ({
      jour: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
      part: depart + pas * i,
    }));
  it("extrapole une croissance linéaire", () => {
    // 0,50 + 0,01 par jour sur 10 jours → 0,59 ; 80 % atteint 21 jours plus tard (le 31 janvier).
    expect(dateAvant80(serie(10, 0.5, 0.01))).toBe("2026-01-31");
  });
  it("pas d'estimation : trop peu de relevés, plan stable, en baisse ou déjà à 80 %", () => {
    expect(dateAvant80(serie(3, 0.5, 0.01))).toBeNull();
    expect(dateAvant80(serie(10, 0.5, 0))).toBeNull();
    expect(dateAvant80(serie(10, 0.5, -0.01))).toBeNull();
    expect(dateAvant80(serie(10, 0.8, 0.01))).toBeNull();
  });
  it("croissance trop lente : au-delà de l'horizon, rien", () => {
    expect(dateAvant80(serie(10, 0.1, 0.00001))).toBeNull();
  });
});

describe("messagePalier", () => {
  it("ne contient que le plan, des nombres et la date", () => {
    const e = evaluer({ urls: 44_000, octets: 10, imagesMax: 0 });
    const m = messagePalier("/sitemaps/exemple.xml", e, "2027-03-01");
    expect(m.titre).toContain("88 %");
    expect(m.detail).toContain("2027-03-01");
  });
});

function fabrique(urls: number, jour = "2026-12-16") {
  const lignes = Array.from(
    { length: urls },
    (_, i) => `<url><loc>https://exemple.test/p${i}</loc></url>`,
  );
  const sousPlan = `<urlset>${lignes.join("")}</urlset>`;
  const index = `<sitemapindex><sitemap><loc>https://exemple.test/sitemaps/a.xml</loc></sitemap></sitemapindex>`;
  const fetchImpl = vi.fn(async (u: string | URL | Request) => {
    const url = String(u);
    return new Response(url.endsWith("sitemap-index.xml") ? index : sousPlan, { status: 200 });
  }) as unknown as typeof fetch;
  let stocke: unknown = null;
  const prisma = {
    contentGenConfig: {
      findUnique: vi.fn(async () => (stocke ? { value: stocke } : null)),
      upsert: vi.fn(async (a: { create: { value: unknown } }) => {
        stocke = a.create.value;
        return {};
      }),
    },
  } as never;
  return {
    fetchImpl,
    prisma,
    maintenant: () => new Date(`${jour}T10:00:00Z`),
    stocke: () => stocke,
  };
}

describe("tachePlansDuSite", () => {
  it("éteinte par défaut", async () => {
    expect(plansDuSiteActif({})).toBe(false);
    expect(plansDuSiteActif({ SEO_PLANS_DU_SITE_ENABLED: "true" })).toBe(false);
    expect(
      plansDuSiteActif({ SEO_PLANS_DU_SITE_ENABLED: "TRUE", CONTENT_PILOTAGE_SEO: "true" }),
    ).toBe(false);
    const f = fabrique(1);
    expect(await tachePlansDuSite({ ...f, env: {} })).toEqual({ issue: "saute", motif: "eteint" });
    expect(f.fetchImpl).not.toHaveBeenCalled();
  });
  it("alerte au franchissement de 60 % puis de 80 %, une fois par palier", async () => {
    const alerter = vi.fn(async (_a: Alerte) => true);
    const f = fabrique(32_500); // 32 500 / 50 000 = 65 %
    const r = await tachePlansDuSite({ ...f, env: ENV, base: "https://exemple.test", alerter });
    expect(r).toEqual({ issue: "fait", plans: 1, alertes: 1 });
    expect(alerter.mock.calls[0]![0].cle).toBe("seo-plans-du-site:/sitemaps/a.xml:attention");
    // Même jour : saute.
    expect(
      await tachePlansDuSite({ ...f, env: ENV, base: "https://exemple.test", alerter }),
    ).toEqual({
      issue: "saute",
      motif: "deja_fait",
    });
    // Lendemain, même palier : pas de nouvelle alerte.
    const f2 = { ...f, maintenant: () => new Date("2026-12-17T10:00:00Z") };
    const r2 = await tachePlansDuSite({ ...f2, env: ENV, base: "https://exemple.test", alerter });
    expect(r2).toMatchObject({ issue: "fait", alertes: 0 });
    expect(alerter).toHaveBeenCalledTimes(1);
  });
  it("plan sous 60 % : aucune alerte", async () => {
    const alerter = vi.fn(async (_a: Alerte) => true);
    const f = fabrique(100);
    const r = await tachePlansDuSite({ ...f, env: ENV, base: "https://exemple.test", alerter });
    expect(r).toEqual({ issue: "fait", plans: 1, alertes: 0 });
    expect(alerter).not.toHaveBeenCalled();
  });
  it("index illisible : saute sans rien écrire", async () => {
    const f = fabrique(1);
    const fetchImpl = vi.fn(
      async () => new Response("", { status: 500 }),
    ) as unknown as typeof fetch;
    expect(await tachePlansDuSite({ ...f, fetchImpl, env: ENV })).toEqual({
      issue: "saute",
      motif: "index_illisible",
    });
  });
});
