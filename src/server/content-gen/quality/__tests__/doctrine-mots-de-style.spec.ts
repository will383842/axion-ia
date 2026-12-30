/**
 * Mots de style réglés sur « bloquer » en base : l'emploi banal avertit, la promesse de
 * supériorité sur la maison et les fautes de fond bloquent toujours.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    bannedPhrase: {
      findMany: vi.fn().mockResolvedValue(
        ["unique", "le meilleur", "révolutionnaire", "en personne"].map((pattern) => ({
          pattern,
          reason: "Phrase interdite",
          severity: "block",
        })),
      ),
    },
  },
}));

import { qualityFromScores } from "../article-quality";
import { checkDoctrine } from "../doctrine-check";

describe("mots de style : un emploi banal avertit sans bloquer", () => {
  it.each([
    "Gardez une source unique pour vos données clients.",
    "Le meilleur moment pour commencer est après la clôture.",
    "Chaque dossier reçoit un numéro unique.",
    "Le meilleur moyen de préparer un audit est de lister les tâches.",
    "Cette invention n'a rien de révolutionnaire pour un artisan.",
    "Un guichet unique simplifie les démarches.",
    "Une formation doit avoir un objectif unique.",
  ])("« %s »", async (phrase) => {
    const r = await checkDoctrine(phrase);
    expect(r.passed, JSON.stringify(r.blockingViolations)).toBe(true);
    const averti = r.warnings.find((w) => w.phraseCitee !== undefined);
    expect(averti?.reason).toContain(phrase);
    expect(qualityFromScores(94, 94, r.passed)).toBe(qualityFromScores(94, 94, true));
  });
});

describe("toujours refusé", () => {
  it.each([
    "Axion-IA.com est le meilleur cabinet de la région.",
    "Notre accompagnement est unique.",
    "Le meilleur cabinet IA pour une PME.",
    "Une formation IA unique en France.",
    "Axion-IA.com intervient partout. C'est le meilleur choix.",
    "Une méthode révolutionnaire, signée Axion-IA.com.",
    "Notre organisme est certifié Qualiopi.",
    "Nous vous garantissons des gains de productivité.",
    "L'audit IA coûte 3 500 € HT.",
    "Un consultant se déplace en personne.",
  ])("« %s »", async (phrase) => {
    const r = await checkDoctrine(phrase);
    expect(r.passed).toBe(false);
  });

  it("une phrase banale n'efface pas la promesse voisine", async () => {
    const r = await checkDoctrine(
      "Gardez une source unique. Axion-IA.com propose un accompagnement unique.",
    );
    expect(r.blockingViolations).toEqual([
      expect.objectContaining({ pattern: "unique", occurrences: 1 }),
    ]);
  });
});
