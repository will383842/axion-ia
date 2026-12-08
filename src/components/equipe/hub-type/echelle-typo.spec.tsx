import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: React.ReactNode }) => (
    <a href={typeof href === "string" ? href : "/"}>{children}</a>
  ),
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));

import { PageHubType } from "./PageHubType";
import { JETONS_TYPO } from "./echelle";
import { composerHubType } from "@/lib/equipe/hub-type";
import { indexable, TYPE_APPORTEUR } from "@/lib/equipe/__fixtures__/hub-type";

describe("échelle typographique des hubs (décision de Will, 08/12/2026)", () => {
  const html = renderToStaticMarkup(
    <PageHubType
      hub={composerHubType(TYPE_APPORTEUR, [
        indexable({ slug: "camille-lyon" }),
        indexable({ slug: "thomas-nantes" }),
      ])}
    />,
  );

  it("jetons identiques à ceux de la page Rejoindre", () => {
    expect(JETONS_TYPO["--fs-body"]).toBe("clamp(1.125rem,1.05rem + 0.3vw,1.25rem)");
    expect(JETONS_TYPO["--fs-h1"]).toBe("clamp(2.25rem,5vw,3.5rem)");
    expect(JETONS_TYPO["--fs-h2"]).toBe("clamp(1.625rem,3vw,2.25rem)");
    expect(JETONS_TYPO["--fs-btn"]).toBe("1.125rem");
    expect(html).toContain("--fs-body:clamp(1.125rem,1.05rem + 0.3vw,1.25rem)");
  });

  it("aucune taille sous 15 px (appui 15-16 px), lignes ≤ 68ch, boutons ≥ 48 px", () => {
    expect(html).not.toMatch(/text-\[([0-9]|1[0-4])px\]/);
    expect(html).not.toContain("clamp(28px");
    expect(html).not.toContain("clamp(20px");
    expect(html).not.toContain("max-w-[65ch]");
    expect(html).not.toContain("min-h-11");
    expect(html).toContain("min-h-12");
    expect(html).toContain("max-w-[68ch]");
  });
});
