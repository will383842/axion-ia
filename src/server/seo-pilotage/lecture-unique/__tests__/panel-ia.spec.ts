import { describe, expect, it, vi } from "vitest";

import { construirePanelIa, lirePanelIa, type LignePanelLue } from "../ia-bing";

const MAINTENANT = new Date("2026-12-24T10:00:00Z");
const ligne = (over: Partial<LignePanelLue> = {}): LignePanelLue => ({
  date: new Date("2026-12-23T00:00:00Z"),
  version: "v1",
  moteur: "claude-web-search",
  presente: false,
  marqueCitee: null,
  faitsExacts: null,
  ...over,
});

describe("panel IA : taux et intervalle par moteur", () => {
  it("taux de citation et de mention, intervalle de Wilson, mentions sans lien", () => {
    const e = construirePanelIa(
      [
        ligne({ presente: true, marqueCitee: true, faitsExacts: "vrai" }),
        ligne({ marqueCitee: true, faitsExacts: "faux" }),
        ligne({ marqueCitee: false, faitsExacts: "absent" }),
        ...Array.from({ length: 7 }, () => ligne()), // relevées avant la v2 : mention non mesurée
      ],
      MAINTENANT,
    );
    const m = e.moteurs.find((x) => x.moteur === "claude-web-search")!;
    expect(m.citation).toMatchObject({ taux: 0.1, n: 10 });
    expect((m.citation as { haut: number }).haut).toBeGreaterThan(0.3);
    expect(m.mention).toMatchObject({ n: 3 });
    expect(m).toMatchObject({ sansLien: 1, faitsVrais: 1, faitsFaux: 1 });
    expect(e).toMatchObject({ etat: "ok", perime: false, dernierReleve: "2026-12-23" });
  });

  it("moteur sans aucune réponse : « indisponible », jamais 0 %", () => {
    const e = construirePanelIa([ligne()], MAINTENANT);
    for (const id of ["openai", "perplexity", "gemini"])
      expect(e.moteurs.find((x) => x.moteur === id)).toMatchObject({
        citation: "indisponible",
        mention: "indisponible",
      });
  });

  it("seule la dernière version de la liste compte ; relevé ancien, périmé ; vide, vide", () => {
    const e = construirePanelIa(
      [
        ligne({ date: new Date("2026-12-10T00:00:00Z"), version: "v2" }),
        ligne({ date: new Date("2026-12-01T00:00:00Z"), presente: true }),
      ],
      MAINTENANT,
    );
    expect(e.moteurs[0]!.citation).toMatchObject({ taux: 0, n: 1 });
    expect(e.perime).toBe(true);
    expect(construirePanelIa([], MAINTENANT)).toMatchObject({ etat: "vide", perime: true });
  });

  it("lecture en panne : null", async () => {
    const findMany = vi.fn(async () => Promise.reject(new Error("colonne absente")));
    expect(await lirePanelIa({ geoPanelReponse: { findMany } }, MAINTENANT)).toBeNull();
  });
});
