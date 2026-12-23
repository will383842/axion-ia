/**
 * GARDE-ARGENT : une PR qui touche la dépense des agents ne devient pas verte sans verdict de relecture
 * posé sur son commit de tête. Le script est JOUÉ avec un faux `gh` ; rien ne part sur le réseau.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { jobsDe } from "./_workflow-jobs";

const SHA = "a".repeat(40);
const AUTRE = "b".repeat(40);
const ARGENT = "src/server/seo-pilotage/equipe/depense/reserver.ts";

interface Fichier {
  filename: string;
  previous_filename?: string;
}
interface Commentaire {
  author_association: string;
  body: string;
}

function jouer(o: {
  fichiers?: Fichier[];
  total?: number;
  commentaires?: Commentaire[];
  panne?: "files" | "comments";
  sha?: string;
}) {
  const d = mkdtempSync(join(tmpdir(), "garde-argent-"));
  try {
    const fichiers = o.fichiers ?? [{ filename: ARGENT }];
    writeFileSync(join(d, "files.json"), JSON.stringify(fichiers));
    writeFileSync(join(d, "comments.json"), JSON.stringify(o.commentaires ?? []));
    writeFileSync(
      join(d, "pr.json"),
      JSON.stringify({ changed_files: o.total ?? fichiers.length }),
    );
    // Faux `gh api [--paginate] <chemin> -q <filtre>` : sert le JSON local à travers le vrai filtre jq.
    writeFileSync(
      join(d, "gh"),
      `#!/usr/bin/env bash
shift; [ "$1" = "--paginate" ] && shift
case "$1" in
  */files*) n=files ;;
  */comments*) n=comments ;;
  *) n=pr ;;
esac
[ "$n" = "${o.panne ?? ""}" ] && exit 1
jq -r "$3" "${d}/$n.json"
`,
    );
    chmodSync(join(d, "gh"), 0o755);
    const r = spawnSync("bash", ["scripts/ci/garde-argent.sh"], {
      encoding: "utf8",
      env: {
        PATH: `${d}:${process.env["PATH"] ?? ""}`,
        NODE_ENV: "test",
        REPO: "essai/essai",
        PR: "12",
        HEAD_SHA: o.sha ?? SHA,
      },
    });
    return { code: r.status, sortie: r.stdout + r.stderr };
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}

const verdict = (texte: string, author_association = "OWNER"): Commentaire => ({
  author_association,
  body: texte,
});

describe("GARDE-ARGENT : le script", () => {
  it("laisse passer une PR sans fichier d'argent", () => {
    expect(jouer({ fichiers: [{ filename: "src/app/page.tsx" }] }).code).toBe(0);
  });

  it("refuse une PR d'argent sans verdict et dit quoi écrire", () => {
    const r = jouer({});
    expect(r.code).toBe(1);
    expect(r.sortie).toContain(`VERDICT-ARGENT BON ${SHA}`);
  });

  it("accepte le verdict BON du propriétaire sur le commit de tête (fin de ligne Windows comprise)", () => {
    expect(
      jouer({ commentaires: [verdict(`Relu.\r\nVERDICT-ARGENT BON ${SHA}\r\nMerci`)] }).code,
    ).toBe(0);
  });

  it.each([
    ["un verdict sur un autre commit (nouveau push)", [verdict(`VERDICT-ARGENT BON ${AUTRE}`)]],
    ["un verdict d'un tiers ou d'un robot", [verdict(`VERDICT-ARGENT BON ${SHA}`, "CONTRIBUTOR")]],
    ["un verdict cité au milieu d'une phrase", [verdict(`écrire VERDICT-ARGENT BON ${SHA} ici`)]],
    [
      "un A-CORRIGER posé après un BON",
      [verdict(`VERDICT-ARGENT BON ${SHA}`), verdict(`VERDICT-ARGENT A-CORRIGER ${SHA}`)],
    ],
  ])("refuse %s", (_, commentaires) => {
    expect(jouer({ commentaires }).code).toBe(1);
  });

  it("un renommage ne sort pas un fichier d'argent de la garde", () => {
    expect(jouer({ fichiers: [{ filename: "src/x.ts", previous_filename: ARGENT }] }).code).toBe(1);
  });

  it("échec fermé : API en panne, liste vide ou tronquée, commit illisible", () => {
    const bon = [verdict(`VERDICT-ARGENT BON ${SHA}`)];
    expect(jouer({ panne: "files", commentaires: bon }).code).toBe(1);
    expect(jouer({ panne: "comments", commentaires: bon }).code).toBe(1);
    expect(jouer({ fichiers: [], commentaires: bon }).code).toBe(1);
    expect(jouer({ fichiers: [{ filename: "src/x.ts" }], total: 2 }).code).toBe(1);
    expect(jouer({ sha: "", commentaires: bon }).code).toBe(1);
  });

  it("les chemins d'argent connus sont couverts, et ils existent", () => {
    for (const f of [
      ARGENT,
      "src/server/seo-pilotage/equipe/plafonds.ts",
      "src/server/seo-pilotage/equipe/verrou.ts",
      "src/app/api/admin/seo-equipe/depense/route.ts",
      "scripts/seo-equipe/depense.sh",
      "scripts/ci/garde-argent.sh",
      ".github/workflows/seo-equipe-api.yml",
      ".github/workflows/claude-credit-api.yml",
      ".github/workflows/coolify-cles-anthropic.yml",
      "src/server/equipe/textes/plafonds.ts",
      "src/server/content-gen/plafonds-console.ts",
      "scripts/content-gen/poser-plafonds-blog-claude.ts",
      "prisma/migrations/20261216120000_seo_equipe_depenses/migration.sql",
    ]) {
      expect(existsSync(f), f).toBe(true);
      expect(jouer({ fichiers: [{ filename: f }] }).code, f).toBe(1);
    }
  });
});

describe("GARDE-ARGENT : le branchement dans ci.yml", () => {
  const job =
    jobsDe(readFileSync(".github/workflows/ci.yml", "utf8")).get("gate-a-couverture") ?? "";
  const etape = job.split(/^ {6}- /m).find((e) => e.startsWith("name: GARDE-ARGENT")) ?? "";

  it("vit dans un contexte exigé, éteinte par défaut, sans continue-on-error", () => {
    expect(job).toContain("name: Gate A · couverture");
    expect(etape).toContain(
      "if: vars.GARDE_ARGENT == 'true' && github.event_name == 'pull_request'",
    );
    expect(etape).toContain("bash scripts/ci/garde-argent.sh");
    expect(etape).not.toContain("continue-on-error");
  });

  it("le job n'a que des droits de lecture", () => {
    expect(job).toMatch(/permissions:\n {6}contents: read\n {6}pull-requests: read/);
    expect(job).not.toMatch(/: write/);
  });
});
