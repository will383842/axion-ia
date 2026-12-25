// P-dc-3 : `KB_FACT_FUSION_THEMES` porte un NOM DE THÈME, pas true/false. Il se pose sur le worker
// seulement (le seed content-gen tourne dans son conteneur), avec un thème connu ou vide (retirer).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { INTRODUCTIONS } from "../../../prisma/seeds/content-gen/fusion-kb-theme";

const CLE = "KB_FACT_FUSION_THEMES";
const drapeau = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lecteur = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");
const runbook = readFileSync("docs/runbooks/R37-pilotage-seo-interrupteurs.md", "utf8");

describe("KB_FACT_FUSION_THEMES : posable, lisible, documenté", () => {
  it("dans la liste fermée une seule fois, cible « worker » seulement", () => {
    expect(drapeau.match(new RegExp(`^\\s+- "${CLE}"$`, "gm"))).toHaveLength(1);
    expect(drapeau).toContain(`[ "$CLE" = "${CLE}" ] && [ "$CIBLE" != "worker" ]`);
  });

  it("la valeur acceptée est exactement un thème connu du code, ou vide", () => {
    const motif = new RegExp(
      `elif \\[ "\\$CLE" = "${CLE}" \\]; then\\n\\s+\\[\\[ "\\$VALEUR" =~ \\^\\(([^)]*)\\)\\?\\$ \\]\\]`,
    ).exec(drapeau);
    expect(motif?.[1]?.split("|").sort()).toEqual(Object.keys(INTRODUCTIONS).sort());
  });

  it("lisible par coolify-lire-drapeaux.yml et présent dans R37", () => {
    expect(lecteur.split(`"${CLE}"`)).toHaveLength(2);
    expect(runbook).toMatch(new RegExp(`^\\| \`${CLE}\`\\s*\\| worker\\s*\\|`, "m"));
  });
});
