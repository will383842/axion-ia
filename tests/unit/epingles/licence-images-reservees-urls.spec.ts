import { describe, expect, it } from "vitest";
import { SITE_URL } from "@/lib/site-url";
import { urlContactLicenceImages, urlLicenceDesImages } from "@/lib/licence-images";

describe("adresses de licence des images « tous droits réservés »", () => {
  it("license = section des mentions légales, acquireLicensePage = contact", () => {
    const racine = SITE_URL.replace(/\/+$/, "");
    expect(urlLicenceDesImages()).toBe(`${racine}/fr/mentions-legales#licence-des-images`);
    expect(urlContactLicenceImages()).toBe(`${racine}/fr/contact`);
    expect(`${urlLicenceDesImages()}${urlContactLicenceImages()}`).not.toMatch(/creativecommons/i);
  });
});
