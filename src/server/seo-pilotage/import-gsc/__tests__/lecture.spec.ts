import { describe, expect, it } from "vitest";
import { estRefus, lireExport, ADRESSES_MAX } from "../lecture";
import { APERCU_EN, APERCU_FR, MOTIF_FR } from "./fixtures";

describe("lireExport", () => {
  it("aperçu FR : série indexées / non indexées + raisons en codes canoniques", () => {
    const r = lireExport(APERCU_FR);
    if (estRefus(r)) throw new Error(r.refus);
    expect(r.type).toBe("gsc_pages_apercu");
    expect(r.serie).toContainEqual({ date: "2026-12-07", nombre: 4522, cle: "indexe" });
    expect(r.serie).toContainEqual({ date: "2026-12-07", nombre: 4012, cle: "non_indexe" });
    expect(r.raisons).toEqual([
      { motif: "explore_non_indexe", pages: 2181 },
      { motif: "introuvable_404", pages: 1670 },
      { motif: "autre:En-tête inconnu de Google", pages: 3 },
    ]);
  });

  it("aperçu EN : même résultat qu'en français", () => {
    const r = lireExport(APERCU_EN);
    if (estRefus(r)) throw new Error(r.refus);
    expect(r.raisons).toEqual([{ motif: "explore_non_indexe", pages: 2181 }]);
    expect(r.serie).toHaveLength(2);
  });

  it("motif FR : adresses, motif nommé par les métadonnées, série du motif", () => {
    const r = lireExport(MOTIF_FR);
    if (estRefus(r)) throw new Error(r.refus);
    expect(r.type).toBe("gsc_pages_motif");
    expect(r.motif).toBe("introuvable_404");
    expect(r.serie).toEqual([
      { date: "2026-12-06", nombre: 1660 },
      { date: "2026-12-07", nombre: 1670 },
    ]);
    expect(r.adresses).toHaveLength(3);
    expect(r.adresses[0]).toEqual({
      adresse: "https://axion-ia.com/fr/blog/%E9t%E9",
      derniereExploration: "2026-12-05",
    });
  });

  it("un fichier inconnu est refusé, jamais deviné", () => {
    const r = lireExport([{ nom: "x.csv", texte: "a,b\n1,2\n" }]);
    expect(estRefus(r)).toBe(true);
    expect(estRefus(lireExport([]))).toBe(true);
  });

  it("un motif non nommé par les métadonnées est refusé", () => {
    const sansMeta = MOTIF_FR.filter((f) => f.nom !== "Métadonnées.csv");
    expect(estRefus(lireExport(sansMeta))).toBe(true);
  });

  it(`${ADRESSES_MAX + 1} adresses refusées`, () => {
    const lignes = Array.from(
      { length: ADRESSES_MAX + 1 },
      (_, i) => `https://axion-ia.com/fr/p${i},2026-12-01`,
    );
    const r = lireExport([
      { nom: "Tableau.csv", texte: `URL,Dernière exploration\n${lignes.join("\n")}\n` },
      MOTIF_FR[2]!,
    ]);
    expect(estRefus(r)).toBe(true);
    // Pile 1 000 : accepté.
    const ok = lireExport([
      {
        nom: "Tableau.csv",
        texte: `URL,Dernière exploration\n${lignes.slice(0, ADRESSES_MAX).join("\n")}\n`,
      },
      MOTIF_FR[2]!,
    ]);
    expect(estRefus(ok)).toBe(false);
  });

  it("refuse une date illisible, un nombre illisible, plus de 120 jours, plus de 2 Mo", () => {
    expect(
      estRefus(
        lireExport([{ nom: "g.csv", texte: "Date,Pages\nhier,3\n" }, MOTIF_FR[1]!, MOTIF_FR[2]!]),
      ),
    ).toBe(true);
    expect(
      estRefus(
        lireExport([
          { nom: "g.csv", texte: "Date,Pages\n2026-12-01,beaucoup\n" },
          MOTIF_FR[1]!,
          MOTIF_FR[2]!,
        ]),
      ),
    ).toBe(true);
    const jours = Array.from(
      { length: 121 },
      (_, i) => `${new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)},1`,
    );
    expect(
      estRefus(
        lireExport([
          { nom: "g.csv", texte: `Date,Pages\n${jours.join("\n")}\n` },
          MOTIF_FR[1]!,
          MOTIF_FR[2]!,
        ]),
      ),
    ).toBe(true);
    expect(estRefus(lireExport([{ nom: "g.csv", texte: "x".repeat(2_000_001) }]))).toBe(true);
  });

  it("en-tête de colonne jamais deviné : un graphique de motif sans colonne de nombre reconnue est refusé", () => {
    const r = lireExport([
      { nom: "g.csv", texte: "Date,Machin\n2026-12-06,1660\n2026-12-07,1670\n" },
      MOTIF_FR[1]!,
      MOTIF_FR[2]!,
    ]);
    expect(estRefus(r)).toBe(true);
  });

  it("aperçu à graphique d'UNE colonne : refusé (aucun motif « inconnu » écrit)", () => {
    const r = lireExport([
      { nom: "g.csv", texte: "Date,Pages\n2026-12-07,4522\n" },
      { nom: "Tableau.csv", texte: "Raison,Pages\nIntrouvable (404),1670\n" },
    ]);
    expect(estRefus(r)).toBe(true);
  });
});
