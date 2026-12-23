import { describe, expect, it } from "vitest";
import { licenceDe } from "@/server/epingles/licence";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import type { Source } from "@/server/epingles/contrat";

const CHAMPS = [
  "licenseType",
  "licenseUrl",
  "copyrightHolder",
  "photographerName",
  "photographerUrl",
  "sourceUrl",
] as const;
const maison: Source = { genre: "maison" };
const tiers: Source = {
  genre: "tiers",
  photographe: "Jeanne Photo",
  urlPhoto: "https://unsplash.com/photos/abc",
  licence: "unsplash",
};

describe("licenceDe : les six champs, toujours", () => {
  it.each([
    ["maison", maison, "aucune"],
    ["maison williams", maison, "williams"],
    ["tiers", tiers, "aucune"],
    ["tiers williams", tiers, "williams"],
  ] as const)("%s : six clés présentes (null permis, jamais undefined)", (_n, s, p) => {
    const l = licenceDe(s, p);
    for (const k of CHAMPS) expect(l[k]).not.toBeUndefined();
  });
  it("maison sans personne : CC BY 4.0, détenteur = dénomination légale", () => {
    expect(licenceDe(maison, "aucune")).toEqual({
      licenseType: "cc-by-4.0",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      copyrightHolder: IDENTITE_LEGALE.legalName,
      photographerName: null,
      photographerUrl: null,
      sourceUrl: null,
    });
  });
  it("personne williams : tous droits réservés, jamais CC BY", () => {
    const l = licenceDe(maison, "williams");
    expect(l.licenseType).toBe("all-rights-reserved");
    expect(l.licenseUrl).not.toContain("creativecommons");
    expect(l.copyrightHolder).toBe(IDENTITE_LEGALE.legalName);
  });
  it("tiers : Unsplash, détenteur = photographe, JAMAIS CC BY ni la maison", () => {
    for (const p of ["aucune", "williams"] as const) {
      const l = licenceDe(tiers, p);
      expect(l.licenseType).toBe("unsplash");
      expect(l.licenseType).not.toBe("cc-by-4.0");
      expect(l.copyrightHolder).toBe("Jeanne Photo");
      expect(l.copyrightHolder).not.toBe(IDENTITE_LEGALE.legalName);
      expect(l.licenseUrl).toBe("https://unsplash.com/license");
      expect(l.photographerName).toBe("Jeanne Photo");
      expect(l.sourceUrl).toBe("https://unsplash.com/photos/abc");
    }
  });
});

describe("urlLicenceSite", () => {
  it("pointe la section « Licence des images » des mentions légales (ancre)", async () => {
    const { urlLicenceSite } = await import("@/server/epingles/licence");
    expect(urlLicenceSite()).toMatch(/\/fr\/mentions-legales#licence-des-images$/);
    expect(licenceDe(maison, "williams").licenseUrl).toBe(urlLicenceSite());
  });
});
