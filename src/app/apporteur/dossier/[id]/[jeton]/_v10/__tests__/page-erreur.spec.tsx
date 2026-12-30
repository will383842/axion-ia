// @vitest-environment jsdom
// La page d'erreur ouverte directement : le repère du nouvel espace n'est sur `body` qu'après le premier affichage.
import { act, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import ErreurDossier from "../../error";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Racine({ allume }: { allume: boolean }) {
  useLayoutEffect(() => {
    document.body.toggleAttribute("data-espace-v10", allume);
  }, [allume]);
  return <ErreurDossier error={new Error("essai")} retry={() => {}} />;
}

async function afficher(allume: boolean): Promise<HTMLElement> {
  const hote = document.createElement("div");
  await act(async () => createRoot(hote).render(<Racine allume={allume} />));
  return hote;
}

describe("page d'erreur du dossier", () => {
  afterEach(() => document.body.removeAttribute("data-espace-v10"));

  it("nouvel espace : style choisi, même si le repère arrive après le premier affichage", async () => {
    const hote = await afficher(true);
    expect(hote.querySelector("[data-page-b]")).not.toBeNull();
    expect(hote.textContent).toContain("Réessayer");
  });

  it("espace actuel : la page d'avant", async () => {
    expect((await afficher(false)).querySelector("[data-page-b]")).toBeNull();
  });
});
