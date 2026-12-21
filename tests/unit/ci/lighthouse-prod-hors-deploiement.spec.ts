/**
 * CI-LOT1 (2026-12-20, PR B) — Lighthouse sur la prod live sort du workflow de déploiement.
 * Il tourne à heures fixes (`lighthouse-prod.yml`) : un `lhci` rouge n'arrête plus la mise en ligne.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const lire = (f: string) =>
  readFileSync(path.join(process.cwd(), ".github", "workflows", f), "utf8");
const lighthouse = lire("lighthouse-prod.yml");
const deploy = lire("deploy-coolify.yml");

describe("lighthouse-prod.yml", () => {
  it("planifié 3 fois par jour + à la demande", () => {
    expect(lighthouse).toMatch(/- cron: "47 4,8,19 \* \* \*"/);
    expect(lighthouse).toMatch(/^ {2}workflow_dispatch:/m);
  });

  it("concurrence dédiée, permissions minimales", () => {
    expect(lighthouse).toMatch(
      /^concurrency:\n {2}group: lighthouse-prod\n {2}cancel-in-progress: false/m,
    );
    expect(lighthouse).toMatch(/^permissions:\n {2}contents: read\n {2}issues: write\n/m);
  });

  it("le job lhci n'a ni needs ni condition sur un autre job", () => {
    expect(lighthouse).toMatch(/^ {2}lhci:\s*$/m);
    expect(lighthouse).not.toMatch(/^\s*needs:/m);
    expect(lighthouse).not.toMatch(/needs\./);
  });

  it("mesure le SHA servi par la prod et alerte par issue", () => {
    expect(lighthouse).toContain("cancel-in-progress: false");
    expect(lighthouse).toContain("PROD_SHA");
    expect(lighthouse).toContain("CURRENT_HASH: ${{ env.PROD_SHA }}");
    expect(lighthouse).not.toContain("${{ github.sha }}");
    expect(lighthouse).toMatch(/- name: Alerte visible[^\n]*\n\s+if: failure\(\)/);
    expect(lighthouse).toContain("lhci-alerte");
  });

  it("deploy-coolify.yml ne contient plus de job lhci", () => {
    expect(deploy).not.toMatch(/^ {2}lhci:\s*$/m);
    expect(deploy).not.toMatch(/needs:.*lhci|^\s+- lhci\s*$/m);
  });
});
