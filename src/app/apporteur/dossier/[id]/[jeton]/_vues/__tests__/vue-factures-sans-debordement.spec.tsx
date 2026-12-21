// D-01 (recette lot 3) : « Mes factures » ne déborde pas à 320 / 390 px (ni à 200 %).
// Cause : la liste est une grille à colonne `auto` ; un numéro de facture en `truncate` n'a pas de
// largeur minimale nulle, la colonne s'élargit à la longueur du texte (476 px pour 390). La
// colonne doit être `minmax(0,1fr)`, la carte `min-w-0`, et le titre doit revenir à la ligne.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../EspaceCadre", () => ({
  EspaceCadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("../SectionRelevesVue", () => ({ SectionRelevesVue: () => null }));

import { VueFactures } from "../VueFactures";

const rendre = (): string =>
  renderToStaticMarkup(
    <VueFactures
      dossier={{ id: "d1", prenom: "Lea" }}
      contexte={{ mode: "apporteur", id: "d1", jeton: "j", base: "/apporteur/dossier/d1/j" }}
      vue={
        {
          pieces: [{ numero: "AXI-APP-2026-0002", genre: "facture", le: new Date("2026-10-02") }],
          tronque: false,
        } as never
      }
      releves={[]}
    />,
  );

describe("Mes factures : aucun débordement horizontal", () => {
  it("la liste est une colonne minmax(0,1fr) et la carte a min-w-0", () => {
    const html = rendre();
    expect(html).toMatch(/<ul class="[^"]*grid-cols-\[minmax\(0,1fr\)\][^"]*"/);
    expect(html).toMatch(/<li [^>]*class="[^"]*\bmin-w-0\b/);
  });
  it("le titre de la pièce revient à la ligne au lieu d'être tronqué", () => {
    const html = rendre();
    expect(html).not.toMatch(/class="[^"]*\btruncate\b[^"]*"[^>]*>Facture n°/);
    expect(html).toMatch(/class="[^"]*\bbreak-words\b[^"]*"[^>]*>Facture n°/);
  });
});
