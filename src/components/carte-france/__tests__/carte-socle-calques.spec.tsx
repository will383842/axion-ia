import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { CarteSocle } from "../CarteSocle";

describe("CarteSocle : interface de calques", () => {
  it("sans calque de zones : le contour seul, aucun tracé de région ni de département", () => {
    const html = renderToStaticMarkup(<CarteSocle ariaLabel="Carte de France" />);
    expect(html).not.toContain("data-calque");
    expect((html.match(/<path /g) ?? []).length).toBe(1);
  });

  it("niveau région : un tracé par zone, état ou couleur, lien et infobulle ; le tracé des départements n'est pas envoyé", () => {
    const html = renderToStaticMarkup(
      <CarteSocle
        ariaLabel="Carte"
        niveau="region"
        zones={[
          { code: "bretagne", etat: "present", titre: "Bretagne : présent", href: "/fr/x" },
          { code: "corse", couleur: "var(--color-mocha)" },
        ]}
      />,
    );
    expect(html).toContain('data-niveau="region"');
    expect(html).toContain('data-zone="bretagne"');
    expect(html).toContain('fill="var(--color-terracotta)"');
    expect(html).toContain('fill="var(--color-mocha)"');
    expect(html).toContain('<a href="/fr/x">');
    expect(html).toContain("<title>Bretagne : présent</title>");
    expect(html.length).toBeLessThan(20_000);
  });

  it("niveau département : un tracé par code, un code inconnu est ignoré, jamais deviné", () => {
    const html = renderToStaticMarkup(
      <CarteSocle
        ariaLabel="Carte"
        niveau="departement"
        zones={[{ code: "38", etat: "accent" }, { code: "2A" }, { code: "99" }]}
      />,
    );
    expect(html).toContain('data-zone="38"');
    expect(html).toContain('data-zone="2A"');
    expect(html).not.toContain('data-zone="99"');
  });

  it("repères posés sur une zone, légende libre, pastilles en liens, encarts d'outre-mer", () => {
    const html = renderToStaticMarkup(
      <CarteSocle
        ariaLabel="Carte"
        reperes={[{ slug: "b", zone: "bretagne", present: true, libelle: "Bretagne" }]}
        legende={[{ motif: "●", texte: "Intervention possible" }]}
        pastilles={[
          { slug: "b", nom: "Bretagne", etat: "neutre", href: "/fr/implantations/bretagne" },
        ]}
        outreMer={[{ code: "974", href: "/fr/implantations/la-reunion", present: false }]}
      />,
    );
    expect(html).toContain("<circle");
    expect(html).toContain("Intervention possible");
    expect(html).toContain('href="/fr/implantations/bretagne"');
    expect(html).toContain("La Réunion");
  });
});
