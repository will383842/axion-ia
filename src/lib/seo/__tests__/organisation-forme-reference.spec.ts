// @vitest-environment node
/**
 * H7b L4 — hors accueil et /a-propos, Organization et WebSite sont servis en forme compacte,
 * sous les mêmes `@id` que la forme complète.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildOrganizationJsonLd,
  buildOrganizationReferenceJsonLd,
  buildWebsiteJsonLd,
  buildWebsiteReferenceJsonLd,
} from "@/lib/seo";

const APP = resolve(__dirname, "../../../app/[locale]");
const lire = (f: string) => readFileSync(resolve(APP, f), "utf8");

describe("forme compacte Organization / WebSite", () => {
  const complete = buildOrganizationJsonLd({ locale: "fr" });
  const org = buildOrganizationReferenceJsonLd();
  const site = buildWebsiteReferenceJsonLd({ locale: "fr" });
  const siteComplet = buildWebsiteJsonLd({ locale: "fr" });

  it("Organization : mêmes @id, nom, url et logo, sans adresse ni identifiants", () => {
    expect(org["@id"]).toBe(complete["@id"]);
    expect(org.name).toBe(complete.name);
    expect(org.url).toBe(complete.url);
    expect(org.logo).toEqual(complete.logo);
    expect(Object.keys(org).sort()).toEqual([
      "@context",
      "@id",
      "@type",
      "founder",
      "logo",
      "name",
      "url",
    ]);
  });

  it("le fondateur reste défini : les pages le citent par son seul @id", () => {
    const { "@type": type, "@id": id, name, url } = complete.founder;
    expect(org.founder).toEqual({ "@type": type, "@id": id, name, url });
  });

  it("WebSite : mêmes @id, nom et url, éditeur en référence", () => {
    expect(site["@id"]).toBe(siteComplet["@id"]);
    expect(site.name).toBe(siteComplet.name);
    expect(site.url).toBe(siteComplet.url);
    expect(site.publisher).toEqual({ "@id": complete["@id"] });
    expect(Object.keys(site).sort()).toEqual([
      "@context",
      "@id",
      "@type",
      "name",
      "publisher",
      "url",
    ]);
  });

  it("le layout n'émet que la forme compacte", () => {
    const layout = lire("layout.tsx");
    expect(layout).not.toMatch(/buildOrganizationJsonLd\(|buildWebsiteJsonLd\(/);
    expect(layout).not.toContain("buildSiteNavigationJsonLd");
  });

  it.each(["page.tsx", "a-propos/page.tsx"])("%s émet la forme complète, refonte comprise", (f) => {
    const page = lire(f);
    expect(page.match(/<EntiteComplete /g)).toHaveLength(2);
  });
});
