/**
 * Liste remise au Studio : le lieu est celui de la page publique (`villePublique`), département compris.
 */
import { describe, expect, it } from "vitest";

import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees/consentements";

import { construireListeStudio, type MembreListeStudio } from "../liste-studio";

const JETON = "a".repeat(32);

const membre = (over: Partial<MembreListeStudio> = {}): MembreListeStudio => ({
  id: "11111111-1111-4111-8111-111111111111",
  slug: "julie-loire-atlantique",
  firstName: "Julie",
  status: "publie",
  publicationConsentVersion: TEAM_CONSENT_VERSIONS.publication.apporteurV2.version,
  photoKind: "reelle",
  photoConsentAt: new Date("2026-11-01T00:00:00.000Z"),
  erasureRequestedAt: null,
  photoUrl256: `/api/equipe/photo/${JETON}/256`,
  photoUrl1024: `/api/equipe/photo/${JETON}/1024`,
  apporteurReseauId: "22222222-2222-4222-8222-222222222222",
  photoValideeAt: new Date("2026-11-02T00:00:00.000Z"),
  afficherVille: true,
  citySlug: null,
  locationLabel: "Le Pin (44)",
  departmentCode: "44",
  publishedAt: new Date("2026-11-03T00:00:00.000Z"),
  categoryAnswers: null,
  ...over,
});

const lieu = (m: MembreListeStudio) =>
  construireListeStudio([m], new Set(), "https://axion-ia.com")[0]?.lieu;

describe("construireListeStudio : lieu", () => {
  it("commune « Le Pin (44) » choisie : la commune, grâce au département passé à villePublique", () => {
    expect(lieu(membre())).toBe("Le Pin");
  });

  it("ville non choisie : le département seulement", () => {
    expect(lieu(membre({ afficherVille: false }))).toBe("la Loire-Atlantique");
  });

  it("saisie libre sans code résolu : jamais publiée comme ville, on retombe sur le département", () => {
    expect(lieu(membre({ locationLabel: "12 rue des Lilas" }))).toBe("la Loire-Atlantique");
  });

  it("code du libellé différent du département de la fiche : pas de ville", () => {
    expect(lieu(membre({ locationLabel: "Le Pin (79)" }))).toBe("la Loire-Atlantique");
  });
});
