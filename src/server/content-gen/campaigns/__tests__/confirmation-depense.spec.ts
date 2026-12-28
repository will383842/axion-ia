import { describe, expect, it } from "vitest";
import { evaluerDepense, jugerConfirmation } from "../confirmation-depense";

const depassement = evaluerDepense({
  estimeUsd: 15,
  maxUsd: 30,
  resteJourUsd: 10,
  resteMoisUsd: 100,
  alerteReservation: null,
})!;

describe("jugerConfirmation", () => {
  it("dépassement sans case : manquante", () => {
    expect(jugerConfirmation(depassement, undefined)).toBe("manquante");
    expect(
      jugerConfirmation(depassement, { confirmee: false, montants: depassement.montants }),
    ).toBe("manquante");
  });
  it("case cochée sur les montants montrés : ok", () => {
    expect(
      jugerConfirmation(depassement, { confirmee: true, montants: depassement.montants }),
    ).toBe("ok");
  });
  it("montants périmés : changée, case cochée ou non, même s'il n'y a plus de dépassement", () => {
    expect(jugerConfirmation(depassement, { confirmee: true, montants: "1|2|3|4" })).toBe(
      "changee",
    );
    expect(jugerConfirmation(null, { confirmee: true, montants: depassement.montants })).toBe(
      "changee",
    );
  });
  it("sans dépassement : rien à confirmer", () => {
    expect(jugerConfirmation(null, undefined)).toBe("ok");
    expect(jugerConfirmation(null, { confirmee: false, montants: "" })).toBe("ok");
  });
});
