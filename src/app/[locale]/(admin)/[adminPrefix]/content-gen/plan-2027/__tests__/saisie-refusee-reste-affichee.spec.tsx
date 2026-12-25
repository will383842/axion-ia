/**
 * Un refus ne doit pas effacer la saisie : React 19 remet le formulaire à zéro après l'action,
 * même quand elle rend `{ ok: false }`. Le refus renvoie la saisie, le champ la ré-affiche.
 */
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

const m = vi.hoisted(() => ({ plafonds: vi.fn(), chaine: vi.fn() }));

vi.mock("@/server/actions/content-gen/plan-2027-console", () => ({
  changerChaineAction: m.chaine,
  changerInterrupteurPlan2027Action: vi.fn(),
  changerPlafondsPlan2027Action: m.plafonds,
  genererArticleTest2027Action: vi.fn(),
}));
vi.mock("@/server/content-gen/plan-365/plan-365-suspension", () => ({
  suspendreJobsEnFilePlan365Action: vi.fn(),
}));

import { ChaineConsole, PlafondsPlan } from "../ReglagesPlan2027";

const bornes = {
  parJour: { min: 1, max: 10, defaut: 3 },
  generation: { min: 1, max: 100 },
  budgetUsd: { min: 1, max: 50 },
};

describe("plan 2027 : la saisie refusée reste affichée", () => {
  it("plafonds : un refus garde les trois valeurs saisies", async () => {
    m.plafonds.mockResolvedValue({
      ok: false,
      message: "Sujets du plan par jour : hors bornes.",
      saisie: { parJour: "7", generation: "42", budgetUsd: "7.5" },
    });
    render(<PlafondsPlan bornes={bornes} parJour={3} generation={20} budgetUsd={5} peutEcrire />);
    const champ = screen.getByLabelText(/Sujets du plan par jour/) as HTMLInputElement;
    fireEvent.change(champ, { target: { value: "7" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Enregistrer les trois plafonds/ }));
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("hors bornes");
    expect((screen.getByLabelText(/Sujets du plan par jour/) as HTMLInputElement).value).toBe("7");
    expect((screen.getByLabelText(/Plafond général/) as HTMLInputElement).value).toBe("42");
    expect((screen.getByLabelText(/Budget par jour/) as HTMLInputElement).value).toBe("7.5");
  });

  it("voie API : un refus garde la valeur saisie", async () => {
    m.chaine.mockResolvedValue({
      ok: false,
      message: "Contenus par jour : hors bornes.",
      saisie: { contenusApiParJour: "9" },
    });
    render(
      <ChaineConsole
        actif
        contenusApiParJour={2}
        bornes={{ min: 0, max: 10, defaut: 2 }}
        peutEcrire
      />,
    );
    fireEvent.change(screen.getByLabelText(/Contenus par jour par la voie API/), {
      target: { value: "9" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Enregistrer la voie API/ }));
    });
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(
      (screen.getByLabelText(/Contenus par jour par la voie API/) as HTMLInputElement).value,
    ).toBe("9");
  });

  it("succès : la valeur enregistrée (props) s'affiche", async () => {
    m.plafonds.mockResolvedValue({ ok: true, message: "Enregistré." });
    render(<PlafondsPlan bornes={bornes} parJour={3} generation={20} budgetUsd={5} peutEcrire />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Enregistrer les trois plafonds/ }));
    });
    expect(await screen.findByRole("status")).toHaveTextContent("Enregistré.");
    expect((screen.getByLabelText(/Sujets du plan par jour/) as HTMLInputElement).value).toBe("3");
  });
});
