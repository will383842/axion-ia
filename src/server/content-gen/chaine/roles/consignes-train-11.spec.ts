import { describe, expect, it } from "vitest";
import { PROMPT_REDACTEUR_SYSTEME } from "./redacteur";
import { SYSTEM_STRATEG } from "./strateg-brief";

describe("train 11 lot 2 : le calcul montre le gain", () => {
  it.each([
    "« avec l'IA » seulement pour ce que l'outil fait lui-même",
    "celui de l'outil posé en hypothèse",
    "Argent encaissé et heures rendues sur des lignes séparées",
    "arrondies au-dessus",
    "en nommant sa ligne et sa colonne",
    "jamais sans chiffre",
    "jamais une promesse",
    "« Exemple type, non tiré d'un client réel. »",
  ])("porte « %s »", (consigne) => {
    expect(PROMPT_REDACTEUR_SYSTEME).toContain(consigne);
  });

  it("le stratège prévoit les deux colonnes", () => {
    expect(SYSTEM_STRATEG).toContain(
      "le départ et le proposé, colonnes nommées d'après ce qui change vraiment",
    );
  });
});
