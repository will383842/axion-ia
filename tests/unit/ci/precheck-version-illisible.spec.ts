/**
 * `precheck` de `deploy-coolify.yml` : la garde « une seule migration par mise en ligne » n'est jamais
 * sautée en silence. Le script de l'étape est EXÉCUTÉ avec de faux `curl`, `gh` et `sleep`.
 *   · un 503 de maintenance (R16) porte `x-axion-build-sha` : la version est lue, la garde est jouée ;
 *   · version illisible sur `/fr` ET `/api/healthz` après 3 tours : REFUS (push, relance), pas un saut ;
 *   · sauf un push pendant un autre run : le build part, l'étape `garde` du job `deploy` tranche ;
 *   · le lancement manuel passe toujours.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const WF = readFileSync(".github/workflows/deploy-coolify.yml", "utf8");
const PRECHECK = WF.slice(WF.indexOf("\n  precheck:"), WF.indexOf("\n  build:"));
const SCRIPT = PRECHECK.split("        run: |\n")[1]!
  .split(/\n {0,8}\S/)[0]!
  .replace(/^ {10}/gm, "");

const PROD = "a".repeat(40);
const TETE = "b".repeat(40);

let dossier: string;
beforeEach(() => {
  dossier = mkdtempSync(path.join(tmpdir(), "precheck-"));
  mkdirSync(path.join(dossier, "bin"));
});
afterEach(() => rmSync(dossier, { recursive: true, force: true }));

interface Cas {
  /** Corps du faux `curl -I` ; `$url` est l'adresse demandée. */
  readonly tete?: string;
  readonly nouvelles?: number;
  /** Runs déjà en échec sur ce SHA, et combien portent l'étape « Refus rejouable ». */
  readonly echecs?: number;
  readonly rejouables?: number;
  /** Runs plus anciens encore en cours, dont le job `deploy` n'est pas terminé. */
  readonly enCours?: number;
  /** Travaux des runs en échec : le vrai filtre `--jq` du script leur est appliqué. */
  readonly jobs?: readonly object[];
  readonly env?: Record<string, string>;
}

function jouer({
  tete = `echo "x-axion-build-sha: ${PROD}"`,
  nouvelles = 0,
  echecs = 0,
  rejouables = 0,
  enCours = 0,
  jobs,
  env = {},
}: Cas = {}) {
  const migrations = Array.from({ length: nouvelles }, (_, i) => `echo m${i + 1}`).join("; ");
  const ids = (n: number, debut: number) =>
    Array.from({ length: n }, (_, i) => `echo ${debut + i}`).join("; ") || ":";
  const faux = {
    curl: `for a in "$@"; do case "$a" in https://*) url="$a" ;; esac; done
echo "$url" >> "${dossier}/appels"
case "$url" in *deploy-notify) exit 0 ;; esac
case " $* " in *" -f"*) echec=22 ;; *) echec=0 ;; esac
${tete}`,
    gh: `case "$*" in
  *deploy-coolify.yml/runs*event=push*) ${ids(echecs, 1)} ;;
  *deploy-coolify.yml/runs*event=schedule*) : ;;
  *deploy-coolify.yml/runs*"| length"*) echo ${enCours} ;;
  *deploy-coolify.yml/runs*) ${ids(enCours, 9001)} ;;
  *actions/runs/900*/jobs*) echo 0 ;;
${jobs ? `  *actions/runs/*/jobs*) jq "\${@: -1}" < "${dossier}/jobs.json" ;;` : ""}
  *actions/runs/*/jobs*) n="$*"; n="\${n#*actions/runs/}"; [ "\${n%%/*}" -le ${rejouables} ] && echo true || echo false ;;
  *"/commits/"*) echo "${PROD}" ;;
  *"${TETE}:prisma"*) echo m0; ${migrations || ":"} ;;
  *"${PROD}:prisma"*) echo m0 ;;
  *) exit 1 ;;
esac`,
    sleep: ":",
  };
  for (const [nom, corps] of Object.entries(faux)) {
    const f = path.join(dossier, "bin", nom);
    writeFileSync(f, `#!/bin/bash\n${corps}\n`);
    chmodSync(f, 0o755);
  }
  if (jobs) writeFileSync(path.join(dossier, "jobs.json"), JSON.stringify({ jobs }));
  const sortie = path.join(dossier, "sortie");
  writeFileSync(sortie, "");
  writeFileSync(path.join(dossier, "appels"), "");
  const r = spawnSync("bash", ["-e", "-c", SCRIPT], {
    encoding: "utf8",
    env: {
      NODE_ENV: "test",
      PATH: `${path.join(dossier, "bin")}:${process.env["PATH"]}`,
      GITHUB_OUTPUT: sortie,
      GITHUB_SERVER_URL: "https://github.com",
      EVENT: "push",
      RELANCE: "",
      SHA: TETE,
      REPO: "org/depot",
      RUN_ID: "10",
      REVALIDATE_SECRET: "secret-factice",
      ...env,
    },
  });
  return {
    code: r.status,
    journal: r.stdout + r.stderr,
    // La sortie `alerte` (envoyée par le job `alerte_blocage`) est lue à part.
    sortie: readFileSync(sortie, "utf8")
      .replace(/^alerte=.*\n/m, "")
      .trim(),
    alerte: /^alerte=(.*)$/m.exec(readFileSync(sortie, "utf8"))?.[1] ?? "",
    appels: readFileSync(path.join(dossier, "appels"), "utf8"),
  };
}

const MUET = "exit 6";

describe("precheck : version en ligne lisible", () => {
  it("cas normal : une migration passe, au premier essai", () => {
    const r = jouer({ nouvelles: 1 });
    expect([r.code, r.sortie]).toEqual([0, "go=true"]);
    expect(r.appels.trim().split("\n")).toHaveLength(1);
  });

  it("deux migrations : refus", () => {
    const r = jouer({ nouvelles: 2 });
    expect([r.code, r.sortie]).toEqual([1, "go=false"]);
  });

  it("503 de maintenance : la version est lue quand même, deux migrations sont refusées", () => {
    const tete = `printf 'HTTP/2 503\\r\\nx-axion-build-sha: ${PROD}\\r\\n'; exit $echec`;
    expect(jouer({ tete, nouvelles: 2 }).code).toBe(1);
    expect(jouer({ tete, nouvelles: 1 }).sortie).toBe("go=true");
  });

  it("`/fr` muet, `/api/healthz` répond : la garde est jouée", () => {
    const tete = `case "$url" in */api/healthz) echo "x-axion-build-sha: ${PROD}" ;; *) exit 28 ;; esac`;
    expect(jouer({ tete, nouvelles: 2 }).code).toBe(1);
    expect(jouer({ tete, nouvelles: 1 }).sortie).toBe("go=true");
  });
});

describe("precheck : `/fr` est lu hors du cache Cloudflare", () => {
  it("cache qui répond à la place d'un site en panne : la version reste illisible", () => {
    const tete = `case "$url" in *"?z="*|*/api/healthz) exit 6 ;; *) echo "x-axion-build-sha: ${PROD}" ;; esac`;
    const r = jouer({ tete, env: { EVENT: "schedule" } });
    expect([r.code, r.sortie]).toEqual([0, "go=false"]);
    expect(r.appels).toMatch(/\/fr\?z=\d+\n/);
  });
});

describe("precheck : version en ligne illisible", () => {
  it.each([
    ["push", {}],
    ["relance", { EVENT: "workflow_dispatch", RELANCE: "true" }],
  ])("%s : refus net et alerte, jamais « garde sautée »", (_nom, env) => {
    const r = jouer({ tete: MUET, nouvelles: 2, env });
    expect([r.code, r.sortie]).toEqual([1, "refus=illisible\ngo=false"]);
    expect(r.journal).toContain("::error::");
    expect(r.journal).toContain("gh workflow run deploy-coolify.yml");
    expect(JSON.parse(r.alerte)).toMatchObject({ success: false, actor: "precheck" });
    expect(r.alerte).not.toContain("secret-factice");
    expect(r.journal).not.toContain("secret-factice");
  });

  it("push pendant un autre run : le build part sans alerte, la garde du job deploy tranchera", () => {
    const r = jouer({ tete: MUET, nouvelles: 2, enCours: 1 });
    expect([r.code, r.sortie]).toEqual([0, "go=true"]);
    expect(r.journal).toContain("::warning::Version en ligne illisible");
    expect(r.alerte).toBe("");
  });

  it("relance pendant un autre run : sautée, sans échec", () => {
    const env = { EVENT: "workflow_dispatch", RELANCE: "true" };
    const r = jouer({ tete: MUET, enCours: 1, env });
    expect([r.code, r.sortie]).toEqual([0, "go=false"]);
  });

  it("reprises bornées : 3 refus rejouables au plus par commit", () => {
    const planifie = { EVENT: "schedule" };
    expect(jouer({ echecs: 3, rejouables: 3, env: planifie }).sortie).toBe("go=true");
    expect(jouer({ echecs: 4, rejouables: 4, env: planifie }).sortie).toBe("go=false");
  });

  it("un refus « illisible » passé ne condamne pas le commit : il part dès que le site répond", () => {
    const planifie = { EVENT: "schedule" };
    expect(jouer({ echecs: 1, rejouables: 1, env: planifie }).sortie).toBe("go=true");
    // Un vrai échec du commit reste non rejoué, seul ou à côté d'un refus rejouable.
    expect(jouer({ echecs: 1, env: planifie }).sortie).toBe("go=false");
    expect(jouer({ echecs: 2, rejouables: 1, env: planifie }).sortie).toBe("go=false");
    // La garde « une seule migration » reste jouée au rejeu.
    expect(jouer({ echecs: 1, rejouables: 1, nouvelles: 2, env: planifie }).code).toBe(1);
  });

  it("le job d'alerte en échec ne condamne pas un commit refusé pour version illisible", () => {
    const refus = {
      name: "Créneau de mise en ligne",
      conclusion: "failure",
      steps: [
        { name: "Créneau", conclusion: "failure" },
        { name: "Refus rejouable (version en ligne illisible)", conclusion: "success" },
      ],
    };
    const alerte = { name: "Alerte de mise en ligne bloquée", conclusion: "failure", steps: [] };
    const env = { EVENT: "schedule" };
    expect(jouer({ echecs: 1, jobs: [refus, alerte], env }).sortie).toBe("go=true");
    // Un autre job en échec compte toujours.
    const build = { name: "Build & push image to GHCR", conclusion: "failure", steps: [] };
    expect(jouer({ echecs: 1, jobs: [refus, alerte, build], env }).sortie).toBe("go=false");
    expect(WF).toContain(`name: ${alerte.name}\n`);
  });

  it("l'étape marqueur existe, suit le seul refus illisible, et son nom est celui qui est lu", () => {
    const nom = "Refus rejouable (version en ligne illisible)";
    expect(PRECHECK.split(nom)).toHaveLength(3);
    expect(PRECHECK).toContain("failure() && steps.creneau.outputs.refus == 'illisible'");
    expect(PRECHECK.match(/refus=illisible/g)).toHaveLength(1);
  });

  it("un en-tête qui n'est pas un SHA est illisible et n'est pas recopié au journal", () => {
    const r = jouer({ tete: 'echo "x-axion-build-sha: ::set-output name=go::true"' });
    expect([r.code, r.sortie]).toEqual([1, "refus=illisible\ngo=false"]);
    expect(r.journal).not.toContain("set-output");
  });

  it("une panne passagère ne bloque pas : relu jusqu'à 3 fois", () => {
    const tete = `[ "$(wc -l < "${dossier}/appels")" -ge 5 ] || exit 6; echo "x-axion-build-sha: ${PROD}"`;
    expect(jouer({ tete, nouvelles: 1 }).sortie).toBe("go=true");
  });

  it("passage planifié : sauté sans échec ; lancement manuel : passe toujours", () => {
    const planifie = jouer({ tete: MUET, env: { EVENT: "schedule" } });
    expect([planifie.code, planifie.sortie]).toEqual([0, "go=false"]);
    const manuel = jouer({ tete: MUET, env: { EVENT: "workflow_dispatch" } });
    expect([manuel.code, manuel.sortie]).toEqual([0, "go=true"]);
  });
});
