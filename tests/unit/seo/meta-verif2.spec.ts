// @vitest-environment node

/**
 * Seconde vérification en ligne du 04/12/2026 — points qui viennent du CODE, anti-retour :
 *   1. `sitemap-images-services.xml` n'annonce ni redirection ni page dont la canonique est ailleurs ;
 *   2. `pages.xml` suit la balise robots : les pages `noindex` sans condition n'y figurent pas ;
 *   3. « cabinet » ne désigne plus Axion-IA dans les alt / JSON-LD / textes relevés ;
 *   4. « Williams et son équipe » ne revient pas sur les secteurs ni sur /implementation.
 */
import { AFFICHES, CHEMIN_AFFICHES } from "@/content/affiches";
import { IMAGES_DE_PAGE } from "@/content/images-de-page-2027";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/reviews/presence", () => ({
  avisPublies: async () => true,
  statsAvisPublies: async () => ({ count: 1, avg: 5 }),
}));

import sitemap from "@/app/sitemap";
import { GET } from "@/app/sitemap-images-services.xml/route";

const RACINE = path.resolve(__dirname, "../../..");
const lire = (p: string) => readFileSync(path.join(RACINE, p), "utf8");

describe("sitemap-images-services : seulement des pages qui répondent et se canonisent elles-mêmes", () => {
  it("aucune redirection, aucune page canonisée vers /un-a-un", async () => {
    const xml = await GET().text();
    const locs = [...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>/g)].map((m) => m[1] ?? "");
    // Les pages qui affichent leurs images (certification fermée par défaut).
    expect(locs.map((u) => u.slice(u.indexOf("/fr/"))).sort()).toEqual(
      [
        ...new Set([
          "/fr/a-propos",
          "/fr/catalogue",
          "/fr/equipe/williams",
          "/fr/guide-ia",
          "/fr/presse/kit-media",
          "/fr/secteurs",
          // Une image par page d'offre (`images-de-page-2027.ts`).
          ...IMAGES_DE_PAGE.map((i) => `/fr${i.chemin}`),
          // Affiches : leur galerie et chaque page qui en montre une.
          `/fr${CHEMIN_AFFICHES}`,
          ...AFFICHES.map((a) => `/fr${a.lien.chemin}`),
        ]),
      ].sort(),
    );
    for (const interdit of [
      "/fr/audit/tpe-1-jour",
      "/fr/interventions/individuel",
      "/fr/interventions/dirigeants",
      "/fr/formations/entreprise",
    ]) {
      expect(locs.filter((u) => u.endsWith(interdit))).toEqual([]);
    }
  });

  it("/cas-concrets ne déclare que son image de page", async () => {
    const xml = await GET().text();
    const bloc = xml.split("/fr/cas-concrets</loc>")[1]?.split("</url>")[0] ?? "";
    expect(bloc.match(/<image:loc>/g)).toHaveLength(1);
    expect(bloc).toContain("/images/axion-ia-exemples-types-devis-comptes-rendus-relances.webp");
  });

  describe("/cas-concrets suit la clé de refonte", () => {
    afterEach(() => {
      vi.doUnmock("@/lib/cas-concrets/cle");
      vi.doUnmock("@/lib/seo/page-images");
      vi.resetModules();
    });
    it.each([
      ["allumée : le hub y figure", true, 1],
      ["éteinte : la page redirigée n'y figure pas", false, 0],
    ])("clé %s", async (_n, allume, attendu) => {
      vi.resetModules();
      vi.doMock("@/lib/cas-concrets/cle", () => ({ casConcretsAllumes: () => allume }));
      // IMAGES-119 : l'entrée réelle ne déclare plus d'image. Une image factice garde le contrôle
      // de la clé (sans elle, le plan saute la page quelle que soit la clé).
      vi.doMock("@/lib/seo/page-images", async (importOriginal) => {
        const reel = await importOriginal<typeof import("@/lib/seo/page-images")>();
        const image = reel.PAGE_IMAGES_MANIFEST.flatMap((p) => p.images)[0]!;
        return {
          ...reel,
          PAGE_IMAGES_MANIFEST: reel.PAGE_IMAGES_MANIFEST.map((p) =>
            p.path === "/cas-concrets" ? { ...p, images: [image] } : p,
          ),
        };
      });
      const { GET: servir } = await import("@/app/sitemap-images-services.xml/route");
      const xml = await servir().text();
      expect(xml.split("/fr/cas-concrets</loc>")).toHaveLength(attendu + 1);
    });
  });
});

describe("pages.xml suit la balise robots", () => {
  it("les pages formulaire/utilitaire `noindex` sans condition n'y sont pas", async () => {
    const urls = (await sitemap({ id: Promise.resolve("pages") })).map((e) => e.url);
    expect(
      urls.filter((u) =>
        /\/(vivier-opposition|candidature\/supprimer|completer-ma-candidature)$/.test(u),
      ),
    ).toEqual([]);
  });

  it("chaque page listée en exclusion porte bien un noindex dans son code", () => {
    for (const p of ["vivier-opposition", "candidature/supprimer", "completer-ma-candidature"]) {
      expect(lire(`src/app/[locale]/${p}/page.tsx`)).toMatch(/index:\s*false/);
    }
  });
});

describe("« cabinet » ne désigne plus Axion-IA dans les textes relevés", () => {
  it.each([
    "src/content/faq/faq-images.ts",
    "src/app/[locale]/a-propos/page.tsx",
    "src/app/[locale]/faq/[slug]/page.tsx",
    "src/app/not-found.tsx",
    "src/components/services/implementation/ImplementationHero.tsx",
  ])("%s", (f) => {
    const lignes = lire(f)
      .split("\n")
      .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l));
    expect(lignes.filter((l) => /cabinet/i.test(l))).toEqual([]);
  });
});

describe("« Williams et son équipe » ne revient pas", () => {
  it.each([
    "src/app/[locale]/secteurs/[secteur]/page.tsx",
    "src/components/services/implementation/ImplementationFounderBand.tsx",
  ])("%s", (f) => {
    expect(lire(f)).not.toMatch(/Williams et son équipe|Williams and his team/);
  });
});
