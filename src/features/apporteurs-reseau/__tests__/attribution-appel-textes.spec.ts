import { describe, expect, it } from "vitest";

import { bilanAutreOption, messageAutreOption } from "../attribution-appel";

// 2026-12-19 à 10 h (heure de Paris).
const MAINTENANT = new Date("2026-12-19T09:00:00.000Z");

describe("textes de l'option d'un autre collaborateur", () => {
  it("le jour même : l'heure seule", () => {
    const fin = new Date("2026-12-19T17:00:00.000Z");
    expect(messageAutreOption("Lucie", fin, MAINTENANT)).toBe(
      "Lucie a pris cette demande jusqu'à 18 h. Attribuer met fin à sa priorité.",
    );
  });

  it("un autre jour : le jour est dit", () => {
    const fin = new Date("2026-12-20T07:30:00.000Z");
    expect(messageAutreOption("Lucie", fin, MAINTENANT)).toBe(
      "Lucie a pris cette demande jusqu'au dimanche 20 décembre à 8 h 30. Attribuer met fin à sa priorité.",
    );
  });

  it("après l'attribution : le texte est au passé", () => {
    const fin = new Date("2026-12-19T17:00:00.000Z");
    const t = bilanAutreOption("Lucie", fin, MAINTENANT);
    expect(t).toBe("Lucie avait pris cette demande jusqu'à 18 h. Sa priorité a pris fin.");
    expect(t).not.toContain("Attribuer");
  });

  it("sans prénom : un autre collaborateur", () => {
    const fin = new Date("2026-12-19T17:00:00.000Z");
    expect(bilanAutreOption("  ", fin, MAINTENANT)).toContain("Un autre collaborateur avait pris");
  });
});
