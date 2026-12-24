import { describe, expect, it } from "vitest";

import { carteDuChemin } from "@/lib/seo/carte-par-chemin";

/** Ces pages ne sont pas des événements : leur image de partage ne porte pas cette étiquette. */
describe("étiquettes des cartes de partage", () => {
  it.each([
    "appel",
    "journee-ia",
    "podcast",
    "secteurs/restauration_hotellerie",
    "politique-deplacement",
  ])("/%s n'a pas la rubrique « evenements »", (chemin) => {
    const carte = carteDuChemin(chemin.split("/"));
    expect(carte.reconnu).toBe(true);
    expect((carte.donnees as { rubrique?: string }).rubrique).not.toBe("evenements");
  });
});
