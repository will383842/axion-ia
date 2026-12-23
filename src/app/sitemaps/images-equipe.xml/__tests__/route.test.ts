/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const base = vi.hoisted(() => ({ findMany: vi.fn(), reglages: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMember: { findMany: base.findMany }, siteSetting: { findMany: base.reglages } },
}));

import { LIENS_FICHES_FONDATEUR } from "@/content/photos-fondateur-pages";
import { PHOTOS_PRESSE_FONDATEUR } from "@/content/presse-photos-fondateur";
import { SITE_URL } from "@/lib/seo";
import { GET } from "../route";
import { viderCacheInterrupteursEquipe } from "@/server/equipe/interrupteurs";

// Lecture simulée de l'interrupteur `equipe.logo_photo` (éteint par défaut).
const logoPhoto = (actif: boolean) => {
  viderCacheInterrupteursEquipe();
  base.reglages.mockResolvedValue(
    actif
      ? [
          {
            key: "equipe.logo_photo",
            value: { actif: true, depuis: "2026-12-07T10:00:00.000Z" },
            updatedAt: null,
            updatedByAdminId: null,
          },
        ]
      : [],
  );
};

const J = "1a2b3c4d" + "e".repeat(24);
const MAJ = new Date("2026-12-01T10:00:00Z");

// Fiche v2 indexable : vraie photo + au moins trois éléments propres (présentation, compétences, lien public).
const indexable = {
  slug: "camille-lyon",
  category: "apporteur",
  firstName: "Camille",
  organizationName: null,
  jobTitle: "Collaboratrice",
  headline: "Elle fait connaître Axion-IA.com aux dirigeants du Rhône.",
  bioMd: "x".repeat(320),
  skills: ["a", "b", "c"],
  languages: [],
  categoryAnswers: { commun: { presenteeComme: "collaboratrice" } },
  questionnaireVersion: "v2",
  linkedinUrl: null,
  websiteUrl: "https://exemple.fr",
  citySlug: "lyon",
  afficherVille: true,
  departmentCode: "69",
  locationLabel: "Lyon",
  latitude: null,
  longitude: null,
  showOnMap: true,
  photoKind: "reelle",
  photoUrl256: `/api/equipe/photo/${J}/256`,
  photoUrl1024: `/api/equipe/photo/${J}/1024`,
  photoAlt: null,
  photoConsentAt: new Date("2026-10-01"),
  linkedinConsentAt: null,
  publishedAt: new Date("2026-10-02"),
  updatedAt: MAJ,
  apporteurReseauId: "app-1",
  photoValideeAt: new Date("2026-10-02"),
};
// Visible mais non indexable : aucun élément propre.
const nonIndexable = {
  ...indexable,
  slug: "paul-nantes",
  firstName: "Paul",
  bioMd: "court",
  skills: [],
  websiteUrl: null,
};

beforeEach(() => {
  base.findMany.mockReset();
  logoPhoto(false);
  delete process.env["DATABASE_URL"];
});

describe("GET /sitemaps/images-equipe.xml", () => {
  it("interrupteur logo ALLUMÉ : l'<image:loc> porte l'adresse avec logo (-l2)", async () => {
    logoPhoto(true);
    base.findMany.mockResolvedValue([indexable]);
    const xml = await (await GET()).text();
    expect(xml).toContain(
      `<image:loc>${SITE_URL}/equipe/photo/camille-lyon-collaboratrice-axion-ia-1a2b3c4d-l2-1024.webp</image:loc>`,
    );
  });

  it("1 fiche indexable : l'URL de la page et son <image:loc> exact (adresse 1024 WebP)", async () => {
    base.findMany.mockResolvedValue([indexable]);
    const r = await GET();
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("xml");
    expect(r.headers.get("cache-control")).toBe(
      "public, max-age=3600, stale-while-revalidate=86400",
    );
    const xml = await r.text();
    expect(xml).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
    expect(xml).toContain(`<loc>${SITE_URL}/fr/equipe/camille-lyon</loc>`);
    expect(xml).toContain("<lastmod>2026-12-01T10:00:00.000Z</lastmod>");
    expect(xml).toContain(
      `<image:loc>${SITE_URL}/equipe/photo/camille-lyon-collaboratrice-axion-ia-1a2b3c4d-1024.webp</image:loc>`,
    );
    expect(xml).not.toContain("-l2-");
    expect(xml).toContain(`<image:loc>${SITE_URL}/equipe/photo/`);
  });

  it("image:caption et image:title = le alt de la page (« Portrait de Camille, collaboratrice Axion-IA.com à Lyon ») ; jamais license ni « membre »", async () => {
    base.findMany.mockResolvedValue([indexable]);
    const xml = await (await GET()).text();
    expect(xml).toContain(
      "<image:caption>Portrait de Camille, collaboratrice Axion-IA.com à Lyon</image:caption>",
    );
    expect(xml).toContain(
      "<image:title>Portrait de Camille, collaboratrice Axion-IA.com à Lyon</image:title>",
    );
    expect(xml).not.toMatch(/<image:(license|geo_location)/);
    expect(xml).not.toMatch(/membre/i);
  });

  it("légendes multi-profils : masculin, neutre et prénom long, depuis altPortrait (la chaîne de la page)", async () => {
    base.findMany.mockResolvedValue([
      {
        ...indexable,
        slug: "thomas-paris",
        firstName: "Thomas",
        categoryAnswers: { commun: { presenteeComme: "collaborateur" } },
      },
      { ...indexable, slug: "alex-nantes", firstName: "Alex", categoryAnswers: {} },
      {
        ...indexable,
        slug: "long-prenom",
        firstName: "Maria-de-la-Concepción-Alexandra",
        categoryAnswers: { commun: { presenteeComme: "collaboratrice" } },
      },
    ]);
    const xml = await (await GET()).text();
    expect(xml).toContain(
      "<image:caption>Portrait de Thomas, collaborateur Axion-IA.com à Lyon</image:caption>",
    );
    expect(xml).toContain(
      "<image:caption>Portrait de Alex, de l&apos;équipe Axion-IA.com à Lyon</image:caption>",
    );
    expect(xml).toContain(
      "<image:caption>Portrait de Maria-de-la-Concepción-Alexandra, collaboratrice Axion-IA.com à Lyon</image:caption>",
    );
  });

  it("l'entrée du fondateur porte un lastmod", async () => {
    base.findMany.mockResolvedValue([]);
    const xml = await (await GET()).text();
    expect(xml).toMatch(
      /\/fr\/equipe\/williams<\/loc>\s*<lastmod>\d{4}-\d{2}-\d{2}T[\d:.]+Z<\/lastmod>/,
    );
  });

  it("les portraits de presse sont rattachés à une page qui répond", async () => {
    base.findMany.mockResolvedValue([]);
    const xml = await (await GET()).text();
    expect(xml).toMatch(/\/fr\/presse(\/kit-media)?<\/loc>/);
    for (const p of PHOTOS_PRESSE_FONDATEUR) {
      expect(xml).toContain(`<image:loc>${SITE_URL}${p.src}</image:loc>`);
    }
  });

  it("une fiche pauvre (aucun élément propre) reste dans le plan, jamais cachée", async () => {
    base.findMany.mockResolvedValue([indexable, nonIndexable]);
    const xml = await (await GET()).text();
    expect(xml).toContain("camille-lyon");
    expect(xml).toContain("paul-nantes");
  });

  it("une fiche indexable sans photo validée n'a pas d'entrée", async () => {
    base.findMany.mockResolvedValue([{ ...indexable, photoValideeAt: null }]);
    const xml = await (await GET()).text();
    expect(xml).not.toContain("camille-lyon");
  });

  it("Williams : portrait à nom de fichier propre, même sans aucune fiche en base", async () => {
    base.findMany.mockResolvedValue([]);
    const r = await GET();
    expect(r.status).toBe(200);
    const xml = await r.text();
    expect(xml).toContain(`<loc>${SITE_URL}/fr/equipe/williams</loc>`);
    expect(xml).toContain(
      `<image:loc>${SITE_URL}/illustrations/axion-ia-williams-jullin-fondateur-portrait.avif</image:loc>`,
    );
    // 22/12/2026 : le plan annonce les vignettes réellement affichées par la fiche, plus les portraits retirés.
    expect(LIENS_FICHES_FONDATEUR).toHaveLength(14);
    for (const l of LIENS_FICHES_FONDATEUR)
      expect(xml).toContain(`<image:loc>${SITE_URL}${l.vignette}</image:loc>`);
    expect(xml).not.toContain("home-founder-william");
    expect(xml).not.toContain("/illustrations/equipe-fondateur/");
  });

  it("n'annonce pas le portrait professionnel avec /fr/appel (qui ne l'affiche plus)", async () => {
    base.findMany.mockResolvedValue([]);
    const xml = await (await GET()).text();
    expect(xml).not.toContain("/fr/appel");
    expect(xml).not.toContain("portrait-professionnel");
  });

  it("base du build (stub) : Williams seul, sans appeler la base", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    const r = await GET();
    expect(r.status).toBe(200);
    expect(await r.text()).toContain("/fr/equipe/williams");
    expect(base.findMany).not.toHaveBeenCalled();
  });

  it("panne de base → 503 + Retry-After + no-store, sans <url>", async () => {
    base.findMany.mockRejectedValue(Object.assign(new Error("injoignable"), { code: "P1001" }));
    const r = await GET();
    expect(r.status).toBe(503);
    expect(r.headers.get("Retry-After")).toBe("300");
    expect(r.headers.get("Cache-Control")).toBe("no-store");
    expect(await r.text()).not.toContain("<url>");
  });

  it("erreur ordinaire (pas une panne) → l'erreur remonte", async () => {
    base.findMany.mockRejectedValue(new Error("bug de requête"));
    await expect(GET()).rejects.toThrow("bug de requête");
  });
});
