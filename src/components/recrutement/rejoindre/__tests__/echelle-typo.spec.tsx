import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { PageRejoindre } from "../PageRejoindre";
import { JETONS_TYPO } from "../echelle";
import { composerPresenceRegions } from "@/lib/equipe/presence-par-region";

describe("échelle typographique de la page Rejoindre (décision de Will, 08/12/2026)", () => {
  const html = renderToStaticMarkup(
    <PageRejoindre presence={composerPresenceRegions([], () => true)} />,
  );

  it("pose les jetons agrandis sur le conteneur", () => {
    expect(JETONS_TYPO["--fs-body"]).toBe("clamp(1.125rem,1.05rem + 0.3vw,1.25rem)");
    expect(JETONS_TYPO["--fs-h1"]).toBe("clamp(2.25rem,5vw,3.5rem)");
    expect(JETONS_TYPO["--fs-h2"]).toBe("clamp(1.625rem,3vw,2.25rem)");
    expect(JETONS_TYPO["--fs-btn"]).toBe("1.125rem");
    expect(html).toContain("--fs-body:clamp(1.125rem,1.05rem + 0.3vw,1.25rem)");
  });

  it("n'écrit plus aucune taille en pixels sous 18 px dans les classes", () => {
    expect(html).not.toMatch(/text-\[(1[0-7]|[0-9])px\]/);
    expect(html).not.toContain("clamp(28px");
    expect(html).not.toContain("clamp(20px");
  });

  it("boutons d'au moins 48 px, lignes de 68 caractères au plus", () => {
    expect(html).toContain("min-h-12");
    expect(html).not.toContain("min-h-11");
    expect(html).not.toContain("max-w-[65ch]");
  });
});
