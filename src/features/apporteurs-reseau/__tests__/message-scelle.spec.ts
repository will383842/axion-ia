import { describe, expect, it } from "vitest";

import { messageScelle, requeteScellee } from "../message-scelle";

const lire = (requete: string) => new URLSearchParams(requete);

describe("message de retour porté par l'adresse (recette 99, N2)", () => {
  it("affiche le message scellé par une action, accents compris", () => {
    const m = "Versement enregistré : 12,50 € (réf. a&b).";
    const q = lire(requeteScellee("retour", m));
    expect(messageScelle("retour", q.get("retour")!, q.get("sceau")!)).toBe(m);
  });

  it("n'affiche ni un texte d'adresse, ni un message modifié, ni une erreur rejouée en succès", () => {
    const q = lire(requeteScellee("erreur", "Refusé."));
    const sceau = q.get("sceau")!;
    expect(messageScelle("erreur", "Appelez ce numéro", undefined)).toBeUndefined();
    expect(messageScelle("erreur", "Appelez ce numéro", sceau)).toBeUndefined();
    expect(messageScelle("retour", "Refusé.", sceau)).toBeUndefined();
  });
});
