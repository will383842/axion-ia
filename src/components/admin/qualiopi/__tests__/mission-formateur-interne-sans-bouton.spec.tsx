/** REFONTE-514 — formateur interne : pas de « Proposer à nouveau » ; sous-traitant inchangé. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/actions/qualiopi/mission-formateur", () => ({
  consignerAccordHorsOutilAction: vi.fn(),
  renvoyerPropositionMissionAction: vi.fn(),
  declarerAbsenceFormateurAction: vi.fn(),
}));

import { MissionFormateurPanel } from "../MissionFormateurPanel";

const base = {
  sessionId: "s1",
  trainerId: "t1",
  trainerNom: "Formateur Essai",
  etat: "x.",
  enAttente: false,
  sessionAVenir: true,
  absencePossible: false,
  accordConsignable: false,
};

afterEach(cleanup);

describe("bouton de proposition", () => {
  it("interne : absent", () => {
    render(<MissionFormateurPanel {...base} propositionPossible={false} />);
    expect(screen.queryByRole("button", { name: "Proposer à nouveau" })).toBeNull();
  });

  it("sous-traitant (défaut) : présent", () => {
    render(<MissionFormateurPanel {...base} />);
    expect(screen.getByRole("button", { name: "Proposer à nouveau" })).toBeTruthy();
  });
});
