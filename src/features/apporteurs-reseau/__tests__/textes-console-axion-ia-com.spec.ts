// GARDE — les messages affichés de la console écrivent « Axion-IA.com » en entier, jamais « Axion IA ».
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { MOTIF_ANNULE_PAR_AXION } from "../annulations-rendez-vous";

const FICHIERS = [
  "actions-presentations.ts",
  "actions-prise-en-charge-societe.ts",
  "annulations-rendez-vous.ts",
  "resiliation.ts",
  "validation-rendez-vous.ts",
  "../../components/admin/apporteurs/entreprises/ValidationRendezVous.tsx",
  "../../components/admin/apporteurs/entreprises/AnnulationRendezVous.tsx",
  "../../components/admin/apporteurs/entreprises/PriseEnChargeSociete.tsx",
  "../../app/[locale]/(admin)/[adminPrefix]/apporteurs/entreprises/page.tsx",
  "../../app/[locale]/(admin)/[adminPrefix]/apporteurs/entreprises/file-attente/page.tsx",
  "../../app/apporteur/dossier/[id]/[jeton]/textes.ts",
];

describe("textes de la console : nom de marque entier", () => {
  it("le motif d'annulation porte « Axion-IA.com »", () => {
    expect(MOTIF_ANNULE_PAR_AXION).toContain("Axion-IA.com");
    expect(MOTIF_ANNULE_PAR_AXION).not.toContain("Axion IA");
  });

  for (const f of FICHIERS) {
    it(`${f} : aucun texte affiché ne dit « Axion IA »`, () => {
      const src = readFileSync(join(__dirname, "..", f), "utf8");
      const sansCommentaires = src
        .split("\n")
        .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
        .join("\n");
      // `\s+` : un texte JSX peut couper le nom en fin de ligne.
      expect(sansCommentaires.match(/.*Axion\s+IA.*/g) ?? []).toEqual([]);
    });
  }
});
