/**
 * CI-LOT1 (2026-12-20) — le garde de file ne compte que les jobs EN FILE D'ATTENTE.
 * Un job `in_progress` occupe une machine : il ne fait pas la queue. Seuil : 8 jobs `queued`.
 *
 * CI-GARDE-4 (2026-12-22) — une CI lourde se reconnaît à ses jobs (ni brouillon, ni documents
 * seuls), une PR refusée reste prête et garde son label jusqu'à une relance réussie.
 * Les scripts du workflow sont exécutés pour de vrai, avec un faux `gh` (bash + jq).
 */
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { jobsDe } from "./_workflow-jobs";

const lire = (f: string) =>
  readFileSync(path.join(process.cwd(), ".github", "workflows", f), "utf8").replace(/\r\n/g, "\n");
const yaml = lire("garde-file-pret.yml");
const ci = lire("ci.yml");
const jobs = jobsDe(yaml);

/** Bloc littéral YAML (`cle: |`), désindenté. */
function bloc(texte: string, cle: string, indent: number): string {
  const apres = texte.split(`${" ".repeat(indent)}${cle}: |\n`)[1];
  if (apres === undefined) throw new Error(`bloc « ${cle} » introuvable`);
  const lignes: string[] = [];
  for (const l of apres.split("\n")) {
    if (l !== "" && !l.startsWith(" ".repeat(indent + 2))) break;
    lignes.push(l.slice(indent + 2));
  }
  return lignes.join("\n");
}

const filtre = bloc(yaml, "FILTRE_LOURDE", 2);

const ilYA = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString().replace(/\.\d+Z$/, "Z");

type Job = { name: string; status: string; conclusion: string | null; started_at?: string };
const j = (name: string, conclusion: string | null, status = "completed"): Job => ({
  name,
  status,
  conclusion,
  started_at: ilYA(0),
});
const PRETE = [j("Brouillon · CI différée", "skipped"), j("Portée de la PR", "success")];
const LOURDE = [...PRETE, j("Gate B · build", null, "in_progress")];
const BROUILLON = [
  j("Brouillon · CI différée", null, "queued"),
  j("Portée de la PR", null, "queued"),
  j("Gate A · per-commit", "skipped"),
];
const DOCUMENTS = [
  ...PRETE,
  j("Gate B · build", "skipped"),
  j("Gate B · tranche ${{ matrix.tranche }} (${{ matrix.total }} en tout)", "skipped"),
  j("Tests unitaires ciblés (PR pages)", "skipped"),
  j("Gate A · per-commit", null, "in_progress"),
];

type Run = {
  id: number;
  status: string;
  conclusion?: string | null;
  head_sha: string;
  created_at?: string;
  run_started_at?: string;
};
type Monde = {
  runs?: Array<Run & { jobs: Job[] }>;
  attente?: Array<{
    number: number;
    draft: boolean;
    sha: string;
    mergeable?: boolean | null;
    etat?: string;
  }>;
  labels?: string[];
  echecs?: string[];
};

const dossiers: string[] = [];
afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));

const FAUX_GH = `#!/usr/bin/env bash
echo "$*" | head -1 >> "$MONDE/appels"
while IFS= read -r e; do [ -n "$e" ] && [[ "$*" == *"$e"* ]] && exit 1; done < "$MONDE/echecs"
[ "$1" = api ] || exit 0
shift; url=""; q="."
while [ $# -gt 0 ]; do
  case "$1" in -q) q="$2"; shift ;; -X|-f) exit 0 ;; repos/*) url="$1" ;; esac
  shift
done
chemin="\${url%%\\?*}"
if [[ "$url" == *"/labels" ]]; then exit 0; fi
if [[ "$chemin" == */jobs ]]; then
  id="\${chemin%/jobs}"; id="\${id##*/}"
  jq -c --arg id "$id" '{jobs: [.runs[] | select((.id|tostring) == $id) | .jobs[]]}' "$MONDE/monde.json"
elif [[ "$chemin" == */runs ]]; then
  st=""; sha=""
  [[ "$url" =~ status=([a-z_]+) ]] && st="\${BASH_REMATCH[1]}"
  [[ "$url" =~ head_sha=([a-z0-9]+) ]] && sha="\${BASH_REMATCH[1]}"
  jq -c --arg st "$st" --arg sha "$sha" '{workflow_runs: [.runs[]
    | select(($st == "" or .status == $st) and ($sha == "" or .head_sha == $sha))]}' "$MONDE/monde.json"
elif [[ "$chemin" == */comments ]]; then echo '[]'
elif [[ "$chemin" == */issues ]]; then
  jq -c '[.attente[] | {number, created_at: "2026-12-01", pull_request: {}, labels: [], user: {login: "x", type: "User"}}]' "$MONDE/monde.json"
else
  jq -c --arg n "\${chemin##*/}" '((.attente[] | select((.number|tostring) == $n)) // {draft: false, sha: "moi"})
    as $p | {draft: $p.draft, head: {sha: $p.sha},
        mergeable: (if ($p | has("mergeable")) then $p.mergeable else true end), mergeable_state: ($p.etat // "blocked"), labels: [.labels[] | {name: .}]}' "$MONDE/monde.json"
fi | jq -r "$q"
`;

function lancer(job: "garde" | "reprise", monde: Monde) {
  const d = mkdtempSync(path.join(tmpdir(), "garde-file-"));
  dossiers.push(d);
  const maintenant = ilYA(0);
  // `sleep` factice : les relectures de `mergeable` ne ralentissent pas les tests.
  writeFileSync(path.join(d, "sleep"), "#!/bin/sh\nexit 0\n");
  chmodSync(path.join(d, "sleep"), 0o755);
  const runs = (monde.runs ?? []).map((r) => ({
    conclusion: null,
    created_at: maintenant,
    run_started_at: maintenant,
    ...r,
  }));
  writeFileSync(path.join(d, "gh"), FAUX_GH);
  chmodSync(path.join(d, "gh"), 0o755);
  writeFileSync(path.join(d, "appels"), "");
  writeFileSync(path.join(d, "echecs"), (monde.echecs ?? []).join("\n") + "\n");
  writeFileSync(
    path.join(d, "monde.json"),
    JSON.stringify({ runs, attente: monde.attente ?? [], labels: monde.labels ?? [] }),
  );
  // Comme GitHub : `bash -e` (le script ajoute lui-même `-uo pipefail`).
  const r = spawnSync("bash", ["-e", "-c", bloc(jobs.get(job)!, "run", 8)], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${d}${path.delimiter}${process.env.PATH}`,
      MONDE: d,
      REPO: "o/r",
      PR: "1",
      HEAD_SHA: "moi",
      SEUIL: "8",
      MAX_CI_LOURDES: "4",
      FILTRE_LOURDE: filtre,
      COMPTER_LOURDES: bloc(yaml, "COMPTER_LOURDES", 2),
    },
  });
  expect(r.status, r.stderr).toBe(0);
  return { sortie: r.stdout, appels: readFileSync(path.join(d, "appels"), "utf8") };
}

const run = (id: number, jobsDuRun: Job[], plus: Partial<Run> = {}) => ({
  id,
  status: "in_progress",
  head_sha: `s${id}`,
  jobs: jobsDuRun,
  ...plus,
});
const MOI = run(99, LOURDE, { head_sha: "moi" });
const annulee = (id: number, sha: string) =>
  run(id, [], { status: "completed", conclusion: "cancelled", head_sha: sha });
const POSE_LABEL = "issues/1/labels -f";

describe("garde-file-pret.yml — file d'attente seulement", () => {
  it("compte les jobs `queued`, pas « non terminés »", () => {
    expect(yaml).toContain('select(.status == "queued")');
    expect(yaml).not.toContain('select(.status != "completed")] | length');
  });

  it("seuil de 8 et message « jobs en file d'attente GitHub »", () => {
    expect(yaml).toMatch(/^ {10}SEUIL: '8'\s*$/m);
    expect(yaml).toContain("jobs en file d'attente GitHub (seuil $SEUIL)");
  });

  it("plafond de 4 CI lourdes, et une reprise par place libre", () => {
    expect(yaml.match(/^ {10}MAX_CI_LOURDES: '4'\s*$/gm)).toHaveLength(2);
    expect(yaml).toContain("places=$((MAX_CI_LOURDES - lourdes))");
    expect(yaml).toContain('[ "$relances" -lt "$places" ] || break');
  });

  it("les noms de jobs du filtre existent dans ci.yml", () => {
    for (const nom of [
      "Brouillon · CI différée",
      "Portée de la PR",
      "Gate B · build",
      "Gate B · tranche",
      "Gate A · couverture (morceau",
      "Tests unitaires ciblés",
    ]) {
      expect(filtre).toContain(`"${nom}"`);
      expect(ci).toContain(`name: ${nom}`);
    }
  });

  it("la reprise ne sert que les runs `pull_request`, sans voler la place d'une vraie reprise", () => {
    expect(jobs.get("reprise")).toContain(
      "if: github.event_name == 'workflow_run' && github.event.workflow_run.event == 'pull_request'",
    );
    expect(yaml).toContain(
      "(github.event.workflow_run.event == 'pull_request' && 'reprise' || github.run_id)",
    );
    expect(yaml).toContain("cancel-in-progress: false");
  });
});

describe("garde — ce qui compte comme CI lourde", () => {
  it("brouillons et documents seuls ne prennent pas de place", () => {
    const { sortie, appels } = lancer("garde", {
      runs: [MOI, run(1, BROUILLON), run(2, BROUILLON), run(3, DOCUMENTS), run(4, LOURDE)],
    });
    expect(sortie).toContain("; 1 CI lourdes");
    expect(appels).not.toContain("run cancel");
  });

  it("quatre vraies CI lourdes : label posé, PUIS CI annulée, PR laissée prête", () => {
    const { appels } = lancer("garde", {
      runs: [MOI, run(1, LOURDE), run(2, LOURDE), run(3, LOURDE), run(4, LOURDE)],
    });
    expect(appels).toContain(POSE_LABEL);
    expect(appels.indexOf("run cancel 99")).toBeGreaterThan(appels.indexOf(POSE_LABEL));
    expect(appels).not.toContain("--undo");
  });

  it("dans le doute (jobs pas encore listés), le run compte", () => {
    const { appels } = lancer("garde", {
      runs: [MOI, run(1, []), run(2, PRETE), run(3, LOURDE), run(4, LOURDE)],
    });
    expect(appels).toContain("run cancel 99");
  });

  it("une CI relancée compte malgré son vieux `created_at` ; un run fantôme, non", () => {
    const vieux = "2020-01-01T00:00:00Z";
    const relancee = { created_at: vieux };
    const fantome = { created_at: vieux, run_started_at: vieux };
    const { sortie } = lancer("garde", {
      runs: [MOI, run(1, LOURDE, relancee), run(2, LOURDE, fantome)],
    });
    expect(sortie).toContain("; 1 CI lourdes");
  });

  it("label impossible à poser : rien n'est annulé (la PR ne serait jamais reprise)", () => {
    const { appels } = lancer("garde", {
      runs: [MOI, run(1, LOURDE), run(2, LOURDE), run(3, LOURDE), run(4, LOURDE)],
      echecs: [POSE_LABEL],
    });
    expect(appels).not.toContain("run cancel");
  });

  it("plafond : trois CI lourdes laissent passer, le commit de la PR ne compte pas", () => {
    const { sortie, appels } = lancer("garde", {
      runs: [MOI, run(1, LOURDE), run(2, LOURDE), run(3, LOURDE)],
    });
    expect(sortie).toContain("; 3 CI lourdes");
    expect(appels).not.toContain("run cancel");
  });

  it("les jobs en file d'un run relancé comptent aussi (âge lu sur `run_started_at`)", () => {
    const enFile = Array.from({ length: 8 }, () => j("x", null, "queued"));
    const { appels } = lancer("garde", {
      runs: [MOI, run(1, enFile, { created_at: "2020-01-01T00:00:00Z" })],
    });
    expect(appels).toContain("run cancel 99");
  });

  it.each([
    [6, false],
    [4, true],
  ])("run de la PR en cours depuis %i min : annulé = %s", (minutes, annule) => {
    const mien = LOURDE.map((x) => ({ ...x, started_at: ilYA(minutes) }));
    const { appels } = lancer("garde", {
      runs: [1, 2, 3, 4].map((i) => run(i, LOURDE)).concat(run(99, mien, { head_sha: "moi" })),
    });
    expect(appels.includes("run cancel 99")).toBe(annule);
    expect(appels.includes(POSE_LABEL)).toBe(annule);
  });

  it("run resté longtemps en file, à peine parti : c'est un run neuf", () => {
    const attente = [...LOURDE, { ...j("y", null, "queued"), started_at: ilYA(30) }];
    const { appels } = lancer("garde", {
      runs: [1, 2, 3, 4]
        .map((i) => run(i, LOURDE))
        .concat(run(99, attente, { head_sha: "moi", run_started_at: ilYA(30) })),
    });
    expect(appels).toContain("run cancel 99");
  });

  it("une PR prioritaire n'est jamais freinée", () => {
    const { appels } = lancer("garde", {
      runs: [MOI, run(1, LOURDE), run(2, LOURDE), run(3, LOURDE), run(4, LOURDE)],
      labels: ["prioritaire", "attente-file"],
    });
    expect(appels).not.toContain("run cancel");
    expect(appels).toContain("-X DELETE repos/o/r/issues/1/labels/attente-file");
  });
});

describe("reprise — aucune PR refusée n'est perdue", () => {
  const retrait = (n: number) => `-X DELETE repos/o/r/issues/${n}/labels/attente-file`;

  it("relance une PR par place libre, puis retire son label", () => {
    const { appels } = lancer("reprise", {
      runs: [
        run(1, LOURDE),
        run(3, LOURDE),
        run(2, BROUILLON),
        annulee(11, "a"),
        annulee(12, "b"),
        annulee(13, "c"),
      ],
      attente: [
        { number: 101, draft: false, sha: "a" },
        { number: 102, draft: false, sha: "b" },
        { number: 103, draft: false, sha: "c" },
      ],
    });
    expect(appels).toContain("run rerun 11");
    expect(appels).toContain("run rerun 12");
    expect(appels).not.toContain("run rerun 13");
    expect(appels.indexOf(retrait(101))).toBeGreaterThan(appels.indexOf("run rerun 11"));
    expect(appels).not.toContain(retrait(103));
  });

  it("brouillon : pas de relance, label gardé, et la suivante passe", () => {
    const { appels } = lancer("reprise", {
      runs: [annulee(11, "a"), annulee(12, "b")],
      attente: [
        { number: 101, draft: true, sha: "a" },
        { number: 102, draft: false, sha: "b" },
      ],
    });
    expect(appels).not.toContain("run rerun 11");
    expect(appels).not.toContain(retrait(101));
    expect(appels).toContain("run rerun 12");
  });

  it.each([
    ["relance en échec", { echecs: ["run rerun"] }, annulee(11, "a")],
    ["lecture du run en échec", { echecs: ["head_sha=a"] }, annulee(11, "a")],
    ["annulation pas encore terminée", {}, run(11, BROUILLON, { head_sha: "a" })],
  ])("%s : le label reste", (_nom, plus, r) => {
    const { appels } = lancer("reprise", {
      runs: [r],
      attente: [{ number: 101, draft: false, sha: "a" }],
      ...plus,
    });
    expect(appels).not.toContain(retrait(101));
  });

  it.each([
    ["mergeable false", { mergeable: false }],
    ["état dirty", { mergeable: null, etat: "dirty" }],
  ])("conflit (%s) : label retiré, commentaire, pas de relance ni de fermeture", (_nom, etat) => {
    const { appels } = lancer("reprise", {
      runs: [annulee(11, "a"), annulee(12, "b")],
      attente: [
        { number: 101, draft: false, sha: "a", ...etat },
        { number: 102, draft: false, sha: "b" },
      ],
    });
    expect(appels).not.toContain("run rerun 11");
    expect(appels).toContain(retrait(101));
    expect(appels).toContain("pr comment 101 -R o/r --body En conflit avec main");
    expect(appels).not.toContain("pr close");
    expect(appels).toContain("run rerun 12");
  });

  it("conflit, label impossible à retirer : pas de commentaire (il se répéterait)", () => {
    const { appels } = lancer("reprise", {
      runs: [annulee(11, "a")],
      attente: [{ number: 101, draft: false, sha: "a", mergeable: false }],
      echecs: [retrait(101)],
    });
    expect(appels).not.toContain("pr comment");
  });

  it("état de fusion jamais calculé : la PR est relancée", () => {
    const { appels } = lancer("reprise", {
      runs: [annulee(11, "a")],
      attente: [{ number: 101, draft: false, sha: "a", mergeable: null, etat: "unknown" }],
    });
    expect(appels).toContain("run rerun 11");
  });

  it("plafond atteint : rien n'est relancé", () => {
    const { appels } = lancer("reprise", {
      runs: [run(1, LOURDE), run(2, LOURDE), run(3, LOURDE), run(4, LOURDE), annulee(11, "a")],
      attente: [{ number: 101, draft: false, sha: "a" }],
    });
    expect(appels).not.toContain("run rerun");
  });

  it("aucune PR en attente : un seul appel API", () => {
    const { appels } = lancer("reprise", { runs: [run(1, LOURDE)] });
    expect(appels.trim().split("\n")).toHaveLength(1);
  });
});
