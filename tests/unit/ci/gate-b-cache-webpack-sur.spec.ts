/**
 * CI L3 (2026-12-13) : cache du compilateur webpack de Next dans « Gate B · build ».
 * Un cache n'est sûr que s'il est restauré partout et écrit seulement par le passage
 * quotidien sur main : une PR ne doit jamais pouvoir l'empoisonner.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { codeYaml, corpsDuJob } from "./lire-un-workflow";

const CI = codeYaml(".github/workflows/ci.yml");
const BUILD = corpsDuJob(CI, "gate-b-build") ?? "";

function etape(nom: string): string {
  const i = BUILD.indexOf(`- name: ${nom}`);
  expect(i, `étape « ${nom} » introuvable`).toBeGreaterThan(-1);
  const fin = BUILD.indexOf("\n      - name:", i + 10);
  return BUILD.slice(i, fin === -1 ? BUILD.length : fin);
}

const RESTAURATION = () => etape("Cache webpack Next (restauration)");
const SAUVEGARDE = () => etape("Cache webpack Next (sauvegarde, passage quotidien sur main)");
const CLE = "next-webpack-v1-${{ hashFiles('pnpm-lock.yaml') }}-";

describe("Gate B · build : cache webpack sûr", () => {
  it("le job existe et tourne aussi sur schedule (sans sauter le brouillon ni la portée)", () => {
    expect(BUILD).not.toBe("");
    const cond = /\n {4}if: >-\n([\s\S]*?)\n {4}runs-on:/.exec(BUILD)?.[1] ?? "";
    expect(cond).toContain("github.event_name == 'schedule'");
    expect(cond).toContain("github.event.pull_request.draft == false");
    expect(cond).toContain("needs.portee.outputs.e2e != 'false'");
  });

  it("le verdict exigé et les tranches ne tournent pas sur schedule (inchangé)", () => {
    for (const id of ["gate-b", "gate-b-verdict"]) {
      const corps = corpsDuJob(CI, id) ?? "";
      const cond = /\n {4}if: >-\n([\s\S]*?)\n {4}runs-on:/.exec(corps)?.[1] ?? "";
      expect(cond, id).not.toContain("schedule");
    }
  });

  it("la restauration est inconditionnelle, en restore@v4, et précède le Build", () => {
    const r = RESTAURATION();
    expect(r).toContain("uses: actions/cache/restore@v4");
    expect(r).not.toMatch(/^\s+if:/m);
    expect(r).toContain("path: .next/cache/webpack");
    expect(r).toContain(`key: ${CLE}\${{ github.run_id }}`);
    expect(r).toMatch(
      /restore-keys: \|\n\s+next-webpack-v1-\$\{\{ hashFiles\('pnpm-lock\.yaml'\) \}\}-\s*$/,
    );
    expect(BUILD.indexOf("- name: Cache webpack Next (restauration)")).toBeGreaterThan(
      BUILD.indexOf("- name: Relocate .next to /mnt"),
    );
    expect(BUILD.indexOf("- name: Cache webpack Next (restauration)")).toBeLessThan(
      BUILD.indexOf("- name: Build\n"),
    );
  });

  it("la sauvegarde n'a lieu que sur schedule et après succès, en save@v4, en dernier", () => {
    const s = SAUVEGARDE();
    expect(s).toContain("uses: actions/cache/save@v4");
    expect(s).toMatch(/^\s+if: github\.event_name == 'schedule' && success\(\)\s*$/m);
    expect(s).toContain("path: .next/cache/webpack");
    expect(s).toContain(`key: ${CLE}\${{ github.run_id }}`);
    expect(BUILD.indexOf("- name: Cache webpack Next (sauvegarde")).toBeGreaterThan(
      BUILD.indexOf("- name: Poids du bundle"),
    );
  });

  it("aucun autre job n'écrit ce cache, et aucun `actions/cache@` combiné n'existe", () => {
    const sauvegardes = CI.split("\n").filter((l) => l.includes("next-webpack-v1-"));
    expect(sauvegardes.length).toBe(3); // restauration : key + restore-keys ; sauvegarde : key
    expect(CI).not.toMatch(/uses: actions\/cache@/);
    expect(CI.split("actions/cache/save@v4").length - 1).toBe(2); // Gate A (push) + ce cache
  });

  it("l'exception de next.config.ts n'est posée que par l'étape Build de Gate B · build", () => {
    const lignes = CI.split("\n").filter((l) => l.includes("CI_WEBPACK_CACHE"));
    expect(lignes).toHaveLength(1);
    expect(etape("Build")).toContain('CI_WEBPACK_CACHE: "true"');
    const cfg = readFileSync(path.join(process.cwd(), "next.config.ts"), "utf8");
    expect(cfg).toContain('process.env.CI_WEBPACK_CACHE !== "true"');
    for (const f of ["Dockerfile", ".github/workflows/deploy-coolify.yml"]) {
      const t = readFileSync(path.join(process.cwd(), f), "utf8");
      expect(t, f).not.toContain("CI_WEBPACK_CACHE");
    }
  });
});
