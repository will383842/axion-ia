// Les drapeaux et variables du pilotage SEO doivent pouvoir être posés par les workflows prévus
// (listes fermées), sans qu'aucune valeur n'apparaisse dans un journal.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const drapeau = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const variable = readFileSync(".github/workflows/coolify-poser-variable.yml", "utf8");

const DRAPEAUX = ["CITABILITE_ENABLED", "BING_RELEVE_ENABLED", "MAJ_ARTICLES_OPPORTUNITES"];
const VARIABLES = [
  "CLOUDFLARE_ZONE_ID",
  "PANEL_GEO_OPENAI_API_KEY",
  "PANEL_GEO_PERPLEXITY_API_KEY",
  "PANEL_GEO_GEMINI_API_KEY",
  "SEO_EQUIPE_JETON",
];
const VARIABLES_WORKER = VARIABLES.filter((k) => k !== "SEO_EQUIPE_JETON");

describe("drapeaux du pilotage SEO dans coolify-drapeau.yml", () => {
  it.each(DRAPEAUX)("%s est dans la liste fermée, une seule fois", (cle) => {
    expect(drapeau.match(new RegExp(`^\\s+- "${cle}"$`, "gm"))?.length).toBe(1);
  });
  it("la validation reste true/false pour ces clés (aucune branche libre)", () => {
    expect(drapeau).toContain(
      '[[ "$VALEUR" =~ ^(true|false)$ ]] || { echo "::error::true ou false"',
    );
  });
});

describe("variables du pilotage SEO dans coolify-poser-variable.yml", () => {
  it.each(VARIABLES)("%s est dans la liste fermée, une seule fois", (cle) => {
    expect(variable.match(new RegExp(`^\\s+- ${cle}$`, "gm"))?.length).toBe(1);
  });
  it.each(VARIABLES)("%s est lue depuis le secret GitHub du même nom", (cle) => {
    expect(variable).toContain(`${cle}: \${{ secrets.${cle} }}`);
  });
  it.each(VARIABLES_WORKER)("%s est transmise au worker", (cle) => {
    const worker = variable.slice(variable.indexOf("- name: Poser sur le worker"));
    expect(worker).toContain(`${cle}: \${{ secrets.${cle} }}`);
  });
  it("SEO_EQUIPE_JETON reste côté site seulement", () => {
    const worker = variable.slice(variable.indexOf("- name: Poser sur le worker"));
    expect(worker).not.toContain("SEO_EQUIPE_JETON");
  });
  it("aucune valeur n'est imprimée", () => {
    expect(variable).not.toMatch(/echo[^\n]*\$\{?valeur\}?(?!:)/);
  });
});
