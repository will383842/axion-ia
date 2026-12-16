/**
 * Garde : toute clé APPORTEUR_* de la liste fermée de `coolify-drapeau.yml` (celle qu'on peut POSER)
 * est aussi (1) déclarée dans `src/env.ts` et (2) LISIBLE par `coolify-lire-drapeaux.yml`. Un drapeau
 * qu'on sait allumer sans pouvoir relire son état est un drapeau qu'on allume à l'aveugle.
 *
 * Le périmètre est la famille APPORTEUR_* : les autres familles de la liste (SEO, éditorial, guides…)
 * ne sont ni toutes dans env.ts (lues par process.env) ni toutes lisibles ; les y forcer est un autre lot.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const poser = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lire = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");
const env = readFileSync("src/env.ts", "utf8");

/** Les options de l'entrée `cle` : lignes `- "CLE"`, jusqu'à l'entrée `valeur`. */
function listeFermee(): string[] {
  const debut = poser.indexOf("        options:");
  const fin = poser.indexOf("      valeur:", debut);
  expect(debut).toBeGreaterThan(-1);
  expect(fin).toBeGreaterThan(debut);
  return [...poser.slice(debut, fin).matchAll(/^\s+- "([A-Z0-9_]+)"/gm)].map((m) => m[1]!);
}

/** Les clés de la liste `cles='[...]'` de la lecture. */
function clesLues(): string[] {
  const m = /cles='(\[[^']*\])'/.exec(lire);
  expect(m).not.toBeNull();
  return JSON.parse(m![1]!) as string[];
}

describe("drapeaux APPORTEUR_* : posables, déclarés, lisibles", () => {
  const apporteur = listeFermee().filter((k) => k.startsWith("APPORTEUR_"));

  it("la liste fermée contient bien des drapeaux APPORTEUR_* (le test ne tourne pas à vide)", () => {
    expect(apporteur).toContain("APPORTEUR_CARTE_VISITE_ENABLED");
    expect(apporteur).toContain("APPORTEUR_SUPPORTS_FICHES_ENABLED");
    expect(apporteur).toContain("APPORTEUR_KIT_RESEAUX_ENABLED");
  });

  it.each(apporteur)("%s figure dans src/env.ts", (cle) => {
    expect(env).toMatch(new RegExp(`\\b${cle}\\b`));
  });

  it.each(apporteur)("%s est lisible par coolify-lire-drapeaux.yml", (cle) => {
    expect(clesLues()).toContain(cle);
  });
});

describe("drapeaux du design V10 de l'espace : lisibles", () => {
  it.each(["APPORTEUR_ESPACE_V10_ENABLED", "APPORTEUR_ESPACE_V10_PILOTES"])(
    "%s est lisible par coolify-lire-drapeaux.yml",
    (cle) => {
      expect(clesLues()).toContain(cle);
    },
  );
});
