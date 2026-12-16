import { describe, expect, it } from "vitest";
import { depotAutorise } from "../dossier-ferme";

describe("depotAutorise : règle unique (refusé / résilié)", () => {
  it.each(["identite", "rib", "rc_pro", "vigilance", "immatriculation", "autre"])(
    "dossier refusé : %s refusée",
    (t) => expect(depotAutorise("refuse", t)).toBe(false),
  );
  it("dossier résilié : seule la vigilance URSSAF passe", () => {
    expect(depotAutorise("resilie", "vigilance")).toBe(true);
    for (const t of ["identite", "rib", "rc_pro", "immatriculation", "autre"])
      expect(depotAutorise("resilie", t)).toBe(false);
  });
  it("dossier ouvert : tout passe", () => {
    for (const s of ["dossier_en_cours", "a_verifier", "a_completer", "signe"])
      expect(depotAutorise(s, "rib")).toBe(true);
  });
});
