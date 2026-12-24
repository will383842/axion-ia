// Défauts relevés en ouvrant la console « Visibilité » dans un navigateur (essai, partie 1).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnalytiqueHoraire } from "../_v2/AnalytiqueHoraire";
import { PagesTemoins } from "../_v2/PagesTemoins";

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

describe("Pages témoins : les régressions s'écrivent en français", () => {
  it("aucun nom de code (statut, robots, canonique, jsonld, titre_vide)", () => {
    const genres = ["statut", "robots", "canonique", "jsonld", "titre_vide"] as const;
    const html = renderToStaticMarkup(
      <PagesTemoins
        vue={{
          verifieLe: "2026-03-10T10:00:00Z",
          motif: "releve_fait",
          releveLe: "2026-03-10T10:00:00Z",
          comparees: 5,
          regressions: 5,
          illisibles: 0,
          exemples: genres.map((genre) => ({ chemin: `/fr/p-${genre.length}`, genre })),
        }}
      />,
    );
    expect(html).not.toMatch(/: (statut|robots|canonique|jsonld|titre_vide)</);
    for (const texte of [
      "la page ne répond plus normalement",
      "indexation interdite depuis la mise en ligne",
      "adresse de référence changée",
      "données structurées disparues",
      "titre vide",
    ])
      expect(html).toContain(texte);
  });
});
