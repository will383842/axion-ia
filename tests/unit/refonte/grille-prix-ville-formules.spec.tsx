// Grille de prix des pages villes : formules sobres, interrupteur coupé ET levé.
// Le bloc levé n'est pas affiché aujourd'hui (`PRIX_PUBLICS_AFFICHES` = false) :
// sans ce test, une formule interdite y resterait invisible jusqu'à la levée.
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children?: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/components/motion/FadeInOnView", () => ({
  FadeInOnView: ({ children }: { children?: ReactNode }) => <>{children}</>,
}));

const INTERDITES = /prix de départ|tarifs? transparents?|tarifs? publics?|prix publics?/i;

async function texteGrille(affiches: boolean): Promise<string> {
  vi.resetModules();
  vi.doMock("@/content/pricing", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/content/pricing")>()),
    PRIX_PUBLICS_AFFICHES: affiches,
  }));
  const { PricingGridVille } = await import("@/components/sections/PricingGridVille");
  const { container } = render(<PricingGridVille isFr villeNameFr="Lyon" loc="fr" />);
  return container.textContent ?? "";
}

describe("PricingGridVille : formules de prix", () => {
  afterEach(() => {
    vi.doUnmock("@/content/pricing");
    vi.resetModules();
  });

  it("interrupteur levé : « Repères de prix », aucune formule interdite", async () => {
    const t = await texteGrille(true);
    expect(t).toContain("Repères de prix");
    expect(t).toContain("Un repère de prix pour chaque service à Lyon.");
    expect(t).not.toMatch(INTERDITES);
  });

  it("interrupteur coupé : « Tarifs sur devis », aucune formule interdite", async () => {
    const t = await texteGrille(false);
    expect(t).toContain("Tarifs sur devis");
    expect(t).not.toContain("Repères de prix");
    expect(t).not.toMatch(INTERDITES);
  });
});
