import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";
import { cheminDepuisLien } from "../../../src/server/epingles/chemin-page";
import {
  PRESTATIONS_REDIRIGEES,
  REDIRECTION_SECTEURS_PRESTATIONS_VIDES,
  SECTEURS_REDIRIGES,
} from "../../../src/lib/redirections/secteurs-prestations-vides";

describe("chemin de page depuis lienZernio (table des 301 de #2694)", () => {
  it("un lien ordinaire garde son chemin, sans paramètres", () => {
    expect(
      cheminDepuisLien("https://axion-ia.com/fr/secteurs/btp_immobilier?utm_source=pinterest#x"),
    ).toEqual({
      chemin: "/fr/secteurs/btp_immobilier",
      cheminDuLien: "/fr/secteurs/btp_immobilier",
      redirige: false,
    });
  });
  it("un slash final est retiré", () => {
    expect(cheminDepuisLien("https://axion-ia.com/fr/roi/")?.chemin).toBe("/fr/roi");
  });
  for (const s of SECTEURS_REDIRIGES)
    for (const p of PRESTATIONS_REDIRIGEES)
      it(`${s}/${p} → pilier du secteur`, () => {
        const r = cheminDepuisLien(`https://axion-ia.com/fr/secteurs/${s}/${p}?utm_source=x`);
        expect(r).toEqual({
          chemin: `/fr/secteurs/${s}`,
          cheminDuLien: `/fr/secteurs/${s}/${p}`,
          redirige: true,
        });
      });
  it("/en/ et sans langue visent aussi le pilier FR (un seul saut)", () => {
    expect(cheminDepuisLien("https://axion-ia.com/en/secteurs/juridique/audit")?.chemin).toBe(
      "/fr/secteurs/juridique",
    );
    expect(cheminDepuisLien("https://axion-ia.com/secteurs/juridique/audit")?.chemin).toBe(
      "/fr/secteurs/juridique",
    );
  });
  it("hôte étranger, http, identifiants, port : refusés", () => {
    for (const l of [
      "https://exemple.com/fr/roi",
      "http://axion-ia.com/fr/roi",
      "https://u:p@axion-ia.com/fr/roi",
      "https://axion-ia.com:8443/fr/roi",
      "https://axion-ia.com.evil.test/fr/roi",
      "pas une url",
    ])
      expect(cheminDepuisLien(l), l).toBeNull();
  });
  it("la règle partagée est celle que next.config.ts sert vraiment", async () => {
    const regles = (await nextConfig.redirects!()) as Array<{ source: string }>;
    // `etendreRedirections` réécrit la source en /fr, /en et sans langue : on cherche la liste.
    const liste = `:secteur(${SECTEURS_REDIRIGES.join("|")})/:prestation(${PRESTATIONS_REDIRIGEES.join("|")})`;
    expect(regles.filter((r) => r.source.includes(liste)).length).toBeGreaterThanOrEqual(1);
    // Valeur historique de #2694, octet pour octet : un changement doit être voulu.
    expect(REDIRECTION_SECTEURS_PRESTATIONS_VIDES.source).toBe(
      "/:locale(fr|en)/secteurs/:secteur(comptabilite_finance|btp_immobilier|restauration_hotellerie|sante_medecine|juridique|commerce_retail|industrie_logistique|artisanat_services|rh_recrutement|collectivites_public)/:prestation(audit|implementation|un-a-un|sites-web-augmentes|interventions-formations)",
    );
  });
});
