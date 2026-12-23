/**
 * AX-1 — trois liens « Studio » en tête de la barre latérale de la console.
 * Chacun ouvre le Studio dans un NOUVEL onglet (URL absolue : jamais préfixée
 * par l'adminPrefix).
 */
import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  usePathname: () => "/fr/p",
  useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
}));

import { AdminSidebarNav } from "../AdminSidebarNav";
import { buildAdminNav, ADMIN_LIENS_STUDIO } from "@/lib/admin-nav";

const URLS = [
  "https://studio.axion-ia.com",
  "https://studio.axion-ia.com/usine",
  "https://studio.axion-ia.com/calendrier",
];

function liensStudio(container: HTMLElement): HTMLAnchorElement[] {
  return Array.from(container.querySelectorAll<HTMLAnchorElement>("a")).filter((a) =>
    (a.getAttribute("href") ?? "").startsWith("https://studio.axion-ia.com"),
  );
}

describe("liens Studio de la barre latérale (AX-1)", () => {
  it("ADMIN_LIENS_STUDIO porte les trois URL exactes", () => {
    expect(Object.values(ADMIN_LIENS_STUDIO)).toEqual(URLS);
  });

  it("rend 3 liens, nouvel onglet, noopener, avant « Agenda »", () => {
    const { container } = render(<AdminSidebarNav items={buildAdminNav("p")} />);
    const liens = liensStudio(container);
    expect(liens.map((a) => a.getAttribute("href"))).toEqual(URLS);
    for (const a of liens) {
      expect(a.getAttribute("target")).toBe("_blank");
      expect(a.getAttribute("rel") ?? "").toContain("noopener");
    }
    const tous = Array.from(container.querySelectorAll("a"));
    const agenda = tous.findIndex((a) => (a.getAttribute("href") ?? "").endsWith("/agenda"));
    expect(agenda).toBeGreaterThan(-1);
    expect(tous.indexOf(liens[2]!)).toBeLessThan(agenda);
  });

  it("en mode replié, chaque lien garde un nom accessible", () => {
    const { container } = render(<AdminSidebarNav items={buildAdminNav("p")} defaultCollapsed />);
    const liens = liensStudio(container);
    expect(liens).toHaveLength(3);
    for (const a of liens) {
      expect((a.getAttribute("aria-label") ?? "").length).toBeGreaterThan(0);
    }
  });

  it("l'ancienne entrée « Usine à contenu (Studio) » a disparu du groupe Contenu", () => {
    const items = buildAdminNav("p");
    expect(items.some((it) => it.label === "Usine à contenu (Studio)")).toBe(false);
    const studio = items.filter((it) => it.href.startsWith("https://studio.axion-ia.com"));
    expect(studio.map((it) => it.href)).toEqual(URLS);
    expect(studio.every((it) => it.external === true && it.epingle === true)).toBe(true);
  });
});
