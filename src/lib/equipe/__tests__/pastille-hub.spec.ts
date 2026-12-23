import { describe, expect, it } from "vitest";
import { motCompteurCollaborateurs, pastilleHub } from "../accords-hub";

describe("pastilleHub : nombre et accord calculés sur les mêmes personnes", () => {
  it("des personnes placées : on compte les placées, l'accord suit ce nombre", () => {
    const p = pastilleHub(["f"], ["m", "m", "f"]);
    expect(p.nombre).toBe(1);
    expect(motCompteurCollaborateurs(p.accords)).toBe("collaboratrice");
  });
  it("plusieurs placées : pluriel accordé", () => {
    const p = pastilleHub(["f", "f"], ["m"]);
    expect(p.nombre).toBe(2);
    expect(motCompteurCollaborateurs(p.accords)).toBe("collaboratrices");
  });
  it("aucune placée : la pastille reprend la liste, jamais 0", () => {
    const p = pastilleHub([], ["m", "m", "f"]);
    expect(p.nombre).toBe(3);
    expect(motCompteurCollaborateurs(p.accords)).toBe("collaborateurs");
  });
  it("ni placée ni listée : 0", () => {
    expect(pastilleHub([], []).nombre).toBe(0);
  });
});
