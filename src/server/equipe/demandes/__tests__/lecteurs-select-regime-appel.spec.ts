// @vitest-environment node
// Chaque lecteur qui calcule l'état d'une demande doit LIRE les champs du régime appel : les doublures de test rendent des
// objets complets quel que soit le `select`, et `tsc` ne voit rien (champs optionnels). Contrôle sur le texte du `select`.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = resolve(__dirname, "../../../..");
const CHAMPS = ["regime", "appelPrisAt", "appelJusquAt", "appelEtat", "gardeJusquAt"];
// Les relances ne lisent pas appelPrisAt : le clic « Je prends » n'est pas un contact et ne décide d'aucun état.
const SANS_PRISE = ["regime", "appelJusquAt", "appelEtat", "gardeJusquAt"];
const LECTEURS: Array<string | [string, string[]]> = [
  "server/admin/demandes-nav-counts.ts",
  "server/equipe/demandes/file-rappel.ts",
  "server/equipe/demandes/alertes-reprise.ts",
  ["server/equipe/demandes/relances.ts", SANS_PRISE],
  "app/apporteur/dossier/[id]/[jeton]/demandes/lecture.ts",
];

// Le masque lit aussi l'heure limite et le contact : l'espace et l'export doivent les sélectionner.
const MASQUE = ["appelPrisAt", "repriseAt", "appelJusquAt", "appelContactId"];
for (const f of [
  "app/apporteur/dossier/[id]/[jeton]/demandes/lecture.ts",
  "server/equipe/demandes/acces-collaborateur.ts",
]) {
  for (const c of MASQUE) {
    it(`${f} lit ${c} pour le masque`, () => {
      const texte = readFileSync(resolve(RACINE, f), "utf8");
      expect(texte).toMatch(new RegExp(`\\b${c}: true`));
    });
  }
}

describe("select des lecteurs du régime appel", () => {
  for (const l of LECTEURS) {
    const [f, champs] = typeof l === "string" ? [l, CHAMPS] : l;
    for (const c of champs) {
      it(`${f} lit ${c}`, () => {
        const texte = readFileSync(resolve(RACINE, f), "utf8");
        expect(texte).toMatch(new RegExp(`\\b${c}: true`));
      });
    }
  }
});
