/* eslint-disable @typescript-eslint/no-explicit-any -- lecture d'un JSON-LD arbitraire dans les assertions */
import { describe, expect, it } from "vitest";
import { buildEpingleImageObject } from "../../../src/lib/seo/epingle-image";
import { preparerInfographie } from "../../../src/server/epingles/affichage";
import { FOUNDER, FOUNDER_PERSON_ID } from "../../../src/lib/brand";
import { IDENTITE_LEGALE } from "../../../src/lib/identite-legale-ssot";
import { urlLicenceDesImages } from "../../../src/lib/licence-images";
import { ligneMaison, ligneTiers, ligneWilliams } from "./fixtures-affichage";

const maison = () => buildEpingleImageObject(preparerInfographie(ligneMaison())!);
const tiers = () => buildEpingleImageObject(preparerInfographie(ligneTiers())!);
const williams = () => buildEpingleImageObject(preparerInfographie(ligneWilliams())!);

describe("buildEpingleImageObject : image maison, sans personne", () => {
  it("porte les champs exigés par le contrôle avant départ (règle 12 bis)", () => {
    const o = maison();
    expect(o["@context"]).toBe("https://schema.org");
    expect(o["@type"]).toBe("ImageObject");
    expect(String(o["@id"])).toMatch(/\/fr\/secteurs\/btp_immobilier#infographie-vis_0b8e1c2d$/);
    for (const k of [
      "contentUrl",
      "url",
      "width",
      "height",
      "caption",
      "license",
      "creditText",
      "author",
    ])
      expect(o[k], k).toBeTruthy();
    expect(typeof o.width).toBe("number");
    expect(typeof o.height).toBe("number");
    expect(o.inLanguage).toBe("fr");
    expect(o.encodingFormat).toBe("image/webp");
  });

  it("CC BY 4.0, détenteur = raison sociale du SSOT, auteur = Williams relié par son @id", () => {
    const o = maison() as Record<string, any>;
    expect(o.license).toBe("https://creativecommons.org/licenses/by/4.0/");
    expect(o.creditText).toBe(IDENTITE_LEGALE.legalName);
    expect(o.copyrightNotice).toBe(`© ${IDENTITE_LEGALE.legalName} — CC BY 4.0`);
    expect(o.author["@id"]).toBe(FOUNDER_PERSON_ID);
    expect(o.author.name).toBe(FOUNDER.fullName);
    expect(o.copyrightHolder["@id"]).toMatch(/#organization$/);
    expect(o.creator["@id"]).toMatch(/#organization$/);
  });

  it("acquireLicensePage = la section « Licence des images », jamais les CGV", () => {
    const o = maison() as Record<string, any>;
    expect(o.acquireLicensePage).toBe(urlLicenceDesImages());
    expect(o.acquireLicensePage).toMatch(/\/fr\/mentions-legales#licence-des-images$/);
    expect(o.acquireLicensePage).not.toMatch(/cgv|conditions/i);
  });

  it("aucune année en dur dans le copyright, aucune mention du procédé de création", () => {
    const json = JSON.stringify(maison());
    expect(json).not.toMatch(/\b20\d{2}\b — /);
    expect((maison() as Record<string, any>).copyrightNotice).not.toMatch(/\b20\d{2}\b/);
    expect(json).not.toMatch(/isBasedOn|digitalSourceType|g[ée]n[ée]r[ée]e? par (une )?IA/i);
  });

  it("isPartOf = la page, uploadDate = date de réception", () => {
    const o = maison() as Record<string, any>;
    expect(o.isPartOf["@id"]).toMatch(/\/fr\/secteurs\/btp_immobilier$/);
    expect(o.uploadDate).toBe("2026-12-02T10:00:00.000Z");
  });
});

describe("buildEpingleImageObject : image de tiers (fond Unsplash)", () => {
  it("n'est JAMAIS CC BY 4.0 ni détenue par la société : licence Unsplash, photographe crédité", () => {
    const o = tiers() as Record<string, any>;
    const json = JSON.stringify(o);
    expect(json).not.toContain("creativecommons.org");
    expect(json).not.toContain(IDENTITE_LEGALE.legalName.toUpperCase() + " —");
    expect(o.license).toBe("https://unsplash.com/license");
    expect(o.acquireLicensePage).toBe("https://unsplash.com/photos/abc123");
    expect(o.creditText).toBe("Photo : Camille Durand / Unsplash");
    expect(o.copyrightNotice).toBe("© Camille Durand");
    expect(o.copyrightHolder).toMatchObject({
      "@type": "Person",
      name: "Camille Durand",
      url: "https://unsplash.com/@camilledurand",
    });
    expect(o.creator).toMatchObject({ "@type": "Person", name: "Camille Durand" });
  });

  it("Williams apparaît comme contributeur (mise en page), pas comme auteur de la photo", () => {
    const o = tiers() as Record<string, any>;
    expect(o.contributor["@id"]).toBe(FOUNDER_PERSON_ID);
    expect(o.author).toBeUndefined();
  });
});

describe("buildEpingleImageObject : photo de Williams", () => {
  it("tous droits réservés : `license` = la page de licence du site, jamais CC BY ; `about` = Williams", () => {
    const o = williams() as Record<string, any>;
    expect(o.license).toBe(urlLicenceDesImages());
    expect(JSON.stringify(o)).not.toContain("creativecommons.org");
    expect(o.copyrightNotice).toBe(`© ${IDENTITE_LEGALE.legalName} — tous droits réservés`);
    expect(o.about).toEqual({ "@id": FOUNDER_PERSON_ID });
    expect(o.creditText).toBe(IDENTITE_LEGALE.legalName);
  });

  it("une image sans personne n'a pas de `about`", () => {
    expect((maison() as Record<string, any>).about).toBeUndefined();
  });
});

describe("buildEpingleImageObject : identifiant", () => {
  it("2ᵉ image d'un visuel : @id distinct, un seul `#`", () => {
    const o = buildEpingleImageObject(preparerInfographie(ligneMaison({ index: 2 }))!);
    const id = String(o["@id"]);
    expect(id.match(/#/g)).toHaveLength(1);
    expect(id).not.toBe(String(maison()["@id"]));
  });
});
