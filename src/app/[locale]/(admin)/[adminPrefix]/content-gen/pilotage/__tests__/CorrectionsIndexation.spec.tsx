import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/server/actions/content-gen/pilotage-corrections-indexation", () => ({
  validerCorrectionIndexation: vi.fn(),
  ecarterCorrectionIndexation: vi.fn(),
  remettreAuPlanIndexation: vi.fn(),
}));

import { CorrectionsIndexationVue } from "../_v2/CorrectionsIndexation";
import type { VueCorrections } from "@/server/seo-pilotage/propositions-motifs/lecture";

const vue: VueCorrections = {
  ouvertes: [
    {
      id: "c1",
      action: "laisser_404",
      motif: "introuvable_404",
      famille: "blog",
      chemin: "/fr/x",
      preuves: ["aucun successeur connu"],
      cibleProposee: null,
      sources: [],
      decision: true,
      priorite: 1,
    },
  ],
  aRevalider: ["/fr/revenue"],
  retirees: [{ chemin: "/fr/vieux", le: "2026-12-01T00:00:00Z" }],
};

describe("CorrectionsIndexationVue", () => {
  it("montre la proposition, la raison en français, la preuve et les deux boutons à un administrateur", () => {
    const h = renderToStaticMarkup(<CorrectionsIndexationVue donnees={vue} autorise />);
    expect(h).toContain("Corrections d&#x27;indexation proposées");
    expect(h).toContain("Introuvable (404)");
    expect(h).toContain("aucun successeur connu");
    expect(h).toContain("Décision");
    expect(h).toContain("correctionId");
    expect(h.match(/<summary/g)).toHaveLength(3);
    expect(h).toContain("Remettre au plan");
    expect(h).toContain("/fr/vieux");
    expect(h).toContain("/fr/revenue");
  });
  it("un éditeur ne voit aucun bouton", () => {
    const h = renderToStaticMarkup(<CorrectionsIndexationVue donnees={vue} autorise={false} />);
    expect(h).not.toContain("correctionId");
    expect(h).not.toContain("<summary");
  });
  it("illisible : « indisponible », jamais « aucune »", () => {
    const h = renderToStaticMarkup(<CorrectionsIndexationVue donnees={null} autorise />);
    expect(h).toContain("indisponible");
    expect(h).not.toContain("Aucune correction");
  });
  it("aucune proposition : état vide explicite", () => {
    const h = renderToStaticMarkup(
      <CorrectionsIndexationVue
        donnees={{ ouvertes: [], aRevalider: [], retirees: [] }}
        autorise
      />,
    );
    expect(h).toContain("Aucune correction proposée");
  });
});
