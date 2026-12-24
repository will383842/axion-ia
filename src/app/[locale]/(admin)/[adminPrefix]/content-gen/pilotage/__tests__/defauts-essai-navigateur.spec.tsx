// Défauts relevés en ouvrant la console « Visibilité » dans un navigateur (essai, partie 1).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnalytiqueHoraire } from "../_v2/AnalytiqueHoraire";

describe("Heure par heure : la valeur et sa référence ne se collent pas", () => {
  it("« 7 j avant » passe à la ligne (sinon 3 puis 7 se lisent « 37 »)", () => {
    const actuel = {
      heure: "2026-03-10T13:00:00Z",
      hote: "axion-ia.com",
      requetes: 1,
      erreurs5xx: 3,
      erreurs404: 0,
      tauxHit: null,
      robots: {},
    };
    const html = renderToStaticMarkup(
      <AnalytiqueHoraire
        vue={{
          dernierSuccesLe: null,
          raison: null,
          lignes: [{ heure: actuel.heure, hote: actuel.hote, actuel, reference: null }],
        }}
      />,
    );
    expect(html).toMatch(/<span class="admin-meta-block block">7 j avant/);
  });
});
