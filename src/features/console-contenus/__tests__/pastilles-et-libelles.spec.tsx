// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { ElementCalendrier } from "../calendrier-donnees";
import { familleDeCampagne, libelleCourt, TAG_FAMILLE } from "../famille";
import { Pastilles } from "../Pastilles";

afterEach(cleanup);

const el = (n: number): ElementCalendrier => ({
  cle: `a-${n}`,
  titre: `Article numéro ${n}`,
  famille: "guide",
  etat: "prevu",
});

describe("Pastilles", () => {
  it("3 pastilles au plus, puis « +N » pour le reste", () => {
    const { container } = render(<Pastilles adminPrefix="px" elements={[1, 2, 3, 4, 5].map(el)} />);
    const hors = [...container.querySelectorAll("a.cc-art")].filter((a) => !a.closest("details"));
    expect(hors).toHaveLength(3);
    expect(container.querySelector(".cc-plus summary")?.textContent).toContain("+2");
    expect(container.querySelectorAll(".cc-plus-liste a.cc-art")).toHaveLength(2);
  });

  it("pas de « +N » sous le seuil", () => {
    const { container } = render(<Pastilles adminPrefix="px" elements={[1, 2, 3].map(el)} />);
    expect(container.querySelector(".cc-plus")).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });
});

describe("libelleCourt", () => {
  it("actualité → « Actu »", () => {
    expect(libelleCourt("Une très longue actualité du jour", "actualite")).toBe("Actu");
  });
  it("garde le mot avant « : » s'il est court", () => {
    expect(libelleCourt("Lyon : formation IA pour les PME", "ville")).toBe("Lyon");
  });
  it("préfixe « Guide : » ignoré au profit du sujet", () => {
    expect(libelleCourt("Guide : RGPD", "guide")).toBe("RGPD");
  });
  it("titre court gardé tel quel, long tronqué aux mots avec « … »", () => {
    expect(libelleCourt("Prompts utiles", "guide")).toBe("Prompts utiles");
    const l = libelleCourt("Comment former ses équipes à l'IA générative en entreprise", "guide");
    expect(l.endsWith("…")).toBe(true);
    expect(l.length).toBeLessThanOrEqual(23);
  });
});

describe("familleDeCampagne et couleur", () => {
  it("lit la famille sur le nom", () => {
    expect(familleDeCampagne("Actus de la semaine")).toBe("actualite");
    expect(familleDeCampagne("Villes : Rhône")).toBe("ville");
    expect(familleDeCampagne("Guides IA")).toBe("guide");
  });
  it("l'actualité est framboise (cc-framb), une seule source", () => {
    expect(TAG_FAMILLE.actualite).toBe("cc-framb");
  });
});
