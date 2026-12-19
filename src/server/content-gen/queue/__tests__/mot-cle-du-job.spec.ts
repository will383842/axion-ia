import { describe, it, expect } from "vitest";
import { motCleDuJob } from "../mot-cle-du-job";

describe("motCleDuJob : mot-clé du contrôle de metaTitle", () => {
  it("lit inputPayload.primaryKeyword d'abord", () => {
    expect(
      motCleDuJob(
        { primaryKeyword: "ia pour les pme" },
        { contexteGeneration: { resolvedKeyword: "autre" } },
      ),
    ).toBe("ia pour les pme");
  });
  it("campagne : repli sur contexteGeneration.resolvedKeyword de la sortie", () => {
    expect(
      motCleDuJob({}, { contexteGeneration: { resolvedKeyword: "automatiser la facturation" } }),
    ).toBe("automatiser la facturation");
    expect(
      motCleDuJob(null, { contexteGeneration: { resolvedKeyword: "automatiser la facturation" } }),
    ).toBe("automatiser la facturation");
  });
  it("chaîne vide ou non textuelle : traitée comme absente", () => {
    expect(
      motCleDuJob({ primaryKeyword: "" }, { contexteGeneration: { resolvedKeyword: "x y" } }),
    ).toBe("x y");
    expect(motCleDuJob({ primaryKeyword: 3 }, null)).toBeNull();
  });
  it("rien de connu : null (aucun contrôle, comme aujourd'hui)", () => {
    expect(motCleDuJob(null, null)).toBeNull();
    expect(motCleDuJob({}, {})).toBeNull();
  });
});
