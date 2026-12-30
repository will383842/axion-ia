/** Un numéro illisible ne doit jamais devenir « aucune donnée trouvée ». */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ dechiffrer: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: m.dechiffrer,
  PII_DECRYPT_PLACEHOLDER: "[mention technique]",
}));

import { comparerTelephone, conclusionTelephone, nomPourApercu } from "../comparer-telephone";

const E164 = "+33639981234";

// Accolades : une fonction rendue ici serait rappelée par vitest comme nettoyage.
beforeEach(() => {
  m.dechiffrer.mockReset().mockImplementation((v: string) => v);
});

describe("comparerTelephone", () => {
  it.each([
    ["06 39 98 12 34", "oui"],
    ["+33 6 39 98 12 34", "oui"],
    ["06 39 98 56 78", "non"],
    ["poste 12, demander Camille", "illisible"],
    ["", "non"],
    [null, "non"],
  ])("%s : %s", (stocke, attendu) => {
    expect(comparerTelephone(stocke, E164)).toBe(attendu);
  });

  it("valeur abîmée ou clé absente : illisible, jamais « non »", () => {
    m.dechiffrer.mockReturnValue("[mention technique]");
    expect(comparerTelephone("enc:v1:x", E164)).toBe("illisible");
    expect(nomPourApercu("enc:v1:x")).toBe("nom illisible");
    m.dechiffrer.mockImplementation(() => {
      throw new Error("abîmé");
    });
    expect(comparerTelephone("enc:v1:x", E164)).toBe("illisible");
    expect(nomPourApercu("enc:v1:x")).toBe("nom illisible");
  });
});

describe("conclusionTelephone", () => {
  it("n'affirme « aucune donnée » que si tout a été comparé", () => {
    expect(conclusionTelephone(0, 0)).toMatch(/Aucune donnée trouvée/);
    const partielle = conclusionTelephone(0, 2);
    expect(partielle).not.toMatch(/Aucune donnée trouvée/);
    expect(partielle).toMatch(/INCOMPLÈTE[\s\S]*2 numéro\(s\)/);
    expect(conclusionTelephone(1, 2)).toMatch(/^1 enregistrement[\s\S]*2 numéro\(s\)/);
  });
});
