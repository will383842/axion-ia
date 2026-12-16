// Le dépôt est PUBLIC : artefacts, résumés et journaux d'Actions sont lisibles par
// tous. Les chiffres Search Console (pages, clics, position) partaient en clair
// dans le résumé et dans des artefacts de 90 jours. Cette garde l'interdit.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const WORKFLOWS = [
  "gsc-search-analytics-weekly.yml",
  "meta-mesure.yml",
  "gsc-export-requetes.yml",
] as const;

function lignesExecutables(nom: string): string[] {
  return readFileSync(join(process.cwd(), ".github", "workflows", nom), "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"));
}

describe.each(WORKFLOWS)("%s : aucun chiffre Search Console en clair", (nom) => {
  const lignes = lignesExecutables(nom);

  it("ne publie que le dossier chiffré, un jour au plus", () => {
    const envois = lignes.filter((l) => l.includes("actions/upload-artifact"));
    const chemins = lignes.filter((l) => l.startsWith("path:"));
    const retentions = lignes.filter((l) => l.startsWith("retention-days:"));
    expect(envois.length).toBeGreaterThan(0);
    expect(chemins).toEqual(envois.map(() => "path: upload/"));
    expect(retentions).toEqual(envois.map(() => "retention-days: 1"));
  });

  it("refuse tout fichier non chiffré avant la publication", () => {
    expect(lignes.some((l) => l.includes("! -name '*.enc'"))).toBe(true);
  });

  it("n'affiche aucune ligne de CSV dans le journal ni le résumé", () => {
    const fautives = lignes.filter((l) =>
      /(^|[;&|(]\s*)(head|tail|cat|sed|awk|grep|cut|column|tee)\b[^|]*(\.csv|\$\{?fichier)/.test(l),
    );
    expect(fautives).toEqual([]);
  });
});

describe("entrées et restes du dépôt", () => {
  it("efface les anciens CSV versionnés avant tout abandon faute de secrets", () => {
    const lignes = lignesExecutables("gsc-search-analytics-weekly.yml");
    const effacement = lignes.indexOf("rm -f _AUDIT/search-analytics-*.csv");
    const abandon = lignes.findIndex((l) => l.startsWith('if [ -z "${GSC_OAUTH_REFRESH_TOKEN'));
    expect(effacement).toBeGreaterThan(-1);
    expect(abandon).toBeGreaterThan(effacement);
  });

  it("ne passe pas les pages mesurées par env:, affiché dans le journal", () => {
    const lignes = lignesExecutables("meta-mesure.yml");
    expect(lignes.filter((l) => l.includes("inputs.urls }}"))).toEqual([]);
  });
});
