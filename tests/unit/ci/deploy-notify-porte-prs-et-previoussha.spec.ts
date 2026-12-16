// P-obs-3b : l'étape notify envoie previousSha et prs (100 au plus, sinon prsTronque) ;
// la route accepte ces champs, et un corps sans eux reste accepté.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BodySchema } from "../../../src/app/api/internal/deploy-notify/schema";

const wf = readFileSync(".github/workflows/deploy-coolify.yml", "utf8");
const route = readFileSync("src/app/api/internal/deploy-notify/schema.ts", "utf8");

describe("deploy-coolify.yml · notify porte previousSha et prs", () => {
  const idx = wf.indexOf("subject=$(git log -1");
  const bloc = wf.slice(idx, wf.indexOf("--data", idx));

  it("lit le SHA de prod avant le POST Coolify", () => {
    const iPre = wf.indexOf("id: prod_avant");
    const iPost = wf.indexOf("- name: POST /api/v1/deploy");
    expect(iPre).toBeGreaterThan(0);
    expect(iPre).toBeLessThan(iPost);
    expect(wf).toContain("prod_avant: ${{ steps.prod_avant.outputs.prod_avant }}");
    expect(wf).toContain("PROD_AVANT: ${{ needs.deploy.outputs.prod_avant }}");
  });

  it("liste les PR par git log --format=%s, 100 au plus, avec marqueur de troncature", () => {
    expect(bloc).toContain('git log --format=%s "${PROD_AVANT}..${GITHUB_SHA}"');
    expect(bloc).toContain("head -n 100");
    expect(bloc).toContain("prsTronque");
    expect(bloc).toContain("--arg previousSha");
    expect(bloc).toContain("--argjson prs");
  });

  it("n'ajoute les champs que si previousSha est connu (corps de base inchangé)", () => {
    expect(bloc).toContain('if $previousSha != "" then');
    expect(bloc).toContain("runId:$runId,cible:$cible}");
  });
});

describe("deploy-notify · schéma", () => {
  it("déclare previousSha et prsTronque, prs plafonné à 100 avec repli", () => {
    expect(route).toMatch(/previousSha: z/);
    expect(route).toMatch(/prsTronque: z\.boolean\(\)/);
    expect(route).toContain(".max(100).optional().catch(undefined)");
  });

  it("schéma réel : payload complet et corps sans ces champs acceptés", () => {
    const S = BodySchema;
    const cent = Array.from({ length: 100 }, (_, i) => i + 1);
    const plein = S.safeParse({
      success: true,
      previousSha: "abcdef12",
      prs: cent,
      prsTronque: true,
    });
    expect(plein.success).toBe(true);
    expect(S.parse({ success: true, previousSha: "abcdef12", prs: cent }).prs).toHaveLength(100);
    expect(S.safeParse({ success: true }).success).toBe(true);
    // champ mal formé : l'alerte n'est jamais perdue
    const mal = S.parse({ success: true, previousSha: "zz", prs: [1, "x"] });
    expect(mal.previousSha).toBeUndefined();
    expect(mal.prs).toBeUndefined();
    // plus de 100 PR : prs écarté, le corps reste accepté
    expect(S.parse({ success: true, prs: [...cent, 101] }).prs).toBeUndefined();
  });
});

describe("workflow · numéros de fusion squash", () => {
  it("ne retient que `(#n)` en fin de sujet", () => {
    const sujets = [
      "fix: a (#12)",
      "Merge pull request #99 from x/y",
      "fix: cite #34 au milieu (#56)",
      "feat: b (#12)",
      "chore: (#7) puis suite",
    ].join("\n");
    const sortie = execFileSync(
      "bash",
      ["-c", "grep -oE '\\(#[0-9]+\\)$' | tr -d '()#' | awk '!vu[$0]++'"],
      { input: sujets, encoding: "utf8" },
    );
    expect(sortie.split("\n").filter(Boolean)).toEqual(["12", "56"]);
    expect(wf).toContain("grep -oE '\\(#[0-9]+\\)$' | tr -d '()#'");
  });
});
