/**
 * « Voir en tant que » : le bandeau permanent et la garde côté navigateur.
 *   · le bandeau nomme la personne, offre « Quitter » et « Prolonger » ;
 *   · « Agir à sa place » (avec case de confirmation obligatoire) seulement pour un apporteur RÉEL
 *     en consultation ; « Revenir en consultation » en mode action ; rien de tel pour un essai ;
 *   · aucun jeton dans le HTML ;
 *   · la garde arrête l'envoi d'un formulaire de l'espace en consultation (et le dit), laisse
 *     passer le bandeau et les recherches en GET, et ne bloque rien hors consultation.
 */
import { act, cleanup, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/emprunt/commandes", () => ({
  agirCommeLuiAction: async () => {},
  prolongerEmpruntAction: async () => {},
  quitterEmpruntAction: async () => {},
  revenirConsultationAction: async () => {},
}));

import { BandeauEmprunt } from "./BandeauEmprunt";
import { GardeConsultation } from "./GardeConsultation";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const props = {
  apporteurId: ID,
  prenom: "Camille",
  nom: "Durand",
  mode: "consultation" as const,
  essai: false,
  expireA: 1_800_000_000,
};

afterEach(() => cleanup());

describe("le bandeau", () => {
  it("apporteur réel, consultation : nom, Quitter, Prolonger, « Agir à sa place » avec case obligatoire", () => {
    const html = renderToStaticMarkup(<BandeauEmprunt {...props} />);
    expect(html).toContain("Vous voyez l&#x27;espace de Camille Durand");
    expect(html).toContain("Quitter");
    expect(html).toContain("Prolonger 30 min");
    expect(html).toContain("Agir à sa place");
    expect(html).toMatch(/<input type="checkbox" required="" [^>]*name="confirmation" value="oui"/);
    expect(html).toContain("Mode consultation");
    expect(html).not.toContain("Revenir en consultation");
    expect(html).not.toMatch(/[A-Za-z0-9_-]{43}/);
  });
  it("18 px, cibles de 44 px, et « lui » nulle part (M11)", () => {
    const html = renderToStaticMarkup(<BandeauEmprunt {...props} />);
    expect(html).not.toContain("text-[15px]");
    expect(html).not.toMatch(/comme lui/);
    expect(html).toContain("min-h-[44px]");
    expect(html).toContain("py-2 leading-7");
  });
  it("mode action : « Revenir en consultation », plus de case", () => {
    const html = renderToStaticMarkup(<BandeauEmprunt {...props} mode="action" />);
    expect(html).toContain("Vous agissez comme Camille Durand");
    expect(html).toContain("Revenir en consultation");
    expect(html).not.toContain('name="confirmation"');
  });
  it("dossier d'essai : tout actif, ni « Agir à sa place » ni blocage", () => {
    const html = renderToStaticMarkup(<BandeauEmprunt {...props} essai />);
    expect(html).toContain("Dossier d&#x27;essai : tout est actif");
    expect(html).not.toContain("Agir à sa place");
  });
});

function formulaire(attrs: Record<string, string>): HTMLFormElement {
  const f = document.createElement("form");
  for (const [k, v] of Object.entries(attrs)) f.setAttribute(k, v);
  document.body.appendChild(f);
  return f;
}
function soumettre(f: HTMLFormElement): boolean {
  const e = new Event("submit", { bubbles: true, cancelable: true });
  let vu = false;
  f.addEventListener("submit", () => (vu = true));
  act(() => {
    f.dispatchEvent(e);
  });
  return vu && !e.defaultPrevented;
}

describe("la garde côté navigateur", () => {
  it("consultation : un formulaire d'action React (action javascript:, sans method) est arrêté", () => {
    window.scrollTo = vi.fn();
    render(<GardeConsultation bloquer message="x" />);
    expect(soumettre(formulaire({ action: "javascript:throw new Error('React')" }))).toBe(false);
  });
  it("consultation : un formulaire d'action de l'espace est arrêté, et le message le dit", () => {
    window.scrollTo = vi.fn();
    render(<GardeConsultation bloquer message="Mode consultation : rien n'a été fait." />);
    const f = formulaire({ method: "POST", action: "" });
    expect(soumettre(f)).toBe(false);
    expect(screen.getByRole("alert").textContent).toContain("Mode consultation");
  });
  it("consultation : les commandes du bandeau et les recherches GET passent", () => {
    window.scrollTo = vi.fn();
    render(<GardeConsultation bloquer message="x" />);
    expect(soumettre(formulaire({ method: "POST", "data-emprunt": "" }))).toBe(true);
    expect(soumettre(formulaire({ method: "get" }))).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("hors consultation (essai, mode action) : rien n'est arrêté ; le retour est rempli", () => {
    const retour = document.createElement("input");
    retour.setAttribute("data-emprunt-retour", "");
    document.body.appendChild(retour);
    render(<GardeConsultation bloquer={false} message="x" />);
    expect(soumettre(formulaire({ method: "POST" }))).toBe(true);
    expect(retour.value).toBe(window.location.pathname);
  });
});
