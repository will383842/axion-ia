// Rattrapage manuel (script) des rendez-vous apporteur sans fiche : adaptateur de
// `rattraperFichesApporteur` (la règle et ses cas vivent dans `server/calendly/__tests__/`).
// Ici : le bilan est bien traduit, `crees` est présent, l'essai est transmis, aucune PII dans le bilan.
import { beforeEach, describe, expect, it, vi } from "vitest";

const rattraper = vi.fn();
vi.mock("@/server/calendly/assurer-fiche-apporteur", () => ({
  rattraperFichesApporteur: (...a: unknown[]) => rattraper(...a),
}));

import {
  LOT_RATTRAPAGE_RENDEZ_VOUS,
  rattraperRendezVousApporteurs,
} from "../rattrapage-rendez-vous";

beforeEach(() => {
  rattraper.mockReset();
  rattraper.mockResolvedValue({
    examines: 7,
    crees: 2,
    rattaches: 1,
    dejaRattaches: 1,
    ignores: {
      adresse_non_confirmee: 1,
      fiche_suspecte_a_verifier: 1,
      homonymes_a_verifier: 1,
      rattache_entre_temps: 1,
    },
    erreurs: 0,
  });
});

describe("rattraperRendezVousApporteurs", () => {
  it("traduit le bilan : crées, rattachés, ambigus, sans fiche, entre-temps", async () => {
    const b = await rattraperRendezVousApporteurs();
    expect(b).toEqual({
      examines: 7,
      crees: 2,
      rattaches: 1,
      dejaRattaches: 2, // 1 + « rattaché entre-temps »
      sansFiche: 2, // adresse non confirmée + fiche suspecte
      ambigus: 1,
      erreurs: 0,
    });
  });

  it("transmet l'essai et le lot (défaut : 200) ; plus de relectures API que la passe du worker", async () => {
    await rattraperRendezVousApporteurs({ essai: true });
    expect(rattraper).toHaveBeenCalledWith(
      expect.objectContaining({ essai: true, lot: LOT_RATTRAPAGE_RENDEZ_VOUS }),
    );
    expect(rattraper.mock.calls[0]![0].relecturesApiMax).toBeGreaterThan(5);
    await rattraperRendezVousApporteurs({ lot: 500 });
    expect(rattraper.mock.calls[1]![0]).toMatchObject({ essai: false, lot: 500 });
  });

  it("en essai, rend la liste des lignes (identifiant, décision, motif) et rien de personnel", async () => {
    rattraper.mockResolvedValue({
      examines: 1,
      crees: 1,
      rattaches: 0,
      dejaRattaches: 0,
      ignores: {},
      erreurs: 0,
      lignes: [{ eventId: "e1", decision: "cree", submissionId: "(a-creer)", retenu: true }],
    });
    const b = await rattraperRendezVousApporteurs({ essai: true });
    expect(b.lignes).toEqual([
      { eventId: "e1", decision: "cree", submissionId: "(a-creer)", retenu: true },
    ]);
    expect(JSON.stringify(b)).not.toContain("@");
  });
});
