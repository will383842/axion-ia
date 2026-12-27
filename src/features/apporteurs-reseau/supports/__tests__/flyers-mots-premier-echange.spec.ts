import { describe, expect, it } from "vitest";

import { APPEL_CLIENT, APPEL } from "../affiche-journee-ia";
import { CATALOGUE_FICHES } from "../catalogue";
import { textesAideMemoire, textesDeLaFiche } from "../fiches";
import { MAQUETTE_DIRIGEANTS } from "../fiches/dirigeants";
import { APPEL_DIAGNOSTIC, PHRASE_CLIENT } from "../fiches/commun";

// Guide de conviction v2 : le premier pas est un échange avec une personne de l'équipe, gratuit, SANS durée.
// Ces gardes lisent les textes des supports sans rendre de PDF : elles tournent même sans `pdftotext`.
const INTERDITS: [string, RegExp][] = [
  ["« Diagnostic IA »", /diagnostic[\s\u00a0]+ia\b/i],
  ["durée du premier échange", /\b(15|20|30|45)[\s\u00a0]*min/i],
];

const fiches = CATALOGUE_FICHES.map((f): [string, unknown] => [f.cle, textesDeLaFiche(f.cle)]);
const SOURCES: [string, unknown][] = [
  ...fiches.filter(([, t]) => t !== null),
  ["aide-memoire (textes)", textesAideMemoire()],
  ["dirigeants (frise)", MAQUETTE_DIRIGEANTS],
  ["appel commun", [APPEL_DIAGNOSTIC, PHRASE_CLIENT]],
  ["affiche Journée IA", [APPEL, APPEL_CLIENT]],
];

describe("flyers : ni « Diagnostic IA » ni durée du premier échange", () => {
  it.each(SOURCES)("%s", (_cle, textes) => {
    const brut = JSON.stringify(textes);
    for (const [nom, re] of INTERDITS) expect(brut, nom).not.toMatch(re);
  });

  it("l'appel commun dit avec qui se fait l'échange", () => {
    expect(APPEL_DIAGNOSTIC.texte).toContain("une personne de l’équipe");
  });
});
