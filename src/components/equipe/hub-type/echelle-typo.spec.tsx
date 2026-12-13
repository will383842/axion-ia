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
import { CSS_HUB } from "@/components/equipe/hub-maquette/hub-maquette-css";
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
  });

  it("feuille du hub : texte courant ≥ 15 px, lignes ≤ 68ch, boutons ≥ 48 px", () => {
    expect(html).toContain("<style>");
    expect(html).not.toMatch(/text-\[([0-9]|1[0-4])px\]/);
    expect(CSS_HUB).toMatch(/\.hubm \.btn\s*\{[^}]*min-height:\s*5[6-9]px/);
    expect(CSS_HUB).toMatch(/\.hubm \.reponse,[^{]*\{[^}]*max-width:\s*68ch/);
    expect(CSS_HUB).toMatch(/\.hubm \.faq summary\s*\{[^}]*min-height:\s*60px/);
  });
});
