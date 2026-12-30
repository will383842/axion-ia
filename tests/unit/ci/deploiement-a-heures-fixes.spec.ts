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
 * 2026-12-13 : GitHub ne déclenchait presque plus les `schedule` (4 passages sur ~490
 * attendus) : `push` sur `main` devient le déclencheur principal, le cron reste un filet,
 * et le job `relance` relance un passage si `main` a avancé pendant un run. Les gardes
 * (un seul déploiement à la fois, jamais de build tué, une seule migration) sont dans `precheck`.
 *
 * 2026-12-22 : un `push` ne saute plus quand un run est en cours (son build tourne pendant la mise
 * en ligne). « Un seul déploiement à la fois » tient au groupe `deploy-coolify` et à l'étape `garde`
 * (`garde-avant-mise-en-ligne.spec.ts`) ; « jamais de build tué » au groupe `build-*` sans annulation.
 *
 * Mutation qui rougit : retirer `push:` ou `relance` → 1er et 5e cas ; retirer `needs: precheck`
 * du build → 3e cas ; remettre `deploy_worker` dans `relance` ou dans `precheck` → rouge ; retirer le filtre `skipped` de `notify` → 4e cas.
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
  it("push sur main (principal), cron en filet, lancement manuel présents", () => {
    const on = /\non:\s*\n([\s\S]*?)\npermissions:/.exec(WORKFLOW)?.[1] ?? "";
    expect(on).toMatch(/^\s{2}push:\s*\n\s{4}branches: \[main\]/m);
    expect(on).not.toMatch(/paths(-ignore)?:/);
    expect(on).toMatch(/^\s{6}relance:/m);
    expect(on).toMatch(/^\s{2}workflow_dispatch:/m);
    const crons = [...on.matchAll(/cron:\s*"([^"]+)"/g)].map((m) => m[1]);
    // 2026-12-13 (Will) : un seul cron, toutes les 10 minutes (avant : toutes
    // les heures à la minute 07 UTC, 2026-12-10). `precheck` saute les passages inutiles.
    expect(crons).toEqual(["3-59/10 * * * *"]);
  });

  it("precheck : un autre run en cours saute le passage planifié ou la relance, pas le push", () => {
    expect(job("precheck")).toMatch(
      /if \[ "\$\{EVENT\}" != "push" \]; then[\s\S]*?echo "go=false"[\s\S]*?fi\s*\n\s*garde_reportee=true/,
    );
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
    expect(p).toContain("event=push&status=completed&head_sha=${SHA}");
    // Seuls les runs plus anciens comptent : deux runs simultanés ne se sautent pas mutuellement.
    // Les DEUX requêtes (liste des runs, et détail des runs en cours) filtrent sur l'id.
    expect(p.split(".id < ${RUN_ID}").length - 1).toBe(2);
    // Un lancement manuel (hors relance automatique) passe toujours.
    expect(p).toMatch(
      /if \[ "\$\{EVENT\}" = "workflow_dispatch" \] && \[ "\$\{RELANCE\}" != "true" \]; then\s*\n\s*echo "go=true"/,
    );
  });

  it("precheck : une seule nouvelle migration par mise en ligne (échec net au-delà)", () => {
    const p = job("precheck");
    expect(p).toContain("git/trees/${SHA}:prisma/migrations");
    expect(p).toContain("git/trees/${prod_complet}:prisma/migrations");
    expect(p).toMatch(/\[ "\$\{nb:-0\}" -gt 1 \]/);
    expect(p).toMatch(/nouvelles migrations[\s\S]*exit 1/);
    // Alerte Telegram avant l'échec (sinon silencieux). Prod illisible : le planifié est sauté, push et
    // relance sont refusés, sauf un push pendant un autre run (cf. precheck-version-illisible.spec.ts).
    // L'alerte part d'un job à part, par le script commun, qui appelle la route du site.
    expect(p).toContain('echo "alerte=${payload}" >> "$GITHUB_OUTPUT"');
    expect(readFileSync("scripts/ci/alerte-deploiement.sh", "utf8")).toContain(
      "/api/internal/deploy-notify",
    );
    expect(p).toMatch(/if \[ "\$\{EVENT\}" = "schedule" \]; then\s*\n\s*echo "::notice::Empreinte/);
  });

  it("relance : après un vrai passage (même échoué), relance si main a avancé", () => {
    const r = job("relance");
    expect(r).toMatch(/needs: \[precheck, deploy\]\n/);
    // `!cancelled()` : part même après un échec, pas après une annulation. Jamais après un retour
    // arrière forcé, sinon la relance remettrait aussitôt la tête de main en ligne.
    expect(r).toContain(
      "if: ${{ !cancelled() && needs.precheck.outputs.go == 'true' && inputs.forcer != true }}",
    );
    expect(r).toContain('[ "${tete}" = "${SHA}" ]');
    expect(r).toContain("actions: write");
    expect(r).toContain("gh workflow run deploy-coolify.yml");
    expect(r).toContain("-f relance=true");
    expect(r).toContain("repos/${REPO}/commits/main");
  });

  it("precheck : seul le job du site retient le passage suivant, plus celui du worker", () => {
    const p = job("precheck");
    expect(p).toContain(
      'select(.name=="Trigger Coolify deploy") | select(.status=="completed")] | length',
    );
    expect(p).toContain('[ "${fini}" = "1" ] || autres=$((autres + 1))');
    expect(p).not.toContain("Mise en ligne du worker");
  });

  it("la concurrence du déploiement reste sans annulation (un build en cours n'est jamais tué)", () => {
    for (const nom of ["deploy", "deploy_worker"]) {
      expect(job(nom), nom).toMatch(/group: deploy-coolify\n\s+cancel-in-progress: false/);
      expect(job(nom), nom).toMatch(/\n {6}queue: max\n/);
    }
    // Pas de `concurrency:` au niveau du workflow (il tiendrait le groupe pendant lhci/warm).
    expect(WORKFLOW).not.toMatch(/^concurrency:/m);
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
