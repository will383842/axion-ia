// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { ElementCalendrier } from "../../calendrier-donnees";
import { SansDate } from "../SansDate";

const titres = (n: number): ElementCalendrier[] =>
  Array.from({ length: n }, (_, i) => ({
    cle: `s-C${i + 1}`,
    titre: `Titre ${i + 1}`,
    famille: "guide",
    etat: "prevu",
  }));

afterEach(cleanup);

describe("groupe « sans date »", () => {
  it("replié, 20 lignes, le reste sous « Voir tout »", () => {
    const { container } = render(<SansDate adminPrefix="p" elements={titres(23)} />);
    const [bloc, suite] = Array.from(container.querySelectorAll("details"));
    expect(bloc!.open).toBe(false);
    expect(bloc!.querySelector("summary")!.textContent).toBe(
      "Sans date : 23 titres. Ils partiront dans l’ordre de la liste.",
    );
    expect(bloc!.querySelector(":scope > ul")!.children).toHaveLength(20);
    expect(suite!.querySelectorAll("li")).toHaveLength(3);
    expect(screen.getByText("Voir tout")).toBeTruthy();
  });

  it("20 titres au plus : pas de « Voir tout » ; aucun titre : rien", () => {
    render(<SansDate adminPrefix="p" elements={titres(20)} />);
    expect(screen.queryByText("Voir tout")).toBeNull();
    cleanup();
    const { container } = render(<SansDate adminPrefix="p" elements={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("rythme éteint : rappelé ; allumé : rien ; état illisible : dit", () => {
    const { container, rerender } = render(
      <SansDate adminPrefix="p" elements={titres(1)} rythme="eteint" />,
    );
    expect(container.textContent).toContain("Le rythme est éteint : rien ne partira");
    rerender(<SansDate adminPrefix="p" elements={titres(1)} rythme="allume" />);
    expect(container.textContent).not.toContain("rythme");
    rerender(<SansDate adminPrefix="p" elements={titres(1)} rythme="inconnu" />);
    expect(container.textContent).toContain("État du rythme indisponible");
  });
});
