/**
 * CG-L23 : `sortieTronquee` décrit la sortie LIVRÉE. Passe 1 : JSON lisible, non coupé, trop
 * court. Passe 2 : sortie coupée et illisible (jamais retenue). Le drapeau ne doit pas passer à vrai.
 */
import { describe, it, expect, vi } from "vitest";

const { relance } = vi.hoisted(() => ({ relance: vi.fn() }));

vi.mock("../../shared/relance-sortie", async (orig) => ({
  ...(await orig<typeof import("../../shared/relance-sortie")>()),
  generateAvecRelance: relance,
}));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));

import { qaDerivedGenerator } from "../qa-derived";
import type { GeneratorBaseInput } from "../types";

const base = { costUsd: 0, tokensInput: 1, tokensOutput: 1, relances: 0 };

describe("qa_derived — drapeau sortieTronquee", () => {
  it("reste faux quand seule une sortie illisible (non retenue) était coupée", async () => {
    relance
      .mockResolvedValueOnce({
        ...base,
        output: JSON.stringify({ directAnswer: "court", answerHtml: "<p>court</p>" }),
      })
      .mockResolvedValue({ ...base, output: '{"directAnswer": "coupé', tronque: true });
    const out = await qaDerivedGenerator.generate({
      jobId: "j1",
      contentType: "qa_derived",
      primaryKeyword: "automatisation comptable",
      targetSearchIntent: "informational",
      targetAudienceSize: "PME",
    } as unknown as GeneratorBaseInput);
    expect(relance.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(out.sortieTronquee).toBeUndefined();
  });
});
