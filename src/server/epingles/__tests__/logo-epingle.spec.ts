import { describe, expect, it } from "vitest";
import { preparerInfographie } from "../affichage";

const ligne = (slug: string) =>
  ({
    type: "epingle",
    visuelId: "v",
    index: 0,
    chemin: "/fr",
    personne: "aucune",
    sha256: "a".repeat(64),
    recueLe: new Date("2026-01-01"),
    texteAlt: "a",
    legende: "l",
    texteInfographie: null,
    imageAsset: {
      id: "i",
      slug,
      filePath: "image-lg.webp",
      fileHash: null,
      width: 1200,
      height: 800,
      licenseType: "cc-by-4.0",
      photographerName: null,
      photographerUrl: null,
      sourceUrl: null,
    },
  }) as never;

describe("épingle d'un logo", () => {
  it("reste tous droits réservés malgré licenseType CC BY", () => {
    expect(preparerInfographie(ligne("axion-ia-logo-horizontal-fond-blanc"))?.licence).toBe(
      "all-rights-reserved",
    );
    expect(preparerInfographie(ligne("axion-ia-audit-ia-pme"))?.licence).toBe("cc-by-4.0");
  });
});
