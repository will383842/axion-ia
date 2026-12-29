// Le réglage du nouveau dessin de la console apporteurs : posable sur le SITE seulement, lisible,
// éteint par défaut. Aucun workflow n'est lancé ici.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const CLE = "APPORTEUR_CONSOLE_DESSIN_ENABLED";
const poser = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lire = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");
const interrupteur = readFileSync(
  "src/features/apporteurs-reseau/design-v10/interrupteur-console-dessin.ts",
  "utf8",
);
// La liste des clés lisibles (ligne `cles=`), quel que soit leur ordre.
const lisibles: string[] = JSON.parse(/^\s*cles='(\[.*\])'\s*$/m.exec(lire)?.[1] ?? "[]");

describe("nouveau dessin de la console apporteurs : réglage Coolify", () => {
  it("est posable et lisible", () => {
    expect(poser).toMatch(new RegExp(`^\\s+- "${CLE}"`, "m"));
    expect(lisibles.filter((c) => c === CLE)).toHaveLength(1);
  });

  it("éteint par défaut ; site seulement", () => {
    expect(interrupteur).toContain(`process.env.${CLE} === "true"`);
    expect(poser).toMatch(/\|CONSOLE_DESSIN\)_ENABLED\$ \]\] && \[ "\$CIBLE" != "site" \]/);
  });
});
