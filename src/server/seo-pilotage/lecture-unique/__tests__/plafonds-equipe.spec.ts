import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PLAFOND_MENSUEL_EQUIPE_USD, PLAFOND_PASSAGE_EQUIPE_USD } from "../plafonds-equipe";

const RACINE = path.resolve(__dirname, "../../../../..");
const yml = readFileSync(path.join(RACINE, ".github/workflows/seo-equipe-api.yml"), "utf8");

/** Le YAML sans les lignes de commentaire (les explications ne comptent pas comme du code). */
const code = yml
  .split("\n")
  .filter((l) => !l.trim().startsWith("#"))
  .join("\n");

describe("plafonds de l'équipe SEO : secrets, jamais de montant dans le dépôt public", () => {
  it("le workflow lit les deux plafonds dans les secrets", () => {
    expect(code).toMatch(
      /PLAFOND_PASSAGE_USD:\s*\$\{\{\s*secrets\.SEO_EQUIPE_PLAFOND_PASSAGE_USD\s*\}\}/,
    );
    expect(code).toMatch(
      /PLAFOND_MENSUEL_USD:\s*\$\{\{\s*secrets\.SEO_EQUIPE_PLAFOND_MENSUEL_USD\s*\}\}/,
    );
  });

  it("le workflow ne contient aucun montant de plafond en dur", () => {
    expect(code).not.toMatch(/PLAFOND_[A-Z_]*USD:\s*"?\d/);
    expect(code).not.toMatch(/SEO_EQUIPE_PLAFOND_[A-Z_]*:\s*"?\d/);
  });

  it("le plafond n'est jamais évalué dans un env: global (affiché en clair par GitHub)", () => {
    const global = code.split(/^jobs:/m)[0] ?? "";
    expect(global).not.toContain("PLAFOND");
  });

  it("secret absent ou invalide : le secours s'arrête sans dépenser", () => {
    const etape =
      /name: Jeton de l'équipe présent \?[\s\S]*?(?=\n {6}- uses:)/.exec(code)?.[0] ?? "";
    expect(etape).toContain("secrets.SEO_EQUIPE_PLAFOND_PASSAGE_USD");
    expect(etape).toContain("secrets.SEO_EQUIPE_PLAFOND_MENSUEL_USD");
    // Test numérique strict sur les DEUX plafonds ; un manquant ou non numérique ne laisse pas passer.
    expect(etape).toContain('elif ! { [[ "$PLAFOND_PASSAGE_USD" =~ ^[0-9]+(\\.[0-9]+)?$ &&');
    expect(etape).toContain('"$PLAFOND_MENSUEL_USD" =~ ^[0-9]+(\\.[0-9]+)?$ ]]');
    // Un plafond nul vaut absent : les deux doivent être strictement positifs.
    expect(etape).toContain("exit !(a + 0 > 0 && b + 0 > 0)");
    expect(etape).toContain("::warning::Plafonds absents, nuls ou invalides");
    expect(etape.match(/present=false/g)?.length).toBe(2);
    expect(etape.match(/present=true/g)?.length).toBe(1);
    // Toutes les étapes qui dépensent dépendent de ce contrôle (checkout, verrou, puis clés → passage).
    expect(code).toMatch(/id: verrou\n\s+if: steps\.jeton\.outputs\.present == 'true'/);
    expect(code).toMatch(/id: passage\n\s+if: steps\.cles\.outputs\.etat == 'ok'/);
  });

  it("l'étape qui dépense écrit cout-passage à 0 d'abord, puis le plafond juste avant la boucle", () => {
    const etape = /id: passage[\s\S]*?(?=\n {6}- name: Poster le rapport)/.exec(code)?.[0] ?? "";
    const lignes = etape.split("\n");
    const debut = lignes.findIndex((l) => l.trim() === "run: |");
    expect(lignes[debut + 1]).toMatch(/printf '0' > "\$RUNNER_TEMP\/cout-passage"/);
    const iPlafond = lignes.findIndex((l) =>
      /printf '%s' "\$plafond" > "\$RUNNER_TEMP\/cout-passage"/.test(l),
    );
    const iBoucle = lignes.findIndex((l) => l.includes('for i in "${!liste[@]}"'));
    expect(iPlafond).toBeGreaterThan(0);
    expect(iBoucle - iPlafond).toBe(1);
  });

  it("le rapport lit cout-passage avec cat (read -r sans fin de ligne rendrait toujours 0)", () => {
    const etape = /name: Poster le rapport[\s\S]*?(?=\n {6}- name: Bilan)/.exec(code)?.[0] ?? "";
    expect(etape).toMatch(/COUT="\$\(cat "\$RUNNER_TEMP\/cout-passage"/);
    expect(etape).not.toMatch(/read -r COUT/);
  });

  // Les constantes servent à l'AFFICHAGE de la console ; le secret fait foi et peut les contredire.
  it("les constantes d'affichage restent des nombres positifs", () => {
    expect(PLAFOND_PASSAGE_EQUIPE_USD).toBeGreaterThan(0);
    expect(PLAFOND_MENSUEL_EQUIPE_USD).toBeGreaterThanOrEqual(PLAFOND_PASSAGE_EQUIPE_USD);
  });
});
