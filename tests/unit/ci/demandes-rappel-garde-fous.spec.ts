/**
 * Garde-fous de la fenêtre de rappel (partie « code pur »).
 * Le délai d'une personne n'est jamais mesuré : seul celui d'Axion-IA.com l'est.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(__dirname, "..", "..", "..");
const lire = (chemin: string): string => readFileSync(join(RACINE, chemin), "utf8");
const sansCommentaires = (src: string): string =>
  src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

const FICHIERS_PURS = [
  "src/lib/heures-ouvrees.ts",
  "src/lib/equipe/fenetre-rappel.ts",
  "src/lib/equipe/etat-rappel.ts",
  "src/lib/equipe/libelles-duree.ts",
];

describe("T-G2 : aucune mesure de la personne", () => {
  const source = sansCommentaires(lire("src/lib/equipe/etat-rappel.ts"));

  it("rappelPersonneAt n'est jamais l'opérande d'un calcul de durée", () => {
    expect(source).not.toMatch(/rappelPersonneAt[^;\n]*(-|minutesOuvreesEntre|getTime)/);
    expect(source).not.toMatch(/(-|minutesOuvreesEntre|getTime)[^;\n]*rappelPersonneAt/);
  });

  it("le type EtatRappel n'a aucune clé de durée autre que les deux permises", () => {
    const bloc = /export interface EtatRappel\s*\{([\s\S]*?)\n\}/.exec(source);
    expect(bloc, "interface EtatRappel introuvable").not.toBeNull();
    const corps = (bloc as RegExpExecArray)[1] ?? "";
    const cles = [...corps.matchAll(/^\s*(\w+)\??\s*:/gm)].map((m) => String(m[1]));
    expect(cles.length).toBeGreaterThan(5);
    const durees = cles.filter((c) => /delai|minutes|duree|moyenne|taux/i.test(c));
    expect(durees.sort()).toEqual(["minutesOuvreesRestantes", "minutesOuvreesTourAxion"]);
  });

  it("aucune clé qui mesure une personne dans le module", () => {
    expect(source).not.toMatch(/delaiPersonne|minutesPersonne|moyenne|taux|classement|palmar/i);
  });
});

describe("modules purs : inertes et sans effet de bord", () => {
  for (const f of FICHIERS_PURS) {
    it(`${f} : sans server-only, sans base, sans e-mail, sans Telegram`, () => {
      const src = sansCommentaires(lire(f));
      expect(src).not.toMatch(/server-only|@\/lib\/prisma|enqueueEmail|telegram/i);
      expect(src).not.toMatch(/process\.env/);
    });
  }
});
