// @vitest-environment node
/**
 * G10 — Organization / Service complets, une seule source.
 *  - sameAs : aucun profil personnel du fondateur, LinkedIn entreprise présent, sans doublon ;
 *  - logo, areaServed France ;
 *  - un `Service` par offre réelle, noms et descriptions lus dans `pricing.ts`, jamais de prix
 *    inventé (aucun `price` hors Journée IA, qui est citée par `@id`) ;
 *  - une seule Organization par page : l'accueil et la landing ne la redéfinissent pas.
 */
import { describe, expect, it } from "vitest";

import { jsonLdAccueil } from "@/app/[locale]/_accueil/jsonld";
import { AUDIT_TIERS, UN_A_UN_RECURRING_TIER } from "@/content/pricing";
import { FOUNDER } from "@/lib/brand";
import { buildOrganizationJsonLd, JOURNEE_IA_SERVICE_ID, ORGANIZATION_SAME_AS } from "@/lib/seo";
import { OFFRES_ORGANISATION } from "@/lib/seo/organisation-offres";

type Noeud = Record<string, unknown>;
const org = JSON.parse(JSON.stringify(buildOrganizationJsonLd({ locale: "fr" }))) as Noeud;

describe("G10 — Organization", () => {
  it("sameAs de l'Organization : aucun profil personnel du fondateur, LinkedIn entreprise present, sans doublon", () => {
    const sameAs = org.sameAs as string[];
    for (const u of FOUNDER.profilsSociaux) expect(sameAs).not.toContain(u);
    expect(sameAs.some((u) => u.includes("linkedin.com/company/"))).toBe(true);
    expect(new Set(sameAs).size).toBe(sameAs.length);
    for (const u of ORGANIZATION_SAME_AS) expect(sameAs).toContain(u);
    expect((org.founder as { sameAs: string[] }).sameAs).toEqual([...FOUNDER.profilsSociaux]);
  });

  it("sameAs de l'Organization : Wikidata présent, sans variable d'environnement", () => {
    const sameAs = org.sameAs as string[];
    expect(sameAs).toContain("https://www.wikidata.org/wiki/Q142257889");
    expect(sameAs.filter((u) => u.includes("wikidata.org"))).toHaveLength(1);
  });

  it("logo et zone desservie (France)", () => {
    expect(org.logo).toBeTruthy();
    expect(org.areaServed).toEqual(["FR"]);
  });

  it("le catalogue cite la Journée IA par @id et ajoute un Service par offre réelle, sans prix", () => {
    const items = (org.hasOfferCatalog as { itemListElement: Noeud[] }).itemListElement;
    expect(items[0]!.itemOffered).toEqual({ "@id": JOURNEE_IA_SERVICE_ID });
    expect(items).toHaveLength(1 + OFFRES_ORGANISATION.length);
    const positions = items.map((i) => i.position);
    expect(positions).toEqual(items.map((_, i) => i + 1));
    for (const it of items.slice(1)) {
      const s = it.itemOffered as Noeud;
      expect(s["@type"]).toBe("Service");
      expect(String(s.name).length).toBeGreaterThan(3);
      expect(String(s.url)).toMatch(
        /^https?:\/\/.+\/fr\/(audit|formations|un-a-un|implementation)$/,
      );
      expect((s.provider as Noeud)["@id"]).toMatch(/#organization$/);
      expect(it).not.toHaveProperty("price");
      expect(JSON.stringify(it)).not.toMatch(/"price|priceCurrency|€/);
    }
  });

  it("sept offres exactement, dans l'ordre, et plus aucun palier retiré dans le JSON-LD", () => {
    expect(OFFRES_ORGANISATION.map((o) => o.palier.id)).toEqual([
      "audit-flash",
      "audit-cible",
      "audit-strategique-pme",
      "intervention-4h",
      UN_A_UN_RECURRING_TIER.id,
      "impl-poc",
      "impl-mission-pme",
    ]);
    const items = (org.hasOfferCatalog as { itemListElement: Noeud[] }).itemListElement;
    expect(items).toHaveLength(8); // la Journée IA, puis les sept offres
    expect(JSON.stringify(org)).not.toMatch(/\bETI\b/);
  });

  it("les noms viennent de pricing.ts (changer le palier change le Service)", () => {
    const items = (org.hasOfferCatalog as { itemListElement: Noeud[] }).itemListElement;
    const noms = items.slice(1).map((i) => (i.itemOffered as Noeud).name as string);
    for (const t of AUDIT_TIERS) {
      if (OFFRES_ORGANISATION.some((o) => o.palier.id === t.id)) expect(noms).toContain(t.labelFr);
    }
  });
});

describe("G10 — une seule Organization par page", () => {
  it("l'accueil n'émet aucun nœud Organization (le layout l'émet)", () => {
    const ns = JSON.parse(JSON.stringify(jsonLdAccueil())) as Noeud[];
    const aplati = ns.flatMap((n) => (Array.isArray(n["@graph"]) ? (n["@graph"] as Noeud[]) : [n]));
    expect(aplati.filter((n) => n["@type"] === "Organization")).toEqual([]);
  });
});
