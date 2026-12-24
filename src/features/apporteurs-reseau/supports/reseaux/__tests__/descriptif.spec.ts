import { describe, expect, it } from "vitest";
import { descriptifDe, PLAFONDS } from "../textes/descriptif";
import { garderVocabulaire } from "../textes/vocabulaire";
import type { PersonneKit } from "../types";
import { CAMILLE } from "./__fixtures__/personnes";

const premierePhrase = (t: string) => t.slice(0, t.indexOf(".") + 1);

function variante(o: Partial<PersonneKit>): PersonneKit {
  const slug = o.slug ?? "x";
  return {
    ...CAMILLE,
    slug,
    url: `https://axion-ia.com/fr/equipe/${slug}`,
    urlCourte: `axion-ia.com/fr/equipe/${slug}`,
    ...o,
  };
}

const MATRICE: PersonneKit[] = [];
for (const accord of ["f", "m"] as const)
  for (const lieu of [
    ["à Lyon", "Lyon"],
    ["dans les Bouches-du-Rhône", "Bouches-du-Rhône"],
    [null, null],
  ] as const)
    for (const secteurs of [
      [],
      ["santé", "BTP"],
      ["santé", "BTP", "droit", "industrie", "transport"],
    ])
      for (const nom of ["Lou", "Marie-Bérénice"])
        for (const intitule of [
          null,
          "Conseillère en transformation numérique des petites et moyennes entreprises",
        ])
          MATRICE.push(
            variante({
              slug: `p${MATRICE.length}`,
              accord,
              palette: accord === "f" ? "collaboratrice" : "collaborateur",
              lieu: lieu[0],
              lieuCourt: lieu[1],
              secteurs,
              nom,
              intitule: intitule ? intitule.slice(0, 60) : null,
            }),
          );

describe("descriptifDe", () => {
  it("valeurs de Camille", () => {
    const d = descriptifDe(CAMILLE);
    expect(d.titre).toBe(
      "Conseillère en organisation · Collaboratrice Axion-IA.com à Lyon · Formation et intégration de l'IA en entreprise",
    );
    expect(d.court).toBe("Collaboratrice Axion-IA.com à Lyon. Formation et intégration de l'IA.");
    expect(d.court).toHaveLength(69);
    expect(d.moyen).toBe(
      `${d.court} Une entreprise française, des collaborateurs dans toute la France.`,
    );
    expect(d.long.endsWith("Ma page web : https://axion-ia.com/fr/equipe/camille-lyon")).toBe(true);
  });

  it.each(MATRICE.map((p, i) => [i, p] as const))(
    "matrice %i : plafonds, emboîtement, lien",
    (_i, p) => {
      const d = descriptifDe(p);
      expect(d.titre.length).toBeLessThanOrEqual(PLAFONDS.titre);
      expect(d.court.length).toBeLessThanOrEqual(PLAFONDS.court);
      expect(d.moyen.length).toBeLessThanOrEqual(PLAFONDS.moyen);
      expect(d.long.length).toBeLessThanOrEqual(PLAFONDS.long);
      // emboîtement
      expect(d.moyen.startsWith(premierePhrase(d.court))).toBe(true);
      expect(d.long.startsWith(d.moyen)).toBe(true);
      // le lien de LA personne, dans `long` seulement
      expect(d.long.endsWith(`Ma page web : ${p.url}`)).toBe(true);
      for (const t of [d.titre, d.court, d.moyen]) expect(t).not.toContain(p.url);
      // plus de variante Google : quatre longueurs seulement
      expect(Object.keys(d)).toEqual(["titre", "court", "moyen", "long"]);
      // propreté
      for (const t of Object.values(d)) {
        expect(t).not.toMatch(/undefined|null|\s{2}|\s\./);
        expect(t).not.toContain("!");
      }
      // vocabulaire des constantes (jamais de la ville ni du prénom : E6)
      expect(garderVocabulaire(d.moyen.replace(p.lieu ?? "", ""))).toEqual([]);
    },
  );
});

describe("textes de marque (MESSAGES-MARQUE)", () => {
  it("plus d'« utile aux entreprises » ni de « nos services »", () => {
    for (const p of MATRICE.slice(0, 12)) {
      const d = Object.values(descriptifDe(p)).join(" ");
      expect(d).not.toMatch(/utile aux entreprises|nos services|je vous présente nos/i);
      expect(d).toContain("Formation et intégration de l'IA");
    }
  });
});

describe("court : plafond tenu même avec un lieu très long", () => {
  it("la première phrase seule dépassant 80 retombe sur la version sans lieu", () => {
    const d = descriptifDe(
      variante({ lieu: `dans ${"Saint-Rémy-lès-Chevreuse-".repeat(4)}Village` }),
    );
    expect(d.court.length).toBeLessThanOrEqual(PLAFONDS.court);
    expect(d.moyen.startsWith(premierePhrase(d.court))).toBe(true);
  });
});
