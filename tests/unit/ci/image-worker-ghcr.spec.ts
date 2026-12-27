/**
 * Image du worker bâtie sur GitHub (GHCR), SANS effet en production : Coolify bâtit toujours
 * `Dockerfile.worker` depuis les sources.
 *
 * Verrouille :
 *   · `build_worker` : à côté du build du site, sans groupe de concurrence, sans secret de build,
 *     sans appel à Coolify, et aucune de ses étapes ne met le run en échec ;
 *   · `worker-latest` n'est posé qu'une fois, dans `deploy`, après le site `finished`, jamais dans
 *     la garde, jamais bloquant pour le site ;
 *   · l'image porte son commit (`AXION_IMAGE_SHA`).
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { texteJob } from "./_lire-workflow";

const lire = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const WORKFLOW = lire(".github/workflows/deploy-coolify.yml");
const sansCommentaires = (t: string) =>
  t
    .split("\n")
    .filter((l) => !l.trim().startsWith("#"))
    .join("\n");

const etapes = (job: string) => job.split(/\n(?= {6}- )/).slice(1);

describe("job build_worker", () => {
  const w = sansCommentaires(texteJob(WORKFLOW, "build_worker"));

  it("part avec le créneau, sans concurrence, et aucun job ne l'attend", () => {
    expect(w).toContain("\n    needs: precheck\n");
    expect(w).toContain("if: needs.precheck.outputs.go == 'true'");
    expect(w).not.toContain("concurrency:");
    expect(w).toContain("timeout-minutes: 20");
    expect(sansCommentaires(WORKFLOW)).not.toMatch(/needs:.*build_worker/);
  });

  it("bâtit Dockerfile.worker sans secret de build ni appel à Coolify", () => {
    expect(w).toContain("file: ./Dockerfile.worker");
    expect(w).toContain("BUILD_SHA=${{ github.sha }}");
    expect(w).toContain("axion-ia:worker-sha-${GITHUB_SHA:0:7}");
    expect(w).not.toMatch(/\n\s+secrets:/);
    expect([...w.matchAll(/secrets\.([A-Z_]+)/g)].map((m) => m[1])).toEqual(["GITHUB_TOKEN"]);
    expect(w).not.toContain("/api/v1/");
    expect(w).not.toContain("COOLIFY");
    expect(w).not.toContain(":latest");
  });

  it("aucune étape faillible ne met le job en échec (`precheck` compte les jobs rouges)", () => {
    const faillibles = etapes(w).filter((e) => /\n?\s+uses:/.test(e));
    expect(faillibles).toHaveLength(4);
    for (const e of faillibles) expect(e).toContain("continue-on-error: true");
    // La construction est bornée AVANT le job : un délai du job, lui, le mettrait en échec.
    const construire = etapes(w).find((e) => e.includes("id: image")) ?? "";
    expect(construire).toMatch(/timeout-minutes: 15/);
  });
});

describe("worker-latest (job deploy)", () => {
  const d = texteJob(WORKFLOW, "deploy");
  const retag = 'docker buildx imagetools create -t "${IMAGE}:worker-latest" "${source}"';
  const etape = etapes(d).find((e) => e.includes("id: worker_latest")) ?? "";

  it("posé une seule fois, hors de la garde, après le site `finished`", () => {
    expect(sansCommentaires(WORKFLOW).split(retag).length - 1).toBe(1);
    expect(etape).toContain(retag);
    expect(d.indexOf("id: worker_latest")).toBeGreaterThan(d.indexOf("id: attente_site"));
    expect(d.indexOf("id: worker_latest")).toBeGreaterThan(d.indexOf("Purge Cloudflare cache"));
    expect(etape).toContain("steps.attente_site.outputs.site_fini == 'true'");
    expect(etape).toContain("steps.garde.outputs.saute != 'true'");
    expect(d).toContain("worker_image: ${{ steps.worker_latest.outputs.etat }}");
  });

  it("jamais bloquant ; `inchangee` hors main ou en retour forcé, `absente` sans image", () => {
    expect(etape).toContain("continue-on-error: true");
    expect(etape).toContain("timeout-minutes: 2");
    expect(etape).toContain("etat=inchangee");
    expect(etape).toContain("etat=absente");
    expect(etape).toContain('"${FORCER:-}" = "true"');
    expect(etape).not.toContain("exit 1");
  });

  it("aucune longue attente (elle retarderait le lot suivant), et seulement si le site sert ce commit", () => {
    expect(etape).not.toMatch(/\bseq\b/);
    const pauses = [...etape.matchAll(/\bsleep (\d+)/g)].map((m) => Number(m[1]));
    expect(pauses).toEqual([5]);
    expect(etape).toContain("for essai in 1 2 3; do");
    expect(etape).toContain("x-axion-build-sha");
    expect(etape).toContain(`[[ "${"$"}{SHA}" == "${"$"}{servi}"* ]]`);
  });
});

describe("Dockerfile.worker", () => {
  it("porte le commit de l'image, vide quand Coolify bâtit depuis les sources", () => {
    const f = sansCommentaires(lire("Dockerfile.worker"));
    expect(f).toMatch(/^ARG BUILD_SHA$/m);
    expect(f).toContain("ENV AXION_IMAGE_SHA=${BUILD_SHA:-}");
    expect(f.indexOf("ENV AXION_IMAGE_SHA")).toBeGreaterThan(f.indexOf("AS runner"));
  });
});
