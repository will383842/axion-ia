// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { RefusFocalise } from "../RefusFocalise";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function monter(hash: string) {
  window.location.hash = hash;
  const conteneur = document.createElement("div");
  document.body.appendChild(conteneur);
  act(() => {
    createRoot(conteneur).render(
      <RefusFocalise reviewId="r1">
        <p>! refus</p>
      </RefusFocalise>,
    );
  });
  return conteneur.querySelector('[role="alert"]') as HTMLElement;
}

afterEach(() => {
  document.body.innerHTML = "";
  window.location.hash = "";
});

describe("RefusFocalise", () => {
  it("prend le focus quand l'ancre vise sa fiche", () => {
    const alerte = monter("#fiche-r1");
    expect(document.activeElement).toBe(alerte);
  });
  it("ne prend pas le focus pour une autre ancre", () => {
    const alerte = monter("#fiche-autre");
    expect(document.activeElement).not.toBe(alerte);
  });
});
