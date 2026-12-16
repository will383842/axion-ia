// P-obs-3a : l'étape notify envoie runId et cible, pour que deux déploiements d'un même SHA
// fassent deux lignes au journal.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const wf = readFileSync(".github/workflows/deploy-coolify.yml", "utf8");

describe("deploy-coolify.yml · étape notify", () => {
  const debut = wf.indexOf("payload=$(jq -nc");
  const fin = wf.indexOf("--data", debut);
  const bloc = debut >= 0 ? wf.slice(debut, fin) : "";
  const idx = wf.indexOf("subject=$(git log -1");
  const notify = wf.slice(idx, wf.indexOf("--data", idx));

  it("passe runId (GITHUB_RUN_ID) et cible « site » par jq --arg", () => {
    expect(notify).toContain('--arg runId "${GITHUB_RUN_ID}"');
    expect(notify).toContain('--arg cible "site"');
    expect(notify).toMatch(/runId:\$runId,cible:\$cible/);
    expect(bloc).toBeDefined();
  });
});
