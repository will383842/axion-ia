/**
 * REFONTE-502 (M4) — « vous êtes salarié permanent » n'est dit qu'à un salarié.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { phraseRienASigner } from "@/components/espace-formateur/phrase-rien-a-signer";

describe("Rien à signer", () => {
  it("le salarié lit l'explication", () => {
    expect(phraseRienASigner("salarie")).toMatch(/salarié permanent/);
  });

  it.each(["sous_traitant", "dirigeant", null, undefined, "autre"])(
    "statut %j : phrase neutre",
    (statut) => {
      expect(phraseRienASigner(statut)).not.toMatch(/salarié/);
      expect(phraseRienASigner(statut)).toMatch(/^Aucune pièce ne vous attend\./);
    },
  );

  it.each(["page.tsx", "_v2027/AFaire.tsx"])("%s ne porte plus la phrase en dur", (fichier) => {
    const source = readFileSync(`src/app/[locale]/espace-formateur/${fichier}`, "utf8");
    expect(source).not.toMatch(/C’est le cas normal/);
    expect(source).toContain("phraseRienASigner(");
  });
});
