// @vitest-environment node
/**
 * Lots 7 et 8 de l'audit du 22/12/2026 : liens depuis les pages de service, harmonie des titres.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const findMany = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: { imageAsset: { findMany } } }));

import {
  CONTEXTE_MODULE_FR,
  HUB_GENERAL_FR,
  HUB_PAR_MODULE_FR,
} from "@/app/[locale]/galerie/hub-contenu";
import { HUB_PAR_THEME_FR, contenuRegion } from "@/app/[locale]/galerie/hub-contenu-vues";
import { buildHubTitle } from "@/app/[locale]/galerie/filtres";
import { ImagesGalerieService } from "@/components/galerie/ImagesGalerieService";
import { choisirFichesService, type CandidatService } from "@/server/image-bank/liens-croises";
import { plafonnerDescriptionMeta } from "@/server/image-bank/utils/description-meta";
import { cleanImageTitle } from "@/server/image-bank/utils/title";
import { PAGE_IMAGES_MANIFEST } from "@/lib/seo/page-images";

const racine = join(__dirname, "../../../../..");

function cand(slug: string, extra: Partial<CandidatService> = {}): CandidatService {
  return {
    module: "audits",
    filePath: `/images/${slug}.webp`,
    width: 1200,
    height: 630,
    targetCity: null,
    geoPlacename: null,
    translations: [
      {
        languageCode: "fr",
        slug,
        alt: `Alt de ${slug}`,
        description: "x".repeat(150),
        aiSummary: null,
      },
    ],
    ...extra,
  } as CandidatService;
}

describe("lot 7 — rubrique et « En lien » pour proposition et graphique", () => {
  it.each(["proposition", "graphique"] as const)("%s a un contexte", (m) => {
    const c = CONTEXTE_MODULE_FR[m];
    expect(c?.href).toMatch(/^\/fr\//);
    expect(c?.label.length).toBeGreaterThan(3);
    expect(c?.blurb).not.toMatch(/\d/);
  });
});

describe("lot 7 — images de la galerie sur les pages de service", () => {
  it("garde 4 fiches indexables au plus, jamais une image cachée ni un logo", () => {
    const images = [
      cand("a"),
      cand("b"),
      cand("c"),
      cand("d"),
      cand("e"),
      cand("axion-ia-cachee"),
      cand("logo-x", { module: "logo" }),
      cand("mince", {
        translations: [
          { languageCode: "fr", slug: "mince", alt: "m", description: "court", aiSummary: null },
        ],
      }),
    ];
    const fiches = choisirFichesService(images, 4, new Set(["axion-ia-cachee"]));
    expect(fiches.map((f) => f.slug)).toEqual(["a", "b", "c", "d"]);
  });

  it("rend des images différées, avec largeur et hauteur, sans JavaScript client", async () => {
    const html = renderToStaticMarkup(
      await ImagesGalerieService({
        fiches: [{ slug: "a", alt: "Alt a", src: "/images/a.webp", width: 1200, height: 630 }],
      }),
    );
    expect(html).toContain('href="/fr/galerie/a"');
    expect(html).toMatch(/loading="lazy"/);
    expect(html).toMatch(/width="\d+"/);
    expect(html).toMatch(/height="\d+"/);
    const src = readFileSync(
      join(racine, "src/components/galerie/ImagesGalerieService.tsx"),
      "utf8",
    );
    expect(src).not.toMatch(/["']use client["']/);
  });

  it("ne rend rien sans fiche", async () => {
    expect(await ImagesGalerieService({ fiches: [] })).toBeNull();
  });

  it.each([
    ["audit", "audit/_v2027/Corps", "CorpsAuditHub2027"],
    ["formations", "formations/_v2027/CorpsHub", "CorpsFormations2027"],
    ["implementation", "implementation/_v2027/CorpsHub", "CorpsHub2027"],
    ["journee-ia", "journee-ia/_v2027/Corps", "CorpsJourneeIA2027"],
    ["un-a-un", "un-a-un/_v2027/Corps", "CorpsCoaching2027"],
  ])("le corps 2027 de %s rend un lien /fr/galerie/…", async (_page, chemin, nom) => {
    findMany.mockResolvedValue([cand("image-de-service")]);
    const mod = (await import(`@/app/[locale]/${chemin}`)) as Record<string, () => Promise<never>>;
    const html = renderToStaticMarkup(await mod[nom]!());
    expect(html).toContain('href="/fr/galerie/image-de-service"');
  });

  it("une base absente donne un bloc vide, sans erreur", async () => {
    findMany.mockRejectedValue(new Error("base absente"));
    const mod = await import("@/app/[locale]/audit/_v2027/Corps");
    const html = renderToStaticMarkup(await mod.CorpsAuditHub2027());
    expect(html).not.toContain("/fr/galerie/");
  });

  it.each(["audit", "formations", "implementation", "journee-ia", "un-a-un"])(
    "la page %s ne porte plus le bloc (ancienne version non servie)",
    (page) => {
      const src = readFileSync(join(racine, `src/app/[locale]/${page}/page.tsx`), "utf8");
      expect(src).not.toMatch(/ImagesGalerieService/);
    },
  );
});

describe("lot 8 — titres", () => {
  it("retire la marque en fin de titre", () => {
    expect(cleanImageTitle("Trier ses e-mails — Axion-IA.com")).toBe("Trier ses e-mails");
    expect(cleanImageTitle("Trier ses e-mails | Axion-IA")).toBe("Trier ses e-mails");
    expect(cleanImageTitle("Trier ses e-mails · Axion-IA.com")).toBe("Trier ses e-mails");
  });

  it("garde la marque d'un logo", () => {
    expect(cleanImageTitle("Logo Axion-IA.com", { logo: true })).toBe("Logo Axion-IA.com");
    expect(cleanImageTitle("Logo — Axion-IA.com", { logo: true })).toBe("Logo — Axion-IA.com");
  });

  it("les titres des vues tiennent en 60 signes, marque comprise", () => {
    const vues = [
      HUB_GENERAL_FR,
      ...Object.values(HUB_PAR_MODULE_FR),
      ...Object.values(HUB_PAR_THEME_FR),
      ...["Auvergne-Rhône-Alpes", "Provence-Alpes-Côte d'Azur", "Bourgogne-Franche-Comté"]
        .map((r) => contenuRegion(r))
        .filter((v) => v !== null),
    ];
    for (const v of vues) {
      expect(`${v.titre} · Axion-IA.com`.length).toBeLessThanOrEqual(60);
      expect(v.titre).not.toMatch(/licence CC BY/i);
    }
    for (const mod of [
      "audits",
      "implementations",
      "interventions",
      "un-a-un",
      "graphique",
      "logo",
      "proposition",
      "ville",
    ] as const) {
      expect(buildHubTitle({ module: mod }, 1, "fr").length).toBeLessThanOrEqual(60);
    }
  });
});

describe("lot 8 — description méta plafonnée à 160 signes", () => {
  it("laisse une description courte intacte", () => {
    expect(plafonnerDescriptionMeta("Courte.")).toBe("Courte.");
  });
  it("coupe à la fin d'une phrase", () => {
    const d = `${"Un mot ".repeat(15)}fini. ${"Autre phrase de plus ".repeat(6)}`;
    const r = plafonnerDescriptionMeta(d);
    expect(r.length).toBeLessThanOrEqual(160);
    expect(r.endsWith(".")).toBe(true);
  });
  it("un point en position 160 ne fait pas dépasser 160 signes", () => {
    const d = `${"a".repeat(159)}. ${"suite du texte ".repeat(5)}`;
    expect(d[159]).toBe(".");
    const r = plafonnerDescriptionMeta(d);
    expect(r.length).toBeLessThanOrEqual(160);
  });
  it("un point sans espace après (3.5) n'est pas une fin de phrase", () => {
    const d = `${"mot ".repeat(35)}version 3.5${"x".repeat(30)} ${"fin ".repeat(10)}`;
    const r = plafonnerDescriptionMeta(d);
    expect(r.length).toBeLessThanOrEqual(160);
    expect(r).not.toMatch(/3\.$/);
  });
  it("sans phrase, coupe à un mot entier", () => {
    const r = plafonnerDescriptionMeta("mot ".repeat(80).trim());
    expect(r.length).toBeLessThanOrEqual(160);
    expect(r).toMatch(/mot$/);
  });
  it("la fiche l'applique dans generateMetadata", () => {
    const src = readFileSync(join(racine, "src/app/[locale]/galerie/[slug]/page.tsx"), "utf8");
    expect(src).toMatch(/plafonnerDescriptionMeta\(\s*tr\.metaDescription/);
  });
});

describe("alt de why-02-cinq-metiers", () => {
  it("ne cite plus de slogan", () => {
    const textes = JSON.stringify(PAGE_IMAGES_MANIFEST);
    expect(textes).not.toMatch(/l'IA prépare, vous validez/i);
    expect(textes).not.toMatch(/Rien ne part sans votre accord/i);
  });
});
