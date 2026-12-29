/**
 * Le passage sur `main` (fusion, cron, manuel) doit lancer TOUS les morceaux Vitest : si leur nombre change dans
 * `couverture-morceaux.mjs` sans suivre ici, des tests ne seraient plus joués, sans aucun rouge.
 */
import { describe, expect, it } from "vitest";

import { TOTAL } from "../../../scripts/ci/couverture-morceaux.mjs";
import { codeYaml, corpsDuJob } from "./lire-un-workflow";

const YML = codeYaml(".github/workflows/main-tests-unitaires.yml").replace(/\r/g, "");

describe("tests unitaires sur main", () => {
  it("lance les morceaux 1 à TOTAL, sans couverture", () => {
    const job = corpsDuJob(YML, "morceau") ?? "";
    const numeros = Array.from({ length: TOTAL }, (_, i) => i + 1).join(", ");
    expect(job).toContain(`shard: [${numeros}]`);
    expect(job).toContain(`(morceau \${{ matrix.shard }}/${TOTAL})`);
    expect(job).toContain("couverture-morceaux.mjs ${{ matrix.shard }}");
    expect(job).not.toContain("--coverage");
  });

  it("part à chaque fusion sur main, sauf documentation seule ; cron et manuel gardés", () => {
    expect(YML).toMatch(
      /\n {2}push:\n {4}branches: \[main\]\n {4}paths-ignore:\n {6}- "docs\/\*\*"\n {6}- "\*\*\.md"\n/,
    );
    expect(YML).toMatch(/\n {2}schedule:\n {4}- cron: /);
    expect(YML).toContain("\n  workflow_dispatch:");
  });

  it("jamais deux passages à la fois : un en cours, un seul en attente", () => {
    expect(YML).toMatch(
      /\nconcurrency:\n {2}group: main-tests-unitaires\n {2}cancel-in-progress: false\n/,
    );
    expect(YML).not.toContain("queue:");
  });

  it("ne saute un commit que sur un passage VERT déjà constaté", () => {
    expect(corpsDuJob(YML, "deja-teste") ?? "").toContain("&status=success&");
  });

  it("relit GitHub trois fois au plus à la fusion, et s'arrête sur une réponse sûre", () => {
    const job = corpsDuJob(YML, "deja-teste") ?? "";
    expect(job).toContain("for essai in 1 2 3; do");
    expect(job).toContain('[ -z "${sur}" ] || break');
    expect(job).toContain('[ "${essai}" -eq 3 ] || sleep "${PAUSE_RELECTURE_S:-30}"');
    // Le défaut reste « on teste » : écrit avant tout appel, un seul « false » dans `saute`.
    expect(job.indexOf("a_tester=true")).toBeLessThan(job.indexOf("for essai in"));
    expect(job.match(/a_tester=false/g)).toHaveLength(1);
  });

  it("n'écarte pas une CI sur son statut, que GitHub met à jour en retard", () => {
    const job = corpsDuJob(YML, "deja-teste") ?? "";
    expect(job).toContain("--jq '.workflow_runs[].id'");
    expect(job).not.toContain('.status == "completed"');
    // La preuve reste entière : cinq morceaux verts, verdict vert, même arbre.
    expect(job).toContain("($m | length) == 5");
    expect(job).toContain('.name == "Gate A · couverture" and .conclusion == "success"');
    expect(job).toContain('[ "${teste}" = "${arbre}" ]');
  });

  it("la liste du morceau passe par un fichier, et une liste vide échoue", () => {
    const job = corpsDuJob(YML, "morceau") ?? "";
    const liste = '"$RUNNER_TEMP/morceau.lst"';
    expect(job).toContain(`couverture-morceaux.mjs \${{ matrix.shard }} > ${liste}`);
    expect(job).toContain(`test -s ${liste}`);
    expect(job).toContain(`LISTE_FICHIERS_DE_TEST=${liste} pnpm exec vitest run`);
  });

  it("alerte en cas d'échec et n'a que des droits de lecture", () => {
    const notify = corpsDuJob(YML, "notify") ?? "";
    expect(notify).toContain("if: failure()");
    // Une panne d'installation alerte aussi : le texte ne dit pas que les tests sont rouges.
    expect(notify).toContain("Passage en échec (tests ou installation)");
    expect(YML).not.toMatch(/:\s*write\b/);
  });
});
