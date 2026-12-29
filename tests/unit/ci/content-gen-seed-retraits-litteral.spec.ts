import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const YAML = readFileSync(
  path.join(process.cwd(), ".github", "workflows", "content-gen-seed.yml"),
  "utf8",
);

describe("content-gen-seed.yml : confirmer_retraits réduit à un littéral", () => {
  it("la valeur est réduite à true ou false avant la commande SSH", () => {
    const i = YAML.indexOf("Exécuter le seed content-gen");
    const bloc = YAML.slice(i);
    const reduction = bloc.search(/\[ *"\$\{?SEED_RETRAITS_CONFIRMES[^\n]*= *"?true"? *\]/);
    expect(reduction).toBeGreaterThan(-1);
    expect(reduction).toBeLessThan(bloc.indexOf("ssh -o BatchMode"));
    expect(bloc).toMatch(/SEED_RETRAITS_CONFIRMES=false/);
    expect(bloc).toMatch(/SEED_RETRAITS_CONFIRMES=true/);
  });

  it("la commande SSH n'interpole plus de valeur brute avec :-", () => {
    const ssh = YAML.slice(
      YAML.indexOf("ssh -o BatchMode", YAML.indexOf("Exécuter le seed content-gen")),
    );
    expect(ssh.slice(0, ssh.indexOf("tee"))).not.toContain("SEED_RETRAITS_CONFIRMES:-");
  });
});

/**
 * Clés de la partie `on:`, lues par la structure du YAML (indentation), pas par la
 * recherche d'un mot : le job `porte` et les commentaires citent encore `workflow_run`.
 * Pas de bibliothèque YAML : aucune n'est une dépendance directe du dépôt.
 */
function declencheurs(yaml: string): string[] {
  const lignes = yaml.split("\n").filter((l) => !/^\s*(#|$)/.test(l));
  const debut = lignes.findIndex((l) => /^["']?on["']?:\s*$/.test(l));
  if (debut === -1) return [];
  const suite = lignes.slice(debut + 1);
  const fin = suite.findIndex((l) => !/^\s/.test(l));
  const bloc = fin === -1 ? suite : suite.slice(0, fin);
  const retrait = bloc[0]?.search(/\S/);
  return bloc
    .filter((l) => l.search(/\S/) === retrait)
    .map((l) => l.trim().replace(/^-\s*/, "").split(":")[0]!.replace(/["']/g, ""));
}

describe("content-gen-seed.yml : aucun départ automatique", () => {
  it("la partie `on` ne contient que workflow_dispatch", () => {
    const cles = declencheurs(YAML);
    expect(cles).toContain("workflow_dispatch");
    expect(cles).not.toContain("workflow_run");
    expect(cles).not.toContain("push");
    expect(cles).not.toContain("schedule");
  });
});
