/** ACTU-FC : un contrôle sans aucun fait recoupé (aucune source) n'est jamais « passé ». */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));

import { decisionFactCheckClaude } from "../fact-check-claude";
import type { ResultatFactCheck } from "../../clients/claude-search";

const base = { jobId: "j", contentType: "blog_article" };
const TEXTE = "Le taux atteint 12 % en 2025. Le marché pèse 3 millions d'euros.";

const verdictsSans = (sources: ResultatFactCheck["sources"]): ResultatFactCheck => ({
  verdicts: [
    { affirmation: "Le taux atteint 12 % en 2025.", statut: "verifiee", sources: [], note: "" },
    {
      affirmation: "Le marché pèse 3 millions d'euros.",
      statut: "verifiee",
      sources: [],
      note: "",
    },
  ],
  sources,
  recherches: 1,
  coutUsd: 0.01,
});

describe("ACTU-FC — aucun fait recoupé", () => {
  it("verdicts « vérifiée » mais zéro source : barrière « non vérifié » (relecture humaine)", async () => {
    const d = await decisionFactCheckClaude({ ...base, texte: TEXTE }, async () =>
      verdictsSans([]),
    );
    expect(d.barriere?.code).toBe("fact-check-claude");
    expect(d.barriere?.libelle).toContain("aucun fait recoupé");
    expect(d.affirmationsCouvertes).toBeUndefined();
  });

  it("au moins une source : le contrôle passe", async () => {
    const d = await decisionFactCheckClaude({ ...base, texte: TEXTE }, async () =>
      verdictsSans([{ url: "https://www.insee.fr/x", title: "INSEE" }]),
    );
    expect(d.barriere).toBeNull();
  });
});
