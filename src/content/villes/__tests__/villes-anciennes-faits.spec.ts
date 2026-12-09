/**
 * Corrections 09/12/2026 (fiche corr-villes-anciennes) — les anciens textes service × ville
 * (pages en noindex, hors plans) ne portent plus de formules interdites.
 * Faits : R9 (délai au devis), R10 (PME en premier), R13 (modèle économique), R14 (« même équipe »).
 * Les conditions d'annulation (« rien n'est dû à plus de N jours ouvrés avant la date ») relèvent
 * des CGV et ne sont pas touchées ici.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const DOSSIER_COPY = join(RACINE, "src/content/villes/copy");
const GABARIT = join(RACINE, "src/components/sections/VilleServicePageTemplate.tsx");

const fichiersCopy = readdirSync(DOSSIER_COPY).filter((f) => /^[a-z0-9-]+\.ts$/.test(f));

const INTERDITES: ReadonlyArray<readonly [string, RegExp]> = [
  ["R10 public : « TPE et PME » (PME en premier)", /\bTPE (?:et|ou) PME\b|\bTPE\/PME\b/],
  [
    "R10 public : « très petites entreprises, puis les PME »",
    /très petites entreprises, puis les PME/,
  ],
  [
    "R9 délai chiffré (sous N jours, N-N h, within N days)",
    /\bsous \d+(?:-\d+)? ?(?:jours?|semaines?|h\b)|à partir de \d+(?:-| à )\d+ ?h|from \d+(?:-| to )\d+ ?h|\bwithin \d+ (?:business )?days|\bQuote within \d+/,
  ],
  ["R9 délai chiffré (à N-N semaines)", /\bà \d+(?:-| à )\d+ semaines/],
  [
    "R13 modèle économique",
    /sans abonnement|aucun abonnement|abonnement imposé|c'est à vous|autre prestataire|tout prestataire|repris? en interne|reprise en interne|propriété totale|vous appartien\w*|vous détenez|à votre nom|propriété client|code et données à vous|Code and data yours/i,
  ],
  ["R14 « même équipe »", /même équipe/],
  ["R12 « frais en sus »", /frais en sus/],
];

describe("anciens textes service × ville : aucune formule interdite", () => {
  it("le dossier copy est bien lu (garde-fou du test)", () => {
    expect(fichiersCopy.length).toBeGreaterThan(2000);
  });

  it.each(INTERDITES)("copy/*.ts : %s", (_nom, motif) => {
    const fautifs = fichiersCopy.filter((f) =>
      motif.test(readFileSync(join(DOSSIER_COPY, f), "utf8")),
    );
    expect(fautifs.slice(0, 10)).toEqual([]);
  });

  it.each(INTERDITES)("VilleServicePageTemplate.tsx : %s", (_nom, motif) => {
    expect(motif.test(readFileSync(GABARIT, "utf8"))).toBe(false);
  });

  it("le gabarit ne cite plus « TPE, PME » dans cet ordre", () => {
    expect(readFileSync(GABARIT, "utf8")).not.toMatch(/\(TPE, PME, ETI/);
  });
});
