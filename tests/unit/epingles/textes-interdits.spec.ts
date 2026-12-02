import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CHEMIN_PAGE_GRENOBLE,
  contientPrix,
  premierTexteInterdit,
} from "../../../src/server/epingles/textes-interdits";

type Exemples = {
  cheminGrenoble: string;
  cheminOrdinaire: string;
  interdits: Array<{ texte: string; motif: string }>;
  autorises: Array<{ texte: string }>;
  autorisesSurPageGrenoble: Array<{ texte: string }>;
};
// Le MÊME fichier est lu par la suite de tests du Studio (plan § 2.7).
const ex: Exemples = JSON.parse(
  readFileSync(join(process.cwd(), "docs/epingles/contrat/textes-interdits.exemples.json"), "utf8"),
);

describe("textes interdits : fichier d'exemples partagé", () => {
  it("le chemin Grenoble du fichier est celui du module", () => {
    expect(ex.cheminGrenoble).toBe(CHEMIN_PAGE_GRENOBLE);
  });
  for (const e of ex.interdits) {
    it(`interdit (${e.motif}) : ${e.texte}`, () => {
      expect(premierTexteInterdit(e.texte, ex.cheminOrdinaire)?.motif).toBe(e.motif);
    });
  }
  for (const e of ex.autorises) {
    it(`autorisé : ${e.texte}`, () => {
      expect(premierTexteInterdit(e.texte, ex.cheminOrdinaire)).toBeNull();
    });
  }
  for (const e of ex.autorisesSurPageGrenoble) {
    it(`Grenoble autorisé sur sa page : ${e.texte}`, () => {
      expect(premierTexteInterdit(e.texte, ex.cheminGrenoble)).toBeNull();
    });
  }
});

describe("textes interdits : cas limites", () => {
  it("le mot français « ou » n'est pas « OÜ »", () => {
    expect(premierTexteInterdit("Un audit ou une formation", "/fr/roi")).toBeNull();
    expect(premierTexteInterdit("OU ou OÙ", "/fr/roi")).toBeNull();
  });
  it("un prix chiffré ou un mot de prix est refusé", () => {
    expect(contientPrix("2 500 €")).toBe(true);
    expect(contientPrix("Le budget est limité")).toBe(true);
    expect(contientPrix("Cinq étapes simples")).toBe(false);
  });
});
