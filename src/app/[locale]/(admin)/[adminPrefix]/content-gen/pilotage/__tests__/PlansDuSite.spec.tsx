import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PlansDuSite } from "../_v2/PlansDuSite";

describe("bloc « Plans du site »", () => {
  it("non chargé : rien", () => {
    const { container } = render(<PlansDuSite vue={undefined} />);
    expect(container).toBeEmptyDOMElement();
  });
  it("jamais relevé : « indisponible », jamais 0", () => {
    render(<PlansDuSite vue={null} />);
    expect(screen.getByText(/indisponible/i)).toBeTruthy();
  });
  it("montre le remplissage et les constats", () => {
    render(
      <PlansDuSite
        vue={{
          leJour: "2026-12-23",
          lignes: [
            {
              chemin: "/sitemap-blog.xml",
              part: 0.65,
              palier: "attention",
              date80: null,
              constats: ["date dans le futur"],
            },
          ],
        }}
      />,
    );
    expect(screen.getAllByText("/sitemap-blog.xml").length).toBeGreaterThan(0);
    expect(screen.getAllByText("65 %").length).toBeGreaterThan(0);
    expect(screen.getAllByText("date dans le futur").length).toBeGreaterThan(0);
  });
});
