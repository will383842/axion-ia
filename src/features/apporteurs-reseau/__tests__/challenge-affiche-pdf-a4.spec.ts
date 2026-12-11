// @vitest-environment node
// Le PDF de l'affiche : UNE page, au format A4 plein (595,28 × 841,89 pt). `wrap={false}` sur la
// page la RÉTRÉCIT à la hauteur de son contenu avec @react-pdf/renderer 4.6 : ne pas le remettre.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { modeleAffiche } from "../challenge-affiche";
import { rendreAffichePdf } from "../challenge-affiche-pdf";

const REGLE = {
  titre: "Prime exceptionnelle de décembre 2026",
  produit: "journee-ia" as const,
  seuil: 10,
  primeHtCents: 200_000,
  debutLe: "2026-12-01",
  finLe: "2026-12-31",
  paiementJusquAu: "2027-03-31",
  affiche: { cartes: [{ cle: "virement", params: { jours: 30, repere: "seuil" as const } }] },
};

describe("PDF de l'affiche", () => {
  it.each([
    ["avec le virement", REGLE],
    ["seuil 40 (sans cases)", { ...REGLE, seuil: 40, affiche: null }],
  ])(
    "%s : une seule page A4",
    async (_n, regle) => {
      const octets = (await rendreAffichePdf(modeleAffiche(regle))).toString("latin1");
      expect([...octets.matchAll(/\/Type\s*\/Page\b(?!s)/g)]).toHaveLength(1);
      expect(octets).toMatch(/\/MediaBox\s*\[\s*0\s+0\s+595\.28\d*\s+841\.89\d*\s*\]/);
    },
    60_000,
  );
});
