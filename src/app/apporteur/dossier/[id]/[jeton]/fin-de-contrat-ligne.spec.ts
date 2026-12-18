/** IMP-24 : la phrase de fin de contrat de l'espace apporteur (texte pur). */
import { describe, expect, it } from "vitest";

import { TEXTES } from "./textes";

describe("TEXTES.finDeContratLigne", () => {
  it("avec préavis : phrase exacte, préavis de 30 jours et espace ouvert", () => {
    expect(TEXTES.finDeContratLigne("31/12/2026", true)).toBe(
      "Fin du contrat : le 31/12/2026 (préavis de 30 jours). L'espace reste ouvert jusqu'à cette date. Jusqu'à cette date, vous pouvez continuer à nous présenter des entreprises.",
    );
  });
  it("sans préavis : ni 30 jours ni « L'espace reste ouvert »", () => {
    const t = TEXTES.finDeContratLigne("31/12/2026", false);
    expect(t).toContain("Fin du contrat : le 31/12/2026.");
    expect(t).not.toContain("30 jours");
    expect(t).not.toContain("L'espace reste ouvert");
  });
});
