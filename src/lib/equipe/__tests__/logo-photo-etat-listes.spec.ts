/** Hub, hubs par type et liste du Studio : l'adresse des photos suit l'état de l'interrupteur du logo. */
import { describe, expect, it } from "vitest";
import { construireHubEquipe } from "../hub";
import { composerHubType } from "../hub-type";
import { indexable, TYPE_APPORTEUR } from "../__fixtures__/hub-type";
import type { PointCarteMembre } from "../collaborateurs";
import { TEAM_CONSENT_VERSIONS } from "../donnees/consentements";
import {
  construireListeStudio,
  type MembreListeStudio,
} from "@/server/content-gen/pages-collaborateurs/liste-studio";

const JETON = "1a2b3c4d" + "5".repeat(24);
const photo = {
  photoUrl256: `/api/equipe/photo/${JETON}/256`,
  photoUrl1024: `/api/equipe/photo/${JETON}/1024`,
};
const membres = [
  indexable({ slug: "camille-lyon", ...photo }),
  indexable({ slug: "thomas-nantes", ...photo }),
];
const points: PointCarteMembre[] = membres.map((m) => ({
  slug: m.slug,
  firstName: m.firstName,
  category: "apporteur",
  citySlug: null,
  afficherVille: true,
  locationLabel: "Lyon (69)",
  departmentCode: "69",
  latitude: 45.76,
  longitude: 4.84,
}));

const L2 = /-axion-ia-[a-f0-9]{8}-l2-/;
const ANCIEN = /-axion-ia-[a-f0-9]{8}-(256|640|1024)\./;
const photos = (fiches: ReadonlyArray<{ photo?: unknown }>) =>
  JSON.stringify(fiches.map((f) => f.photo));

describe("construireHubEquipe : adresse des photos", () => {
  it("allumé : fiches et carte portent `l2`", () => {
    const h = construireHubEquipe(membres, points, true);
    const fiches = h.sections.flatMap((s) => s.fiches).filter((f) => f.photo);
    expect(fiches.length).toBeGreaterThan(0);
    expect(photos(fiches)).toMatch(L2);
    expect(photos(h.fichesCarte)).toMatch(L2);
  });
  it("éteint : l'adresse d'avant, aucune trace de `l2`", () => {
    const h = construireHubEquipe(membres, points, false);
    const fiches = h.sections.flatMap((s) => s.fiches).filter((f) => f.photo);
    expect(fiches.length).toBeGreaterThan(0);
    expect(photos(fiches)).toMatch(ANCIEN);
    expect(photos(fiches)).not.toContain("-l2-");
    expect(photos(h.fichesCarte)).not.toContain("-l2-");
  });
});

describe("composerHubType : adresse des photos", () => {
  it("allumé : fiches et carte portent `l2`", () => {
    const h = composerHubType(TYPE_APPORTEUR, membres, points, true);
    expect(h.fiches.length).toBe(2);
    expect(photos(h.fiches)).toMatch(L2);
    expect(photos(h.fichesCarte)).toMatch(L2);
  });
  it("éteint : l'adresse d'avant", () => {
    const h = composerHubType(TYPE_APPORTEUR, membres, points, false);
    expect(h.fiches.length).toBe(2);
    expect(photos(h.fiches)).toMatch(ANCIEN);
    expect(photos(h.fiches)).not.toContain("-l2-");
    expect(photos(h.fichesCarte)).not.toContain("-l2-");
  });
});

const membreStudio = (): MembreListeStudio => ({
  id: "11111111-1111-4111-8111-111111111111",
  slug: "julie-loire-atlantique",
  firstName: "Julie",
  status: "publie",
  publicationConsentVersion: TEAM_CONSENT_VERSIONS.publication.apporteurV2.version,
  photoKind: "reelle",
  photoConsentAt: new Date("2026-11-01T00:00:00.000Z"),
  erasureRequestedAt: null,
  ...photo,
  apporteurReseauId: "22222222-2222-4222-8222-222222222222",
  photoValideeAt: new Date("2026-11-02T00:00:00.000Z"),
  afficherVille: true,
  citySlug: null,
  locationLabel: "Le Pin (44)",
  departmentCode: "44",
  publishedAt: new Date("2026-11-03T00:00:00.000Z"),
  categoryAnswers: null,
});

describe("construireListeStudio : adresse de la photo", () => {
  it("allumé : `l2`", () => {
    const [f] = construireListeStudio([membreStudio()], new Set(), "https://axion-ia.com", true);
    expect(f?.urlPhoto).toMatch(L2);
  });
  it("éteint : l'adresse d'avant", () => {
    const [f] = construireListeStudio([membreStudio()], new Set(), "https://axion-ia.com", false);
    expect(f?.urlPhoto).toMatch(ANCIEN);
    expect(f?.urlPhoto).not.toContain("-l2-");
  });
});
