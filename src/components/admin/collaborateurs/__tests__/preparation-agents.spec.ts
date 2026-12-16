import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/equipe/correction-agents", () => ({
  demanderCorrectionAgentsAction: vi.fn(),
}));

import { phrasesAvisPhoto } from "../PreparationAgents";

describe("avis de l'IA de vision (console, lot 5)", () => {
  it("aucun avis rendu : le dit", () => {
    expect(phrasesAvisPhoto(null)[0]).toMatch(/n'a pas rendu/);
    expect(phrasesAvisPhoto({ rendu: false, codes: [] })[0]).toMatch(/n'a pas rendu/);
  });
  it("avis rendu sans défaut : le dit", () => {
    expect(phrasesAvisPhoto({ rendu: true, codes: [] })[0]).toMatch(/aucun défaut/);
  });
  it("un code inconnu n'est jamais affiché tel quel", () => {
    const p = phrasesAvisPhoto({ rendu: true, codes: ["code_inventé_xyz"] });
    expect(p.join(" ")).not.toMatch(/code_inventé_xyz/);
  });
});
