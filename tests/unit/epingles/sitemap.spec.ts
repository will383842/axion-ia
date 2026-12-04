/**
 * Lot S-4 (plan § 4.2) : la branche « épingles » de `sitemaps/images-fr.xml`.
 *
 * Fonction pure `entreesEpinglesSitemap` + route. Ce que le plan exige : un seul `<url>` par page,
 * exactement les images affichées (8 au plus), licence selon la source (le tiers d'abord), pas
 * de doublon avec `sitemap-images-services.xml`, pages 301 exclues, rien tant que l'interrupteur
 * est éteint ni au build.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ligneMaison, ligneTiers, ligneWilliams } from "./fixtures-affichage";
import { entreesEpinglesSitemap } from "../../../src/server/epingles/sitemap";

const CHEMIN = "/fr/secteurs/btp_immobilier";
const CC = "https://creativecommons.org/licenses/by/4.0/";
const UNSPLASH = "https://unsplash.com/license";

const ligne = (n: number, sur: Parameters<typeof ligneMaison>[0] = {}) => {
  const base = ligneMaison();
  const id = `0b8e1c2d-1111-4222-8333-${String(n).padStart(12, "0")}`;
  return ligneMaison({
    visuelId: `vis_${String(n).padStart(8, "0")}`,
    recueLe: new Date(Date.UTC(2026, 11, 1, 10, n)),
    imageAsset: { ...base.imageAsset, id, slug: `ia-btp-${n}-${id.slice(0, 8)}` },
    ...sur,
  });
};

describe("entreesEpinglesSitemap : regroupement", () => {
  it("un seul <url> par page, avec toutes ses images", () => {
    const e = entreesEpinglesSitemap([ligne(1), ligne(2), ligne(3, { chemin: "/fr/roi" })]);
    expect(e.map((x) => x.chemin).sort()).toEqual([CHEMIN, "/fr/roi"].sort());
    expect(e.find((x) => x.chemin === CHEMIN)?.images).toHaveLength(2);
  });

  it("au plus 8 images par page, les 8 plus récentes (comme la page)", () => {
    const lignes = Array.from({ length: 11 }, (_, i) => ligne(i + 1));
    const [page] = entreesEpinglesSitemap(lignes);
    expect(page?.images).toHaveLength(8);
    expect(page?.images[0]?.loc).toContain("0b8e1c2d-1111-4222-8333-000000000011");
    expect(page?.images.some((i) => i.loc.includes("000000000001/"))).toBe(false);
  });

  it("title = légende, caption = texte alternatif, loc = la src de la page", () => {
    const [page] = entreesEpinglesSitemap([ligne(1)]);
    const i = page!.images[0]!;
    expect(i.title).toBe("Chiffrer un chantier sans y passer la soirée");
    expect(i.caption).toMatch(/^Infographie verticale/);
    expect(i.loc).toMatch(/^https?:\/\/[^/]+\/image-bank\/.+-md\.webp\?v=bbbbbbbbbbbb$/);
  });
});

describe("entreesEpinglesSitemap : licence selon la source", () => {
  it("image maison sans personne : CC BY 4.0", () => {
    expect(entreesEpinglesSitemap([ligne(1)])[0]!.images[0]!.license).toBe(CC);
  });

  it("photo de Williams : la page de licence du site, jamais CC BY", () => {
    const l = entreesEpinglesSitemap([ligne(1, ligneWilliams())])[0]!.images[0]!.license;
    expect(l).toMatch(/\/fr\/mentions-legales#licence-des-images$/);
    expect(l).not.toBe(CC);
  });

  it("image de tiers : Unsplash", () => {
    expect(entreesEpinglesSitemap([ligneTiers()])[0]!.images[0]!.license).toBe(UNSPLASH);
  });

  it("le tiers est prioritaire : photo Unsplash où Williams apparaît = Unsplash", () => {
    const l = entreesEpinglesSitemap([ligneTiers({ personne: "williams" })])[0]!.images[0]!.license;
    expect(l).toBe(UNSPLASH);
  });

  it("licence inconnue : jamais CC BY par défaut", () => {
    const base = ligneMaison();
    const l = ligneMaison({ imageAsset: { ...base.imageAsset, licenseType: "autre" } });
    expect(entreesEpinglesSitemap([l])[0]!.images[0]!.license).not.toBe(CC);
  });

  it("crédit de tiers incomplet : l'image n'est pas déclarée (comme sur la page)", () => {
    const base = ligneTiers();
    const l = ligneTiers({ imageAsset: { ...base.imageAsset, photographerName: null } });
    expect(entreesEpinglesSitemap([l])).toEqual([]);
  });
});

describe("entreesEpinglesSitemap : ce qui n'est jamais déclaré", () => {
  it("page hors liste fermée", () => {
    expect(entreesEpinglesSitemap([ligne(1, { chemin: "/fr/contact" })])).toEqual([]);
  });

  it("page 301 (croisée secteur × prestation, #2694)", () => {
    const croisee = "/fr/secteurs/btp_immobilier/comptabilite_finance";
    expect(entreesEpinglesSitemap([ligne(1, { chemin: croisee })])).toEqual([]);
  });

  it("type autre qu'épingle", () => {
    expect(entreesEpinglesSitemap([ligne(1, { type: "story" })])).toEqual([]);
  });

  it("pas de doublon avec sitemap-images-services.xml (même image:loc)", () => {
    const loc = entreesEpinglesSitemap([ligne(1)])[0]!.images[0]!.loc;
    const e = entreesEpinglesSitemap([ligne(1), ligne(2)], { dejaDeclarees: new Set([loc]) });
    expect(e[0]!.images.map((i) => i.loc)).not.toContain(loc);
    expect(e[0]!.images).toHaveLength(1);
    // Une page dont toutes les images sont déjà déclarées n'a plus de <url>.
    expect(entreesEpinglesSitemap([ligne(1)], { dejaDeclarees: new Set([loc]) })).toEqual([]);
  });
});

// ── La route ────────────────────────────────────────────────────────────────────────────────
const epingleFindMany = vi.fn();
const imageFindMany = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: { findMany: imageFindMany },
    epingleSurPage: { findMany: epingleFindMany },
  },
}));
vi.mock("@/lib/seo", () => ({ SITE_URL: "https://axion-ia.com" }));

async function xml(): Promise<string> {
  const { GET } = await import("@/app/sitemaps/images-fr.xml/route");
  return (await GET()).text();
}

describe("images-fr.xml : la branche épingles", () => {
  beforeEach(() => {
    vi.resetModules();
    epingleFindMany.mockReset().mockResolvedValue([ligne(1), ligneTiers({ chemin: "/fr/roi" })]);
    imageFindMany.mockReset().mockResolvedValue([]);
    vi.stubEnv("DATABASE_URL", "postgresql://u:p@db.interne:5432/axion");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("interrupteur éteint (défaut) : aucune lecture des épingles, aucun bloc", async () => {
    const x = await xml();
    expect(epingleFindMany).not.toHaveBeenCalled();
    expect(x).not.toContain("/image-bank/");
    expect(x).not.toContain("<image:license>");
  });

  it("base bouchon du build : aucune lecture des épingles", async () => {
    vi.stubEnv("EPINGLES_SUR_PAGES_ENABLED", "true");
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    await xml();
    expect(epingleFindMany).not.toHaveBeenCalled();
  });

  it("interrupteur allumé : un <url> par page avec title, caption et license", async () => {
    vi.stubEnv("EPINGLES_SUR_PAGES_ENABLED", "true");
    const x = await xml();
    expect(x).toContain(`<loc>https://axion-ia.com${CHEMIN}</loc>`);
    expect(x).toContain("<loc>https://axion-ia.com/fr/roi</loc>");
    expect(x).toContain(`<image:license>${CC}</image:license>`);
    expect(x).toContain(`<image:license>${UNSPLASH}</image:license>`);
    expect(x).toContain("<image:title>Chiffrer un chantier sans y passer la soirée</image:title>");
    expect(x.match(/<image:caption>/g)).toHaveLength(2);
  });

  it("une lecture en erreur ne casse pas le plan de la galerie", async () => {
    vi.stubEnv("EPINGLES_SUR_PAGES_ENABLED", "true");
    epingleFindMany.mockRejectedValue(new Error("P2021"));
    const x = await xml();
    expect(x).toContain("<urlset");
    expect(x).toContain("/fr/galerie");
  });

  it("n'ajoute aucune balise dépréciée aux images de la galerie", async () => {
    vi.stubEnv("EPINGLES_SUR_PAGES_ENABLED", "true");
    epingleFindMany.mockResolvedValue([]);
    const x = await xml();
    expect(x).not.toContain("<image:title>");
  });
});
