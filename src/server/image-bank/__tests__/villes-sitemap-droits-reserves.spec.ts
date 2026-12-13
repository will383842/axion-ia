import { describe, expect, it } from "vitest";

import {
  buildVilleUrlBlock,
  buildVillesSitemapXml,
  VILLES_LICENSE_URL,
} from "../utils/villes-sitemap";
import type { VilleData } from "@/content/villes/data/types";

const ville = {
  slug: "grenoble",
  nameFr: "Grenoble",
  region: "auvergne-rhone-alpes",
  departement: "38",
} as unknown as VilleData;

describe("sitemap images des villes : licence", () => {
  it("garde image:license pour une image sous CC BY", () => {
    expect(buildVilleUrlBlock(ville, "banniere")).toContain(
      `<image:license>${VILLES_LICENSE_URL}</image:license>`,
    );
  });

  it("n'écrit aucune image:license pour une image à droits réservés", () => {
    const bloc = buildVilleUrlBlock(ville, "banniere", { droitsReserves: true });
    expect(bloc).not.toContain("image:license");
    expect(bloc).toContain("<image:loc>");
  });

  it("la liste complète applique le choix image par image", () => {
    const xml = buildVillesSitemapXml(
      [ville],
      () => "williams-jullin-portrait",
      "test",
      (slug) => slug.startsWith("williams-jullin-"),
    );
    expect(xml).not.toContain("<image:license>");
  });
});
