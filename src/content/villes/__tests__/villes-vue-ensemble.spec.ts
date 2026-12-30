/**
 * Vue d'ensemble (REFONTE-445, REFONTE-457) : les textes de ville ne réduisent pas l'audit à « 2 à 3 »
 * ou « 3 à 5 » cas, tâches, automatisations ou priorités. On lit les fichiers sources, champs `en` compris (copie du français).
 * Les délais (« 3 à 5 semaines ») et les trajets restent permis.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "src/content/villes/copy");

const LIMITE =
  /(?<![\d,.])(?:2|deux|3|trois)(?:\s*[-–]\s*|\s+(?:à|a|ou)\s+)(?:3|trois|5|cinq)\s+(?:(?:premiers?|premières?|grands?|grandes?|principaux|principales)\s+)?(?:cas|tâches?|automatisations?|priorités?|chantiers?|usages?|process|processus)(?![\p{L}])/iu;

describe("villes : pas de « 2 à 3 » ni de « 3 à 5 » cas, tâches, automatisations ou priorités", () => {
  const fichiers = readdirSync(DOSSIER).filter((f) => f.endsWith(".ts"));

  it("parcourt bien les fichiers (garde contre un test vide)", () => {
    expect(fichiers.length).toBeGreaterThan(2_000);
  });

  it("aucun fichier de ville ne pose cette limite", () => {
    const fautifs = fichiers.flatMap((f) =>
      readFileSync(join(DOSSIER, f), "utf8")
        .replace(/\\u00a0|\\u202f/gu, " ")
        .split("\n")
        .flatMap((ligne, i) => (LIMITE.test(ligne) ? [`${f}:${i + 1}`] : [])),
    );
    expect(fautifs).toEqual([]);
  });

  it("refuse les tournures visées et laisse passer les délais", () => {
    for (const faux of [
      "identifier 3 à 5 cas d'usage",
      "prioriser 3 à 5 automatisations",
      "vos 3\u00a0à\u00a05 tâches prioritaires",
      "Trois à cinq priorités",
      "3-5 chantiers",
      "identifier 2 à 3 cas d'usage",
      "Nous priorisons 2-3 cas d'usage",
      "deux à trois automatisations",
    ])
      expect(faux).toMatch(LIMITE);
    for (const juste of [
      "déployé en 3 à 5 semaines",
      "Lens à 5 min",
      "13 à 5 cas",
      "1 à 5 jours",
      "sous 2 à 3 semaines",
      "2-3 séances",
    ])
      expect(juste).not.toMatch(LIMITE);
  });
});
