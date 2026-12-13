// Lot L2 — les lectures publiques passent sur `offre` (7 valeurs) ; repli sur l'ancien
// `service_line` pour un avis sans `offre`.
import { describe, expect, it } from "vitest";
import {
  offreDeAvis,
  offreDepuisSlug,
  slugFacetteOffre,
  offreDepuisAncienSlug,
  FACETTES_OFFRE,
} from "@/lib/reviews/offre-avis";
import { OFFRE_VALUES } from "@/lib/reviews/offres";

describe("offreDeAvis", () => {
  it("`offre` l'emporte sur `serviceLine`", () => {
    expect(offreDeAvis({ offre: "journee_ia", serviceLine: "audits" })).toBe("journee_ia");
  });
  it("repli sur l'ancienne ligne de service", () => {
    expect(offreDeAvis({ offre: null, serviceLine: "audits" })).toBe("audit");
    expect(offreDeAvis({ offre: null, serviceLine: "un_a_un" })).toBe("un_a_un");
    expect(offreDeAvis({ offre: null, serviceLine: "implementations" })).toBe("implementation");
  });
  it("rien du tout → undefined", () => {
    expect(offreDeAvis({ offre: null, serviceLine: null })).toBeUndefined();
  });
});

describe("facettes", () => {
  it("une facette par offre, dont journée IA et transformation", () => {
    expect(FACETTES_OFFRE.map((f) => f.offre).sort()).toEqual([...OFFRE_VALUES].sort());
    expect(slugFacetteOffre("journee_ia")).toBe("journee-ia");
    expect(slugFacetteOffre("transformation")).toBe("transformation");
  });
  it("aller-retour slug ↔ offre", () => {
    for (const o of OFFRE_VALUES) expect(offreDepuisSlug(slugFacetteOffre(o))).toBe(o);
    expect(offreDepuisSlug("nimporte-quoi")).toBeUndefined();
  });
  it("les anciens liens /avis/service/audits etc. se retrouvent", () => {
    expect(offreDepuisAncienSlug("audits")).toBe("audit");
    expect(offreDepuisAncienSlug("interventions_formations")).toBe("formation");
    expect(offreDepuisAncienSlug("sites_web_augmentes")).toBe("site_web");
    expect(offreDepuisAncienSlug("journee-ia")).toBeUndefined();
  });
});
