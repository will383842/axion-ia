/**
 * La barre et le fil suivent la navigation côté client : un layout ne se re-rend pas, l'île lit le
 * chemin courant. « File d'attente » et « Annulations » restent atteignables depuis les
 * Entreprises présentées. Le DAS2 n'est montré qu'avec le droit « facturer ».
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ chemin: "/fr/secret/apporteurs/entreprises" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.chemin }));

import { NavigationSectionV10 } from "../../NavigationSectionV10";
import { sectionsConsoleV10 } from "../sections";

const rendu = (peutFacturer = true): string =>
  renderToStaticMarkup(
    <NavigationSectionV10
      adminPrefix="secret"
      sections={sectionsConsoleV10({ challengesActifs: false, annee: 2026, peutFacturer })}
    />,
  );

beforeEach(() => {
  nav.chemin = "/fr/secret/apporteurs/entreprises";
});

describe("NavigationSectionV10", () => {
  it("suit le chemin courant : mêmes sections, autre page active", () => {
    expect(rendu()).toMatch(/aria-current="page"[^>]*>\s*Présentations/);
    nav.chemin = "/fr/secret/apporteurs/releves";
    const h = rendu();
    expect(h).toMatch(/aria-current="page"[^>]*>\s*Relevés/);
    expect(h).toContain("Pages de la section Argent");
    expect(h).not.toMatch(/aria-current="page"[^>]*>\s*Présentations/);
  });

  it("File d'attente et Annulations restent atteignables depuis Entreprises présentées", () => {
    for (const chemin of [
      "/fr/secret/apporteurs/entreprises",
      "/fr/secret/apporteurs/entreprises/file-attente",
      "/fr/secret/apporteurs/entreprises/annulations",
    ]) {
      nav.chemin = chemin;
      const h = rendu();
      expect(h).toContain('href="/fr/secret/apporteurs/entreprises/file-attente"');
      expect(h).toContain('href="/fr/secret/apporteurs/entreprises/annulations"');
    }
    nav.chemin = "/fr/secret/apporteurs/entreprises/annulations";
    expect(rendu()).toMatch(/aria-current="page"[^>]*>\s*Annulations/);
  });

  it("le DAS2 n'apparaît qu'avec le droit « facturer »", () => {
    nav.chemin = "/fr/secret/apporteurs/releves";
    expect(rendu(true)).toContain("Paiements sortants (DAS2)");
    expect(rendu(false)).not.toContain("Paiements sortants (DAS2)");
    expect(rendu(false)).not.toContain("das2/export");
  });
});
