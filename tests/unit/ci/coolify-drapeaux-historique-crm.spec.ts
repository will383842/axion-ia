// Les réglages de l'historique d'attribution : posables sur le WORKER seulement, lisibles, éteints
// par défaut. Aucun workflow n'est lancé ici.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const CLES = ["CRM_SYNC_RESEAU_HISTORIQUE_ENABLED", "CRM_RESEAU_HISTORIQUE_DEPUIS"];
const poser = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lire = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");
const exemple = readFileSync(".env.example", "utf8");
// La liste des clés lisibles (ligne `cles=`), quel que soit leur ordre.
const lisibles: string[] = JSON.parse(/^\s*cles='(\[.*\])'\s*$/m.exec(lire)?.[1] ?? "[]");

describe("historique d'attribution vers le CRM : réglages Coolify", () => {
  it.each(CLES)("%s est posable et lisible", (cle) => {
    expect(poser).toMatch(new RegExp(`^\\s+- "${cle}"`, "m"));
    expect(lisibles.filter((c) => c === cle)).toHaveLength(1);
  });

  it("éteint et sans date par défaut ; worker seulement", () => {
    expect(exemple).toMatch(/^CRM_SYNC_RESEAU_HISTORIQUE_ENABLED=false$/m);
    expect(exemple).toMatch(/^CRM_RESEAU_HISTORIQUE_DEPUIS=$/m);
    expect(poser).toContain(`"$CLE" =~ ^(${CLES.join("|")})$ ]] && [ "$CIBLE" != "worker" ]`);
  });

  it("la date est contrôlée comme celle des déclarations, et lisible en clair", () => {
    expect(poser.match(/"\$CLE" = "CRM_RESEAU_HISTORIQUE_DEPUIS" \] \|\| /g)).toHaveLength(2);
    expect(lire).toMatch(/CRM_RESEAU_HISTORIQUE_DEPUIS" and [^\n]*\(\$v \| test\(/);
  });
});
