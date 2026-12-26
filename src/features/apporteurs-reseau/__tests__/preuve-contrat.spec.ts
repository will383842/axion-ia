import { describe, expect, it } from "vitest";

import { preuveContrat } from "../preuve-contrat";

const p = (signatureApporteur: unknown, contratSigneCle: string | null = "k") =>
  preuveContrat({ signatureApporteur, contratSigneCle });

describe("preuve du contrat d'un dossier", () => {
  it.each([[null], [undefined], [[]], ["2.11"]])("sans signature lisible : %j", (s) => {
    expect(p(s)).toBe("signature_absente");
  });
  it.each([[{}], [{ version: "v2" }], [{ nom: "x" }]])("sans numéro de version : %j", (s) => {
    expect(p(s)).toBe("version_absente");
  });
  it("version sans PDF contresigné : contrat absent", () => {
    expect(p({ version: "2.11" }, null)).toBe("contrat_absent");
  });
  it("signature, version et PDF : complète", () => {
    expect(p({ version: "2.11" })).toBe("complete");
  });
});
