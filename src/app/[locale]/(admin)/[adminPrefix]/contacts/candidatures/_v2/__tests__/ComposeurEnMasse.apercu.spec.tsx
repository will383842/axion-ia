/** Fiche I2-2 — aperçu de l'envoi groupé : candidat au choix et nombre de destinataires. */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, cleanup, fireEvent, screen, act } from "@testing-library/react";

const apercu = vi.fn();
const repondre = vi.fn();
vi.mock("@/features/admin-job-applications/actions-reponse-en-masse", () => ({
  apercuReponseEnMasseAction: (...a: unknown[]) => apercu(...a),
  repondreEnMasseAction: (...a: unknown[]) => repondre(...a),
}));

import { ComposeurEnMasse } from "../ComposeurEnMasse";

beforeEach(() => {
  vi.useFakeTimers();
  apercu.mockReset().mockImplementation(async (s: { voir?: string; bodyMarkdown: string }) => ({
    ok: true,
    nombre: 2,
    choix: [
      { id: "a", libelle: "Amina" },
      { id: "b", libelle: "Bruno" },
    ],
    apercu: {
      id: s.voir ?? "a",
      objet: "Objet",
      html: `<p>${s.voir ?? "a"} : ${s.bodyMarkdown}</p>`,
    },
  }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const attendre = async (): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(700);
  });
};
const srcdoc = (): string => document.querySelector("iframe")?.getAttribute("srcdoc") ?? "";

async function preparer(): Promise<void> {
  render(
    <form>
      <input type="checkbox" name="ids" value="a" aria-label="ligne a" />
      <input type="checkbox" name="ids" value="b" aria-label="ligne b" />
      <ComposeurEnMasse modeles={[]} plafond={50} />
    </form>,
  );
  const bloc = document.querySelector("details")!;
  await act(async () => {
    bloc.open = true;
    fireEvent(bloc, new Event("toggle"));
  });
  fireEvent.click(screen.getByLabelText("ligne a"));
  fireEvent.click(screen.getByLabelText("ligne b"));
  fireEvent.change(screen.getByLabelText("Objet"), { target: { value: "Objet" } });
  fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Bonjour" } });
  await attendre();
}

describe("ComposeurEnMasse — aperçu", () => {
  it("🔴 (3) dit combien recevront et montre le candidat choisi, sans script", async () => {
    await preparer();
    expect(screen.getByText("2 personnes").closest("p")?.textContent).toBe(
      "2 personnes recevront cet e-mail.",
    );
    expect(apercu.mock.lastCall?.[0]).toMatchObject({ ids: ["a", "b"] });
    expect(srcdoc()).toContain("a : Bonjour");
    fireEvent.change(screen.getByLabelText("Voir l’e-mail de"), { target: { value: "b" } });
    await attendre();
    expect(srcdoc()).toContain("b : Bonjour");
    const cadre = document.querySelector("iframe");
    expect(cadre?.getAttribute("sandbox")).not.toContain("allow-scripts");
    // Le choix du candidat ne part pas avec le formulaire.
    expect(screen.getByLabelText("Voir l’e-mail de").getAttribute("name")).toBeNull();
  });

  it("🔴 (5) texte modifié : plus d'ancien aperçu, la confirmation retombe", async () => {
    await preparer();
    const confirmer = screen.getByLabelText(/Je confirme/) as HTMLInputElement;
    fireEvent.click(confirmer);
    expect(confirmer.checked).toBe(true);
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Autre" } });
    expect(document.querySelector("iframe")).toBeNull();
    expect(confirmer.checked).toBe(false);
    expect(repondre).not.toHaveBeenCalled();
  });
});
