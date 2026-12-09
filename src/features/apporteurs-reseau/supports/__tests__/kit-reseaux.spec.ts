// « Mon kit réseaux » : les textes de l'espace respectent les règles fermes (vocabulaire, pas de « ! »,
// « Axion-IA.com » en entier). Le rendu des images et les contenus par réseau vivent dans `supports/reseaux/**`.
import { describe, expect, it } from "vitest";

import { KIT_RESEAUX } from "../kit-reseaux-textes";

const textesPublies = (): string[] => {
  const sortie: string[] = [];
  const parcourir = (v: unknown): void => {
    if (typeof v === "string") sortie.push(v);
    else if (v && typeof v === "object") Object.values(v).forEach(parcourir);
  };
  parcourir(KIT_RESEAUX);
  sortie.push(
    KIT_RESEAUX.etape(1),
    KIT_RESEAUX.duree("10 minutes"),
    KIT_RESEAUX.champ("Intro", 80),
  );
  return sortie;
};

describe("les textes du kit réseaux", () => {
  it.each(textesPublies())("« %s » respecte le vocabulaire", (t) => {
    expect(t).not.toContain("!");
    expect(t).not.toMatch(
      /apporteur d'affaires|indépendant|Grenoble|générée? par IA|Aucun gain garanti/i,
    );
    expect(t).not.toMatch(/Axion-IA(?!\.com)/);
  });

  it("le prompt de photo promet de ne jamais changer le visage", () => {
    expect(KIT_RESEAUX.prompt).toMatch(/Ne modifie jamais mon visage/);
  });
});
