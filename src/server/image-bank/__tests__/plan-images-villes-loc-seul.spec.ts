import { describe, expect, it } from "vitest";

import { VILLES } from "@/content/villes";
import { buildPlanImagesVillesXml } from "../utils/villes-sitemap";

const ABANDONNEES = /<image:(title|caption|geo_location|license)>/;

describe("buildPlanImagesVillesXml", () => {
  const villes = VILLES.slice(0, 6);

  it("ville sans visuel propre : aucune image déclarée", () => {
    const xml = buildPlanImagesVillesXml(villes, () => null, "test");
    expect(xml).not.toContain("<image:image>");
    expect(xml).not.toMatch(ABANDONNEES);
  });

  it("un visuel propre à une ville est déclaré, loc seul", () => {
    const xml = buildPlanImagesVillesXml(
      villes,
      (v) => (v.slug === villes[0]!.slug ? "banniere-propre" : null),
      "test",
    );
    expect(xml.match(/<image:loc>/g)).toHaveLength(1);
    expect(xml).toContain("/images/banniere-propre.webp");
    expect(xml).not.toMatch(ABANDONNEES);
  });

  it("le même visuel sur plus de 3 villes n'est déclaré nulle part", () => {
    const xml = buildPlanImagesVillesXml(villes, () => "visuel-generique", "test");
    expect(xml).not.toContain("<image:image>");
  });

  it("jusqu'à 3 villes pour un même visuel : déclaré", () => {
    const xml = buildPlanImagesVillesXml(villes.slice(0, 3), () => "visuel-partage", "test");
    expect(xml.match(/<image:loc>/g)).toHaveLength(3);
  });
});
