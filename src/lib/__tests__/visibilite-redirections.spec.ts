import { describe, expect, it } from "vitest";
import { cheminVisibilite } from "../visibilite-redirections";

const P = "admin-x";

describe("cheminVisibilite (C3)", () => {
  it.each([
    [`/fr/${P}/analytics`, `/fr/${P}/content-gen/pilotage?onglet=prospects`],
    [`/fr/${P}/analytics/`, `/fr/${P}/content-gen/pilotage?onglet=prospects`],
    [`/fr/${P}/content-gen/keyword-tracking`, `/fr/${P}/content-gen/pilotage?onglet=google`],
    [`/fr/${P}/content-gen/keyword-strategy`, `/fr/${P}/content-gen/pilotage?onglet=google`],
    [`/en/${P}/analytics`, `/en/${P}/content-gen/pilotage?onglet=prospects`],
  ])("%s → %s", (depuis, vers) => {
    expect(cheminVisibilite(depuis, P)).toBe(vers);
  });

  it("ne touche ni la destination, ni les autres écrans, ni un autre préfixe", () => {
    for (const chemin of [
      `/fr/${P}/content-gen/pilotage`,
      `/fr/${P}/analytics/autre`,
      `/fr/${P}/content-gen/keyword-tracking/x`,
      `/fr/${P}/web-vitals`,
      `/fr/autre/analytics`,
      `/fr/analytics`,
      `/fr/${P}/constructor`,
    ]) {
      expect(cheminVisibilite(chemin, P), chemin).toBeNull();
    }
  });

  it("un préfixe contenant des caractères spéciaux n'ouvre pas de motif", () => {
    expect(cheminVisibilite("/fr/adminXy/analytics", "admin.y")).toBeNull();
  });
});
