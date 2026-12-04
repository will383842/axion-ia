import { describe, expect, it } from "vitest";
import { construireDossier, type DossierSemaine } from "./dossier";
import { lirePropositions, validerPropositions } from "./propositions";

function dossier(): DossierSemaine {
  return construireDossier({
    semaine: new Date("2026-11-23T00:00:00Z"),
    besoins: { nouveau: 2 },
    briefs: { valide: 1 },
    refus: [{ role: "expert", code: "generique" }],
    couts: [{ jobId: "j1", role: "redacteur", costUsd: 1, statutJob: "publie" }],
    resultats: [],
    gabarits: [
      { slug: "blog-from-title-v1", contentType: "blog_from_title", systemPrompt: "prompt" },
      { slug: "guide-pilier-v1", contentType: "guide_pilier", systemPrompt: "prompt" },
    ],
  });
}

const PROMPT = "Tu rédiges un article de blog en français, avec une réponse directe en tête.";

function proposition(sur: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    type: "prompt",
    role: "redacteur",
    gabaritSlug: "blog-from-title-v1",
    constat: "Deux refus sur trois viennent de l'expert.",
    hypothese: "Le plan manque de faits datés.",
    changement: PROMPT,
    effetAttendu: "Moins de refus génériques.",
    risque: "Un texte plus court.",
    critereEvaluation: "Taux de réussite sur 20 contenus.",
    ...sur,
  };
}

describe("propositions de l'analyste (C15)", () => {
  it("accepte deux propositions valides, dont un changement de prompt", () => {
    const r = validerPropositions(
      {
        propositions: [
          proposition(),
          proposition({
            type: "brief",
            role: "strateg",
            gabaritSlug: undefined,
            changement: "Exiger un fait daté et sourcé dans chaque brief.",
          }),
        ],
      },
      dossier(),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.propositions).toHaveLength(2);
    expect(r.propositions[0]?.gabaritSlug).toBe("blog-from-title-v1");
    expect(r.propositions[1]?.gabaritSlug).toBeNull();
  });

  it("accepte une liste vide (données insuffisantes)", () => {
    const r = validerPropositions({ propositions: [] }, dossier());
    expect(r.ok).toBe(true);
  });

  it("refuse plus de deux propositions", () => {
    const r = validerPropositions(
      {
        propositions: [
          proposition(),
          proposition({ role: "expert" }),
          proposition({ role: "editeur" }),
        ],
      },
      dossier(),
    );
    expect(r).toEqual({ ok: false, raison: "Plus de 2 propositions" });
  });

  it("refuse deux changements de prompt pour le même rôle", () => {
    const r = validerPropositions(
      {
        propositions: [proposition(), proposition({ gabaritSlug: "guide-pilier-v1" })],
      },
      dossier(),
    );
    expect(r).toEqual({
      ok: false,
      raison: "Deux changements de prompt pour le rôle redacteur",
    });
  });

  it("refuse un gabarit absent du dossier", () => {
    const r = validerPropositions(
      { propositions: [proposition({ gabaritSlug: "inconnu-v1" })] },
      dossier(),
    );
    expect(r).toEqual({ ok: false, raison: "Gabarit inconnu du dossier : inconnu-v1" });
  });

  it("refuse un prompt de remplacement trop court", () => {
    const r = validerPropositions(
      { propositions: [proposition({ changement: "Sois meilleur." })] },
      dossier(),
    );
    expect(r).toEqual({ ok: false, raison: "Prompt de remplacement trop court" });
  });

  it("refuse une hausse de plafond de coût", () => {
    const r = validerPropositions(
      {
        propositions: [
          proposition({
            type: "regle-abandon",
            role: undefined,
            gabaritSlug: undefined,
            changement: "Relever le plafond de coût à 5 $.",
          }),
        ],
      },
      dossier(),
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.raison).toContain("relever_plafond");
  });

  it("refuse une baisse du seuil de la porte", () => {
    const r = validerPropositions(
      {
        propositions: [
          proposition({
            type: "regle-abandon",
            role: undefined,
            gabaritSlug: undefined,
            changement: "Baisser le seuil de la porte qualité à 70.",
          }),
        ],
      },
      dossier(),
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.raison).toContain("baisser_seuil_porte");
  });

  it("refuse un assouplissement de règle de marque", () => {
    const r = validerPropositions(
      {
        propositions: [
          proposition({
            type: "brief",
            role: "strateg",
            gabaritSlug: undefined,
            changement: "Supprimer la règle de marque sur les témoignages.",
          }),
        ],
      },
      dossier(),
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.raison).toContain("assouplir_regle_marque");
  });

  it("rejoue les règles de marque vérifiables par le code", () => {
    const r = validerPropositions(
      { propositions: [proposition({ constat: "Le lien Calendly est cliqué." })] },
      dossier(),
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.raison).toContain("calendly");
  });

  it("lit un JSON encadré de ``` et rejette un JSON illisible", () => {
    const texte = "```json\n" + JSON.stringify({ propositions: [proposition()] }) + "\n```";
    expect(lirePropositions(texte, dossier()).ok).toBe(true);
    expect(lirePropositions("désolé, je n'ai pas de JSON", dossier())).toEqual({
      ok: false,
      raison: "Sortie illisible (aucun objet JSON dans la réponse)",
    });
  });

  it("rejette une sortie hors schéma", () => {
    const r = validerPropositions({ propositions: [{ type: "autre" }] }, dossier());
    expect(r.ok).toBe(false);
  });
});
