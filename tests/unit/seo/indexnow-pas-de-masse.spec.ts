/**
 * Garde-fou — IndexNow ne re-soumet pas le sitemap en masse.
 */
import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../../..");
const lire = (f: string) => readFileSync(path.join(ROOT, f), "utf8");

describe("IndexNow : pas de re-soumission en masse", () => {
  it("le cron quotidien passe par le calcul « changé seulement », plus par une fenêtre de 7 jours", () => {
    const s = lire("scripts/daily-indexnow-resubmit.ts");
    expect(s).toContain("choisirUrlsAEnvoyer");
    expect(s).toContain("appliquerEnvoi");
    expect(s).not.toMatch(/FRESHNESS_WINDOW/);
  });

  it("le ping de mise en ligne ne renvoie plus les villes ni la galerie", () => {
    const s = lire("scripts/indexnow-ping.ts");
    expect(s).not.toContain("urlsVillesIndexNow");
    expect(s).not.toContain("imageAssetTranslation");
    expect(s).not.toContain("images-fr.xml");
  });

  it("le workflow quotidien conserve l'état d'un passage à l'autre (restauration + sauvegarde)", () => {
    const s = lire(".github/workflows/daily-indexnow-resubmit.yml");
    expect(s).toContain("actions/cache/restore@");
    expect(s).toContain("actions/cache/save@");
    expect(s).toContain("path: .indexnow-etat");
    expect(s).toContain("restore-keys: indexnow-etat-");
    expect(s).toMatch(/key: indexnow-etat-\$\{\{ github\.run_id \}\}/);
  });

  /** Joue pour de vrai le script shell de l'étape, avec un faux `pnpm` qui dit les clés qu'il reçoit. */
  const jouerEtape = (dryRun: string) => {
    const wf = lire(".github/workflows/daily-indexnow-resubmit.yml");
    const etape = wf.slice(
      wf.indexOf("- name: Run re-submit"),
      wf.indexOf("- name: Save IndexNow"),
    );
    const script = etape
      .slice(etape.indexOf("run: |\n") + 7)
      .split("\n")
      .map((l) => l.replace(/^ {10}/, ""))
      .join("\n");
    const dossier = mkdtempSync(path.join(tmpdir(), "etape-"));
    try {
      const faux = path.join(dossier, "pnpm");
      writeFileSync(
        faux,
        '#!/bin/sh\necho "indexnow=${INDEXNOW_KEY:-vide} bing=${BING_WMT_API_KEY:-vide}"\n',
      );
      chmodSync(faux, 0o755);
      const r = spawnSync("bash", ["-c", script], {
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: `${dossier}:${process.env["PATH"]}`,
          INDEXNOW_KEY: "a",
          BING_WMT_API_KEY: "b",
          DRY_RUN: dryRun,
        },
      });
      return `${r.stdout}${r.stderr}`;
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  };

  it("le workflow quotidien donne la clé Bing au script, et retire les deux clés à blanc", () => {
    expect(lire(".github/workflows/daily-indexnow-resubmit.yml")).toContain(
      "BING_WMT_API_KEY: ${{ secrets.BING_WMT_API_KEY }}",
    );
    expect(jouerEtape("false")).toContain("indexnow=a bing=b");
    expect(jouerEtape("true")).toContain("indexnow=vide bing=vide");
  });
});
