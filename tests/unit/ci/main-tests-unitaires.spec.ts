/**
 * Le passage horaire sur `main` doit lancer TOUS les morceaux Vitest : si leur nombre change dans
 * `couverture-morceaux.mjs` sans suivre ici, des tests ne seraient plus joués, sans aucun rouge.
 */
import { describe, expect, it } from "vitest";

import { TOTAL } from "../../../scripts/ci/couverture-morceaux.mjs";
import { codeYaml, corpsDuJob } from "./lire-un-workflow";

const YML = codeYaml(".github/workflows/main-tests-unitaires.yml").replace(/\r/g, "");

describe("tests unitaires horaires sur main", () => {
  it("lance les morceaux 1 à TOTAL, sans couverture", () => {
    const job = corpsDuJob(YML, "morceau") ?? "";
    const numeros = Array.from({ length: TOTAL }, (_, i) => i + 1).join(", ");
    expect(job).toContain(`shard: [${numeros}]`);
    expect(job).toContain(`(morceau \${{ matrix.shard }}/${TOTAL})`);
    expect(job).toContain("couverture-morceaux.mjs ${{ matrix.shard }}");
    expect(job).not.toContain("--coverage");
  });

  it("alerte en cas d'échec et n'a que des droits de lecture", () => {
    expect(corpsDuJob(YML, "notify") ?? "").toContain("if: failure()");
    expect(YML).not.toMatch(/:\s*write\b/);
  });
});
