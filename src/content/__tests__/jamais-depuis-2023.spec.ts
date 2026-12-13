/**
 * Garde « jamais dater l'expérience IA » (décision de Will, 09/12/2026).
 * Axion-IA.com est une société établie, pas un freelance : « depuis 2023 » et
 * « since 2023 » ne doivent jamais dater l'expérience IA de Williams Jullin ni
 * d'Axion-IA.com. Règle écrite dans docs/charte/CHARTE-AXION-IA-COM.md (§ 2).
 *
 * Liste blanche = cas B documentés : une date qui appartient à un tiers
 * (infrastructure locale, marché, étude), jamais à Axion-IA.com.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..", "..");

const LISTE_BLANCHE: Readonly<Record<string, string>> = {
  "lib/contenu/interdits-publication-doctrine.ts":
    "définition de l'interdit lui-même (motif et raison)",
  "server/content-gen/quality/doctrine-check.ts":
    "définition de l'interdit lui-même (message de refus)",
  "content/villes/copy/chatenay-malabry.ts": "tramway T10 mis en service en 2023 (fait local)",
  "content/villes/copy/morsang-sur-orge.ts": "fait local daté par une source publique",
  "content/knowledge/sector-entries/doctrines-cross.ts":
    "détection de texte généré : date du marché",
  "content/knowledge/sector-entries/it-cyber.ts": "restructuration d'un grand groupe tiers",
  "lib/equipe/garde-independance.ts":
    "définition de l'interdit lui-même (liste des formules refusées)",
  "server/content-gen/pages-collaborateurs/examen/relecture-ecriture.ts":
    "consigne du relecteur : cite l'interdit pour le faire refuser",
};

const MOTIF = /depuis 2023|since 2023/i;

function fichiers(dir: string, acc: string[] = []): string[] {
  for (const nom of readdirSync(dir)) {
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) {
      if (nom === "node_modules") continue;
      fichiers(chemin, acc);
    } else if (/\.(tsx?|json|md|html)$/.test(nom)) {
      acc.push(chemin);
    }
  }
  return acc;
}

describe("jamais dater l'expérience IA (« depuis 2023 »)", () => {
  it("aucun « depuis 2023 » / « since 2023 » dans src/, hors liste blanche documentée", () => {
    const fautes: string[] = [];
    for (const f of fichiers(SRC)) {
      const rel = relative(SRC, f).split("\\").join("/");
      if (/__tests__\//.test(rel) || /\.(spec|test)\.tsx?$/.test(rel)) continue;
      if (rel in LISTE_BLANCHE) continue;
      readFileSync(f, "utf8")
        .split("\n")
        .forEach((ligne, i) => {
          if (MOTIF.test(ligne)) fautes.push(`${rel}:${i + 1}`);
        });
    }
    expect(fautes).toEqual([]);
  });

  it("chaque entrée de la liste blanche contient encore le motif (sinon la retirer)", () => {
    for (const rel of Object.keys(LISTE_BLANCHE)) {
      expect(MOTIF.test(readFileSync(join(SRC, rel), "utf8")), rel).toBe(true);
    }
  });
});
