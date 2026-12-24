import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

import { agreger, releverChemin } from "../agregat";
import { analyserPage, extraireSitemapImages, type DefautImage } from "../analyse";
import { CLE_CONFIG_IMAGES, lireInstantane, tacheControleImages } from "../tache";

const ALT_BON = "Une équipe forme des dirigeants à l'intelligence artificielle";

function img(o: { src?: string; alt?: string | null; dim?: boolean; extra?: string }): string {
  const alt = o.alt === null ? "" : ` alt="${o.alt ?? ALT_BON}"`;
  const dim = o.dim === false ? "" : ' width="800" height="600"';
  return `<img src="${o.src ?? "/img/a.webp"}"${alt}${dim}${o.extra ?? ""}>`;
}
const ld = (o: object) =>
  `<script type="application/ld+json">${JSON.stringify({ "@type": "ImageObject", ...o })}</script>`;
const COMPLET = {
  contentUrl: "https://axion-ia.com/img/a.webp",
  caption: "Légende",
  license: "https://axion-ia.com/licence",
  acquireLicensePage: "https://axion-ia.com/galerie/a",
  creditText: "Axion-IA",
  copyrightNotice: "© Axion-IA",
};
const page = (corps: string, og = '<meta property="og:image" content="/og.png">') =>
  `<html><head>${og}</head><body>${corps}</body></html>`;
const defautsDe = (html: string): readonly DefautImage[] => analyserPage(html).images[0]!.defauts;

describe("image faite par IA : absence de licence voulue", () => {
  const sansLicence = (src: string) =>
    defautsDe(page(img({ src }) + ld({ contentUrl: src, creditText: "Axion-IA.com" })));
  const LICENCE = ["licence_absente", "licence_page_absente", "copyright_absent"] as const;

  it.each([
    "/images/axion-ia-home-bandeau-team.webp?v=abc",
    "/images/axion-ia-home-bandeau-team-thumb.webp",
    "/_next/image?url=%2Fimages%2Faxion-ia-home-bandeau-team.webp&w=640&q=75",
    "/illustrations/formations/salle-formation-ia-entreprise-sur-site.avif",
  ])("%s : ni licence, ni page de licence, ni © signalés", (src) => {
    const d = sansLicence(src);
    for (const code of LICENCE) expect(d).not.toContain(code);
    expect(d).not.toContain("imageobject_absent");
  });

  it("une autre image sans licence reste signalée, et le crédit reste exigé", () => {
    const d = sansLicence("/images/axion-ia-une-image-ordinaire.webp");
    for (const code of LICENCE) expect(d).toContain(code);
    expect(
      defautsDe(
        page(
          img({ src: "/images/axion-ia-home-bandeau-team.webp" }) +
            ld({ contentUrl: "/images/axion-ia-home-bandeau-team.webp" }),
        ),
      ),
    ).toContain("auteur_absent");
  });
});

describe("analyse d'une page : chaque défaut est détecté", () => {
  it("image saine : aucun défaut", () => {
    const html = page(`<figure>${img({})}<figcaption>Légende</figcaption></figure>${ld(COMPLET)}`);
    expect(defautsDe(html)).toEqual([]);
  });
  it("alt absent", () =>
    expect(defautsDe(page(`<img src="/a.webp" width="1" height="1">`))).toContain("alt_absent"));
  it("alt vide", () => expect(defautsDe(page(img({ alt: "" })))).toContain("alt_vide"));
  it("alt trop court (< 5 mots)", () =>
    expect(defautsDe(page(img({ alt: "Une photo de bureau" })))).toContain("alt_trop_court"));
  it("alt trop long (> 125 caractères)", () =>
    expect(defautsDe(page(img({ alt: "mot ".repeat(40).trim() })))).toContain("alt_trop_long"));
  it("alt identique au nom de fichier", () => {
    expect(defautsDe(page(img({ src: "/img/photo-equipe.webp", alt: "photo equipe" })))).toContain(
      "alt_nom_fichier",
    );
    expect(defautsDe(page(img({ src: "/img/x.webp", alt: "x.webp" })))).toContain(
      "alt_nom_fichier",
    );
  });
  it("alt dupliqué sur la même page", () => {
    const a = analyserPage(page(img({ src: "/a.webp" }) + img({ src: "/b.webp" })));
    expect(a.images.every((i) => i.defauts.includes("alt_duplique"))).toBe(true);
  });
  it("légende absente, sinon présente via figcaption ou caption JSON-LD", () => {
    expect(defautsDe(page(img({})))).toContain("legende_absente");
    expect(defautsDe(page(`<figure>${img({})}<figcaption>L</figcaption></figure>`))).not.toContain(
      "legende_absente",
    );
    expect(defautsDe(page(img({}) + ld(COMPLET)))).not.toContain("legende_absente");
  });
  it("ImageObject absent", () => expect(defautsDe(page(img({})))).toContain("imageobject_absent"));
  it.each([
    ["license", "licence_absente"],
    ["acquireLicensePage", "licence_page_absente"],
    ["creditText", "auteur_absent"],
    ["copyrightNotice", "copyright_absent"],
  ] as const)("ImageObject sans %s", (cle, code) => {
    const { [cle]: _retire, ...reste } = COMPLET;
    void _retire;
    expect(defautsDe(page(img({}) + ld(reste)))).toContain(code);
  });
  it("dimensions absentes et format non moderne", () => {
    expect(defautsDe(page(img({ dim: false })))).toContain("dimensions_absentes");
    expect(defautsDe(page(img({ src: "/a.jpg" })))).toContain("format_non_moderne");
    expect(defautsDe(page(img({ src: "/a.avif" })))).not.toContain("format_non_moderne");
  });
  it("le fichier réel d'un /_next/image est lu dans le paramètre url", () => {
    const a = analyserPage(
      page(img({ src: "/_next/image?url=%2Fimg%2Fphoto.png&w=640", alt: "photo" })),
    );
    expect(a.images[0]!.fichier).toBe("photo.png");
  });
  it("une image décorative (aria-hidden, alt vide) est écartée", () => {
    expect(analyserPage(page(`<img src="/d.webp" alt="" aria-hidden="true">`)).images).toHaveLength(
      0,
    );
  });
  it("og:image absente / présente", () => {
    expect(analyserPage(page(img({}), "")).ogImage).toBeNull();
    expect(analyserPage(page(img({}))).ogImage).toBe("/og.png");
  });
  it("sitemap : pages et nombre d'images, chemins seulement", () => {
    const xml = `<urlset><url><loc>https://axion-ia.com/fr/galerie</loc><image:image><image:loc>https://x/1.webp</image:loc></image:image></url></urlset>`;
    expect(extraireSitemapImages(xml)).toEqual([{ chemin: "/fr/galerie", images: 1 }]);
  });
});

describe("agrégat et alerte", () => {
  const sans = { defauts: ["alt_absent"] as DefautImage[] };
  const bon = { defauts: [] as DefautImage[] };
  it("alerte si plus de 10 % d'un type n'ont pas d'alt ; le témoin rougit", () => {
    const trop = agreger([releverChemin("/fr/blog/a", [sans, ...Array(8).fill(bon)], [])]);
    expect(trop.typesEnAlerte).toEqual(["article"]); // 1/9 > 10 %
    const pile = agreger([releverChemin("/fr/blog/a", [sans, ...Array(9).fill(bon)], [])]);
    expect(pile.typesEnAlerte).toEqual([]); // 1/10 = 10 %, pas plus
  });
  it("un type sans image n'a pas de part (null, jamais 0)", () => {
    const a = agreger([releverChemin("/fr/blog/a", [], [])]);
    expect(a.parType[0]!.partAltManquante).toBeNull();
    expect(a.parType[0]!.alerte).toBe(false);
  });
  it("pires pages bornées, triées, et défauts de page comptés", () => {
    const r = Array.from({ length: 30 }, (_, i) =>
      releverChemin(
        `/fr/blog/p${i}`,
        [{ defauts: Array(i % 5 === 0 ? 0 : 1).fill("alt_absent") }],
        i === 3 ? ["og_image_absente"] : [],
      ),
    );
    const a = agreger(r);
    expect(a.piresPages.length).toBeLessThanOrEqual(20);
    expect(a.piresPages[0]!.chemin).toBe("/fr/blog/p3");
    expect(a.parDefaut.og_image_absente).toBe(1);
  });
});

function faux(routes: string[] = ["/fr/blog/a"], precedent: unknown = null) {
  const upsert = vi.fn().mockResolvedValue({});
  const findUnique = vi.fn().mockResolvedValue(precedent === null ? null : { value: precedent });
  const findMany = vi.fn().mockResolvedValue(routes.map((p) => ({ pathRendered: p })));
  return {
    upsert,
    findMany,
    prisma: { siteRoute: { findMany }, contentGenConfig: { upsert, findUnique } } as never,
  };
}
const ENV = { CONTROLE_IMAGES_ENABLED: "true" };
const SITEMAP = `<urlset><url><loc>https://axion-ia.com/fr/blog/a</loc></url></urlset>`;

describe("tâche controle-images", () => {
  it("éteinte par défaut : ni base, ni réseau, ni écriture", async () => {
    for (const v of [undefined, "1", "TRUE", "yes"]) {
      const { prisma, findMany, upsert } = faux();
      const lireTexte = vi.fn();
      const r = await tacheControleImages({
        prisma,
        lireTexte,
        env: v ? { CONTROLE_IMAGES_ENABLED: v } : {},
      });
      expect(r).toEqual({ issue: "saute", motif: "controle_images_eteint" });
      expect(findMany).not.toHaveBeenCalled();
      expect(lireTexte).not.toHaveBeenCalled();
      expect(upsert).not.toHaveBeenCalled();
    }
  });
  it("sitemap absent = indisponible : rien n'est écrit, jamais un zéro", async () => {
    const { prisma, upsert } = faux();
    const r = await tacheControleImages({
      prisma,
      env: ENV,
      lireTexte: async () => null,
      attendre: async () => {},
    });
    expect(r).toEqual({ issue: "saute", motif: "sitemap_images_indisponible" });
    expect(upsert).not.toHaveBeenCalled();
  });
  it("écrit l'instantané `seo:images`, alerte, vérifie l'og:image une fois par URL", async () => {
    const { prisma, upsert } = faux(["/fr/blog/a", "/fr/blog/b"]);
    const html = page(
      img({ alt: "" }),
      '<meta property="og:image" content="https://axion-ia.com/og.png">',
    );
    const statut = vi.fn().mockResolvedValue(404);
    const r = await tacheControleImages({
      prisma,
      env: ENV,
      attendre: async () => {},
      statut,
      lireTexte: async (u) => (u.endsWith(".xml") ? SITEMAP : html),
    });
    expect(r).toMatchObject({ issue: "fait", pages: 2, images: 2, alertes: 1 });
    expect(statut).toHaveBeenCalledTimes(1);
    const ecrit = upsert.mock.calls[0]![0] as {
      where: { key: string };
      create: { value: { agregat: { parDefaut: Record<string, number> } } };
    };
    expect(ecrit.where.key).toBe(CLE_CONFIG_IMAGES);
    expect(CLE_CONFIG_IMAGES).toBe("seo:images");
    expect(ecrit.create.value.agregat.parDefaut.og_image_inaccessible).toBe(2);
    expect(JSON.stringify(ecrit.create.value)).not.toContain("https://");
  });
  it("aucune requête ni URL complète dans les journaux", async () => {
    const espions = [vi.spyOn(console, "log"), vi.spyOn(console, "warn")];
    const { prisma } = faux();
    await tacheControleImages({
      prisma,
      env: ENV,
      attendre: async () => {},
      statut: async () => 200,
      lireTexte: async (u) => (u.endsWith(".xml") ? SITEMAP : page(img({}))),
    });
    for (const e of espions)
      for (const c of e.mock.calls) expect(String(c[0])).not.toMatch(/https?:\/\//);
    espions.forEach((e) => e.mockRestore());
  });
  it("lecture tolérante : valeur illisible → null", async () => {
    expect(await lireInstantane(faux(["/x"], "n'importe quoi").prisma)).toBeNull();
  });
});

describe("aucune écriture dans image-bank", () => {
  const dossier = join(__dirname, "..");
  const sources = readdirSync(dossier).filter(
    (f) => f.endsWith(".ts") && statSync(join(dossier, f)).isFile(),
  );
  it("les sources n'importent pas image-bank et ne contiennent aucun appel d'écriture sur les images", () => {
    expect(sources.length).toBeGreaterThan(2);
    for (const f of sources) {
      const t = readFileSync(join(dossier, f), "utf8");
      expect(t, f).not.toMatch(/from\s+["'][^"']*image-bank/);
      expect(t, f).not.toMatch(/imageAsset(Translation)?\s*\.\s*(create|update|upsert|delete)/);
    }
  });
});
