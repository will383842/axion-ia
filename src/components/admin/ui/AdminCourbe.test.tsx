import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { AdminCourbe } from "./charts";

const fmt = (v: number): string => String(v);

describe("AdminCourbe", () => {
  it("rend une courbe avec texte alternatif : titre + dernière valeur + variation", () => {
    render(
      <AdminCourbe
        titre="Clics sur 4 semaines"
        series={[{ nom: "Clics", valeurs: [100, 120, 150] }]}
        etiquettes={["5 oct.", "12 oct.", "19 oct."]}
        format={fmt}
      />,
    );
    const img = screen.getByRole("img");
    const alt = img.getAttribute("aria-label") ?? "";
    expect(alt).toContain("Clics sur 4 semaines");
    expect(alt).toContain("dernière valeur 150");
    expect(alt).toContain("+50 % sur la période");
  });

  it("deux séries : deux tracés, la 2e en pointillés, légende textuelle", () => {
    const { container } = render(
      <AdminCourbe
        titre="Clics et affichages"
        series={[
          { nom: "Clics", valeurs: [10, 20, 30] },
          { nom: "Affichages", valeurs: [1000, 900, 500] },
        ]}
        axeSecondaire
        format={fmt}
      />,
    );
    const chemins = Array.from(container.querySelectorAll("svg path"));
    expect(chemins).toHaveLength(2);
    expect((chemins[1] as SVGElement).getAttribute("style")).toContain("stroke-dasharray");
    expect((chemins[0] as SVGElement).getAttribute("style")).not.toContain("stroke-dasharray");
    expect(screen.getByText(/Affichages/)).toBeDefined();
    const alt = screen.getByRole("img").getAttribute("aria-label") ?? "";
    expect(alt).toContain("−50 % sur la période");
  });

  it("2e axe optionnel : graduations de droite seulement avec axeSecondaire", () => {
    const series = [
      { nom: "A", valeurs: [1, 2] },
      { nom: "B", valeurs: [100, 200] },
    ];
    const sans = render(<AdminCourbe titre="t" series={series} format={fmt} />);
    expect(sans.container.querySelectorAll("text[text-anchor='start']")).toHaveLength(0);
    sans.unmount();
    const avec = render(<AdminCourbe titre="t" series={series} axeSecondaire format={fmt} />);
    expect(avec.container.querySelectorAll("text[text-anchor='start']")).toHaveLength(3);
  });

  it("affiche les étiquettes de dates (première, médiane, dernière)", () => {
    const { container } = render(
      <AdminCourbe
        titre="t"
        series={[{ nom: "A", valeurs: [1, 2, 3, 4, 5] }]}
        etiquettes={["a", "b", "c", "d", "e"]}
      />,
    );
    const textes = Array.from(container.querySelectorAll("text")).map((t) => t.textContent);
    expect(textes).toEqual(expect.arrayContaining(["a", "c", "e"]));
    expect(textes).not.toContain("b");
  });

  it("état vide : message explicite, pas de svg, aussi pour valeurs non finies", () => {
    const { container, unmount } = render(<AdminCourbe titre="Clics" series={[]} />);
    expect(container.querySelector("svg")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Aucune donnée sur la période.");
    unmount();
    const r = render(
      <AdminCourbe titre="Clics" series={[{ nom: "C", valeurs: [NaN] }]} vide="Rien à afficher" />,
    );
    expect(r.container.querySelector("svg")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Rien à afficher");
  });

  it("séries de longueurs différentes : pas d'erreur, la série courte s'arrête plus tôt", () => {
    const { container } = render(
      <AdminCourbe
        titre="t"
        series={[
          { nom: "Longue", valeurs: [1, 2, 3, 4, 5] },
          { nom: "Courte", valeurs: [5, 4] },
        ]}
        etiquettes={["a", "b", "c", "d", "e"]}
        format={fmt}
      />,
    );
    const chemins = Array.from(container.querySelectorAll("svg path")).map(
      (p) => p.getAttribute("d") ?? "",
    );
    expect(chemins[0]?.match(/[ML]/g)).toHaveLength(5);
    expect(chemins[1]?.match(/[ML]/g)).toHaveLength(2);
    expect(container.innerHTML).not.toContain("NaN");
  });

  it("une valeur non finie coupe la ligne, sans NaN dans le SVG", () => {
    const { container } = render(
      <AdminCourbe titre="t" series={[{ nom: "A", valeurs: [1, NaN, 3, 4] }]} format={fmt} />,
    );
    const d = container.querySelector("svg path")?.getAttribute("d") ?? "";
    expect(d.match(/M/g)).toHaveLength(2);
    expect(container.innerHTML).not.toContain("NaN");
  });

  it("variation non calculable quand la première valeur vaut 0", () => {
    render(<AdminCourbe titre="t" series={[{ nom: "A", valeurs: [0, 5] }]} format={fmt} />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toContain(
      "variation non calculable",
    );
  });

  it("responsive par viewBox, sans largeur fixe ; couleurs par jetons ; pas de hex", () => {
    const { container } = render(
      <AdminCourbe titre="t" series={[{ nom: "A", valeurs: [1, 2] }]} />,
    );
    const svg = container.querySelector("svg") as SVGElement;
    expect(svg.getAttribute("viewBox")).toBe("0 0 640 260");
    expect(svg.getAttribute("width")).toBeNull();
    expect(container.innerHTML).toContain("var(--color-admin-accent)");
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}/i);
  });

  it("n'accepte que deux séries au plus", () => {
    const { container } = render(
      <AdminCourbe
        titre="t"
        series={[
          { nom: "A", valeurs: [1, 2] },
          { nom: "B", valeurs: [1, 2] },
          { nom: "C", valeurs: [1, 2] },
        ]}
      />,
    );
    expect(container.querySelectorAll("svg path")).toHaveLength(2);
  });

  it("repères : une bande par événement, infobulle native, bornes recadrées", () => {
    const { container } = render(
      <AdminCourbe
        titre="Clics"
        series={[{ nom: "Clics", valeurs: [1, 2, 3, 4] }]}
        reperes={[
          { libelle: "Mise à jour A", debut: -5, fin: 1, genre: "google" },
          { libelle: "Mise en ligne B", debut: 3, genre: "site" },
          { libelle: "Hors courbe", debut: 9, genre: "site" },
        ]}
      />,
    );
    const titres = [...container.querySelectorAll("g > title")].map((t) => t.textContent);
    expect(titres).toEqual(["Mise à jour A", "Mise en ligne B"]);
  });
});
