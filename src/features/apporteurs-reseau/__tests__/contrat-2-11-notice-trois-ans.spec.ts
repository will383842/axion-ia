/**
 * Garde d'activation du contrat 2.11 : il promet une conservation de trois ans (article 7.2). Tant que la
 * rubrique publique « personnes présentées par un apporteur » ne le dit pas, le contrat 2.11 ne doit pas
 * pouvoir être allumé, ni par la valeur par défaut, ni par une configuration versionnée.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { LEGAL_PAGES } from "@/content/legal";

import { contrat2_11Actif } from "../contrat-v2-11";

const RACINE = process.cwd();
const ANCRE = "personnes-presentees-par-un-apporteur";

/** Corps de la rubrique française portant l'ancre (la première rencontrée est la version française). */
function corpsRubrique(): string {
  const trouve: string[] = [];
  const parcourir = (n: unknown): void => {
    if (Array.isArray(n)) n.forEach(parcourir);
    else if (n && typeof n === "object") {
      const o = n as Record<string, unknown>;
      if (o.anchor === ANCRE && typeof o.body === "string") trouve.push(o.body);
      Object.values(o).forEach(parcourir);
    }
  };
  parcourir(LEGAL_PAGES);
  expect(trouve.length, "rubrique introuvable").toBeGreaterThan(0);
  return trouve[0] ?? "";
}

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
  const notice = corpsRubrique();
  const dureeEcrite = notice.includes("trois ans");

  it("la valeur par défaut n'allume pas le contrat 2.11, sauf si la notice porte « trois ans »", () => {
    expect(contrat2_11Actif({}) && !dureeEcrite).toBe(false);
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
