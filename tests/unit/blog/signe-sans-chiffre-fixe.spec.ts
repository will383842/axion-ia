/**
 * Le signe de l'en-tête d'un article ne porte jamais un chiffre écrit en dur dans les
 * messages : analyse, guide et sélection le tirent du contenu (ou n'en ont pas). Rougit si un
 * chiffre fixe revient dans `commun.<langue>.json`.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Signe = Record<string, { grand?: string; legende?: string } | undefined>;

for (const langue of ["fr", "en"] as const) {
  describe(`signe.* (${langue})`, () => {
    const signe = (
      JSON.parse(readFileSync(`src/messages/gabarits/commun.${langue}.json`, "utf8")) as {
        signe: Signe;
      }
    ).signe;

    it("aucun `grand` ni aucune légende ne contient de chiffre", () => {
      for (const [gabarit, v] of Object.entries(signe)) {
        expect(v?.grand ?? "", `${gabarit}.grand`).not.toMatch(/\d/);
        expect(v?.legende ?? "", `${gabarit}.legende`).not.toMatch(/\d/);
      }
    });

    it("analyse n'a pas de signe ; guide et sélection n'ont qu'une légende", () => {
      expect(signe.analyse).toBeUndefined();
      expect(signe.guide?.grand).toBeUndefined();
      expect(signe.selection?.grand).toBeUndefined();
      expect(signe.guide?.legende).toBeTruthy();
      expect(signe.selection?.legende).toBeTruthy();
    });
  });
}
