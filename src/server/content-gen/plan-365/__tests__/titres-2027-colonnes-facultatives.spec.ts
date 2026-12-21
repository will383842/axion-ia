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
const entete = lignes[0]!.slice(0, 10);
const donnees = lignes.slice(1, 3).map((l) => l.slice(0, 10));

const cellule = (v: string) => `"${v.replace(/"/g, '""')}"`;
const csvDixColonnes = [entete, ...donnees].map((l) => l.map(cellule).join(";")).join("\n");
const csv = (extraEntete: string[], extraCellules: string[][]) =>
  [[...entete, ...extraEntete], ...donnees.map((l, i) => [...l, ...(extraCellules[i] ?? [])])]
    .map((l) => l.map(cellule).join(";"))
    .join("\n");

describe("titres-2027-vers-ts : colonnes facultatives", () => {
  it("le CSV à dix colonnes passe, sans metaTitre ni realisationIds", () => {
    const sujets = construire(csvDixColonnes);
    expect(sujets.length).toBeGreaterThan(0);
    expect(sujets.some((s: { metaTitre?: string }) => s.metaTitre !== undefined)).toBe(false);
    expect(sujets.some((s: object) => "realisationIds" in s)).toBe(false);
  });

  it("le CSV V2 actuel (treize colonnes) passe : metaTitre et realisationIds lus, statut ignoré", () => {
    const sujets = construire(csvActuel);
    expect(sujets.some((s: { metaTitre?: string }) => s.metaTitre !== undefined)).toBe(true);
    expect(sujets.some((s: object) => "realisationIds" in s)).toBe(true);
    // La colonne `statut` ne sort jamais du module : ses valeurs de travail n'apparaissent nulle part.
    const lu = lireCsv(csvActuel.replace(/^﻿/, ""));
    const colStatut = lu[0]!.indexOf("statut");
    const statuts = new Set(lu.slice(1).map((l) => l[colStatut]));
    expect([...statuts].sort()).toEqual(["GARDE", "HORS CATALOGUE", "NOUVEAU"]);
    const json = JSON.stringify(sujets);
    for (const v of statuts) expect(json).not.toContain(`"${v}"`);
  });

  it("meta_titre valide : écrit dans metaTitre ; realisation_ids dans realisationIds ; statut ignoré", () => {
    const mt = "Automatiser vos notes de frais sans saisie";
    const r = construire(
      csv(
        ["statut", "meta_titre", "realisation_ids"],
        [
          ["brouillon", mt, "AO-01|R-2"],
          ["", "", ""],
        ],
      ),
    );
    expect(r[0]).toMatchObject({ metaTitre: mt, realisationIds: ["AO-01", "R-2"] });
    expect(r[1]).not.toHaveProperty("metaTitre");
    expect(r[1]).not.toHaveProperty("realisationIds");
    expect(JSON.stringify(r)).not.toContain("brouillon");
  });

  it("realisation_ids invalide : forme, doublon ou plus de 3 = erreur claire", () => {
    const id = donnees[0]![0];
    for (const mauvais of ["ao-01", "AO01", "AO-01|AO-01", "AO-01|AO-02|AO-03|AO-04", "AO-1234"]) {
      expect(() => construire(csv(["realisation_ids"], [[mauvais], [""]]))).toThrow(
        new RegExp(`${id} : realisation_ids`),
      );
    }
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
