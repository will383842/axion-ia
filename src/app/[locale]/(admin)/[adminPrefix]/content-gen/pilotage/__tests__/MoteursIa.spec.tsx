import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import type { Etalonnage } from "@/server/seo-pilotage/citabilite/etalonnage";
import { TableauCitabilite } from "../_v2/MoteursIa";

describe("onglet Moteurs IA", () => {
  it("sans notes : « indisponible », jamais un zéro", () => {
    const html = renderToStaticMarkup(<TableauCitabilite notes={null} />);
    expect(html).toContain("indisponible");
    expect(html).not.toMatch(/>0</);
  });

  it("liste les pages, les moins bien notées d'abord", () => {
    const html = renderToStaticMarkup(
      <TableauCitabilite
        notes={{
          semaine: "2026-12-07",
          calculeLe: "2026-12-07T10:00:00Z",
          moyenne: 55,
          pages: [
            { chemin: "/fr/haut", score: 80, penalites: [] },
            { chemin: "/fr/bas", score: 30, penalites: ["fait-canon"] },
          ],
        }}
      />,
    );
    expect(html.indexOf("/fr/bas")).toBeLessThan(html.indexOf("/fr/haut"));
    expect(html).toContain("07/12/2026");
    expect(html).toContain("Prix ou délai différent");
  });

  it("formulation interdite : la règle touchée est nommée, jamais par son code interne", () => {
    const html = renderToStaticMarkup(
      <TableauCitabilite
        notes={{
          semaine: "2026-12-28",
          calculeLe: "2026-12-28T10:00:00Z",
          moyenne: 40,
          pages: [
            {
              chemin: "/fr/a",
              score: 40,
              penalites: ["interdit"],
              interdits: ["frais-deplacement", "toString"],
            },
            { chemin: "/fr/ancienne", score: 41, penalites: ["interdit"] },
          ],
        }}
      />,
    );
    expect(html).toContain("Formulation interdite (frais de déplacement, règle sans libellé)");
    expect(html).not.toContain("frais-deplacement");
    // Note enregistrée avant ce champ : comme avant.
    expect(html).toContain(">Formulation interdite<");
  });

  it("étalonnage : « pas assez de données » sous le seuil, critère sans effet signalé sinon", () => {
    const rendre = (etalonnage: Etalonnage) =>
      renderToStaticMarkup(
        <TableauCitabilite
          notes={{
            semaine: "2026-12-07",
            calculeLe: "2026-12-07T10:00:00Z",
            moyenne: 50,
            pages: [{ chemin: "/fr/a", score: 50, penalites: [] }],
            etalonnage,
          }}
        />,
      );
    const peu = rendre({ etat: "insuffisant", pages: 10, pagesCitees: 2, criteres: [] });
    expect(peu).toContain("pas assez de données");
    expect(peu).not.toContain("Sans effet");
    const assez = rendre({
      etat: "calcule",
      pages: 100,
      pagesCitees: 40,
      criteres: [{ id: "faq", r: 0.01, bas: -0.19, haut: 0.21, verdict: "sans_effet" }],
    });
    expect(assez).toContain("Sans effet mesuré");
    expect(assez).toContain("0,01 (-0,19 à 0,21)");
  });
});
