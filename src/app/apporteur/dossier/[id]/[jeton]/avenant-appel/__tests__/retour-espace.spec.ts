/**
 * Les écrans d'avenant « pas encore prêt », « indisponible » et « terminé » ont un chemin de retour vers l'espace,
 * comme l'écran « réponse envoyée ».
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const RACINE = "src/app/apporteur/dossier/[id]/[jeton]";
const lire = (f: string) => readFileSync(`${RACINE}/${f}`, "utf8");

describe("retour vers l'espace après un avenant", () => {
  it.each([
    ["avenant/page.tsx", "lu et accepté."],
    ["avenant-appel/page.tsx", "titre={T.finTitre}"],
    ["avenant-appel/page.tsx", "titre={T.indisponible}"],
    ["avenant-page/page.tsx", "titre={T.indisponible}"],
  ])("%s après « %s »", (fichier, repere) => {
    const source = lire(fichier);
    const ecran = source.slice(source.indexOf(repere));
    expect(ecran.slice(0, ecran.indexOf("</Coquille>"))).toContain("<RetourEspace");
  });

  it("les deux écrans « réponse envoyée » le posent aussi", () => {
    expect(lire("avenant/AcceptationAvenant.tsx").match(/<RetourEspace /g)).toHaveLength(2);
  });
});
