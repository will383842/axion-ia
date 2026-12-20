import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { CarteFranceUnique } from "../CarteFranceUnique";

const fiche = (slug: string, nom: string, departement: string, ville?: string) =>
  ({
    slug,
    nom,
    departement,
    ville,
    afficherSurCarte: true,
    estDirigeantPrincipal: false,
  }) as never;

describe("CarteFranceUnique : style apporteurs d'affaires", () => {
  const regions = renderToStaticMarkup(<CarteFranceUnique usage="regions" />);

  it("régions : 13 repères en anneau, 13 pastilles-liens, 5 territoires d'outre-mer, rien d'affirmé sur une présence", () => {
    expect((regions.match(/<circle /g) ?? []).length).toBe(13);
    expect((regions.match(/data-etat="lien"/g) ?? []).length).toBe(13);
    expect(regions).toContain('aria-label="Outre-mer"');
    expect(regions).not.toContain("Place libre");
    expect(regions).not.toContain("Déjà présent");
    expect(regions).not.toContain('fill="var(--color-terracotta)"');
  });

  it("aucun cadre sombre, dégradé, trame ni étiquette sur la carte", () => {
    for (const html of [regions]) {
      expect(html).not.toMatch(
        /linearGradient|radialGradient|cu-fond|cu-pin|mocha\)"?\s*;?\s*background/,
      );
      expect(html).toContain("var(--color-pep-creme-abricot)");
      expect(html).toContain('stroke="var(--color-border)"');
      expect(html).not.toMatch(/<text/);
    }
  });

  it("collaborateurs : repère plein terracotta, pastille pleine ●, aucune légende, personne en pastille", () => {
    const html = renderToStaticMarkup(
      <CarteFranceUnique
        usage="collaborateurs"
        fiches={[fiche("ana", "Ana", "38", "Voiron"), fiche("li", "Li", "974")]}
      />,
    );
    expect((html.match(/fill="var\(--color-terracotta\)"/g) ?? []).length).toBeGreaterThanOrEqual(
      2,
    );
    expect((html.match(/data-etat="present"/g) ?? []).length).toBe(1);
    expect((html.match(/data-etat="lien"/g) ?? []).length).toBe(12);
    expect(html).not.toContain("Déjà présent");
    expect(html).not.toContain("Place libre");
    expect(html).not.toContain("place libre");
    expect(html).toContain('href="/fr/equipe/ana"');
    expect(html).not.toContain('/fr/equipe/li"><span');
  });
});
