/**
 * Recensement des écrivains de `repriseAt` : tout écrivain (`reprisePar:` dans une écriture) doit soit
 * exclure le régime appel_v4, soit sortir `appel_etat` de option/essai dans la même écriture. Sans cela, l'index
 * unique partiel garderait la place pour toujours. Un nouvel écrivain fait ÉCHOUER ce test tant qu'il n'est pas classé.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const RACINE = join(__dirname, "../../../../..");

/** fichier → ce qui le rend sûr (motif cherché dans le source). */
const CLASSES: Record<string, RegExp> = {
  "src/server/equipe/demandes/fenetre.ts": /\.\.\.HORS_REGIME_APPEL/,
  "src/server/equipe/demandes/reprise.ts": /\.\.\.HORS_REGIME_APPEL/,
  "src/server/actions/equipe/demandes.ts": /\.\.\.HORS_REGIME_APPEL/,
  // `changerEtatGarde` : l'écriture de la reprise est conditionnée par HORS_REGIME_APPEL (`donneesPour` écrit toujours `regime` : c'est le filtre, pas l'absence d'écriture, qui empêche d'atteindre une ligne appel_v4).
  "src/server/equipe/demandes/garde-repository.ts": /majAt: l\.majAt, \.\.\.HORS_REGIME_APPEL/,
  // garde.ts : reprendreTout (REGIME_LIBRE_OU_POSE), échéances/orphelines/doublons (regime: REGIME_GARDE), filet des régimes inconnus (notIn REGIMES_CONNUS dont appel_v4).
  "src/server/equipe/demandes/garde.ts":
    /REGIME_LIBRE_OU_POSE[\s\S]*notIn: \[\.\.\.REGIMES_CONNUS\]/,
  // L'écrivain de l'échéance : il sort appel_etat de option/essai DANS la même écriture.
  "src/server/equipe/demandes/echeance-appel.ts": /appelEtat: ETAT_APPEL_ECHUE/,
  // La reprise par l'équipe : régime appel_v4 seulement, et elle sort appel_etat de option/essai dans la même écriture.
  "src/server/equipe/demandes/gestes-equipe.ts": /appelEtat: ETAT_APPEL_ECHUE/,
};

function sources(): string[] {
  return (readdirSync(join(RACINE, "src"), { recursive: true }) as string[])
    .map((f) => `src/${f.split("\\").join("/")}`)
    .filter((f) => /\.(ts|tsx)$/.test(f) && !/(__tests__|\.spec\.|\.test\.)/.test(f));
}

describe("écrivains de repriseAt et régime appel_v4", () => {
  const ecrivains = sources().filter((f) =>
    /\breprisePar\s*:/.test(readFileSync(join(RACINE, f), "utf8")),
  );

  it("la liste des fichiers écrivains est exactement celle qui est classée", () => {
    expect(ecrivains.sort()).toEqual(Object.keys(CLASSES).sort());
  });

  it.each(Object.entries(CLASSES))("%s exclut appel_v4 ou libère la place", (f, motif) => {
    expect(readFileSync(join(RACINE, f), "utf8")).toMatch(motif);
  });

  // Une occurrence par fichier ne suffit pas (reprise.ts en compte trois) : CHAQUE écriture qui pose `reprisePar:` porte
  // le filtre dans SON `where`, entre son `updateMany(` et la clé `reprisePar:`.
  it.each([
    "src/server/equipe/demandes/fenetre.ts",
    "src/server/equipe/demandes/reprise.ts",
    "src/server/actions/equipe/demandes.ts",
  ])("%s : chaque écriture de reprisePar filtre le régime dans son propre where", (f) => {
    const src = readFileSync(join(RACINE, f), "utf8");
    const positions = [...src.matchAll(/\breprisePar\s*:/g)].map((m) => m.index!);
    expect(positions.length).toBeGreaterThan(0);
    for (const pos of positions) {
      const debut = src.lastIndexOf("updateMany(", pos);
      expect(debut).toBeGreaterThanOrEqual(0);
      expect(src.slice(debut, pos)).toMatch(/\.\.\.HORS_REGIME_APPEL/);
    }
  });
});
