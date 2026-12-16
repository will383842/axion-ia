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
