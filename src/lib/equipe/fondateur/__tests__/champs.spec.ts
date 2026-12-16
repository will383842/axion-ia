import { describe, expect, it } from "vitest";

import {
  SchemaContenuFondateur,
  contenuFondateurEstVide,
  contenuFondateurVide,
  lireContenuFondateur,
} from "../champs";

describe("contenu fondateur : vide par défaut", () => {
  it("aucun contenu inventé", () => {
    const v = contenuFondateurVide();
    expect(v.parcours).toEqual([]);
    expect(v.citations).toEqual([]);
    expect(v.cas).toEqual([]);
    expect(v.refus).toEqual([]);
    expect(v.declic).toBeUndefined();
    expect(v.effectifs).toBeUndefined();
    expect(contenuFondateurEstVide(v)).toBe(true);
  });

  it.each([null, undefined, "x", 3, [], { parcours: "pas un tableau" }])(
    "valeur illisible (%j) → vide, sans exception",
    (valeur) => {
      expect(contenuFondateurEstVide(lireContenuFondateur(valeur))).toBe(true);
    },
  );

  it("un bloc invalide devient vide, les autres sont gardés", () => {
    const c = lireContenuFondateur({
      declic: "Un déclic réel.",
      cas: [{ titre: "T", avant: "a", apres: "b" }],
    });
    expect(c.declic).toBe("Un déclic réel.");
    expect(c.cas).toEqual([]);
  });
});

describe("schéma strict", () => {
  it("refuse un champ hors liste", () => {
    expect(SchemaContenuFondateur.safeParse({ prix: 3 }).success).toBe(false);
    expect(
      SchemaContenuFondateur.safeParse({ parcours: [{ periode: "a", fonction: "b", x: 1 }] })
        .success,
    ).toBe(false);
  });

  it("un cas exige la date d'accord écrit du client", () => {
    const base = { titre: "T", avant: "a", apres: "b" };
    expect(SchemaContenuFondateur.safeParse({ cas: [base] }).success).toBe(false);
    expect(
      SchemaContenuFondateur.safeParse({ cas: [{ ...base, dateAccordClient: "2026-11-02" }] })
        .success,
    ).toBe(true);
  });

  it("refus : trois au plus", () => {
    expect(SchemaContenuFondateur.safeParse({ refus: ["a", "b", "c", "d"] }).success).toBe(false);
  });

  it("photo d'en-tête : seulement un fichier de la photothèque du fondateur", () => {
    const ok = {
      fichier: "axion-ia-williams-jullin-reunion-dirigeant",
      alt: "Williams en réunion",
    };
    expect(SchemaContenuFondateur.safeParse({ photoHeros: ok }).success).toBe(true);
    expect(
      SchemaContenuFondateur.safeParse({ photoHeros: { ...ok, fichier: "../../etc/passwd" } })
        .success,
    ).toBe(false);
  });

  it("adresses : https seulement", () => {
    expect(SchemaContenuFondateur.safeParse({ sameAsPlus: ["http://x.fr/a"] }).success).toBe(false);
    expect(SchemaContenuFondateur.safeParse({ sameAsPlus: ["https://x.fr/a"] }).success).toBe(true);
  });

  it.each([
    "Notre réseau de partenaires",
    "Aucun gain garanti",
    "C'est gratuit",
    "À partir de 500 €",
    "Basé à Grenoble",
  ])("garde lexicale : refuse « %s »", (texte) => {
    expect(SchemaContenuFondateur.safeParse({ declic: texte }).success).toBe(false);
  });

  it("« Axion-IA » sans « .com » est corrigé à l'enregistrement, jamais refusé", () => {
    const r = SchemaContenuFondateur.safeParse({ declic: "Chez Axion-IA depuis longtemps" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.declic).toBe("Chez Axion-IA.com depuis longtemps");
  });

  it("accepte « Axion-IA.com »", () => {
    expect(SchemaContenuFondateur.safeParse({ declic: "Fondateur d'Axion-IA.com." }).success).toBe(
      true,
    );
  });
});

describe("durcissement (relecture L2)", () => {
  it("refuse le HTML brut", () => {
    for (const declic of ["<script>x</script>", "a <b>gras</b>", "x > y"]) {
      expect(SchemaContenuFondateur.safeParse({ declic }).success).toBe(false);
    }
  });
  it("refuse une date qui n'existe pas", () => {
    const cit = { texte: "t", contexte: "c" };
    expect(
      SchemaContenuFondateur.safeParse({ citations: [{ ...cit, date: "2026-13-45" }] }).success,
    ).toBe(false);
    expect(
      SchemaContenuFondateur.safeParse({ citations: [{ ...cit, date: "2026-02-30" }] }).success,
    ).toBe(false);
    expect(
      SchemaContenuFondateur.safeParse({ citations: [{ ...cit, date: "2026-02-28" }] }).success,
    ).toBe(true);
  });
});
