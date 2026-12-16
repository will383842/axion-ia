import { describe, it, expect } from "vitest";
import { ETAT_COMMERCIAL, etatCommercial } from "../etat-commercial";

describe("état commercial d'une fiche (pastille Prospect / Client)", () => {
  it("dit « Prospect » pour un prospect, jamais « Client »", () => {
    expect(etatCommercial("prospect").libelle).toBe("Prospect");
    expect(etatCommercial("prospect").estClient).toBe(false);
  });

  it("un devis envoyé reste un prospect : le mot « Client » n'apparaît pas", () => {
    expect(etatCommercial("devis_envoye").libelle).toBe("Devis envoyé");
    expect(etatCommercial("devis_envoye").estClient).toBe(false);
  });

  it("seul un client actif ou ancien porte le mot « client »", () => {
    expect(etatCommercial("client_actif").libelle).toBe("Client");
    expect(etatCommercial("client_actif").estClient).toBe(true);
    expect(etatCommercial("client_inactif").libelle).toBe("Ancien client");
    expect(etatCommercial("client_inactif").estClient).toBe(true);
  });

  it("une affaire perdue se dit « Perdu »", () => {
    expect(etatCommercial("perdu").libelle).toBe("Perdu");
  });

  it("couvre les cinq statuts, sans « markdown » ni « depuis 2023 »", () => {
    expect(Object.keys(ETAT_COMMERCIAL)).toHaveLength(5);
    for (const e of Object.values(ETAT_COMMERCIAL)) {
      expect(e.libelle).not.toMatch(/markdown|depuis 2023/i);
    }
  });
});
