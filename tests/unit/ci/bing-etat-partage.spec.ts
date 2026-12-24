/** L'état Bing est partagé par la mise en ligne et le quotidien : un job à la fois, un cache à lui. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (f: string) => readFileSync(join(process.cwd(), ".github/workflows", f), "utf8");
const deploy = lire("deploy-coolify.yml");
const debut = deploy.indexOf("\n  indexnow:\n");
const JOBS = {
  "mise en ligne": deploy.slice(debut, deploy.indexOf("\n  warm:\n", debut)),
  quotidien: lire("daily-indexnow-resubmit.yml"),
};

describe.each(Object.entries(JOBS))("état Bing : %s", (_nom, job) => {
  it("même groupe, sans annulation ni éviction", () => {
    expect(job).toMatch(
      /\n {4}concurrency:\n {6}group: bing-etat\n {6}cancel-in-progress: false\n {6}queue: max\n/,
    );
  });
  it("restaure le dernier état et n'écrit que s'il a changé, même après un échec", () => {
    const cle = "key: bing-etat-${{ github.run_id }}-${{ github.run_attempt }}";
    expect(job.split(cle)).toHaveLength(3);
    expect(job).toContain("restore-keys: bing-etat-\n");
    expect(job).toMatch(
      /if: \$\{\{ !cancelled\(\) && steps\.\w+\.outputs\.etat_bing == 'modifie' \}\}/,
    );
  });
  it("reçoit la clé Bing", () => {
    expect(job).toContain("BING_WMT_API_KEY: ${{ secrets.BING_WMT_API_KEY }}");
  });
});

describe("séparation des caches", () => {
  it("la mise en ligne ne touche pas l'état IndexNow du quotidien", () => {
    expect(JOBS["mise en ligne"]).not.toContain("indexnow-etat");
  });
  it("essai à blanc du quotidien : les deux clés sont retirées", () => {
    expect(JOBS.quotidien).toContain("unset INDEXNOW_KEY BING_WMT_API_KEY");
  });
});
