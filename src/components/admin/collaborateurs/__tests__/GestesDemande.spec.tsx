/**
 * @vitest-environment jsdom
 * Les trois gestes de l'équipe : textes simples, un seul bouton plein par bloc, résultat visible après chaque clic,
 * message clair pour chaque refus, geste indisponible = rien d'affiché (sauf le résultat d'un clic déjà fait).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/actions/equipe/gestes-equipe", () => ({}));

import { AnnonceGestes, GesteExclusion, GesteReprise, GesteSiret } from "../GestesDemande";

afterEach(cleanup);
const D = "11111111-1111-4111-8111-111111111111";
type Fn = (etat: unknown, fd: FormData) => Promise<unknown>;
const refus = (code: string, message: string) => async () => ({ ok: false, code, message });

describe("GestesDemande", () => {
  it("reprise : « Reprendre cette demande », un seul bouton plein, aucun mot technique", () => {
    const { container } = render(
      <GesteReprise demandeId={D} action={(async () => null) as Fn as never} titre="Reprendre" />,
    );
    expect(screen.getByRole("button", { name: "Reprendre cette demande" })).toBeTruthy();
    expect(container.querySelectorAll("button.bg-\\[var\\(--color-terracotta\\)\\]")).toHaveLength(
      1,
    );
    expect(container.querySelector("main")).toBeNull();
    expect(container.textContent).not.toMatch(/appel_v4|repriseAt|SIREN|transaction/i);
  });

  it("SIRET : champ de 44 px, « Ajouter le SIRET », refus affiché et relié au champ", async () => {
    render(
      <GesteSiret
        demandeId={D}
        action={
          refus("siret_invalide", "Ce SIRET n'est pas valable. Il doit avoir 14 chiffres.") as never
        }
      />,
    );
    const champ = screen.getByLabelText(/SIRET de l'entreprise/) as HTMLInputElement;
    expect(champ.className).toContain("min-h-11");
    fireEvent.change(champ, { target: { value: "123" } });
    fireEvent.click(screen.getByRole("button", { name: "Ajouter le SIRET" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("14 chiffres"));
    expect(champ.getAttribute("aria-invalid")).toBe("true");
    expect(champ.value).toBe("123"); // la saisie est gardée
  });

  it("succès : le message reste visible dans une zone « status »", async () => {
    render(
      <GesteExclusion
        demandeId={D}
        action={
          (async () => ({ ok: true, message: "Cette demande ne sera plus relancée." })) as never
        }
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Ne plus relancer" }));
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toBe("Cette demande ne sera plus relancée."),
    );
  });

  it("exclusion nommée : le bouton porte le nom de l'entreprise", () => {
    render(
      <GesteExclusion
        demandeId={D}
        action={(async () => null) as never}
        nom="Boulangerie Dupont"
      />,
    );
    expect(
      screen.getByRole("button", { name: "Ne plus relancer, Boulangerie Dupont" }),
    ).toBeTruthy();
  });

  it("geste indisponible : rien n'est affiché ; après un clic, le résultat reste", async () => {
    const vide = render(
      <GesteReprise
        demandeId={D}
        action={(async () => null) as never}
        disponible={false}
        titre="Reprendre"
      />,
    );
    expect(vide.container.innerHTML).toBe("");
    cleanup();
    // Un geste fait pendant que le bloc est affiché : la page se rafraîchit, `disponible` passe à faux, le message reste.
    const action = vi.fn(async () => ({ ok: true, message: "Demande reprise." }));
    const { rerender } = render(<GesteReprise demandeId={D} action={action as never} />);
    fireEvent.click(screen.getByRole("button", { name: "Reprendre cette demande" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Demande reprise."));
    rerender(<GesteReprise demandeId={D} action={action as never} disponible={false} />);
    expect(screen.getByRole("status").textContent).toBe("Demande reprise.");
    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(true);
  });

  it("liste « À relancer » : la carte disparaît après « Ne plus relancer », le message reste dans une zone annoncée", async () => {
    const action = vi.fn(async () => ({
      ok: true,
      message: "Cette demande ne sera plus relancée.",
    }));
    const page = (avecCarte: boolean) => (
      <>
        <AnnonceGestes />
        {avecCarte ? <GesteExclusion demandeId={D} action={action as never} annonce /> : null}
      </>
    );
    // La zone est montée AVANT le clic : une zone « status » vide, puis remplie, est annoncée par les lecteurs d'écran.
    const { rerender } = render(page(true));
    const zone = screen.getAllByRole("status")[0] as HTMLElement;
    expect(zone.getAttribute("aria-live")).toBe("polite");
    expect(zone.textContent).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Ne plus relancer" }));
    await waitFor(() => expect(zone.textContent).toBe("Cette demande ne sera plus relancée."));
    // Le message n'est écrit qu'une fois (pas de doublon dans la carte).
    expect(screen.getAllByText("Cette demande ne sera plus relancée.")).toHaveLength(1);
    // La page se rafraîchit : la demande n'est plus dans la liste, la carte est démontée.
    rerender(page(false));
    expect(screen.queryByRole("button", { name: "Ne plus relancer" })).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("Cette demande ne sera plus relancée.");
  });
});
