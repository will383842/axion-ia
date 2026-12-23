/**
 * @vitest-environment node
 */
// RED-4i : `refusExamen`, la source unique des refus de mise en ligne fondés sur l'examen.
import { describe, expect, it } from "vitest";

import { vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { MESSAGE_EXAMEN_NON_PRETE, refusExamen, type EtatExamenPourPublication } from "../refus";

const prete = (o: Partial<EtatExamenPourPublication> = {}): EtatExamenPourPublication => ({
  interrupteurActif: true,
  examen: { id: "e", etat: "termine", verdict: "prete", empreinteDossier: "A" },
  empreinteActuelle: "A",
  ...o,
});

describe("refusExamen", () => {
  it("le message est celui de la fiche, mot pour mot, et dit quoi faire", () => {
    expect(MESSAGE_EXAMEN_NON_PRETE).toBe(
      "La page ne peut pas encore être mise en ligne : la relecture automatique ne l'a pas déclarée prête. Ouvrez la fiche, cliquez sur « Relancer l'examen », attendez le résultat, puis réessayez.",
    );
  });
  it("interrupteur éteint ⇒ jamais de refus (PUB-1a inchangé)", () => {
    expect(refusExamen(prete({ interrupteurActif: false, examen: null }))).toBeNull();
  });
  it("prête et fraîche ⇒ pas de refus", () => {
    expect(refusExamen(prete())).toBeNull();
  });
  it("aucun examen, en cours, à refaire, bloquée, non rendu ⇒ refus", () => {
    expect(refusExamen(prete({ examen: null }))).toBe(MESSAGE_EXAMEN_NON_PRETE);
    for (const [etat, verdict] of [
      ["en_cours", null],
      ["termine", "a_refaire"],
      ["termine", "bloquee"],
      ["termine", "non_rendu"],
    ] as const) {
      expect(
        refusExamen(prete({ examen: { id: "e", etat, verdict, empreinteDossier: "A" } })),
      ).toBe(MESSAGE_EXAMEN_NON_PRETE);
    }
  });
  it("périmée (la page a changé) ou empreinte inconnue ⇒ refus", () => {
    expect(refusExamen(prete({ empreinteActuelle: "B" }))).toBe(MESSAGE_EXAMEN_NON_PRETE);
    expect(refusExamen(prete({ empreinteActuelle: null }))).toBe(MESSAGE_EXAMEN_NON_PRETE);
  });
});
