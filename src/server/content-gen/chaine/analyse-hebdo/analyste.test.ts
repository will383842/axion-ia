import { describe, expect, it } from "vitest";
import { construireDossier, type DossierSemaine } from "./dossier";
import {
  MAX_TOKENS_ANALYSTE,
  MODELE_ANALYSTE,
  PROMPT_ANALYSTE_SYSTEME,
  demanderPropositions,
  promptAnalyste,
  type AppelAnalyste,
} from "./analyste";

function dossier(): DossierSemaine {
  return construireDossier({
    semaine: new Date("2026-11-23T00:00:00Z"),
    besoins: { nouveau: 2 },
    briefs: { valide: 1 },
    refus: [{ role: "expert", code: "generique" }],
    couts: [],
    resultats: [],
    gabarits: [
      { slug: "blog-from-title-v1", contentType: "blog_from_title", systemPrompt: "prompt" },
    ],
  });
}

const sortieValide = JSON.stringify({
  propositions: [
    {
      type: "brief",
      role: "strateg",
      constat: "Deux refus sur trois viennent de l'expert.",
      hypothese: "Le plan manque de faits datés.",
      changement: "Exiger un fait daté et sourcé dans chaque brief.",
      effetAttendu: "Moins de refus génériques.",
      risque: "Un brief plus long.",
      critereEvaluation: "Taux de réussite sur 20 contenus.",
    },
  ],
});

describe("analyste hebdomadaire (C15)", () => {
  it("le prompt écrit « Axion-IA.com » et jamais « Axion-IA » seul", () => {
    expect(PROMPT_ANALYSTE_SYSTEME).toContain("Axion-IA.com");
    expect(PROMPT_ANALYSTE_SYSTEME).not.toMatch(/Axion-IA(?!\.com)/);
  });

  it("appelle Opus une fois, avec le dossier en données, et valide la sortie", async () => {
    const appels: Parameters<AppelAnalyste>[0][] = [];
    const appel: AppelAnalyste = async (requete) => {
      appels.push(requete);
      return { texte: sortieValide, coutUsd: 0.12 };
    };
    const r = await demanderPropositions(dossier(), appel);
    expect(r).toEqual({
      ok: true,
      propositions: [expect.objectContaining({ type: "brief", role: "strateg" })],
      coutUsd: 0.12,
    });
    expect(appels).toHaveLength(1);
    const requete = appels[0]!;
    expect(requete.modele).toBe(MODELE_ANALYSTE);
    expect(requete.maxTokens).toBe(MAX_TOKENS_ANALYSTE);
    expect(requete.system).toBe(PROMPT_ANALYSTE_SYSTEME);
    expect(requete.user).toContain('"semaine": "2026-11-23"');
  });

  it("une sortie invalide remonte le coût déjà dépensé, sans proposition", async () => {
    const appel: AppelAnalyste = async () => ({ texte: "je ne sais pas", coutUsd: 0.05 });
    const r = await demanderPropositions(dossier(), appel);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.coutUsd).toBe(0.05);
    expect(r.raison).toContain("Sortie illisible");
  });

  it("le prompt de l'analyste ne contient aucune ville d'implantation ni promesse de gain", () => {
    expect(PROMPT_ANALYSTE_SYSTEME).not.toMatch(
      /g[\s._-]*r[\s._-]*e[\s._-]*n[\s._-]*o[\s._-]*b[\s._-]*l/i,
    );
    expect(PROMPT_ANALYSTE_SYSTEME).not.toMatch(/aucun\s+gain\s+garanti/i);
    expect(promptAnalyste(dossier())).toContain("Dossier de la semaine");
  });
});
