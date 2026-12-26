// @vitest-environment node
import { describe, expect, it } from "vitest";
import { refusGestePiecePdf, refusReglagePiecePdf } from "./outbox-piece-pdf";

const ROLES = [
  ["super_admin", true],
  ["admin", true],
  ["responsable_qualite", false],
  ["secretaire", false],
  ["editor", false],
  ["reader", false],
  ["inconnu", false],
  [null, false],
] as const;

describe.each(ROLES)("rôle %s", (role, autorise) => {
  it.each(["facture-envoi", "convention-envoi"])("%s : approuver, refuser, régler", (g) => {
    expect(refusGestePiecePdf(g, role) === null).toBe(autorise);
    expect(refusReglagePiecePdf(g, false, role) === null).toBe(autorise);
    expect(refusReglagePiecePdf(g, true, role) === null).toBe(autorise);
  });

  it("règle générale : seulement si elle lève la relecture", () => {
    expect(refusReglagePiecePdf(null, true, role) === null).toBe(autorise);
    expect(refusReglagePiecePdf(null, false, role)).toBeNull();
  });

  it("autre gabarit : non concerné", () => {
    expect(refusGestePiecePdf("relance-devis-client", role)).toBeNull();
    expect(refusReglagePiecePdf("qualiopi-convocation", true, role)).toBeNull();
  });
});
