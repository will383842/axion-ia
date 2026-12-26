// @vitest-environment jsdom
// L'îlot de la feuille : clavier gardé dedans, focus rendu au bouton d'ouverture, messages d'erreur en français reliés.
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { PiegeFeuille } from "../PiegeFeuille";

// jsdom ne calcule pas la mise en page : `offsetParent` rend le parent des éléments affichés.
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "offsetParent", {
    configurable: true,
    get() {
      return (this as HTMLElement).hidden ? null : (this as HTMLElement).parentElement;
    },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function monte() {
  return render(
    <div>
      <button type="button" popoverTarget="f1" id="ouvre">
        Ouvrir
      </button>
      <div id="f1" popover="auto">
        <button type="button" id="fermer">
          Fermer
        </button>
        <form>
          <fieldset data-champ="e1">
            <input type="radio" name="souhait" value="rdv" required id="r1" />
            <input type="radio" name="souhait" value="rien" id="r2" />
            <p id="e1" hidden role="alert">
              Choisissez une réponse.
            </p>
          </fieldset>
          <fieldset data-champ="e2">
            <input type="radio" name="motif" value="budget" id="m1" />
            <p id="e2" hidden role="alert">
              Choisissez une réponse.
            </p>
          </fieldset>
          <fieldset>
            <input type="radio" name="quand" value="maintenant" defaultChecked id="q1" />
            <input type="radio" name="quand" value="autre" id="q2" />
            <input type="datetime-local" name="quandAt" id="d1" />
          </fieldset>
          <button type="submit" id="envoi">
            Enregistrer
          </button>
        </form>
        <PiegeFeuille />
      </div>
    </div>,
  );
}
const tab = (el: Element, shiftKey = false) => fireEvent.keyDown(el, { key: "Tab", shiftKey });
const toggle = (el: Element, newState: "open" | "closed") =>
  fireEvent(el, Object.assign(new Event("toggle"), { newState }));

describe("PiegeFeuille", () => {
  it("navigateur avec popover : la feuille est dite modale", () => {
    const { container } = monte();
    expect(container.querySelector("#f1")!.getAttribute("aria-modal")).toBe("true");
  });
  it("navigateur sans popover : ni clavier enfermé ni aria-modal, les messages de saisie restent", () => {
    vi.stubGlobal("CSS", { supports: () => false });
    const { container } = monte();
    const q = (s: string) => container.querySelector<HTMLElement>(s)!;
    expect(q("#f1").hasAttribute("aria-modal")).toBe(false);
    q("#envoi").focus();
    const evenement = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    q("#envoi").dispatchEvent(evenement);
    expect(evenement.defaultPrevented).toBe(false);
    q("#r1").dispatchEvent(new Event("invalid", { cancelable: true }));
    expect(q("#e1").hidden).toBe(false);
  });
  it("Tab depuis le dernier élément revient au premier ; Maj+Tab depuis le premier va au dernier", () => {
    const { container } = monte();
    const q = (s: string) => container.querySelector<HTMLElement>(s)!;
    q("#envoi").focus();
    tab(q("#envoi"));
    expect(document.activeElement).toBe(q("#fermer"));
    tab(q("#fermer"), true);
    expect(document.activeElement).toBe(q("#envoi"));
  });
  it("Tab au milieu : le navigateur décide (rien n'est détourné)", () => {
    const { container } = monte();
    const r = container.querySelector<HTMLElement>("#r1")!;
    r.focus();
    const evenement = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    r.dispatchEvent(evenement);
    expect(evenement.defaultPrevented).toBe(false);
  });
  it("ouverture : le focus entre dans la feuille ; fermeture : il revient au bouton d'ouverture", () => {
    const { container } = monte();
    const f = container.querySelector("#f1")!;
    toggle(f, "open");
    expect(document.activeElement?.id).toBe("fermer");
    toggle(f, "closed");
    expect(document.activeElement?.id).toBe("ouvre");
  });
  it("une saisie manquante : message affiché sous la question, relié par aria-describedby, sans bulle native", () => {
    const { container } = monte();
    const r = container.querySelector<HTMLElement>("#r1")!;
    const e = new Event("invalid", { cancelable: true });
    r.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    const m = container.querySelector<HTMLElement>("#e1")!;
    expect(m.hidden).toBe(false);
    expect(container.querySelector("[data-champ=e1]")!.getAttribute("aria-describedby")).toBe("e1");
    expect(document.activeElement).toBe(r);
    // une réponse : le message part
    fireEvent.click(r);
    fireEvent.change(r);
    expect(m.hidden).toBe(true);
    expect(container.querySelector("[data-champ=e1]")!.hasAttribute("aria-describedby")).toBe(
      false,
    );
  });
  it("« Rien pour l'instant » rend le motif obligatoire ; un autre choix le libère", () => {
    const { container } = monte();
    const rien = container.querySelector<HTMLInputElement>("#r2")!;
    const motif = container.querySelector<HTMLInputElement>("#m1")!;
    expect(motif.required).toBe(false);
    fireEvent.click(rien);
    expect(motif.required).toBe(true);
    const rdv = container.querySelector<HTMLInputElement>("#r1")!;
    fireEvent.click(rdv);
    expect(motif.required).toBe(false);
  });
  it("une date saisie coche « À un autre moment » ; une date vidée ne coche rien", () => {
    const { container } = monte();
    const q = (s: string) => container.querySelector<HTMLInputElement>(s)!;
    fireEvent.change(q("#d1"), { target: { value: "2026-01-05T10:00" } });
    expect(q("#q2").checked).toBe(true);
    fireEvent.click(q("#q1"));
    fireEvent.change(q("#d1"), { target: { value: "" } });
    expect(q("#q1").checked).toBe(true);
  });
});
