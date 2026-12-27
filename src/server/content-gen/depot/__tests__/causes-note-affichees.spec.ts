/**
 * Dépôt : la perte des 30 points de doctrine se lit dans les avertissements (affichage seul), et les
 * sources de la complétude sont comptées par la fonction du worker de publication.
 * Exemples inventés ; la liste de phrases de la console est simulée.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deposerArticle } from "../depot";
import type { DoctrineCheckResult, DoctrineViolation } from "../../quality/doctrine-check";
import { compterSourcesPourPorte } from "../../quality/compter-sources";
import { SUJET, markdownValide, portsFactices } from "./outils";

vi.mock("../../quality/compter-sources", async (importOriginal) => {
  const reel = await importOriginal<typeof import("../../quality/compter-sources")>();
  return { ...reel, compterSourcesPourPorte: vi.fn(reel.compterSourcesPourPorte) };
});

const phrase = (
  pattern: string,
  severity: "block" | "warn",
  occurrences = 1,
): DoctrineViolation => ({
  pattern,
  severity,
  reason: "Tournure écartée",
  occurrences,
  origine: "phrase-base",
});

function resultat(
  blockingViolations: DoctrineViolation[],
  warnings: DoctrineViolation[] = [],
  passed = blockingViolations.length === 0,
): DoctrineCheckResult {
  return { passed, blockingViolations, warnings, infos: [], axionIaCentricRatio: 1 };
}

async function deposer(doctrine: DoctrineCheckResult, corps = "") {
  const { ports, creer } = portsFactices({ doctrine: async () => doctrine });
  const r = await deposerArticle(ports, [SUJET], {
    id: "E01",
    markdown: markdownValide({ corps: corps ? `## Un exemple\n\n${corps}\n` : "" }),
    ecrire: true,
  });
  expect(r.issue).toBe("ecrit");
  const [d] = creer.mock.calls[0] as unknown as [{ scores: { quality: number } }];
  return {
    note: d.scores.quality,
    perte: r.avertissements.filter((a) => a.startsWith("note : ")),
  };
}

describe("dépôt : cause de la perte des 30 points", () => {
  beforeEach(() => {
    vi.mocked(compterSourcesPourPorte).mockClear();
  });

  it("nomme la phrase bloquée de la console et son nombre d'occurrences", async () => {
    const propre = await deposer(resultat([]));
    const r = await deposer(resultat([phrase("girafe turquoise", "block", 2)]));
    expect(r.note).toBe(propre.note - 30);
    expect(r.perte).toEqual([
      "note : 30 points perdus, phrase bloquée dans la console « girafe turquoise » (2 fois) : Tournure écartée",
    ]);
  });

  it("distingue une règle du code d'une phrase de la console", async () => {
    const regle: DoctrineViolation = {
      pattern: "regle-inventee",
      severity: "block",
      reason: "Motif inventé",
      occurrences: 1,
    };
    expect((await deposer(resultat([regle]))).perte).toEqual([
      "note : 30 points perdus, règle de publication « regle-inventee » (1 fois) : Motif inventé",
    ]);
  });

  it("ne montre rien pour un simple avertissement, et la note ne bouge pas", async () => {
    const propre = await deposer(resultat([]));
    const r = await deposer(resultat([], [phrase("pingouin mauve", "warn")]));
    expect(r).toEqual({ note: propre.note, perte: [] });
  });

  it("ne montre rien pour un montant d'exemple, qui ne coûte rien", async () => {
    const montant: DoctrineViolation = {
      pattern: "prix-non-SSOT:9,80 €",
      severity: "block",
      reason: "Montant",
      occurrences: 1,
    };
    const r = await deposer(resultat([montant]), "Un plat se vend 9,80 € au restaurant.");
    expect(r.perte).toEqual([]);
  });

  it("dit que c'est le prix d'une offre", async () => {
    const montant: DoctrineViolation = {
      pattern: "prix-non-SSOT:3 500 €",
      severity: "block",
      reason: "Montant",
      occurrences: 1,
    };
    const r = await deposer(resultat([montant]), "Notre audit coûte 3 500 € et dure deux jours.");
    expect(r.perte).toEqual([
      "note : 30 points perdus, le texte annonce le prix d'une offre ; montant hors grille « 3 500 € »",
    ]);
  });

  it("dit le point non forçable quand aucun prix d'offre n'est en cause", async () => {
    const montant: DoctrineViolation = {
      pattern: "prix-non-SSOT:300 €",
      severity: "block",
      reason: "Montant",
      occurrences: 1,
    };
    const f = await deposer(
      resultat([montant]),
      "Chez Axion-IA.com, comme dans un cabinet, comptez 3 500 € HT.",
    );
    expect(f.perte).toHaveLength(1);
    expect(f.perte[0]).toContain("point à corriger avant toute approbation");
  });

  it("le dit quand la doctrine échoue sans rien signaler", async () => {
    expect((await deposer(resultat([], [], false))).perte).toEqual([
      "note : 30 points perdus, doctrine non respectée, sans phrase ni règle signalée",
    ]);
  });

  it("compte les sources comme le worker, sans approbation humaine", async () => {
    await deposer(resultat([]));
    expect(compterSourcesPourPorte).toHaveBeenCalledWith(
      false,
      expect.stringContaining("https://www.insee.fr/fr/accueil"),
      false,
    );
  });
});
