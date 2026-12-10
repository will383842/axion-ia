import { describe, expect, it } from "vitest";
import { lireExport, estRefus } from "../lecture";
import { lireAmeliorations, TYPES_ENRICHIS } from "../ameliorations";

// ⚠️ Fixtures FABRIQUÉES d'après la documentation : à remplacer par l'export réel de Will.
const FIL_FR = [
  {
    nom: "Graphique.csv",
    texte:
      "Date,Non valides,Valides avec avertissements,Valides\n2026-12-06,3,0,4100\n2026-12-07,2,1,4120\n",
  },
  {
    nom: "Tableau.csv",
    texte: "Problème,Gravité,Éléments\nChamp « item » manquant,Critique,2\n",
  },
  {
    nom: "Métadonnées.csv",
    texte: "Propriété,Valeur\nAmélioration,Fils d'Ariane\nPropriété,sc-domain:axion-ia.com\n",
  },
];
const FIL_EN = [
  { nom: "Chart.csv", texte: "Date,Invalid,Valid\n2026-12-07,2,4120\n" },
  { nom: "Table.csv", texte: 'Issue,Severity,Items\nMissing field "item",Critical,2\n' },
  { nom: "Metadata.csv", texte: "Property,Value\nEnhancement,Breadcrumbs\n" },
];

describe("lecture des exports « Améliorations » (N12)", () => {
  it("fichier valide FR : série par jour et par état, type reconnu", () => {
    const r = lireExport(FIL_FR);
    expect(estRefus(r)).toBe(false);
    if (estRefus(r)) return;
    expect(r.type).toBe("gsc_enrichi");
    expect(r.enrichi).toBe("fil_ariane");
    expect(r.serie).toContainEqual({ date: "2026-12-07", nombre: 4120, cle: "valide" });
    expect(r.serie).toContainEqual({ date: "2026-12-07", nombre: 2, cle: "invalide" });
    expect(r.serie).toContainEqual({ date: "2026-12-07", nombre: 1, cle: "avertissement" });
    expect(r.problemes).toEqual([{ probleme: "Champ « item » manquant", elements: 2 }]);
  });

  it("en-têtes anglais : même résultat", () => {
    const r = lireExport(FIL_EN);
    expect(estRefus(r)).toBe(false);
    if (!estRefus(r)) expect(r.enrichi).toBe("fil_ariane");
  });

  it("type d'amélioration inconnu : refusé, jamais deviné", () => {
    const f = [FIL_FR[0]!, { nom: "M.csv", texte: "Propriété,Valeur\nAmélioration,Recettes\n" }];
    const r = lireAmeliorations(f);
    expect(r && "refus" in r).toBe(true);
  });

  it("colonnes manquantes (ni valides ni non valides) : refusé", () => {
    const f = [{ nom: "G.csv", texte: "Date,Autre\n2026-12-07,5\n" }, FIL_FR[2]!];
    const r = lireExport(f);
    expect(estRefus(r)).toBe(true);
  });

  it("graphique absent : refusé", () => {
    expect(estRefus(lireExport([FIL_FR[2]!]))).toBe(true);
  });

  it("fichier vide : refusé", () => {
    const f = [{ nom: "G.csv", texte: "Date,Valides\n" }, FIL_FR[2]!];
    expect(estRefus(lireExport(f))).toBe(true);
  });

  it("nombre ou date illisible : refusé", () => {
    const f = [{ nom: "G.csv", texte: "Date,Valides\nhier,5\n" }, FIL_FR[2]!];
    expect(estRefus(lireExport(f))).toBe(true);
    const g = [{ nom: "G.csv", texte: "Date,Valides\n2026-12-07,beaucoup\n" }, FIL_FR[2]!];
    expect(estRefus(lireExport(g))).toBe(true);
  });

  it("plus de 120 jours : refusé", () => {
    const l = Array.from(
      { length: 121 },
      (_, i) => `${new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)},5`,
    );
    const f = [{ nom: "G.csv", texte: `Date,Valides\n${l.join("\n")}\n` }, FIL_FR[2]!];
    expect(estRefus(lireExport(f))).toBe(true);
  });

  it("les types connus portent un code stable", () => {
    expect(Object.keys(TYPES_ENRICHIS)).toEqual(
      expect.arrayContaining(["fil_ariane", "offre_emploi"]),
    );
  });
});

describe("encodage strict", () => {
  it("octets non UTF-8 : refusé", async () => {
    const { lireDepot } = await import("../zip");
    const r = await lireDepot("a.csv", new Uint8Array([0x44, 0xe9, 0x74]));
    expect("refus" in r).toBe(true);
  });
});
