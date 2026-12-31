import { describe, expect, it } from "vitest";

import { libelleSource } from "@/app/[locale]/actualites/_v2027/commun";

describe("nom d'une source citée", () => {
  it.each([
    ["CYBER", "https://cyber.gouv.fr/publications/ia", undefined, "cyber.gouv.fr"],
    ["PRESSE", "https://presse.economie.gouv.fr/barometre", "PRESSE", "presse.economie.gouv.fr"],
    ["CNAM", "https://www.cnam.fr/actualites", "Le Cnam", "Le Cnam"],
    ["https://exemple.fr/a", "https://exemple.fr/a", undefined, "exemple.fr"],
    ["Le baromètre 2026", "https://exemple.fr/a", "Éditeur", "Le baromètre 2026"],
    ["CYBER", "adresse illisible", undefined, "CYBER"],
  ])("%s (%s, éditeur %s) : %s", (title, url, publisher, attendu) => {
    expect(libelleSource({ title, url, ...(publisher ? { publisher } : {}) })).toBe(attendu);
  });
});
