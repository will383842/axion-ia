import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  DEROULE_JOURNEE_IA,
  DESCRIPTION_ENTITE_FR,
  CHEMIN_JOURNEE_IA,
} from "@/content/journee-ia-commun";

import {
  LIENS,
  OFFRES,
  construireFaitsAutorises,
  estLienAutorise,
  lienVille,
} from "../faits-autorises";
import { EXEMPLES_AVANT_APRES, construireGuide } from "../guide-langage-dirigeant";
import { JARGON_TERMES, trouverJargon } from "../jargon";
import { PROCESSUS } from "../processus";

describe("faits autorisés", () => {
  const faits = construireFaitsAutorises();

  it("reprend les textes de la Journée IA tels qu'ils sont", () => {
    expect(faits).toContain(DESCRIPTION_ENTITE_FR);
    expect(faits).toContain(DEROULE_JOURNEE_IA);
    expect(LIENS.journeeIa).toBe(`/fr${CHEMIN_JOURNEE_IA}`);
  });

  it("ne recopie aucune de leurs phrases dans le module", () => {
    const source = readFileSync(
      path.resolve(process.cwd(), "src/server/image-bank/reecriture/faits-autorises.ts"),
      "utf8",
    );
    expect(source).not.toContain(DESCRIPTION_ENTITE_FR.slice(0, 40));
    expect(source).not.toContain(DEROULE_JOURNEE_IA.slice(0, 40));
  });

  it("ne porte aucun montant", () => {
    expect(faits).not.toMatch(/€|\beuros\b|\{\{/);
  });

  it("n'autorise un lien de ville que si sa page est indexée", () => {
    expect(lienVille("lyon")).toBe("/fr/implantations/auvergne-rhone-alpes/lyon");
    expect(lienVille("ville-inconnue")).toBeNull();
    expect(estLienAutorise("/fr/implantations/auvergne-rhone-alpes/lyon")).toBe(true);
    expect(estLienAutorise("/fr/implantations/bretagne/lyon")).toBe(false);
    expect(estLienAutorise("/fr/implantations/bretagne/ville-inconnue")).toBe(false);
    expect(estLienAutorise("/fr/contact")).toBe(true);
    expect(estLienAutorise("/appel")).toBe(false);
    expect(estLienAutorise("/fr/interventions")).toBe(false);
  });

  it("présente toutes les offres vendues, lues dans le code", () => {
    expect(Object.values(OFFRES).map((o) => o.lien)).toEqual([
      "/fr/journee-ia",
      "/fr/formations",
      "/fr/audit",
      "/fr/implementation",
      "/fr/un-a-un",
    ]);
    for (const { nom, lien } of Object.values(OFFRES)) expect(faits).toContain(`${nom} (${lien})`);
  });

  it("décrit les processus en mots de dirigeant, sans jargon ni chiffre", () => {
    expect(PROCESSUS).toHaveLength(13);
    for (const { libelle, objectif } of PROCESSUS) {
      expect(trouverJargon(`${libelle} ${objectif}`), libelle).toEqual([]);
      expect(`${libelle} ${objectif}`).not.toMatch(/\d|garant|exploser/i);
      expect(objectif).toMatch(/^pour /);
    }
  });
});

describe("guide langage dirigeant", () => {
  it("porte les quinze exemples, dont les versions « après » sont sans jargon interdit", () => {
    expect(EXEMPLES_AVANT_APRES).toHaveLength(15);
    for (const { apres } of EXEMPLES_AVANT_APRES) {
      expect(trouverJargon(apres), apres).toEqual([]);
    }
  });

  it("a une copie lisible à jour (principes, jargon, exemples, accroche, limites)", () => {
    const copie = readFileSync(
      path.resolve(process.cwd(), "docs/image-bank/GUIDE-LANGAGE-DIRIGEANT.md"),
      "utf8",
    );
    const lignes = construireGuide()
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    for (const ligne of lignes) expect(copie).toContain(ligne);
    expect(JARGON_TERMES.length).toBeGreaterThanOrEqual(32);
  });
});
