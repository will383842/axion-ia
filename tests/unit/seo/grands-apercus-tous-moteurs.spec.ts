// @vitest-environment node
/**
 * Fiche 571 : la balise générale `robots` (Bing et les autres) porte les grands aperçus sur toute page
 * indexable, comme `googlebot` ; une page `noindex` reste strictement `noindex`, sans réglage ajouté.
 * La balise est rendue par le code de Next lui-même.
 */
import type { Metadata } from "next";
import { resolveRobots } from "next/dist/lib/metadata/resolvers/resolve-basics";
import { describe, expect, it, vi } from "vitest";

import { buildProductMetadata } from "@/lib/seo";
import { ROBOTS_INDEXABLE } from "@/lib/seo/apercus-larges";
import { ROBOTS_HUB_GUIDES_VIDE } from "@/server/content-gen/guides/hub-indexable";

// Hors de Next : polices et navigation localisée ne se chargent pas, les métadonnées n'en dépendent pas.
vi.mock("next/font/local", () => ({ default: () => ({ className: "", variable: "" }) }));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));

const REGLAGES = ["max-image-preview:large", "max-snippet:-1", "max-video-preview:-1"];
const balise = (robots: Metadata["robots"]) => resolveRobots(robots)?.basic ?? "";

describe("page indexable : grands aperçus pour tous les moteurs", () => {
  it("buildProductMetadata : robots ET googlebot", async () => {
    const meta = await buildProductMetadata({
      locale: "fr",
      path: "/journee-ia",
      title: "Titre",
      description: "Description",
    });
    const rendu = resolveRobots(meta.robots);
    for (const reglage of REGLAGES) {
      expect(rendu?.basic).toContain(reglage);
      expect(rendu?.googleBot).toContain(reglage);
    }
    expect(rendu?.basic).toMatch(/^index, follow, /);
  });

  it("pages qui fixent robots elles-mêmes", () => {
    for (const reglage of REGLAGES) expect(balise(ROBOTS_INDEXABLE)).toContain(reglage);
  });
});

describe("page privée ou éteinte : strictement noindex, rien d'ajouté", () => {
  const PAGES: ReadonlyArray<readonly [string, () => Promise<{ metadata?: Metadata }>]> = [
    ["/fr/components", () => import("@/app/[locale]/components/page")],
    ["/fr/design", () => import("@/app/[locale]/design/page")],
    ["/fr/apercu-contenu", () => import("@/app/[locale]/apercu-contenu/[jobId]/page")],
    ["jeton équipe", () => import("@/app/[locale]/equipe/questionnaire/[jeton]/page")],
    ["questionnaire", () => import("@/app/questionnaire/layout")],
    ["espace apporteur", () => import("@/app/apporteur/dossier/[id]/[jeton]/page")],
    ["espace formateur", () => import("@/app/formateur/layout")],
    ["maintenance", () => import("@/app/maintenance/layout")],
    ["Tour de France, conditions", () => import("@/app/tour-france-ia/conditions-generales/page")],
  ];

  it.each(PAGES)(
    "%s",
    async (_nom, charger) => {
      const rendu = balise((await charger()).metadata?.robots);
      expect(rendu).toMatch(/^noindex/);
      expect(rendu).not.toContain("max-");
    },
    60_000,
  );

  it("hub des guides vide : noindex, follow, mot pour mot", () => {
    expect(balise(ROBOTS_HUB_GUIDES_VIDE)).toBe("noindex, follow");
  });
});
