/**
 * Un `git fetch` peut se figer sans aucune sortie (run 52156407165 : 30 min à l'étape Checkout du
 * job `build`). Un job `build` rouge fait sauter le commit par `precheck` : la reprise se fait donc
 * DANS le job. Ni `build`, ni `typecheck`, ni `build_worker` n'appellent Coolify.
 */
import { describe, expect, it } from "vitest";

import { lireBrut } from "./_lire-workflow";
import { jobsDe } from "./_workflow-jobs";

// `jobsDe`, pas `texteJob` : ce dernier ne coupe pas avant un job dont le nom porte `_`.
const JOBS = jobsDe(lireBrut("deploy-coolify.yml"));

const sansCommentaires = (t: string) =>
  t
    .split("\n")
    .filter((l) => !l.trim().startsWith("#"))
    .join("\n");

const job = (nom: string) => sansCommentaires(JOBS.get(nom) ?? "");
const etapes = (nom: string) =>
  job(nom)
    .split(/\n(?= {6}- )/)
    .slice(1);
const checkouts = (nom: string) => etapes(nom).filter((e) => e.includes("actions/checkout@"));
const delai = (etape: string) => Number(/\n {8}timeout-minutes: (\d+)/.exec(etape)?.[1]);

const debitMinimal = (etape: string) => {
  expect(etape).toContain('GIT_HTTP_LOW_SPEED_LIMIT: "1000"');
  expect(etape).toContain('GIT_HTTP_LOW_SPEED_TIME: "60"');
};

describe.each([
  { nom: "build", premier: 4, reprise: 6 },
  { nom: "typecheck", premier: 3, reprise: 4 },
])("récupération du code, job $nom", ({ nom, premier, reprise }) => {
  const liste = etapes(nom);
  const i = liste.findIndex((e) => e.includes("id: code\n"));
  const essai = liste[i] ?? "";
  const second = liste[i + 1] ?? "";
  const controle = liste[i + 2] ?? "";

  it("première tentative bornée et tolérée", () => {
    expect(essai).toContain("actions/checkout@v6");
    expect(essai).toContain("continue-on-error: true");
    expect(delai(essai)).toBe(premier);
    debitMinimal(essai);
  });

  it("reprise juste après, conditionnée, bornée et non tolérée", () => {
    expect(checkouts(nom)).toHaveLength(2);
    expect(second).toContain("name: Checkout (reprise)");
    expect(second).toContain("actions/checkout@v6");
    expect(second).toContain("if: steps.code.outcome != 'success'");
    expect(second).not.toContain("continue-on-error");
    expect(delai(second)).toBe(reprise);
    debitMinimal(second);
  });

  it("`Bon commit` après la reprise et avant la suite, sans tolérance", () => {
    expect(controle).toContain("name: Bon commit");
    expect(controle).toContain('test "$(git rev-parse HEAD)" = "${GITHUB_SHA}"');
    expect(controle).toContain("::error::");
    expect(controle).toContain("exit 1");
    expect(controle).not.toContain("continue-on-error");
    expect(controle).not.toMatch(/\n {8}if:/);
    // Le contrôle compare au SHA du run : aucune tentative ne demande un autre `ref`.
    for (const e of checkouts(nom)) expect(e).not.toMatch(/\n\s+ref:/);
  });
});

describe("récupération du code, job build_worker", () => {
  const liste = etapes("build_worker");
  const [essai = "", second = "", controle = ""] = liste;
  const construire = liste.find((e) => e.includes("id: image\n")) ?? "";

  it("reprise conditionnée, et aucune des deux tentatives ne met le run en échec", () => {
    expect(essai).toContain("id: code\n");
    expect(second).toContain("if: steps.code.outcome != 'success'");
    for (const e of [essai, second]) expect(e).toContain("continue-on-error: true");
  });

  it("construit seulement si HEAD est le commit du run", () => {
    expect(controle).toContain('test "$(git rev-parse HEAD)" = "${GITHUB_SHA}"');
    expect(controle).toContain("id: commit\n");
    expect(controle).toContain("exit 1");
    expect(construire).toContain("if: steps.commit.outcome == 'success'");
  });
});

describe("historique complet et débit minimal", () => {
  it("`fetch-depth: 0` sur les deux tentatives de `build`", () => {
    const deux = checkouts("build");
    expect(deux).toHaveLength(2);
    for (const e of deux) expect(e).toContain("fetch-depth: 0");
  });

  it("les 6 récupérations des trois jobs ont un débit minimal", () => {
    const toutes = ["build", "typecheck", "build_worker"].flatMap(checkouts);
    expect(toutes).toHaveLength(6);
    for (const e of toutes) debitMinimal(e);
  });

  it("aucun de ces jobs n'appelle Coolify", () => {
    for (const nom of ["build", "typecheck", "build_worker"]) {
      expect(job(nom)).toContain("steps:");
      expect(job(nom)).not.toContain("/api/v1/deploy");
    }
  });
});

describe("délais des autres étapes réseau", () => {
  it("`build_worker` : les délais d'étape restent sous celui du job", () => {
    const delais = etapes("build_worker")
      .map(delai)
      .filter((n) => !Number.isNaN(n));
    expect(delais).toEqual([2, 3, 2, 2, 15]);
    expect(delais.reduce((a, b) => a + b, 0)).toBeLessThan(25);
    expect(job("build_worker")).toContain("\n    timeout-minutes: 25\n");
  });

  it("`build` : Buildx, GHCR et l'envoi de l'image sont bornés", () => {
    const etape = (motif: string) => etapes("build").find((e) => e.includes(motif)) ?? "";
    expect(delai(etape("docker/setup-buildx-action@"))).toBe(5);
    expect(delai(etape("docker/login-action@"))).toBe(5);
    expect(delai(etape("id: build\n"))).toBe(30);
    expect(job("build")).toContain("\n    timeout-minutes: 90\n");
  });
});
