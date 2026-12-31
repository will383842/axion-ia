import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

import { alertesApercus } from "../alertes";
import { analyserApercu, choisirPages, gabaritApercu } from "../analyse";
import { lireImageBornee, tacheApercus } from "../tache";

const S = "https://axion-ia.com";
const meta = (p: string, c: string) => `<meta property="${p}" content="${c}"/>`;

function html(chemin: string, remplace: Record<string, string | null> = {}, ld = "") {
  const balises: Record<string, string | null> = {
    "og:title": "L'audit IA | Axion-IA.com",
    "og:description": "d",
    "og:url": `${S}${chemin}`,
    "og:image": `${S}/og/a.png`,
    "og:image:width": "1200",
    "og:image:height": "675",
    "og:type": "website",
    ...remplace,
  };
  const m = Object.entries(balises)
    .filter(([, v]) => v !== null)
    .map(([k, v]) => meta(k, v!))
    .join("");
  return `<head><link rel="canonical" href="${S}${chemin}"/>${m}${ld}</head>`;
}

const png = (l: number, h: number) =>
  sharp({ create: { width: l, height: h, channels: 3, background: "#b23f16" } })
    .png()
    .toBuffer();

const imageOk = {
  statut: 200,
  octets: 100_000,
  largeur: 1200,
  hauteur: 675,
  format: "png",
} as const;

describe("gabarits", () => {
  it("une page par gabarit, 20 au plus, les articles toujours dedans", () => {
    expect(gabaritApercu("/fr")).toBe("accueil");
    expect(gabaritApercu("/fr/blog/x")).toBe("blog/*");
    expect(gabaritApercu("/fr/implantations/bretagne/rennes")).toBe("implantations/ville");
    const chemins = [
      ...Array.from({ length: 30 }, (_, i) => `/fr/s${i}`),
      "/fr/blog/a",
      "/fr/blog/b",
    ];
    const choisies = choisirPages(chemins);
    expect(choisies).toHaveLength(20);
    expect(choisies.filter((c) => c.gabarit === "blog/*")).toEqual([
      { gabarit: "blog/*", chemin: "/fr/blog/a" },
    ]);
  });
});

describe("motifs", () => {
  const motifs = (h: string, image: object | null = imageOk, chemin = "/fr/audit") =>
    analyserApercu(h, chemin, image as never);

  it("page conforme : aucun motif", () => {
    expect(motifs(html("/fr/audit"))).toEqual([]);
  });

  it("image WebP tierce : deux motifs, sans dimension inventée", () => {
    const h = html("/fr/audit", { "og:image": "https://images.unsplash.com/a.webp" });
    expect(motifs(h, null)).toEqual(["image_tierce", "image_format"]);
  });

  it("balise absente, titre sans la marque, og:url autre que la canonique", () => {
    const h = html("/fr/audit", {
      "og:description": null,
      "og:title": "Audit",
      "og:url": `${S}/fr`,
    });
    expect(motifs(h)).toEqual(["balise_absente", "titre_sans_marque", "url_non_canonique"]);
  });

  it("la marque est acceptée dans og:title ou dans og:site_name", () => {
    const sansMarque = { "og:title": "L'audit IA" };
    const avecSite = html("/fr/audit", { ...sansMarque, "og:site_name": "Axion-IA.com" });
    expect(motifs(avecSite)).toEqual([]);
    // Absente des deux : toujours en défaut.
    expect(motifs(html("/fr/audit", { ...sansMarque, "og:site_name": "Autre" }))).toEqual([
      "titre_sans_marque",
    ]);
    expect(motifs(html("/fr/audit", sansMarque))).toEqual(["titre_sans_marque"]);
  });

  it("image trop petite, trop lourde, dimensions mensongères ou absentes", () => {
    expect(motifs(html("/fr/audit"), { ...imageOk, hauteur: 626 })).toEqual([
      "image_trop_petite",
      "dimensions_fausses",
    ]);
    expect(motifs(html("/fr/audit"), { ...imageOk, octets: 600_000 })).toEqual([
      "image_trop_lourde",
    ]);
    expect(motifs(html("/fr/audit", { "og:image:width": null }))).toEqual(["dimensions_absentes"]);
    expect(motifs(html("/fr/audit"), { ...imageOk, statut: 302 })).toEqual(["image_injoignable"]);
  });

  it("un article veut og:type=article, une date, et la même que dateModified", () => {
    const ld = `<script type="application/ld+json">{"@graph":[{"@type":"BlogPosting","dateModified":"2026-12-02T10:00:00+01:00"}]}</script>`;
    const c = "/fr/blog/x";
    expect(motifs(html(c, {}, ld), imageOk, c)).toEqual(["type_non_article", "date_absente"]);
    const bon = {
      "og:type": "article",
      "article:published_time": "2026-12-01T09:00:00Z",
      "article:modified_time": "2026-12-02T09:00:00Z",
    };
    expect(motifs(html(c, bon, ld), imageOk, c)).toEqual([]);
    const faux = { ...bon, "article:modified_time": "2026-12-03T09:00:00Z" };
    expect(motifs(html(c, faux, ld), imageOk, c)).toEqual(["date_differente"]);
  });
});

describe("lecture bornée des images", () => {
  it("mesure une image de chez nous", async () => {
    const corps = await png(1200, 675);
    const f = vi.fn<typeof fetch>(async () => new Response(new Uint8Array(corps)));
    expect(await lireImageBornee(`${S}/a.png`, f)).toEqual({
      statut: 200,
      octets: corps.length,
      largeur: 1200,
      hauteur: 675,
      format: "png",
    });
    expect(f.mock.calls[0]![1]).toMatchObject({ redirect: "manual" });
  });

  it("s'arrête au plafond sans tout télécharger", async () => {
    let servis = 0;
    const flux = new ReadableStream<Uint8Array>({
      pull(c) {
        servis += 1;
        c.enqueue(new Uint8Array(100_000));
        if (servis > 100) c.close();
      },
    });
    const r = await lireImageBornee(`${S}/a.png`, async () => new Response(flux));
    expect(r.octets).toBeGreaterThanOrEqual(600_000);
    expect(servis).toBeLessThan(20);
  });
});

describe("tâche", () => {
  const deps = (env: Record<string, string>) => {
    const upsert = vi.fn(async (_a: unknown) => ({}));
    const lireImage = vi.fn(async (_u: string) => imageOk);
    const lirePage = vi.fn(async (u: string) =>
      u.endsWith("/fr/panne") ? null : html(new URL(u).pathname, { "og:title": "Sans marque" }),
    );
    const d = {
      env,
      lirePage,
      lireImage,
      attendre: async () => {},
      maintenant: () => new Date("2026-12-23T12:00:00Z"),
      prisma: {
        siteRoute: {
          findMany: vi.fn(async () => [
            { pathRendered: "/fr/audit" },
            { pathRendered: "/fr/panne" },
          ]),
        },
        contentGenConfig: { upsert },
      },
    };
    return { d: d as never, lirePage, lireImage, upsert };
  };

  it("éteinte : aucune lecture", async () => {
    const x = deps({});
    expect(await tacheApercus(x.d)).toEqual({ issue: "saute", motif: "controle_images_eteint" });
    expect(x.lirePage).not.toHaveBeenCalled();
  });

  it("relève par gabarit ; une page injoignable est « non mesurée » ; alerte par gabarit", async () => {
    const x = deps({ CONTROLE_IMAGES_ENABLED: "true" });
    expect(await tacheApercus(x.d)).toEqual({
      issue: "fait",
      pages: 2,
      enDefaut: 1,
      nonMesurees: 1,
    });
    const valeur = (x.upsert.mock.calls[0]![0] as { create: { value: unknown } }).create.value;
    const alertes = alertesApercus(valeur, new Date("2026-12-24T00:00:00Z"));
    expect(alertes.map((a) => a.cle)).toEqual(["apercus:audit:titre_sans_marque"]);
    // Relevé hebdomadaire : le passage quotidien des alertes ne doit pas le répéter chaque jour.
    expect(alertes[0]!.repetitionS).toBe(7 * 24 * 3600);
    expect(alertesApercus(valeur, new Date("2027-02-01T00:00:00Z"))).toEqual([]);
    expect(alertesApercus(null, new Date())).toEqual([]);
  });
});
