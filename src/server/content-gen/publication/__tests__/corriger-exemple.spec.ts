/** Corriger un passage d'un exemple inventé : le bloc conservé suit, l'exemple reste reconnu. */
import { describe, expect, it } from "vitest";

import { evaluerB03 } from "@/server/content-gen/porte-qualite/criteres/doctrine";
import { contenuDepuisSortie } from "@/server/content-gen/porte-qualite/observation";
import { corrigerPassage } from "../corriger-passage";

const BLOC =
  "<p>Exemple type, non tiré d'un client réel. Hypothèses : prix de vente 100 € HT, coût 60 € HT.</p>";
const avant = {
  title: "Calculer une marge",
  bodyHtml: `<h2>Un cas</h2>${BLOC}<p>Suite.</p>`,
  apportsMarques: [{ type: "A", html: BLOC }],
};
const b03 = (sortie: Record<string, unknown>) =>
  evaluerB03({ ...contenuDepuisSortie("guide", sortie)!, relectureHumaine: true });
const corriger = (ancien: string, nouveau: string) => {
  const r = corrigerPassage(avant, ancien, nouveau);
  if (!r.ok) throw new Error(r.message);
  return r.sortie;
};

describe("exemple corrigé à la main", () => {
  it("avant correction, l'exemple est admis", () => {
    expect(b03(avant).statut).toBe("ok");
  });

  it("un exemple corrigé reste admis : le bloc conservé porte la même correction", () => {
    const s = corriger("coût 60 € HT", "coût 70 € HT");
    expect((s["apportsMarques"] as { html: string }[])[0]!.html).toContain("coût 70 € HT");
    expect(s["bodyHtml"]).toContain((s["apportsMarques"] as { html: string }[])[0]!.html);
    expect(b03(s).preuves).toEqual([]);
    // La sortie d'origine n'est pas modifiée.
    expect(avant.apportsMarques[0]!.html).toBe(BLOC);
  });

  it.each([
    ["un vrai tarif de la maison", "coût 60 € HT", "coût 1 490 € HT"],
    ["un nom d'offre", "coût 60 € HT", "coût de notre audit 60 € HT"],
  ])("la correction qui ajoute %s reste refusée", (_n, ancien, nouveau) => {
    expect(b03(corriger(ancien, nouveau)).statut).toBe("echec");
  });
});

describe("bloc sans étiquette", () => {
  const NU = "<p>Hypothèses : prix de vente 100 € HT, coût 60 € HT.</p>";

  it("écrire l'étiquette à la main n'admet pas un prix refusé avant", () => {
    const sortie = {
      title: "Calculer une marge",
      bodyHtml: `<h2>Un cas</h2>${NU}<p>Suite.</p>`,
      apportsMarques: [{ type: "A", html: NU }],
    };
    expect(b03(sortie).statut).toBe("echec");
    const r = corrigerPassage(
      sortie,
      "Hypothèses :",
      "Exemple type, non tiré d'un client réel. Hypothèses :",
    );
    if (!r.ok) throw new Error(r.message);
    expect(b03(r.sortie).statut).toBe("echec");
    expect((r.sortie["apportsMarques"] as { html: string }[])[0]!.html).toBe(NU);
  });
});
