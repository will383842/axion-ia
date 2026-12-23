/**
 * ⛔ Garde : toute création de rendez-vous (`calendly_events`) passe par `enrichCalendlyEvent` ou
 * `assurerFicheApporteur` (PLAN-FICHE-MANQUANTE § 6, 2026-12-07).
 *
 * Le défaut : des RDV apporteur « Retenu » sans fiche, parce que chaque voie d'entrée décidait seule de
 * créer ou de rattacher une fiche. Ici, deux listes FERMÉES : les fichiers qui créent un RDV, et ceux qui
 * posent un lien `linkedSubmissionId`. Une voie nouvelle doit s'y déclarer — donc être pensée.
 *
 * Angle mort : le scanner lit les SOURCES (`src/**`, `scripts/**`, hors tests), sans commentaires ; une
 * écriture recodée sous un autre nom (SQL brut inclus, hors motif `INSERT INTO calendly_events`) ne se verrait pas.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

const RACINE = process.cwd();

function fichiers(dir: string, acc: string[] = []): string[] {
  for (const nom of readdirSync(dir)) {
    const chemin = join(dir, nom);
    if (["__tests__", "node_modules", "generated"].includes(nom)) continue;
    if (statSync(chemin).isDirectory()) fichiers(chemin, acc);
    else if (/\.tsx?$/.test(nom) && !/\.(spec|test)\.tsx?$/.test(nom)) acc.push(chemin);
  }
  return acc;
}

const code = (t: string): string => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

const SOURCES: ReadonlyArray<readonly [string, string]> = [
  ...fichiers(join(RACINE, "src")),
  ...fichiers(join(RACINE, "scripts")),
].map((f) => [relative(RACINE, f).split(sep).join("/"), code(readFileSync(f, "utf8"))] as const);

const porteurs = (motif: RegExp): string[] =>
  SOURCES.filter(([, t]) => motif.test(t))
    .map(([c]) => c)
    .sort();

const CREATEURS = [
  "src/app/api/calendly/client-event/route.ts",
  "src/features/admin-calendly/actions.ts",
  "src/server/calendly/discover.ts",
].sort();

const POSEURS_DE_LIEN = [
  "src/features/admin-calendly/actions.ts",
  "src/server/calendly/assurer-fiche-apporteur.ts",
  "src/server/calendly/rattachement-demande-page.ts",
  "src/server/calendly/rattachement-echange.ts",
  "src/server/calendly/rattachement-orphelins.ts",
].sort();

const MOTIF_CREATION =
  /calendlyEvent\s*\.\s*(create|createMany|upsert)\s*\(|INSERT\s+INTO\s+"?calendly_events/i;

// Écriture littérale (`data: { linkedSubmissionId: … }`), moteur commun (colonne choisie par la famille),
// édition à la main (champ du schéma de la console).
const MOTIF_LIEN =
  /data:\s*\{[^}]*\blinkedSubmissionId\s*:|adaptateur\.colonne\s*===\s*"linkedSubmissionId"|linkedSubmissionId:\s*z\./s;

describe("⛔ toute création de RDV assure sa fiche", () => {
  it("contre-témoin : le scanner trouve discover.ts", () => {
    expect(porteurs(MOTIF_CREATION)).toContain("src/server/calendly/discover.ts");
  });

  it("liste FERMÉE des fichiers qui créent un RDV", () => {
    expect(porteurs(MOTIF_CREATION)).toEqual(CREATEURS);
  });

  it("chaque créateur passe par enrichCalendlyEvent ou assurerFicheApporteur", () => {
    for (const f of CREATEURS) {
      const texte = SOURCES.find(([c]) => c === f)![1];
      expect(texte, f).toMatch(/\b(enrichCalendlyEvent|assurerFicheApporteur)\s*\(/);
    }
  });

  it("liste FERMÉE des fichiers qui posent un lien linkedSubmissionId (création de lien)", () => {
    expect(porteurs(MOTIF_LIEN)).toEqual(POSEURS_DE_LIEN);
  });

  it("enrich.ts assure la fiche par la fonction commune, plus par les anciennes voies", () => {
    const enrich = SOURCES.find(([c]) => c === "src/server/calendly/enrich.ts")![1];
    expect(enrich).toMatch(/\bassurerFicheApporteur\s*\(/);
    expect(enrich).not.toMatch(/\bcreerFicheDepuisRendezVous\s*\(/);
    expect(enrich).not.toMatch(/\brattacherEchangeApporteur\s*\(/);
  });

  it("plus aucun appelant des anciennes fonctions supprimées", () => {
    expect(
      porteurs(
        /\b(creerFicheDepuisRendezVous|rattacherEchangeApporteur|rattacherRendezVousOrphelin|rattraperFichesRendezVousApporteur)\s*\(/,
      ),
    ).toEqual([]);
  });
});
