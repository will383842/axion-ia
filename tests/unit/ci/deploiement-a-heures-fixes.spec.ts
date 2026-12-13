/**
 * 🕛 MISE EN LIGNE À HEURES FIXES (décision de Will, 2026-10-08).
 *
 * Avant : chaque fusion sur `main` lançait un build de ~50 min, et une fusion
 * pendant un build en vol l'annulait. Les fusions se faisaient au compte-gouttes.
 * 2026-12-10 (Will, « Oui, toutes les heures ») : train horaire (puis, le 2026-12-13, toutes les 10 min :
 * `3-59/10 * * * *`), un seul cron (UTC), plus un lancement manuel. Les anciens créneaux sont retirés.
 *
 * Ce test verrouille :
 *   · le cron unique (toutes les 10 min) ;
 *   · le job `precheck`, qui saute si la prod sert déjà le dernier commit
 *     ou si un autre run du workflow est en cours ;
 *   · le build, qui dépend de `precheck` ;
 *   · la notification, qui se tait quand le build est sauté (aucune fausse alarme).
 *
 * Mutation qui rougit : remettre `push:` → 1er cas ; retirer `needs: precheck`
 * du build → 3e cas ; retirer le filtre `skipped` de `notify` → 4e cas.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const WORKFLOW = readFileSync(
  join(process.cwd(), ".github", "workflows", "deploy-coolify.yml"),
  "utf8",
);

function job(nom: string): string {
  const debut = WORKFLOW.indexOf(`\n  ${nom}:\n`);
  if (debut < 0) return "";
  const suite = WORKFLOW.slice(debut + 1);
  const fin = suite.slice(1).search(/\n {2}[a-z_-]+:\n/);
  return fin < 0 ? suite : suite.slice(0, fin + 1);
}

describe("🕛 mise en ligne à heures fixes", () => {
  it("aucun déclencheur push ; créneaux et lancement manuel présents", () => {
    const on = /\non:\s*\n([\s\S]*?)\npermissions:/.exec(WORKFLOW)?.[1] ?? "";
    expect(on).not.toMatch(/^\s{2}push:/m);
    expect(on).toMatch(/^\s{2}workflow_dispatch:/m);
    const crons = [...on.matchAll(/cron:\s*"([^"]+)"/g)].map((m) => m[1]);
    // 2026-12-13 (Will) : un seul cron, toutes les 10 minutes (avant : toutes
    // les heures à la minute 07 UTC, 2026-12-10). `precheck` saute les passages inutiles.
    expect(crons).toEqual(["3-59/10 * * * *"]);
  });

  it("precheck : rien de nouveau ou un autre run en cours = rien à faire", () => {
    const p = job("precheck");
    // Plus aucun contrôle d'heure de Paris : toute heure est valable.
    expect(p).not.toContain("TZ=Europe/Paris");
    expect(p).not.toContain("retard");
    expect(p).toContain("x-axion-build-sha");
    // Un autre run de ce workflow en cours ou en file : passage sauté.
    expect(p).toContain("actions: read");
    expect(p).toContain("actions/workflows/deploy-coolify.yml/runs");
    expect(p).toContain(".id != ${RUN_ID}");
    // Un passage planifié déjà échoué sur ce SHA n'est pas rejoué (pas 24 échecs par jour).
    expect(p).toContain("event=schedule&status=completed&head_sha=${SHA}");
    expect(p).toContain('select(.conclusion=="failure")');
    expect(p).toMatch(/in_progress.*queued/);
    // Un lancement manuel passe toujours.
    expect(p).toMatch(/if \[ "\$\{EVENT\}" != "schedule" \]; then\s*\n\s*echo "go=true"/);
  });

  it("le build attend le feu de precheck", () => {
    const b = job("build");
    expect(b).toMatch(/\n\s+needs: precheck\n/);
    expect(b).toContain("if: needs.precheck.outputs.go == 'true'");
  });

  it("le seed éditorial ne part qu'après un VRAI déploiement (créneau sauté = success)", () => {
    const seed = readFileSync(
      join(process.cwd(), ".github", "workflows", "content-gen-seed.yml"),
      "utf8",
    );
    expect(seed).toContain('select(.name == "Trigger Coolify deploy")');
    expect(seed).toContain("if: needs.porte.outputs.lancer == 'true'");
    expect(seed).not.toContain("github.event.workflow_run.conclusion == 'success'");
  });

  it("aucune notification quand le créneau n'a rien à mettre en ligne", () => {
    expect(job("notify")).toContain("if: always() && needs.build.result != 'skipped'");
  });
});
