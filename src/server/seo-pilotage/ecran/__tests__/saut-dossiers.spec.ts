import { describe, expect, it } from "vitest";

import { MOTIFS_SAUT_DOSSIERS } from "../../exploration/motifs-saut";
import { construireAujourdhui, type EntreeAujourdhui } from "../aujourdhui";

const phrase = (motif: string): string => {
  const vue = construireAujourdhui({
    maintenant: "2026-12-16T10:00:00Z",
    source: null,
    changements: null,
    propositions: null,
    majArticles: null,
    indexation: null,
    depenses: null,
    taches: [
      {
        cle: "exploration-dossiers",
        dernier: { quand: "2026-12-14T06:00:00Z", issue: "saute", motif },
      },
    ],
  } as EntreeAujourdhui);
  const t = vue.taches;
  if (t.etat === "indisponible") throw new Error("tâches attendues");
  return JSON.stringify(t);
};

describe("« Passage de Google par rubrique » passée sans agir", () => {
  it("dit la raison précise, pour chaque raison connue", () => {
    for (const m of Object.values(MOTIFS_SAUT_DOSSIERS)) {
      expect(phrase(m)).toContain(`sans rien faire : ${m.replace(/"/g, '\\"')}`);
    }
  });

  it("un texte hors liste n'est jamais affiché", () => {
    const vu = phrase("texte brut inattendu");
    expect(vu).toContain("conditions non réunies");
    expect(vu).not.toContain("texte brut inattendu");
  });
});
