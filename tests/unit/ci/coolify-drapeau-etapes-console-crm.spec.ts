// Le réglage du tableau « Apporteurs au CRM » : posable sur le SITE seulement, lisible, éteint par
// défaut. Aucun workflow n'est lancé ici.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const CLE = "CRM_RESEAU_ETAPES_CONSOLE_ENABLED";
const poser = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lire = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");
const exemple = readFileSync(".env.example", "utf8");
// La liste des clés lisibles (ligne `cles=`), quel que soit leur ordre.
const lisibles: string[] = JSON.parse(/^\s*cles='(\[.*\])'\s*$/m.exec(lire)?.[1] ?? "[]");

describe("tableau « Apporteurs au CRM » : réglage Coolify", () => {
  it("est posable et lisible", () => {
    expect(poser).toMatch(new RegExp(`^\\s+- "${CLE}"`, "m"));
    expect(lisibles.filter((c) => c === CLE)).toHaveLength(1);
  });

  it("éteint par défaut ; site seulement", () => {
    expect(exemple).toMatch(new RegExp(`^${CLE}=false$`, "m"));
    expect(poser).toContain(`"$CLE" = "${CLE}" ] && [ "$CIBLE" != "site" ]`);
  });
});
