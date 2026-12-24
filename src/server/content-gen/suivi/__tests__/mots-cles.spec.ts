// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { echeancesDues } from "../echeances";
import { lireMotsCles, suiviMotsClesActif } from "../mots-cles";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

function faux(motCle: string | null) {
  return {
    gscPageRequeteJour: {
      groupBy: vi.fn(async () => [
        { requeteId: 1, _sum: { clics: 3, impressions: 100, positionSum: 800 } },
        { requeteId: 2, _sum: { clics: 0, impressions: 10, positionSum: 90 } },
      ]),
    },
    gscRequete: {
      findUnique: vi.fn(async (a: { where: { texte: string } }) =>
        a.where.texte === "audit ia pme" ? { id: 2 } : null,
      ),
    },
    articleTranslation: { findFirst: vi.fn(async () => ({ articleId: "a1" })) },
    contentGenJob: { findFirst: vi.fn(async () => ({ id: "j1" })) },
    contenuBrief: { findFirst: vi.fn(async () => (motCle ? { motCle } : null)) },
  };
}
const lire = (p: ReturnType<typeof faux>) =>
  lireMotsCles(p as never, "/fr/blog/un-article", d("2026-11-01"), d("2026-11-15"));

describe("suivi mot-clé par mot-clé (MESURE-CHAINE)", () => {
  it("éteint par défaut : J+14 n'est jamais dû", () => {
    expect(suiviMotsClesActif({})).toBe(false);
    expect(echeancesDues(d("2026-11-01"), new Set(), d("2026-12-01"))).toEqual(["j3", "j7", "j28"]);
    expect(echeancesDues(d("2026-11-01"), new Set(), d("2026-12-01"), true)).toEqual([
      "j3",
      "j7",
      "j14",
      "j28",
    ]);
  });

  it("une ligne par requête, sans texte, et le mot-clé visé repéré", async () => {
    const r = await lire(faux("Audit IA PME "));
    expect(r.requetes[0]).toEqual({ requeteId: 1, clics: 3, impressions: 100, position: 8 });
    expect(r.cible).toEqual({ requeteId: 2, clics: 0, impressions: 10, position: 9 });
    expect(JSON.stringify(r)).not.toContain("audit");
  });

  it("mot-clé visé absent des résultats : zéro ; aucun mot-clé connu : null", async () => {
    expect((await lire(faux("introuvable"))).cible).toEqual({
      requeteId: null,
      clics: 0,
      impressions: 0,
      position: null,
    });
    expect((await lire(faux(null))).cible).toBeNull();
  });
});
