/**
 * Lecture TOLÉRANTE du CSV des titres 2027 (règle de titre unique, PR-1) : les dix colonnes actuelles
 * restent obligatoires et dans l'ordre ; `meta_titre`, `realisation_ids` et `statut` sont acceptées après
 * elles, dans n'importe quel ordre ; toute autre colonne est une erreur claire.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { construire } from "../../../../../scripts/contenu/titres-2027-vers-ts.mjs";
import { lireCsv } from "../../../../../scripts/contenu/plan-365-vers-ts.mjs";

const csvActuel = readFileSync("docs/contenu/titres-2027-priorite.csv", "utf8");
const lignes: string[][] = lireCsv(csvActuel.replace(/^﻿/, ""));
const entete = lignes[0]!;
const donnees = lignes.slice(1, 3);

const cellule = (v: string) => `"${v.replace(/"/g, '""')}"`;
const csv = (extraEntete: string[], extraCellules: string[][]) =>
  [[...entete, ...extraEntete], ...donnees.map((l, i) => [...l, ...(extraCellules[i] ?? [])])]
    .map((l) => l.map(cellule).join(";"))
    .join("\n");

describe("titres-2027-vers-ts : colonnes facultatives", () => {
  it("le CSV actuel (dix colonnes) passe, sans metaTitre", () => {
    const sujets = construire(csvActuel);
    expect(sujets.length).toBeGreaterThan(0);
    expect(sujets.some((s: { metaTitre?: string }) => s.metaTitre !== undefined)).toBe(false);
  });

  it("meta_titre valide : écrit dans metaTitre ; realisation_ids et statut sont ignorés", () => {
    const mt = "Automatiser vos notes de frais sans saisie";
    const r = construire(
      csv(
        ["statut", "meta_titre", "realisation_ids"],
        [
          ["brouillon", mt, "R1|R2"],
          ["", "", ""],
        ],
      ),
    );
    expect(r[0]).toMatchObject({ metaTitre: mt });
    expect(r[1]).not.toHaveProperty("metaTitre");
    expect(JSON.stringify(r)).not.toContain("brouillon");
    expect(JSON.stringify(r)).not.toContain("R1|R2");
  });

  it("meta_titre hors règle : erreur « <id> : meta_titre hors règle »", () => {
    const id = donnees[0]![0];
    for (const mauvais of [
      "Trop court",
      "Automatiser vos notes de frais sans saisie manuelle ici et là",
      "Automatiser vos notes avec Axion-IA pour tous",
      "Automatiser vos notes de frais sans saisie…",
    ]) {
      expect(() => construire(csv(["meta_titre"], [[mauvais], [""]]))).toThrow(
        `${id} : meta_titre hors règle`,
      );
    }
  });

  it("colonne inconnue : erreur claire ; dix premières colonnes toujours obligatoires dans l'ordre", () => {
    expect(() => construire(csv(["colonne_mystere"], [["x"], ["y"]]))).toThrow(/colonne inconnue/);
    const permute = [entete[1]!, entete[0]!, ...entete.slice(2)];
    const mauvais = [permute, ...donnees].map((l) => l.map(cellule).join(";")).join("\n");
    expect(() => construire(mauvais)).toThrow(/en-tête attendu/);
  });
});
