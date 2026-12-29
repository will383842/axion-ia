import { describe, expect, it } from "vitest";

import { etapeDeVente } from "../etape-vente";

describe("étape de la vente, lue de ce qui est enregistré", () => {
  it.each([
    ["a_l_etude", false, [], "declaree"],
    ["reservee", false, [], "declaree"],
    ["reservee", true, [], "rendez_vous"],
    ["validee", false, [], "rendez_vous"],
    ["confirmee", false, [], "declaree"],
    ["reservee", false, ["due"], "payee"],
    ["terminee", false, ["versee"], "versee"],
    ["confirmee", false, ["versee", "due"], "payee"],
    ["expiree", false, [], null],
    ["non_disponible", false, ["annulee"], null],
    ["en_attente", false, [], null],
  ] as const)("%s, rendez-vous %s, %j : %s", (etat, rdv, statuts, attendu) => {
    expect(
      etapeDeVente(
        etat,
        rdv,
        statuts.map((statut) => ({ statut })),
      ),
    ).toBe(attendu);
  });

  it("commission suspendue : jamais « Payée » ; close à 0 € : jamais « Versée »", () => {
    expect(etapeDeVente("validee", false, [{ statut: "due", suspendue: true }])).toBe(
      "rendez_vous",
    );
    expect(etapeDeVente("terminee", false, [{ statut: "versee", montantCents: 0 }])).toBe("payee");
    expect(
      etapeDeVente("terminee", false, [
        { statut: "versee", montantCents: 0 },
        { statut: "versee", montantCents: 50_000 },
      ]),
    ).toBe("versee");
  });
});
