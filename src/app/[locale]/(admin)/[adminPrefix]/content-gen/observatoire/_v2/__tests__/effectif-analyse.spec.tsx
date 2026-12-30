// L'analyse ne porte que sur les réponses retenues : les « -nv » ne doivent pas
// faire conseiller sans fin une régénération, et leur nombre est affiché.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const stats = vi.hoisted(() => vi.fn());

vi.mock("@/server/actions/observatoire/admin", () => ({
  getBarometerStats: stats,
  recomputeBarometerSnapshotForm: vi.fn(),
  regenerateBarometerAnalysisForm: vi.fn(),
  generateBarometerArticleForm: vi.fn(),
}));
vi.mock("@/components/admin/content-gen/FormulaireAvecRefus", () => ({
  FormulaireAvecRefus: () => null,
}));
vi.mock("@/components/admin/content-gen/SubmitButton", () => ({ SubmitButton: () => null }));

import { ObservatoireV2 } from "../ObservatoireV2";

const base = (basedOnTotal: number) => ({
  totalResponses: 43,
  seededResponses: 0,
  realResponses: 40,
  nonVerifiedResponses: 3,
  lastComputedAt: null,
  snapshot: null,
  segmentCounts: { companySize: 0, sector: 0, region: 0 },
  historyCount: 0,
  analysis: { generatedAt: "2026-12-30T10:00:00.000Z", basedOnTotal, overview: "Synthèse." },
});

describe("effectif de l'analyse", () => {
  beforeEach(() => stats.mockReset());

  it("à jour quand l'écart n'est fait que de réponses non vérifiées, dont le nombre est dit", async () => {
    stats.mockResolvedValue(base(40));
    render(await ObservatoireV2());
    expect(screen.queryByText(/régénération conseillée/)).toBeNull();
    expect(document.body.textContent).toContain("3 non vérifiées écartées");
  });

  it("conseille la régénération quand des réponses retenues sont arrivées", async () => {
    stats.mockResolvedValue(base(38));
    render(await ObservatoireV2());
    expect(screen.getByText(/effectif actuel : 40 — régénération conseillée/)).toBeTruthy();
  });
});
