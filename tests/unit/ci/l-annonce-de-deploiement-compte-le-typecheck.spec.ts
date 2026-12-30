/**
 * 2026-10-08 — la vérification des types tourne dans un job `typecheck` parallèle au build, et
 * `deploy` l'attend. S'il échoue, `deploy` est « skipped » : l'annonce Telegram (`notify`) ne
 * doit JAMAIS prendre ce skipped pour un succès (« déploiement réussi » alors que rien n'est en
 * ligne). Ce test exécute la VRAIE logique de décision du workflow, extraite du fichier.
 */

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const WORKFLOW = readFileSync(join(process.cwd(), ".github/workflows/deploy-coolify.yml"), "utf8");
const NOTIFY = WORKFLOW.slice(WORKFLOW.indexOf("\n  notify:"));

/** Le bloc de décision du script `notify` (de « success=… » jusqu'aux libellés types et worker, D8b). */
function decision(): string {
  const debut = NOTIFY.indexOf('          if [ "${BUILD_RESULT}" = "success" ]');
  const fin =
    NOTIFY.indexOf("          fi\n", NOTIFY.indexOf('deployLabel="${DEPLOY_RESULT} (worker')) + 13;
  expect(debut).toBeGreaterThan(0);
  expect(fin).toBeGreaterThan(debut);
  return NOTIFY.slice(debut, fin);
}

function decider(build: string, typecheck: string, deploy: string, worker = "success") {
  const r = spawnSync("bash", ["-c", `${decision()}\necho "$success|$deployLabel"`], {
    env: {
      ...process.env,
      BUILD_RESULT: build,
      TYPECHECK_RESULT: typecheck,
      DEPLOY_RESULT: deploy,
      WORKER_RESULT: worker,
    },
    encoding: "utf8",
  });
  const [success, label] = r.stdout.trim().split("|");
  return { success, label: label ?? "" };
}

describe("l'annonce de déploiement compte la vérification des types", () => {
  it("`notify` attend `typecheck` et lit son résultat", () => {
    expect(NOTIFY).toMatch(/needs: \[build, typecheck, deploy, deploy_worker, alerte_blocage\]/);
    expect(NOTIFY).toMatch(/TYPECHECK_RESULT: \$\{\{ needs\.typecheck\.result \}\}/);
  });

  it("typecheck en ÉCHEC, deploy « skipped » : annoncé comme un ÉCHEC, avec la raison", () => {
    const d = decider("success", "failure", "skipped");
    expect(d.success).toBe("false");
    expect(d.label).toBe("skipped (types : failure)");
  });

  it("tout réussi : succès ; deploy volontairement sauté (skip_deploy) : succès", () => {
    expect(decider("success", "success", "success").success).toBe("true");
    expect(decider("success", "success", "skipped").success).toBe("true");
  });

  it("D8b : le worker en échec ou sauté après un site réussi est annoncé comme un ÉCHEC, avec la raison", () => {
    const d = decider("success", "success", "success", "failure");
    expect(d.success).toBe("false");
    expect(d.label).toBe("success (worker : failure)");
    // Site déployé mais worker « skipped » : worker pas redéployé, donc NON réussi.
    const s = decider("success", "success", "success", "skipped");
    expect(s.success).toBe("false");
    expect(s.label).toBe("success (worker : skipped)");
    // skip_deploy : deploy « skipped », worker « skipped » reste un succès.
    expect(decider("success", "success", "skipped", "skipped").success).toBe("true");
  });

  it("run annulé : silencieux, SAUF si le site est en ligne sans son worker", () => {
    const debut = NOTIFY.indexOf("          worker_en_retard=false\n");
    const fin = NOTIFY.indexOf("          # Succès = build ET deploy OK.");
    expect(debut).toBeGreaterThan(0);
    expect(fin).toBeGreaterThan(debut);
    const alerte = (siteFini: string, deploy: string, worker: string) =>
      spawnSync("bash", ["-c", `set -u\n${NOTIFY.slice(debut, fin)}\necho ALERTE`], {
        env: {
          ...process.env,
          BUILD_RESULT: "success",
          TYPECHECK_RESULT: "success",
          DEPLOY_RESULT: deploy,
          WORKER_RESULT: worker,
          SITE_FINI: siteFini,
        },
        encoding: "utf8",
      }).stdout.includes("ALERTE");
    // Remplacé par un run plus récent avant la mise en ligne du site : toujours silencieux.
    expect(alerte("", "cancelled", "skipped")).toBe(false);
    expect(alerte("", "success", "cancelled")).toBe(false);
    // Site en ligne, worker annulé (délai du job compris) : alerte.
    expect(alerte("true", "success", "cancelled")).toBe(true);
    expect(alerte("true", "cancelled", "skipped")).toBe(true);
  });

  it("D8b : deploy en échec -> pas de libellé worker", () => {
    for (const w of ["skipped", "failure", "success"])
      expect(decider("success", "success", "failure", w).label).toBe("failure");
  });

  it("D8b : deploy réussi + worker réussi -> pas de libellé worker", () => {
    expect(decider("success", "success", "success", "success").label).toBe("success");
  });

  it("le libellé tient dans les 40 caractères qu'accepte le service", () => {
    for (const t of ["failure", "cancelled", "skipped"])
      for (const dep of ["skipped", "cancelled", "success"])
        for (const w of ["success", "failure", "skipped"])
          expect(decider("success", t, dep, w).label.length).toBeLessThanOrEqual(40);
  });
});
