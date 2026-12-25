/** La page Ressources 2027 renvoie vers la banque d'images (/fr/galerie). */
import { describe, expect, it } from "vitest";

import { TOUTES_2027 } from "../contenu-2027";

describe("Ressources 2027 : banque d'images", () => {
  it("porte un seul lien vers /fr/galerie", () => {
    const liens = TOUTES_2027.filter((l) => l.href === "/fr/galerie");
    expect(liens).toHaveLength(1);
    expect(liens[0]?.titre).toBe("Banque d’images");
  });
});
