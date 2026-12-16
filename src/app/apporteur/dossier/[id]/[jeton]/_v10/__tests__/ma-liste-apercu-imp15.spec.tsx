import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { fichesAffichables } from "@/features/apporteurs-reseau/supports/catalogue";

import { MaListe } from "../entreprises/MaListe";
import { ApercuFiche, lignesTitre } from "../supports/ApercuFiche";

describe("IMP-15 · Ma liste : un seul « Appeler » plein", () => {
  const html = renderToStaticMarkup(
    <MaListe
      colonnes={[
        {
          titre: "À appeler",
          contacts: [
            { id: "a", nom: "Atelier Démo", detail: "Menuiserie", telHref: "tel:+33600000000" },
            { id: "b", nom: "Cabinet Exemple", detail: "Conseil", telHref: "tel:+33600000001" },
          ],
        },
        {
          titre: "À rappeler",
          contacts: [{ id: "c", nom: "Garage Test", detail: "Auto", telHref: "tel:+33600000002" }],
        },
      ]}
    />,
  );
  it("un seul bouton plein, les autres en contour", () => {
    expect(html.match(/data-bouton-appeler="plein"/g)).toHaveLength(1);
    expect(html.match(/data-bouton-appeler="contour"/g)).toHaveLength(2);
    expect(html.indexOf('"plein"')).toBeLessThan(html.indexOf('"contour"'));
  });
  it("aucun bleu", () => {
    expect(html).not.toMatch(/blue|bleu|primary|sky-|indigo/i);
  });
});

describe("IMP-15 · aperçu de fiche : un vrai visuel", () => {
  it("porte le titre réel de chaque fiche, un QR figuré, et aucune couleur bleue", () => {
    const fiches = fichesAffichables();
    expect(fiches.length).toBeGreaterThan(0);
    for (const f of fiches) {
      const h = renderToStaticMarkup(<ApercuFiche fiche={f} />);
      expect(h).toContain("data-titre-apercu");
      expect(h).toContain("data-qr-figure");
      expect(h).toContain(
        lignesTitre(f.titre, f.format === "A5" ? 11 : 13)[0]!.replace(/'/g, "&#x27;"),
      );
      expect(h).not.toMatch(/blue|primary|#[0-9a-f]{0,2}[0-9a-f]{2}ff\b/i);
    }
  });
  it("tronque avec « … » et ne déborde jamais d'une ligne", () => {
    const l = lignesTitre(
      "Journée intelligente extraordinairement longue pour dirigeants de PME",
      13,
    );
    expect(l).toHaveLength(2);
    expect(l.every((x) => x.length <= 13)).toBe(true);
    expect(l[1]!.endsWith("…")).toBe(true);
  });
  it("texte sombre sur le jaune or (famille « Pour moi »)", () => {
    const f = fichesAffichables().find((x) => x.categorie === "Pour moi");
    if (!f) return;
    expect(renderToStaticMarkup(<ApercuFiche fiche={f} />)).toContain("fill:var(--color-fg)");
  });
  it("coupe un titre long en deux lignes au plus", () => {
    expect(lignesTitre("Journée IA pour les dirigeants de PME", 13).length).toBeLessThanOrEqual(2);
  });
});
