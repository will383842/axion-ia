import { describe, expect, it } from "vitest";

import { construireCsvCarnet } from "../export-csv";

describe("export du carnet", () => {
  it("une ligne par personne, une ligne pour une entreprise seule, formules neutralisées", () => {
    const vide = { ville: null, siren: null, siret: null };
    const csv = construireCsvCarnet([
      {
        ...vide,
        id: "1",
        entreprise: "=1+1",
        personnes: [
          {
            id: "p",
            prenom: null,
            nom: "Inventé; dit",
            fonction: null,
            email: null,
            telephone: "+33 6 00 00 00 00",
          },
        ],
      },
      { ...vide, id: "2", entreprise: "Seule", personnes: [] },
    ]);
    expect(csv.startsWith("\uFEFFEntreprise;Ville;SIREN;SIRET;Prénom;Nom;")).toBe(true);
    expect(csv.split("\r\n")).toEqual([
      expect.any(String),
      `'=1+1;;;;;"Inventé; dit";;;+33 6 00 00 00 00`,
      "Seule;;;;;;;;",
      "",
    ]);
  });
});
