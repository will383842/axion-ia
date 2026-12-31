import { describe, expect, it } from "vitest";

import { FOUNDER_PERSON_ID } from "@/lib/brand";
import {
  proprietesLicence,
  resolveCreditHolder,
  resolveCreditLine,
} from "../services/image-seo.service";
import { xmpBanque } from "../xmp-banque";
import {
  champsLicenceImport,
  consigneDroitsReserves,
  estPhotoFondateur,
  estSousDroitsReserves,
  LICENCE_DROITS_RESERVES_PRESSE,
  LICENCE_TOUS_DROITS_RESERVES,
  estSousLicenceLibre,
  licenceAffichee,
  libelleDroitsReserves,
  mentionDroitsReserves,
  photosEnDouble,
} from "../droits-reserves";
import { urlContactLicenceImages, urlLicenceDesImages } from "@/lib/licence-images";

const ORG = "https://axion-ia.com/#organization";
const BASE = {
  id: "i1",
  copyrightHolder: "Axion IA SAS",
  licenseType: LICENCE_TOUS_DROITS_RESERVES,
  licenseUrl: null,
  publishedAt: new Date("2026-12-05T10:00:00Z"),
  updatedAt: null,
  createdAt: new Date("2026-12-05T10:00:00Z"),
  slug: "williams-jullin-portrait-officiel",
  module: "un-a-un",
};
const PAGE = "https://axion-ia.com/fr/galerie/williams-jullin-portrait-officiel";

describe("droits réservés : reconnaissance", () => {
  it("ne confond pas CC BY et tous droits réservés", () => {
    expect(estSousDroitsReserves({ licenseType: "cc-by-4.0" })).toBe(false);
    expect(estSousDroitsReserves({ licenseType: null })).toBe(false);
    expect(estSousDroitsReserves({ licenseType: LICENCE_TOUS_DROITS_RESERVES })).toBe(true);
  });
  it("photo du fondateur : licence réservée ET slug préfixé", () => {
    expect(estPhotoFondateur(BASE)).toBe(true);
    expect(estPhotoFondateur({ ...BASE, slug: "autre", slugCanonique: "williams-jullin-x" })).toBe(
      true,
    );
    expect(estPhotoFondateur({ ...BASE, licenseType: "cc-by-4.0" })).toBe(false);
    // les 7 images historiques gardent leur régime
    expect(estPhotoFondateur({ ...BASE, slug: "axion-ia-williams-jullin-reunion-dirigeant" })).toBe(
      false,
    );
  });
  it("mention FR et EN", () => {
    expect(mentionDroitsReserves("Axion IA SAS", 2026, "fr")).toBe(
      "© 2026 Axion IA SAS — Tous droits réservés.",
    );
    expect(mentionDroitsReserves("Axion IA SAS", 2026, "en")).toContain("All rights reserved");
  });
  it("usage de presse autorisé : réservé, et dit partout de la même façon", () => {
    const l = LICENCE_DROITS_RESERVES_PRESSE;
    const phrase = "Tous droits réservés, usage de presse et de citation autorisé";
    expect(estSousDroitsReserves({ licenseType: l })).toBe(true);
    expect(libelleDroitsReserves(l, "fr")).toBe(phrase);
    expect(mentionDroitsReserves("Axion IA SAS", 2026, "fr", l)).toBe(
      `© 2026 Axion IA SAS — ${phrase}.`,
    );
    expect(consigneDroitsReserves(l, "fr")).toMatch(/^Usage de presse et de citation autorisé/);
    expect(consigneDroitsReserves(LICENCE_TOUS_DROITS_RESERVES, "fr")).toContain(
      "sans autorisation écrite",
    );
    const x = xmpBanque({
      creditText: "Axion-IA.com",
      copyrightNotice: "©",
      droitsReserves: true,
      conditions: libelleDroitsReserves(l, "fr"),
      ficheUrl: PAGE,
    });
    expect(x).toContain(phrase);
    expect(x).not.toContain("WebStatement");
  });
  it("un logo est réservé avec usage de presse, quoi que dise la base ; les autres gardent la leur", () => {
    for (const licenseType of ["cc-by-4.0", LICENCE_TOUS_DROITS_RESERVES, null]) {
      const logo = { slug: "x", module: "logo", licenseType };
      expect(licenceAffichee(logo)).toBe(LICENCE_DROITS_RESERVES_PRESSE);
      expect(estSousLicenceLibre(logo)).toBe(false);
    }
    expect(licenceAffichee({ slug: "x", module: "audits", licenseType: "cc-by-4.0" })).toBe(
      "cc-by-4.0",
    );
    expect(estSousLicenceLibre({ module: "audits", licenseType: "cc-by-4.0" })).toBe(true);
    expect(
      estSousLicenceLibre({ module: "presse", licenseType: LICENCE_TOUS_DROITS_RESERVES }),
    ).toBe(false);
  });
  it("titulaire = la société, ligne de crédit = la marque, un tiers garde son nom", () => {
    for (const brut of [null, "Axion-IA", "Axion-IA.com", "Axion IA SAS", "AXION IA SAS"]) {
      expect(resolveCreditHolder(brut)).toBe("Axion IA SAS");
      expect(resolveCreditLine(brut)).toBe("Axion-IA.com");
    }
    expect(resolveCreditHolder("Jeanne Photo")).toBe("Jeanne Photo");
    expect(resolveCreditLine("Jeanne Photo")).toBe("Jeanne Photo");
  });
  it("champs d'import : défaut inchangé, réservé sans URL de licence", () => {
    expect(champsLicenceImport({})).toEqual({});
    const r = champsLicenceImport({
      licenseType: LICENCE_TOUS_DROITS_RESERVES,
      copyrightHolder: "Axion IA SAS",
      photographerName: "Williams Jullin",
    });
    expect(r.licenseType).toBe("all-rights-reserved");
    expect(r).not.toHaveProperty("licenseUrl");
    expect(champsLicenceImport({ licenseType: "n-importe-quoi" })).toEqual({});
  });
});

describe("JSON-LD : photo du fondateur sous droits réservés", () => {
  const p = proprietesLicence({ image: BASE, locale: "fr", pageUrl: PAGE, organizationId: ORG });
  it("créateur = Person du fondateur (même @id que le graphe)", () => {
    expect(p["creator"]).toMatchObject({ "@type": "Person", "@id": FOUNDER_PERSON_ID });
  });
  it("licence = mentions légales, acquisition = contact, jamais de licence libre, et un crédit", () => {
    expect(p["license"]).toBe(urlLicenceDesImages());
    expect(p["acquireLicensePage"]).toBe(urlContactLicenceImages());
    expect(p["creditText"]).toBe("Axion-IA.com");
    expect(p["copyrightNotice"]).toBe("© 2026 Axion IA SAS — Tous droits réservés.");
    expect(JSON.stringify(p)).not.toMatch(/CC BY|creativecommons/i);
  });
  it("EN : mention anglaise", () => {
    const en = proprietesLicence({ image: BASE, locale: "en", pageUrl: PAGE, organizationId: ORG });
    expect(en["copyrightNotice"]).toContain("All rights reserved");
  });
  it("régression : une image CC BY reste CC BY, créateur Organization", () => {
    const cc = proprietesLicence({
      image: { ...BASE, licenseType: "cc-by-4.0", licenseUrl: null, slug: "axion-ia-x" },
      locale: "fr",
      pageUrl: PAGE,
      organizationId: ORG,
    });
    expect(cc["creator"]).toMatchObject({ "@type": "Organization" });
    expect(cc["license"]).toBe("https://creativecommons.org/licenses/by/4.0/");
    expect(cc["acquireLicensePage"]).toBe(PAGE);
  });
  it("le slug de traduction ne fait pas perdre le créateur", () => {
    const tr = proprietesLicence({
      image: { ...BASE, slug: "williams-jullin-portrait-en", slugCanonique: "williams-jullin-x" },
      locale: "en",
      pageUrl: PAGE,
      organizationId: ORG,
    });
    expect(tr["creator"]).toMatchObject({ "@type": "Person" });
  });
});

describe("XMP : droits réservés", () => {
  const xmp = xmpBanque({
    creditText: "Axion IA SAS",
    copyrightNotice: mentionDroitsReserves("Axion IA SAS", 2026, "fr"),
    droitsReserves: true,
    ficheUrl: PAGE,
    createur: "Williams Jullin",
  });
  it("ni URL de licence libre, mais copyright, crédit, créateur et statut protégé", () => {
    expect(xmp).not.toContain("WebStatement");
    expect(xmp).not.toContain("creativecommons");
    expect(xmp).toContain("Tous droits réservés");
    expect(xmp).toContain("<xmpRights:Marked>True</xmpRights:Marked>");
    expect(xmp).toContain("Williams Jullin");
  });
});

describe("règle « jamais deux fois la même photo »", () => {
  it("repère un doublon", () => {
    expect(photosEnDouble(["a", "b", "a", "a"])).toEqual(["a"]);
    expect(photosEnDouble(["a", "b"])).toEqual([]);
  });
});
