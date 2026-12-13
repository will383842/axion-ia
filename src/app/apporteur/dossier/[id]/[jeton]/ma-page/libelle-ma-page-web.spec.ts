// Lot 1 « Ma page web » : aucun texte apporteur ne dit « Ma page » sans « web » (sauf la clause
// contractuelle « Ma page dans l'équipe », citée dans l'accord signé).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { mapageSousTitre, ONGLETS, SOUS_ONGLETS } from "../textes-espace";
import { TEXTES_PAGE } from "./textes";

const FICHIERS = [
  "../../../../../../lib/email/templates/apporteur-page-invitation.tsx",
  "../../../../../../lib/email/templates/apporteur-page-en-ligne.tsx",
  "../../../../../../lib/email/templates/apporteur-page-precisions.tsx",
  "../../../../../../lib/email/templates/apporteur-page-refusee.tsx",
  "./textes-v2.ts",
  "./textes.ts",
];

describe("libellé « Ma page web »", () => {
  it("menu et sous-titre", () => {
    expect(ONGLETS.mapage).toBe("Ma page web");
    expect(SOUS_ONGLETS.documents.mapage).toBe("Ma page web");
    expect(mapageSousTitre).toBe("pour booster votre visibilité");
    expect(TEXTES_PAGE.titre).toBe("Ma page web");
  });

  it.each(FICHIERS)("%s : jamais « Ma page » sans « web »", (f) => {
    const src = readFileSync(new URL(f, import.meta.url), "utf8")
      .split("\n")
      .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
      .join("\n")
      .replaceAll("Ma page dans l'équipe", "");
    expect(src.match(/Ma page(?! web)/g)).toBeNull();
  });
});
