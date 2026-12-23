import { describe, expect, it, vi } from "vitest";

import {
  analyserPoidsPage,
  CLE_CONFIG_POIDS,
  defautPoidsOctets,
  POIDS_IMAGE_MAX,
  tacheControlePoids,
} from "../poids";

const defauts = (html: string) => analyserPoidsPage(html).defautsHtml.map((d) => d.defaut);
const img = (a = "") =>
  `<img src="/i/a.webp" alt="x" width="1200" height="600" srcset="/i/a.webp 1x" ${a}>`;

describe("P-images-4 : poids", () => {
  it("image de 3 Mo → défaut ; sous le plafond → rien ; inconnu → rien", () => {
    expect(defautPoidsOctets(3_000_000)).toBe("image_trop_lourde");
    expect(defautPoidsOctets(POIDS_IMAGE_MAX)).toBeNull();
    expect(defautPoidsOctets(null)).toBeNull();
  });
});

describe("P-images-4 : HTML", () => {
  it("LCP sans fetchpriority → défaut ; avec fetchpriority=high → rien", () => {
    expect(defauts(img())).toContain("lcp_sans_fetchpriority");
    expect(defauts(img('fetchPriority="high"'))).not.toContain("lcp_sans_fetchpriority");
  });
  it("lazy sur la première image → défaut ; lazy plus bas → rien", () => {
    expect(defauts(img('loading="lazy"'))).toContain("lazy_au_dessus_ligne");
    expect(defauts(`${img()}${img()}${img('loading="lazy"')}`)).not.toContain(
      "lazy_au_dessus_ligne",
    );
  });
  it("srcset absent d'une image large → défaut ; petite image ou SVG → rien", () => {
    expect(defauts('<img src="/i/a.webp" alt="x" width="1200" height="600">')).toContain(
      "srcset_absent",
    );
    expect(defauts('<img src="/i/a.webp" alt="x" width="100" height="60">')).not.toContain(
      "srcset_absent",
    );
    expect(defauts('<img src="/i/a.svg" alt="x" width="1200" height="600">')).toEqual([]);
  });
  it("largeur déclarée au-delà de tout écran → défaut", () => {
    expect(defauts(img().replace('width="1200"', 'width="4000"'))).toContain(
      "image_dimensions_excessives",
    );
  });
  it("<img> d'un <picture> dont une <source> porte un srcset : pas de « srcset absent »", () => {
    const html =
      '<picture><source type="image/avif" srcset="/i/p.avif 1920w, /i/p-sm.avif 384w">' +
      '<img src="/i/p.webp" alt="x" width="1200" height="600" fetchpriority="high"></picture>';
    expect(defauts(html)).not.toContain("srcset_absent");
    // une <img> large HORS du <picture> reste contrôlée
    expect(defauts(`${html}<img src="/i/b.webp" alt="x" width="1200" height="600">`)).toContain(
      "srcset_absent",
    );
  });
  it("entités HTML décodées : l'adresse /_next/image sondée porte un vrai « & »", () => {
    const html =
      '<img src="/_next/image?url=%2Fi%2Fa.webp&amp;w=3840&amp;q=75" alt="x" width="1200" height="600">';
    const [im] = analyserPoidsPage(html).images;
    expect(im?.src).toBe("/_next/image?url=%2Fi%2Fa.webp&w=3840&q=75");
  });
  it("préchargement responsive (imagesrcset, sans href) couvre le LCP /_next/image", () => {
    const html =
      '<link rel="preload" as="image" imagesrcset="/_next/image?url=%2Fi%2Fa.webp&amp;w=640&amp;q=75 640w, /_next/image?url=%2Fi%2Fa.webp&amp;w=3840&amp;q=75 3840w" imagesizes="100vw">' +
      '<img src="/_next/image?url=%2Fi%2Fa.webp&amp;w=3840&amp;q=75" srcset="x 1x" alt="x" width="1200" height="600">';
    expect(defauts(html)).not.toContain("lcp_sans_fetchpriority");
    const autre = html
      .replace(/%2Fi%2Fa\.webp/g, "%2Fi%2Fb.webp")
      .replace('src="/_next/image?url=%2Fi%2Fb.webp', 'src="/_next/image?url=%2Fi%2Fc.webp');
    expect(defauts(autre)).toContain("lcp_sans_fetchpriority");
  });
  it("préchargement de l'image couvre le LCP", () => {
    const html = `<link rel="preload" as="image" href="/i/a.webp">${img()}`;
    expect(defauts(html)).not.toContain("lcp_sans_fetchpriority");
  });
});

function prismaFactice(releves: string[]) {
  const store = new Map<string, unknown>();
  store.set("seo:images", {
    curseur: 0,
    releves: releves.map((chemin) => ({
      chemin,
      images: 1,
      defauts: {},
      defautsPage: [],
      type: "autre",
    })),
  });
  return {
    store,
    contentGenConfig: {
      findUnique: vi.fn(async ({ where }: { where: { key: string } }) =>
        store.has(where.key) ? { value: store.get(where.key) } : null,
      ),
      upsert: vi.fn(
        async ({ where, create }: { where: { key: string }; create: { value: unknown } }) => {
          store.set(where.key, create.value);
        },
      ),
    },
  };
}

describe("P-images-4 : tâche", () => {
  it("éteinte → saute sans rien lire", async () => {
    const p = prismaFactice(["/fr/a"]);
    const r = await tacheControlePoids({ prisma: p as never, env: {} });
    expect(r).toEqual({ issue: "saute", motif: "controle_images_eteint" });
    expect(p.contentGenConfig.findUnique).not.toHaveBeenCalled();
  });
  it("allumée → écrit l'instantané avec les défauts HTML et poids", async () => {
    const p = prismaFactice(["/fr/a"]);
    const r = await tacheControlePoids({
      prisma: p as never,
      env: { CONTROLE_IMAGES_ENABLED: "true" },
      lireTexte: async () => `<main>${img()}</main>`,
      octets: async () => 3_000_000,
      attendre: async () => undefined,
    });
    expect(r.issue).toBe("fait");
    const v = p.store.get(CLE_CONFIG_POIDS) as { parDefaut: Record<string, number> };
    expect(v.parDefaut["image_trop_lourde"]).toBe(1);
    expect(v.parDefaut["lcp_sans_fetchpriority"]).toBe(1);
  });
  it("page illisible partout → saute, rien écrit", async () => {
    const p = prismaFactice(["/fr/a"]);
    const r = await tacheControlePoids({
      prisma: p as never,
      env: { CONTROLE_IMAGES_ENABLED: "true" },
      lireTexte: async () => null,
      attendre: async () => undefined,
    });
    expect(r).toEqual({ issue: "saute", motif: "aucune_page_lue" });
    expect(p.contentGenConfig.upsert).not.toHaveBeenCalled();
  });
});
