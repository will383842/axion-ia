/**
 * Les trois écrans de lancement manuel montrent le refus renvoyé par l'action.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { dispatchMock } = vi.hoisted(() => ({ dispatchMock: vi.fn() }));
vi.mock("@/server/actions/content-gen/adhoc", () => ({
  dispatchAdHocJob: (a: unknown) => dispatchMock(a),
}));
// Les écrans importent d'autres actions serveur (session, base) : inutiles ici.
vi.mock("@/server/actions/content-gen/dashboard", () => ({}));
vi.mock("@/server/actions/content-gen/enqueue", () => ({}));
vi.mock("@/server/actions/content-gen/regenerate", () => ({}));
vi.mock("@/server/actions/content-gen/geo", () => ({}));
vi.mock("@/server/actions/content-gen/templates", () => ({}));
vi.mock("@/server/actions/content-gen/template-versions", () => ({}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { AdHocDispatchV2 } from "../orchestrator/adhoc/_v2/AdHocDispatchV2";
import { QuickGenForm } from "../_v2/ContentGenDashboardV2";
import { TesterGabaritForm } from "../templates/[id]/_v2/TemplatesEditV2";

const REFUS = { ok: false as const, message: "Le coupe-circuit est actif : rien lancé." };

describe("écrans de lancement manuel", () => {
  it("génération à la demande : affiche le refus et aucun lien de suivi", async () => {
    dispatchMock.mockResolvedValue(REFUS);
    render(<AdHocDispatchV2 adminPrefix="a" />);
    fireEvent.click(screen.getByRole("button", { name: /Lancer la génération/ }));
    expect(await screen.findByText(REFUS.message)).toBeTruthy();
    expect(screen.queryByText(/Suivre cette génération/)).toBeNull();
  });

  it("tableau de bord : le formulaire rapide affiche le refus", async () => {
    const action = vi.fn(async () => REFUS);
    render(
      <QuickGenForm
        action={action}
        contentType="blog_from_title"
        targetSearchIntent="informational"
        label="Générer"
        inputs={[{ name: "title", placeholder: "Titre" }]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Lancer/ }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(REFUS.message));
  });

  it("page d'un gabarit : le formulaire « Tester » affiche le refus", async () => {
    const action = vi.fn(async () => REFUS);
    render(<TesterGabaritForm action={action} />);
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(REFUS.message));
  });
});
