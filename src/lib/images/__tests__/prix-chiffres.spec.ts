// @vitest-environment node
import { describe, expect, it } from "vitest";

import { textesDeArbre } from "../contraste";
import { SCHEMAS, verifierTexte } from "../regles";

import { arbresDeToutes } from "./aide";

describe("prix, montants, chiffres et pourcentages", () => {
  it("aucun chiffre hors du rôle « donnees »", async () => {
    for (const r of await arbresDeToutes()) {
      if (r.role === "donnees") continue;
      for (const t of textesDeArbre(r.arbre))
        expect(/\d/.test(t), `${r.role}/${r.nom} : « ${t} »`).toBe(false);
    }
  });

  it("« donnees » montre un chiffre, avec une source https", async () => {
    const [r] = (await arbresDeToutes()).filter((x) => x.role === "donnees");
    expect(textesDeArbre(r!.arbre).some((t) => /\d/.test(t))).toBe(true);
    expect(String(r!.donnees.source)).toMatch(/^https:\/\//);
  });

  it("sans source https, un chiffre est refusé même dans « donnees »", () => {
    expect(verifierTexte("35 %", { role: "donnees" }).length).toBeGreaterThan(0);
    expect(
      verifierTexte("35 %", { role: "donnees", source: "http://exemple.fr" }).length,
    ).toBeGreaterThan(0);
    expect(verifierTexte("35 %", { role: "donnees", source: "https://exemple.fr" })).toEqual([]);
    expect(
      SCHEMAS.donnees.safeParse({
        titre: "Chiffre",
        chiffre: "35 %",
        legende: "des entreprises",
        source: "http://exemple.fr",
      }).success,
    ).toBe(false);
  });

  it("un chiffre ou un pourcentage dans un autre rôle est refusé", () => {
    expect(
      verifierTexte("5 outils pour gagner du temps", { role: "article" }).length,
    ).toBeGreaterThan(0);
    expect(verifierTexte("Gagnez trente pour cent", { role: "article" }).length).toBeGreaterThan(0);
  });

  it("les prix et montants sont refusés partout, même avec une source", () => {
    for (const t of [
      "Dès 990 €",
      "Offre à 50 euros",
      "Prix sur demande",
      "Tarifs 2027",
      "1 200 EUR HT",
    ]) {
      expect(
        verifierTexte(t, { role: "donnees", source: "https://exemple.fr" }).length,
        t,
      ).toBeGreaterThan(0);
    }
  });
});
