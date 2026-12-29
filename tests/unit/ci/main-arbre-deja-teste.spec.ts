/**
 * Le job `deja-teste` de `main-tests-unitaires.yml` est EXÉCUTÉ avec un faux `gh` : on ne saute la
 * suite que si l'ARBRE du commit de main est celui qu'ont testé les cinq morceaux de couverture,
 * tous lancés et réussis. Tout doute = on teste.
 */
import { describe, expect, it } from "vitest";

import { TOTAL } from "../../../scripts/ci/couverture-morceaux.mjs";
import { jouer, scriptDeLEtape, type Route } from "./_faux-gh";
import { codeYaml, corpsDuJob } from "./lire-un-workflow";

const [MAIN, TETE, FUSION, ARBRE, AUTRE] = ["a", "b", "c", "d", "e"].map((c) => c.repeat(40));
const ETAPE = "Vitest (with coverage) — morceau";

const morceau = (n: number) => ({
  id: 10 + n,
  name: `Gate A · couverture (morceau ${n}/${TOTAL})`,
  conclusion: "success",
  steps: [{ name: ETAPE, conclusion: "success" }],
});
const VERDICT = { id: 1, name: "Gate A · couverture", conclusion: "success", steps: [] };
const MORCEAUX = Array.from({ length: TOTAL }, (_, i) => morceau(i + 1));
const CI_FINIE = { workflow_runs: [{ id: 77, status: "completed" }] };
const CI_EN_COURS = { workflow_runs: [{ id: 77, status: "in_progress" }] };
const journal = (sha: string) =>
  [
    "2026-12-27T19:31:40Z [command]/usr/bin/git log -1 --format=%H",
    `2026-12-27T19:31:40Z ${sha}`,
    // Ce qu'un test pourrait écrire ensuite ne compte pas : seul le premier `git log -1` est lu.
    "2026-12-27T19:40:00Z [command]/usr/bin/git log -1 --format=%H",
    `2026-12-27T19:40:00Z ${MAIN}`,
    // Un vrai journal est en couleurs : gh le refuse sans `--allow-escape-sequences`.
    "2026-12-27T19:41:00Z \x1b[32mok\x1b[39m",
    "",
  ].join("\r\n");

function joue(o: {
  jobs?: unknown[] | null;
  arbreTeste?: string | undefined;
  journal?: unknown;
  /** Commit lu dans le journal du seul morceau 3. */
  commitDuMorceau3?: string;
  verts?: unknown;
  event?: string;
  /** Réponse de la liste des CI de la PR (défaut : une CI terminée). */
  runs?: unknown;
}) {
  const routes: Route[] = [
    ["main-tests-unitaires\\.yml/runs", o.verts === undefined ? { total_count: 0 } : o.verts],
    [`git/commits/${MAIN}`, { tree: { sha: ARBRE } }],
    [`git/commits/${FUSION}`, { tree: { sha: o.arbreTeste ?? ARBRE } }],
    [`commits/${MAIN}/pulls`, [{ head: { sha: TETE } }]],
    ["ci\\.yml/runs\\?head_sha=", o.runs ?? CI_FINIE],
    ["runs/77/jobs", o.jobs === null ? null : { jobs: o.jobs ?? [VERDICT, ...MORCEAUX] }],
    // CI 79 : cinq morceaux verts, mais journaux illisibles.
    ["runs/79/jobs", { jobs: [VERDICT, ...MORCEAUX.map((m) => ({ ...m, id: m.id + 900 }))] }],
    ["jobs/9\\d\\d/logs", null],
    [`git/commits/${AUTRE}`, { tree: { sha: AUTRE } }],
    ["jobs/13/logs", journal(o.commitDuMorceau3 ?? FUSION!)],
    ["jobs/\\d+/logs", o.journal === undefined ? journal(FUSION!) : o.journal],
  ];
  const script = scriptDeLEtape(
    "main-tests-unitaires.yml",
    "deja-teste",
    "Chercher un passage vert sur ce commit, ou une couverture verte sur le même arbre",
  );
  return jouer(script, routes, {
    GITHUB_REPOSITORY: "o/r",
    GITHUB_SERVER_URL: "https://github.com",
    GITHUB_SHA: MAIN!,
    GITHUB_EVENT_NAME: o.event ?? "push",
    PAUSE_RELECTURE_S: "0",
  });
}

const avec = (n: number, change: object) => [
  VERDICT,
  ...MORCEAUX.map((m, i) => (i === n ? { ...m, ...change } : m)),
];

describe("deja-teste : la preuve par l'arbre", () => {
  it("arbre identique, cinq morceaux verts : on saute, avec le lien du run au résumé", () => {
    const r = joue({});
    expect(r.code, r.journal).toBe(0);
    expect(r.sorties.a_tester).toBe("false");
    expect(r.resume).toContain("https://github.com/o/r/actions/runs/77");
    expect(r.appels.filter((a) => a.includes("/logs"))).toHaveLength(TOTAL);
  });

  const doutes: [string, Parameters<typeof joue>[0]][] = [
    ["arbre différent", { arbreTeste: AUTRE }],
    [
      "couverture sautée (PR légère ou documents seulement)",
      {
        jobs: [
          VERDICT,
          {
            id: 3,
            name: "Gate A · couverture (morceau ${{ matrix.shard }}/5)",
            conclusion: "skipped",
          },
          { id: 4, name: "Tests unitaires ciblés (PR pages)", conclusion: "success" },
        ],
      },
    ],
    ["un morceau rouge", { jobs: avec(2, { conclusion: "failure" }) }],
    ["un morceau absent", { jobs: [VERDICT, ...MORCEAUX.slice(1)] }],
    [
      "un morceau vert dont l'étape Vitest a été sautée",
      { jobs: avec(0, { steps: [{ name: ETAPE, conclusion: "skipped" }] }) },
    ],
    [
      "verdict « Gate A · couverture » rouge",
      { jobs: [{ ...VERDICT, conclusion: "failure" }, ...MORCEAUX] },
    ],
    ["API des jobs muette", { jobs: null }],
    ["journal indisponible (expiré)", { journal: null }],
    ["journal sans checkout lisible", { journal: "rien\n" }],
    ["le morceau 3 a testé un autre commit, d'un autre arbre", { commitDuMorceau3: AUTRE! }],
    ["journal coupé en route (délai dépassé)", { journal: { coupe: journal(FUSION!) } }],
  ];
  it.each(doutes)("%s : on teste", (_nom, cas) => {
    const r = joue(cas);
    expect(r.code, r.journal).toBe(0);
    expect(r.sorties.a_tester).toBe("true");
    expect(r.resume).toBe("");
  });

  const lecturesDesRuns = (r: ReturnType<typeof joue>) =>
    r.appels.filter((a) => a.includes("ci.yml/runs")).length;

  it("CI absente de la liste, puis présente : relu, et on saute", () => {
    const r = joue({ runs: { successives: [{ workflow_runs: [] }, CI_FINIE] } });
    expect(r.code, r.journal).toBe(0);
    expect(r.sorties.a_tester).toBe("false");
    expect(lecturesDesRuns(r)).toBe(2);
  });

  it("CI encore dite en cours, mais cinq morceaux et verdict verts : on saute dès la première lecture", () => {
    const r = joue({ runs: CI_EN_COURS });
    expect(r.code, r.journal).toBe(0);
    expect(r.sorties.a_tester).toBe("false");
    expect(lecturesDesRuns(r)).toBe(1);
  });

  it.each([
    ["un morceau pas fini", avec(2, { conclusion: null })],
    ["verdict pas rendu", [{ ...VERDICT, conclusion: null }, ...MORCEAUX]],
  ])("CI en cours, %s : trois lectures, la raison au journal, et on teste", (_nom, jobs) => {
    const r = joue({ runs: CI_EN_COURS, jobs });
    expect(r.code, r.journal).toBe(0);
    expect(r.sorties.a_tester).toBe("true");
    expect(lecturesDesRuns(r)).toBe(3);
    expect(r.journal).toContain("Essai 3/3 : CI 77 : cinq morceaux verts non constatés");
  });

  it("arbre lu et différent : réponse sûre, une seule lecture", () => {
    const r = joue({ arbreTeste: AUTRE });
    expect(r.sorties.a_tester).toBe("true");
    expect(lecturesDesRuns(r)).toBe(1);
  });

  it("arbre différent, puis une CI annulée et une illisible : chacune dit SA raison, l'arbre reste", () => {
    const autres = [78, 79].map((id) => ({ id, status: "completed" }));
    const r = joue({
      arbreTeste: AUTRE,
      runs: { workflow_runs: [...CI_FINIE.workflow_runs, ...autres] },
    });
    expect(r.sorties.a_tester).toBe("true");
    expect(r.journal).toContain("CI 77 écartée : arbre différent (CI 77).");
    expect(r.journal).toContain("CI 78 : cinq morceaux verts non constatés");
    expect(r.journal).toMatch(/CI 79 écartée : journal du job 9\d\d illisible\./);
    expect(r.journal).toContain("Essai 1/3 : arbre différent (CI 77).");
  });

  it.each(["schedule", "workflow_dispatch"])(
    "%s : règle d'avant, aucune preuve par l'arbre",
    (event) => {
      const r = joue({ event });
      expect(r.sorties.a_tester).toBe("true");
      expect(r.appels).toHaveLength(1);
    },
  );

  it("commit déjà testé vert : saute sans chercher ; API muette : continue vers la preuve", () => {
    const deja = joue({ verts: { total_count: 1 }, event: "schedule" });
    expect(deja.sorties.a_tester).toBe("false");
    expect(joue({ verts: null, event: "schedule" }).sorties.a_tester).toBe("true");
  });

  it("chaque appel `gh api` est borné par `timeout 30`", () => {
    const job =
      corpsDuJob(codeYaml(".github/workflows/main-tests-unitaires.yml"), "deja-teste") ?? "";
    const appels = job.match(/\bgh api\b/g) ?? [];
    expect(appels.length).toBeGreaterThan(0);
    expect(job.match(/\btimeout 30 gh api\b/g)).toHaveLength(appels.length);
  });

  it("`deja-teste` en échec ou expiré : les morceaux tournent quand même", () => {
    const job = corpsDuJob(codeYaml(".github/workflows/main-tests-unitaires.yml"), "morceau") ?? "";
    expect(job).toContain(
      "if: ${{ !cancelled() && github.ref == 'refs/heads/main' && needs.deja-teste.outputs.a_tester != 'false' }}",
    );
  });

  it("le job lit sans rien écrire, et le nom d'étape exigé est bien celui de ci.yml", () => {
    const job =
      corpsDuJob(codeYaml(".github/workflows/main-tests-unitaires.yml"), "deja-teste") ?? "";
    expect(job).toContain("contents: read");
    expect(job).toContain("pull-requests: read");
    const ci = corpsDuJob(codeYaml(".github/workflows/ci.yml"), "gate-a-couverture-morceau") ?? "";
    expect(ci).toContain(`- name: ${ETAPE}`);
    // Le checkout par défaut (commit de fusion) : un `ref:` ferait tester un autre arbre.
    expect(ci).not.toMatch(/\n\s+ref:/);
  });
});
