// LIBELLE-DIAG (21/12/2026) : le public lit « un échange », jamais l'ancien nom ni une durée.
// « Diagnostic IA » reste le nom INTERNE (console, alertes, reconnaissance du type Calendly).
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { TYPES_RESERVABLES } from "@/server/calendly/types-reservables";

const lire = (c: string) => readFileSync(c, "utf8");
const INTERDIT = /diagnostic\s+ia|\b45[\s-]?min/i;

describe("l'appel public : un échange, sans durée", () => {
  it.each(["diagnostic", "projet"] as const)("%s : ni ancien nom ni durée", (c) => {
    const t = TYPES_RESERVABLES[c];
    const texte = [t.nom, t.titre, t.promesse, t.premiereEtape, t.deuxiemeEtape, t.troisiemeEtape];
    expect(texte.join(" ")).not.toMatch(INTERDIT);
    expect(t.nom).toMatch(/échange/i);
  });

  it("la FAQ du premier échange ne porte plus l'ancien nom", () => {
    expect(lire("src/content/transversal.ts")).not.toMatch(/premier diagnostic IA\b/);
  });

  it.each([
    "src/content/press.ts",
    "src/content/villes/copy/nice.ts",
    "src/components/ville/VilleFaqGeolocalisee.tsx",
    "src/app/[locale]/faq/par-thematique/page.tsx",
    "src/app/[locale]/faq/par-thematique/[categorie]/page.tsx",
  ])("%s : aucun « 45-minute » (version anglaise comprise)", (f) => {
    expect(lire(f)).not.toMatch(/45[ -]minute/i);
  });
});
