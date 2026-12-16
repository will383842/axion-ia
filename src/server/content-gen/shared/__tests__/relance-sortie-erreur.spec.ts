/**
 * CG-L23 : une relance qui échoue ne perd pas la sortie déjà retenue ;
 * seule l'erreur du tout premier appel remonte.
 */
import { describe, it, expect, vi } from "vitest";
import { ProviderError } from "../../providers/IProvider";
import type { GenerationResponse } from "../../providers/IProvider";
import { generateAvecRelance } from "../relance-sortie";

const requete = { systemPrompt: "s", userPrompt: "u" } as never;

function reponse(output: string, costUsd: number): GenerationResponse {
  return { output, costUsd, tokensInput: 10, tokensOutput: 20 } as GenerationResponse;
}

function erreur(cout?: number) {
  const e = new ProviderError("429", "rate_limited", "anthropic", true);
  if (cout !== undefined) e.costUsd = cout;
  return e;
}

describe("generateAvecRelance — relance en échec", () => {
  it("rend la sortie du 1er appel (meta hors norme) avec le coût de l'erreur cumulé", async () => {
    const generer = vi
      .fn()
      .mockResolvedValueOnce(reponse(JSON.stringify({ metaDescription: "trop court" }), 0.01))
      .mockRejectedValueOnce(erreur(0.02));
    const r = await generateAvecRelance(generer, requete, { controleMeta: true });
    expect(generer).toHaveBeenCalledTimes(2);
    expect(r.output).toContain("trop court");
    expect(r.costUsd).toBeCloseTo(0.03);
    expect(r.tokensInput).toBe(10);
  });

  it("erreur sans coût : sortie rendue, coût du 1er appel seul", async () => {
    const generer = vi
      .fn()
      .mockResolvedValueOnce(reponse(JSON.stringify({ metaDescription: "x" }), 0.01))
      .mockRejectedValueOnce(new Error("réseau"));
    const r = await generateAvecRelance(generer, requete, { controleMeta: true });
    expect(r.costUsd).toBeCloseTo(0.01);
  });

  it("le tout premier appel qui échoue remonte l'erreur", async () => {
    const generer = vi.fn().mockRejectedValueOnce(erreur(0.02));
    await expect(generateAvecRelance(generer, requete, { controleMeta: true })).rejects.toThrow(
      "429",
    );
    expect(generer).toHaveBeenCalledTimes(1);
  });
});
