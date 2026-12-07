import { describe, expect, it } from "vitest";

import { badgeCollaborateurs } from "../badges-collaborateurs";

const BASE = "/fr/admin";
const HREF = `${BASE}/collaborateurs`;

describe("pastille « Collaborateurs » avec les demandes non rappelées [E3]", () => {
  it("rien à zéro", () => {
    expect(badgeCollaborateurs(HREF, BASE, { aValider: 0, demandesNonRappelees: 0 })).toBeNull();
  });
  it("fiches seules : texte inchangé", () => {
    expect(badgeCollaborateurs(HREF, BASE, { aValider: 2 })).toEqual({
      count: 2,
      tone: "warn",
      label: "À valider : 2",
    });
  });
  it("demandes seules, puis les deux", () => {
    expect(badgeCollaborateurs(HREF, BASE, { aValider: 0, demandesNonRappelees: 3 })?.label).toBe(
      "Demandes d'une page non rappelées : 3",
    );
    expect(badgeCollaborateurs(HREF, BASE, { aValider: 1, demandesNonRappelees: 3 })?.count).toBe(
      4,
    );
  });
  it("seulement sur l'entrée « Collaborateurs »", () => {
    expect(badgeCollaborateurs(`${HREF}/demandes`, BASE, { aValider: 2 })).toBeNull();
  });
});
