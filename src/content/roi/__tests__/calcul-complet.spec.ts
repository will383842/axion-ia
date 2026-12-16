import { describe, expect, it } from "vitest";

import { coutsAnnuels, euros, libelleRetour, lignesScenarios } from "../calcul-complet";

describe("calcul complet de /fr/roi (exemple fictif)", () => {
  it("les coûts annuels font 3 110 € (abonnement + relecture + entretien)", () => {
    expect(coutsAnnuels()).toBe(3110);
  });

  it("les trois scénarios donnent les nets 310 / 3 730 / 7 150 €", () => {
    const l = lignesScenarios();
    expect(l.map((x) => x.valeurAnnuelle)).toEqual([3420, 6840, 10260]);
    expect(l.map((x) => x.netAnnuel)).toEqual([310, 3730, 7150]);
  });

  it("les délais de retour sont arrondis vers le bas, jamais « et demi »", () => {
    const l = lignesScenarios();
    expect(l[0]?.retour).toBe("plus de 19 ans : ne pas investir en l'état");
    expect(l[1]?.retour).toBe("un peu plus de 19 mois");
    expect(l[2]?.retour).toBe("un peu plus de 10 mois");
    for (const x of l) expect(x.retour).not.toMatch(/et demi/);
  });

  it("un net nul ou négatif ne rembourse jamais", () => {
    expect(libelleRetour(0, 6000)).toBe("jamais");
    expect(libelleRetour(-5, 6000)).toBe("jamais");
  });

  it("formate les euros avec une espace fine insécable", () => {
    expect(euros(10260)).toBe("10 260 €");
  });
});
