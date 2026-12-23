import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { photoFondateurPour } from "@/lib/equipe/photo-fondateur";
import { QuiDirigeFiche } from "../QuiDirigeFiche";

vi.mock("next/image", () => ({
  default: ({ fill: _f, priority: _p, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...(props as object)} />
  ),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, ...rest }: Record<string, unknown>) => {
    const { href: _h, ...autres } = rest;
    return <a {...(autres as object)}>{children as never}</a>;
  },
}));

describe("QuiDirigeFiche : câblage de la photo figée", () => {
  it("gaelle-nantes affiche le portrait-13 figé", () => {
    const { container } = render(<QuiDirigeFiche cle="gaelle-nantes" />);
    const src = container.querySelector("img")?.getAttribute("src");
    expect(src).toBe(photoFondateurPour("gaelle-nantes").src400);
    expect(photoFondateurPour("gaelle-nantes").id).toBe("portrait-13");
    expect(src).toMatch(/portrait-13/);
  });

  it("la page fondateur affiche le portrait unique du fondateur", () => {
    const { container } = render(<QuiDirigeFiche surPageFondateur />);
    expect(container.querySelector("img")?.getAttribute("src")).toContain(
      "axion-ia-williams-jullin-fondateur-portrait",
    );
  });
});
