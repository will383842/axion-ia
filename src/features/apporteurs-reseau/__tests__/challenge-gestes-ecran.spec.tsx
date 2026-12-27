// La fiche console : l'état en clair et les seuls gestes permis dans cet état, au clavier.
// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/actions-challenges-console", () => ({
  creerChallengePaliersAction: vi.fn(),
  depublierChallengeAction: vi.fn(),
  enregistrerBrouillonAction: vi.fn(),
  modifierChallengePublieAction: vi.fn(),
  remplacerChallengeAction: vi.fn(),
  reprendreChallengeAction: vi.fn(),
  suspendreChallengeAction: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/challenge-reglages", () => ({
  lireReglagesChallenges: async () => ({ marches_max: { valeur: 3 } }),
}));

import { EtatEtGestesChallenge } from "@/components/admin/apporteurs/challenges/EtatEtGestesChallenge";

import type { ChallengeConsole } from "../challenge-donnees";
import type { EtatConsoleChallenge } from "../challenge-suspension";

const c = {
  id: "00000000-0000-4000-8000-000000000001",
  version: "v1",
  statut: "publie",
  affiche: null,
} as unknown as ChallengeConsole;
const e = (plus: Partial<EtatConsoleChallenge>): EtatConsoleChallenge => ({
  etat: "annonce",
  suspendu: null,
  aNiveaux: false,
  niveau: null,
  theme: null,
  saison: null,
  couleurFamille: null,
  accrocheEmail: null,
  paliers: [],
  ...plus,
});
const boutons = () => screen.queryAllByRole("button").map((b) => b.textContent);
afterEach(cleanup);

describe("gestes permis selon l'état", () => {
  it("annoncé : suspendre seulement, raison et case obligatoires", () => {
    render(<EtatEtGestesChallenge c={c} e={e({})} peutPublier />);
    expect(boutons()).toEqual(["Suspendre le challenge"]);
    expect(screen.getByRole("textbox").hasAttribute("required")).toBe(true);
    expect(screen.getByRole("checkbox").hasAttribute("required")).toBe(true);
    expect(document.body.textContent).not.toContain("amélioration pour tous");
  });

  it("suspendu : reprendre seulement, la raison est montrée à l'administrateur", () => {
    render(
      <EtatEtGestesChallenge
        c={c}
        e={e({ suspendu: { le: new Date("2031-04-20T10:00:00Z"), raison: "Montant faux" } })}
        peutPublier
      />,
    );
    expect(boutons()).toEqual(["Reprendre le challenge"]);
    expect(screen.getByTestId("etat-challenge").textContent).toContain("Montant faux");
  });

  it("sans le rôle qui publie : l'état seul, aucun geste", () => {
    render(<EtatEtGestesChallenge c={c} e={e({})} peutPublier={false} />);
    expect(boutons()).toEqual([]);
    expect(screen.getByTestId("etat-challenge")).toBeTruthy();
  });
});
