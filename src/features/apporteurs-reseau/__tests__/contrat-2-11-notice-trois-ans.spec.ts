/**
 * Garde d'activation du contrat 2.11 : il promet une conservation de trois ans (article 7.2). Tant que la
 * rubrique publique « personnes présentées par un apporteur » ne le dit pas, le contrat 2.11 ne doit pas
 * pouvoir être allumé, ni par la valeur par défaut, ni par une configuration versionnée.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  contrat2_11Actif,
  corpsRubriquePersonnesPresentees,
  noticePorteTroisAns,
} from "../contrat-v2-11";

const RACINE = process.cwd();

/** Fichiers de configuration versionnés : racine (.env*, Dockerfile*, docker-compose*) et .github. */
function fichiersDeConfiguration(): string[] {
  const out: string[] = [];
  for (const nom of readdirSync(RACINE)) {
    const chemin = join(RACINE, nom);
    if (statSync(chemin).isFile() && /^(\.env|Dockerfile|docker-compose|compose)/.test(nom))
      out.push(chemin);
  }
  const marcher = (dossier: string): void => {
    let noms: string[] = [];
    try {
      noms = readdirSync(dossier);
    } catch {
      return;
    }
    for (const nom of noms) {
      const chemin = join(dossier, nom);
      if (statSync(chemin).isDirectory()) marcher(chemin);
      else out.push(chemin);
    }
  };
  marcher(join(RACINE, ".github"));
  return out;
}

const ALLUME = /APPORTEURS_CONTRAT_2_11["']?\s*[:=]\s*["']?true\b/;

describe("contrat 2.11 : jamais allumé sans la durée de trois ans dans la notice publique", () => {
  const notice = corpsRubriquePersonnesPresentees();
  const dureeEcrite = notice.includes("trois ans à compter de");

  it("la rubrique des personnes présentées existe (la garde ne lit pas le vide)", () => {
    expect(notice.length).toBeGreaterThan(0);
  });

  it("la valeur par défaut n'allume pas le contrat 2.11", () => {
    expect(contrat2_11Actif({})).toBe(false);
  });

  it("même la valeur « true » n'allume la 2.11 que si la rubrique annonce la durée (garde dans le code)", () => {
    expect(noticePorteTroisAns()).toBe(dureeEcrite);
    expect(contrat2_11Actif({ APPORTEURS_CONTRAT_2_11: "true" })).toBe(dureeEcrite);
    expect(contrat2_11Actif({ APPORTEURS_CONTRAT_2_11: "TRUE" })).toBe(false);
  });

  it("aucune configuration versionnée n'allume le contrat 2.11 sans « trois ans » dans la notice", () => {
    const allumeurs = fichiersDeConfiguration().filter((f) => ALLUME.test(readFileSync(f, "utf8")));
    if (!dureeEcrite) expect(allumeurs, "fichier(s) qui allument la 2.11").toEqual([]);
  });

  it("le détecteur reconnaît bien une configuration qui allume le contrat", () => {
    expect(ALLUME.test("APPORTEURS_CONTRAT_2_11=true")).toBe(true);
    expect(ALLUME.test('APPORTEURS_CONTRAT_2_11: "true"')).toBe(true);
    expect(ALLUME.test("APPORTEURS_CONTRAT_2_11=false")).toBe(false);
  });
});
