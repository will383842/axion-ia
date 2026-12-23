// L4a — verrou de la règle « rendez-vous » : `regleDe` ne peut pas appliquer une règle à un
// contrat qui ne la contient pas. Si le contrat en service (`CONTRAT_VERSION`) est antérieur à la
// première version qui porte la règle (`VERSION_REGLE_RENDEZ_VOUS`), `regleDe` rend `null` pour
// TOUTE signature : on revient à la confirmation par le silence plutôt que d'appliquer une règle
// sans base contractuelle.
import { describe, expect, it, vi } from "vitest";

describe("regleDe — verrou sur la version du contrat en service", () => {
  it("rend null pour toute signature quand CONTRAT_VERSION est antérieur à la règle", async () => {
    vi.doMock("../contrat-v2", () => ({ CONTRAT_VERSION: "2.7", CONTRAT_V2_MARKDOWN: "" }));
    const { regleDe, VERSION_REGLE_RENDEZ_VOUS } = await import("../regle-attribution");
    expect(VERSION_REGLE_RENDEZ_VOUS).toBe("2.8");
    for (const version of ["2.6", "2.7", "2.8", "2.9", "2.10"]) {
      expect(regleDe({ version }, true), `signature ${version}`).toBeNull();
    }
    expect(regleDe({ version: "2.8" }, false)).toBeNull();
  });
});
