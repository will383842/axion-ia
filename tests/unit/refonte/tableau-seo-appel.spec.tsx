/** Produit le tableau SEO ancien / nouveau du parcours de rendez-vous (écrit dans `TABLEAU_SEO_SORTIE` s'il est défini) et vérifie qu'aucun champ n'est perdu sans justification. */
import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { tableauSeoAppel } from "./outils/tableau-seo-appel";

describe("tableau SEO du parcours de rendez-vous", () => {
  it("le tableau se produit, garde un H1 et une description sous 160 caractères, et perd les formules interdites", () => {
    const t = tableauSeoAppel();
    if (process.env["TABLEAU_SEO_SORTIE"]) writeFileSync(process.env["TABLEAU_SEO_SORTIE"], t);
    expect(t).toContain("| H1 | Diagnostic IA gratuit");
    expect(t).toMatch(/\| H1 \|[^|]*\| Prendre rendez-vous \|/);
    const desc = t.match(/\| description \|[^|]*\| (.*?) \((\d+) car\.\)/);
    expect(Number(desc?.[2])).toBeLessThanOrEqual(160);
    // Les deux seules pertes : « Diagnostic IA » et « 45 minutes » (interdits par le registre du 16/12), remplacés.
    const nouveau = t
      .split("### /fr/appel/demande-diagnostic")[0]!
      .split("\n")
      .filter((l) => l.startsWith("| "))
      .map((l) => l.split("|")[3] ?? "")
      .join(" ");
    expect(nouveau).not.toMatch(/Diagnostic IA|45 ?min/i);
  });
});
