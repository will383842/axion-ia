/**
 * L'étape `garde` du job `deploy` : ce qui part en ligne, et quand un lancement MANUEL passe
 * malgré tout (site en panne, comparaison GitHub illisible, redéploiement, retour arrière forcé).
 * Le VRAI script du workflow est exécuté, avec `curl`, `gh`, `docker` et `sleep` simulés.
 * Couvre aussi : `latest` jamais posé au build, la version servie vérifiée en fin de mise en ligne,
 * la reprise bornée après une panne passagère et la concurrence du `typecheck`.
 */

import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { texteJob } from "./_lire-workflow";

const WORKFLOW = readFileSync(join(process.cwd(), ".github/workflows/deploy-coolify.yml"), "utf8");

/** Le bloc `run:` d'une étape, désindenté. */
function script(nomEtape: string): string {
  const debut = WORKFLOW.indexOf(`      - name: ${nomEtape}`);
  expect(debut).toBeGreaterThan(0);
  const run = WORKFLOW.indexOf("        run: |\n", debut) + "        run: |\n".length;
  const lignes: string[] = [];
  for (const l of WORKFLOW.slice(run).split("\n")) {
    if (l !== "" && !l.startsWith("          ")) break;
    lignes.push(l.slice(10));
  }
  return lignes.join("\n");
}

const SIMULES: Record<string, string> = {
  curl: `case "$*" in
  *deploy-notify*) exit 0 ;;
esac
case "$*" in
  */api/healthz*) v="\${FAUSSE_PROD_HEALTHZ-$FAUSSE_PROD}" ;;
  *) v="$FAUSSE_PROD" ;;
esac
[ -n "$v" ] && printf 'x-axion-build-sha: %s\\r\\n' "$v"
exit 0`,
  gh: `echo "$*" >> "$TRACE_GH"
case "$2" in
  */compare/*) [ -n "$FAUX_STATUT" ] || exit 1; echo "$FAUX_STATUT" ;;
  */commits/*) echo "complet-prod" ;;
  */git/trees/*)
    if [ -n "$ARBRE_PANNES" ]; then
      [ "$(grep -c /git/trees/ "$TRACE_GH")" -le "$ARBRE_PANNES" ] && exit 1
    fi ;;&
  */git/trees/complet-prod:*) echo "m1" ;;
  */git/trees/*) printf '%s\\n' m1 $FAUSSES_MIGRATIONS ;;
esac`,
  // Le vrai `docker login --password-stdin` lit son entrée : sans cela, `printf | docker` peut être
  // coupé (code 141 sous `pipefail`) et le test échoue au hasard.
  docker: `case "$*" in *--password-stdin*) cat > /dev/null ;; esac
echo "$*" >> "$TRACE_DOCKER"`,
  sleep: `exit 0`,
};

const dossiers: string[] = [];
afterEach(() => {
  for (const d of dossiers.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Les appels attendus au caractère près : sens de la comparaison, image source et cible. */
const COMPARAISON = "api repos/o/r/compare/abcdef0123456789...1234567 --jq .status";
const RETAG =
  "buildx imagetools create -t ghcr.io/o/axion-ia:latest ghcr.io/o/axion-ia:sha-abcdef0";

const lignes = (f: string) =>
  existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean) : [];

interface Cas {
  lancement: "push" | "relance" | "manuel";
  prod?: string;
  statut?: string;
  forcer?: boolean;
  migrations?: string;
  ref?: string;
  /** En-tête servi par /api/healthz (par défaut : le même que /fr). */
  healthz?: string;
  /** Nombre de premières lectures d'arbre qui échouent. */
  arbrePannes?: number;
}

function simuler() {
  const d = mkdtempSync(join(tmpdir(), "garde-"));
  dossiers.push(d);
  for (const [nom, corps] of Object.entries(SIMULES)) {
    writeFileSync(join(d, nom), `#!/bin/bash\n${corps}\n`);
    chmodSync(join(d, nom), 0o755);
  }
  return d;
}

function garde(c: Cas) {
  const d = simuler();
  const sortie = join(d, "sortie");
  const resume = join(d, "resume");
  const trace = join(d, "trace-docker");
  const traceGh = join(d, "trace-gh");
  writeFileSync(sortie, "");
  writeFileSync(resume, "");
  const r = spawnSync("bash", ["-c", script("Garde avant mise en ligne")], {
    env: {
      ...process.env,
      PATH: `${d}:${process.env.PATH}`,
      EVENT: c.lancement === "push" ? "push" : "workflow_dispatch",
      RELANCE: c.lancement === "relance" ? "true" : "false",
      FORCER: c.forcer ? "true" : "false",
      SHA: "abcdef0123456789",
      REF: c.ref ?? "refs/heads/main",
      REPO: "o/r",
      RUN_ID: "1",
      IMAGE: "ghcr.io/o/axion-ia",
      GH_TOKEN: "faux",
      GITHUB_ACTOR: "robot",
      GITHUB_SERVER_URL: "https://example.invalid",
      GITHUB_OUTPUT: sortie,
      GITHUB_STEP_SUMMARY: resume,
      REVALIDATE_SECRET: "",
      FAUSSE_PROD: c.prod ?? "1234567",
      FAUX_STATUT: c.statut ?? "behind",
      FAUSSES_MIGRATIONS: c.migrations ?? "",
      ...(c.healthz === undefined ? {} : { FAUSSE_PROD_HEALTHZ: c.healthz }),
      ARBRE_PANNES: c.arbrePannes ? String(c.arbrePannes) : "",
      TRACE_DOCKER: trace,
      TRACE_GH: traceGh,
    },
    encoding: "utf8",
  });
  const comparaisons = lignes(traceGh).filter((l) => l.includes("/compare/"));
  for (const appel of comparaisons) expect(appel).toBe(COMPARAISON);
  const creations = lignes(trace).filter((l) => l.includes("imagetools create"));
  if (creations.length > 0) expect(creations).toEqual([RETAG]);
  return {
    code: r.status,
    saute: readFileSync(sortie, "utf8").includes("saute=true"),
    retague: creations.length > 0,
    compare: comparaisons.length > 0,
    panne: readFileSync(sortie, "utf8").includes("panne=passagere"),
    resume: readFileSync(resume, "utf8"),
    sortieStandard: r.stdout,
    lecturesArbre: lignes(traceGh).filter((l) => l.includes("/git/trees/")).length,
  };
}

const PART = { code: 0, saute: false, retague: true };
const SAUTE = { code: 0, saute: true, retague: false };
const BLOQUE = { code: 1, saute: false, retague: false };

describe("garde · cas ordinaire", () => {
  it.each(["push", "relance", "manuel"] as const)("%s : prod plus ancienne, on part", (l) => {
    expect(garde({ lancement: l })).toMatchObject({ ...PART, compare: true });
  });
});

describe("garde · prod muette ou comparaison illisible", () => {
  it.each(["push", "relance"] as const)("%s : bloqué, rien n'est retagué", (l) => {
    expect(garde({ lancement: l, prod: "" })).toMatchObject(BLOQUE);
    expect(garde({ lancement: l, statut: "" })).toMatchObject(BLOQUE);
  });

  it("manuel, prod muette : part, et le résumé dit que les migrations ne sont pas contrôlées", () => {
    const g = garde({ lancement: "manuel", prod: "", migrations: "m2 m3" });
    expect(g).toMatchObject(PART);
    expect(g.resume).toContain("Migrations NON contrôlées");
  });

  it("manuel, comparaison illisible : part avec avertissement", () => {
    const g = garde({ lancement: "manuel", statut: "" });
    expect(g).toMatchObject(PART);
    expect(g.resume).toContain("illisible");
  });
});

describe("garde · commit déjà servi ou plus ancien", () => {
  it.each(["push", "relance"] as const)("%s : identical et ahead sont sautés", (l) => {
    expect(garde({ lancement: l, statut: "identical" })).toMatchObject(SAUTE);
    expect(garde({ lancement: l, statut: "ahead" })).toMatchObject(SAUTE);
    // `forcer` n'a aucun effet sur un lancement automatique.
    expect(garde({ lancement: l, statut: "ahead", forcer: true })).toMatchObject(SAUTE);
  });

  it("manuel, identical : redéployé", () => {
    expect(garde({ lancement: "manuel", statut: "identical" })).toMatchObject(PART);
  });

  it("manuel, ahead : sauté sans `forcer`, part avec", () => {
    expect(garde({ lancement: "manuel", statut: "ahead" })).toMatchObject(SAUTE);
    const g = garde({ lancement: "manuel", statut: "ahead", forcer: true });
    expect(g).toMatchObject(PART);
    expect(g.resume).toContain("RETOUR ARRIÈRE");
  });

  it.each(["behind", "diverged", "identical", "ahead", ""])(
    "D1 · `forcer`, statut « %s » : `latest` est retagué sur le commit demandé",
    (statut) => {
      for (const ref of ["refs/tags/v1", "refs/heads/main"])
        expect(garde({ lancement: "manuel", ref, statut, forcer: true })).toMatchObject(PART);
    },
  );

  it("D1 · `forcer`, prod muette : `latest` est retagué (sinon l'image en panne repart)", () => {
    const ref = "refs/tags/v1";
    expect(garde({ lancement: "manuel", ref, prod: "", forcer: true })).toMatchObject(PART);
  });

  it.each([
    { statut: "behind" },
    { statut: "diverged" },
    { statut: "identical" },
    { statut: "" },
    { prod: "" },
  ])("D2 · manuel hors main sans `forcer` : échec avant tout envoi (%o)", (cas) => {
    const g = garde({ lancement: "manuel", ref: "refs/tags/v1", ...cas });
    expect(g).toMatchObject(BLOQUE);
    expect(g.panne).toBe(false);
    expect(g.sortieStandard).toMatch(/::error::refs\/tags\/v1 n'est pas main.*forcer=true/);
  });

  it("D2 · hors main sans `forcer`, commit plus ancien que la prod : sauté, comme avant", () => {
    const g = garde({ lancement: "manuel", ref: "refs/tags/v1", statut: "ahead" });
    expect(g).toMatchObject(SAUTE);
  });

  it("D2 · rien n'est envoyé à Coolify après l'échec de la garde", () => {
    const d = texteJob(WORKFLOW, "deploy");
    const post = d.slice(d.indexOf("- name: POST /api/v1/deploy"));
    expect(d.indexOf("- name: Garde avant")).toBeLessThan(d.indexOf("- name: POST /api/v1/deploy"));
    expect(post.slice(0, post.indexOf("run: |"))).not.toMatch(/always\(\)|failure\(\)|!cancelled/);
  });
});

describe("garde · D3 · secours /api/healthz", () => {
  it.each(["push", "relance", "manuel"] as const)("%s : /fr muet, healthz répond", (l) => {
    const g = garde({ lancement: l, prod: "", healthz: "1234567" });
    expect(g).toMatchObject({ ...PART, compare: true, panne: false });
  });

  it("le commit lu sur healthz compte : prod plus récente, sauté", () => {
    const g = garde({ lancement: "push", prod: "", healthz: "1234567", statut: "ahead" });
    expect(g).toMatchObject(SAUTE);
  });

  it("les deux muets : bloqué", () => {
    expect(garde({ lancement: "push", prod: "", healthz: "" })).toMatchObject(BLOQUE);
  });
});

describe("garde · D4 · arbre des migrations illisible", () => {
  it("toujours illisible : 3 essais, avertissement, et on part", () => {
    const g = garde({ lancement: "push", migrations: "m2 m3", arbrePannes: 99 });
    expect(g).toMatchObject(PART);
    expect(g.lecturesArbre).toBe(6);
    expect(g.sortieStandard).toContain("::warning::Arbre des migrations illisible");
    expect(g.resume).toContain("Migrations NON contrôlées");
  });

  it("panne passagère : relu, et le contrôle s'applique", () => {
    const g = garde({ lancement: "push", migrations: "m2 m3", arbrePannes: 2 });
    expect(g).toMatchObject(BLOQUE);
    expect(g.sortieStandard).not.toContain("Arbre des migrations illisible");
  });

  it("lisible : une seule lecture par arbre, aucun avertissement", () => {
    const g = garde({ lancement: "push" });
    expect(g.lecturesArbre).toBe(2);
    expect(g.sortieStandard).not.toContain("::warning::");
  });
});

describe("garde · une seule migration, prod lisible", () => {
  it.each(["push", "relance"] as const)("%s : deux nouvelles migrations = bloqué", (l) => {
    expect(garde({ lancement: l, migrations: "m2 m3" })).toMatchObject(BLOQUE);
    expect(garde({ lancement: l, migrations: "m2" })).toMatchObject(PART);
  });

  it("manuel : déblocage documenté, inchangé", () => {
    expect(garde({ lancement: "manuel", migrations: "m2 m3" })).toMatchObject(PART);
  });
});

describe("worker · un lot plus récent est-il en ligne ?", () => {
  function perime(statut: string, prod = "1234567", healthz = prod) {
    const d = simuler();
    const sortie = join(d, "sortie");
    const traceGh = join(d, "trace-gh");
    writeFileSync(sortie, "");
    const r = spawnSync("bash", ["-c", script("Un lot plus récent est-il déjà en ligne ?")], {
      env: {
        ...process.env,
        PATH: `${d}:${process.env.PATH}`,
        SHA: "abcdef0123456789",
        REPO: "o/r",
        GH_TOKEN: "faux",
        GITHUB_OUTPUT: sortie,
        FAUSSE_PROD: prod,
        FAUSSE_PROD_HEALTHZ: healthz,
        FAUX_STATUT: statut,
        TRACE_GH: traceGh,
      },
      encoding: "utf8",
    });
    expect(r.status).toBe(0);
    expect(lignes(traceGh)).toEqual(prod || healthz ? [COMPARAISON] : []);
    return readFileSync(sortie, "utf8").includes("saute=true");
  }

  it("compare `SHA...prod` : `ahead` = la prod est plus récente, worker sauté", () => {
    expect(perime("ahead")).toBe(true);
    expect(perime("behind")).toBe(false);
  });

  it("`/fr` muet : la version est lue sur healthz ; les deux muets : le worker part", () => {
    expect(perime("ahead", "", "1234567")).toBe(true);
    expect(perime("ahead", "", "")).toBe(false);
  });
});

describe("mise en ligne sautée : rien ne suit", () => {
  it("warm et indexnow ne partent pas", () => {
    expect(
      WORKFLOW.split("if: needs.deploy.result == 'success' && needs.deploy.outputs.saute != 'true'")
        .length - 1,
    ).toBe(2);
  });

  it("notify dit qu'un worker sauté n'a pas été redéployé", () => {
    expect(WORKFLOW).toContain("saute: ${{ steps.perime.outputs.saute }}");
    expect(WORKFLOW).toContain("WORKER_SAUTE: ${{ needs.deploy_worker.outputs.saute }}");
    expect(WORKFLOW).toContain("[worker non redéployé ici : lot suivant]");
  });
});

/** Texte d'un job du workflow, de son nom au job suivant. */
const job = (nom: string) => texteJob(WORKFLOW, nom);

describe("build · `latest` n'est posé que par le retag de la mise en ligne", () => {
  it("metadata-action n'ajoute jamais `latest` (défaut `auto` : posé sur une étiquette)", () => {
    const meta = /- name: Extract metadata[\s\S]*?(?=\n {6}- name: )/.exec(job("build"))?.[0] ?? "";
    expect(meta).toMatch(/\n {10}flavor: \|\n {12}latest=false\n/);
    expect(meta).not.toContain("value=latest");
  });

  it("le seul `:latest` écrit hors commentaire est le retag ; main garde ses étiquettes", () => {
    const code = WORKFLOW.split("\n").filter((l) => !l.trim().startsWith("#"));
    expect(
      code.filter((l) => l.includes(":latest")).every((l) => /imagetools|::notice::/.test(l)),
    ).toBe(true);
    for (const t of ["type=sha,prefix=sha-,format=short", "type=ref,event=branch"])
      expect(job("build")).toContain(t);
  });
});

describe("fin de mise en ligne · la version servie est le commit attendu", () => {
  const ETAPE = "Version servie après la mise en ligne";
  const SHA = "abcdef0123456789abcdef0123456789abcdef01";

  /**
   * `servis` : valeur de l'en-tête de `/fr` à chaque essai ; la dernière se répète.
   * `healthz` : valeur servie par `/api/healthz` (« - » : pas d'en-tête).
   */
  function verifier(servis: string[], healthz = "-") {
    const d = simuler();
    const compteur = join(d, "essais");
    writeFileSync(
      join(d, "curl"),
      `#!/bin/bash
case "$*" in
  */api/healthz*)
    [ "$HEALTHZ" != "-" ] && printf 'x-axion-build-sha: %s\\r\\n' "$HEALTHZ"
    exit 0 ;;
esac
echo x >> "$COMPTEUR"
read -ra S <<< "$SERVIS"
i=$(( $(wc -l < "$COMPTEUR") - 1 ))
[ "$i" -ge "\${#S[@]}" ] && i=$(( \${#S[@]} - 1 ))
[ "\${S[$i]}" != "-" ] && printf 'x-axion-build-sha: %s\\r\\n' "\${S[$i]}"
exit 0
`,
    );
    const r = spawnSync("bash", ["-c", script(ETAPE)], {
      env: {
        ...process.env,
        PATH: `${d}:${process.env.PATH}`,
        SHA,
        SERVIS: servis.join(" "),
        HEALTHZ: healthz,
        COMPTEUR: compteur,
      },
      encoding: "utf8",
    });
    return { code: r.status, essais: lignes(compteur).length };
  }

  it("bon commit : vert au premier essai", () => {
    expect(verifier([SHA])).toEqual({ code: 0, essais: 1 });
  });

  it("`/fr` muet, healthz sert le bon commit : vert au premier essai", () => {
    expect(verifier(["-"], SHA)).toEqual({ code: 0, essais: 1 });
  });

  it("`/fr` muet, healthz sert un autre commit : échec", () => {
    expect(verifier(["-"], "1234567").code).toBe(1);
  });

  it("`/fr` sert un autre commit : healthz ne le couvre pas", () => {
    expect(verifier(["1234567"], SHA).code).toBe(1);
  });

  it("redémarrage en cours : on réessaie, puis vert", () => {
    expect(verifier(["-", "1234567", SHA])).toEqual({ code: 0, essais: 3 });
  });

  it.each(["1234567", "-", "a", "dev"])("servi « %s » : échec après des essais bornés", (v) => {
    const g = verifier([v]);
    expect(g.code).toBe(1);
    expect(g.essais).toBeGreaterThan(3);
    expect(g.essais).toBeLessThanOrEqual(12);
  });

  it("jouée sauf lot sauté, ou hors main sans `forcer`, après l'attente et la purge", () => {
    const d = job("deploy");
    expect(d).toContain(
      `- name: ${ETAPE}\n        if: success() && steps.garde.outputs.saute != 'true' && (github.ref == 'refs/heads/main' || inputs.forcer == true)`,
    );
    expect(d.indexOf(ETAPE)).toBeGreaterThan(d.indexOf("- name: Purge Cloudflare"));
  });
});

describe("panne passagère · le commit n'est pas perdu", () => {
  const MARQUEUR = "Panne passagère : reprise permise";

  it("la garde signale la prod ou la comparaison illisible, et elles seules", () => {
    expect(garde({ lancement: "push", prod: "" }).panne).toBe(true);
    expect(garde({ lancement: "push", statut: "" }).panne).toBe(true);
    expect(garde({ lancement: "push", migrations: "m2 m3" }).panne).toBe(false);
    expect(garde({ lancement: "push" }).panne).toBe(false);
  });

  it("l'étape marqueur suit la garde et ne part que sur ce signal", () => {
    expect(job("deploy")).toContain(
      `- name: "${MARQUEUR}"\n        if: failure() && steps.garde.outputs.panne == 'passagere'`,
    );
  });

  const etape = (name: string, conclusion: string) => ({ name, conclusion });
  const GARDE = "Garde avant mise en ligne (prod, migrations, latest)";
  const runJobs = (
    marqueur: boolean,
    autres: { name: string; conclusion: string; steps: object[] }[] = [],
  ) => ({
    jobs: [
      {
        name: "Trigger Coolify deploy",
        conclusion: "failure",
        steps: [etape(GARDE, "failure"), etape(MARQUEUR, marqueur ? "success" : "skipped")],
      },
      ...autres,
    ],
  });
  const PANNE = runJobs(true);
  const VRAI = runJobs(false);

  /** Joue `precheck` (filet planifié) avec des runs en échec sur ce SHA. */
  function precheck(push: object[], schedule: object[] = []) {
    const d = simuler();
    const sortie = join(d, "sortie");
    writeFileSync(sortie, "");
    const tous = [...push, ...schedule];
    const liste = (debut: number, n: number) =>
      JSON.stringify({
        workflow_runs: Array.from({ length: n }, (_, i) => ({
          id: debut + i,
          conclusion: "failure",
        })),
      });
    writeFileSync(join(d, "push.json"), liste(1, push.length));
    writeFileSync(join(d, "schedule.json"), liste(1 + push.length, schedule.length));
    tous.forEach((j, i) => writeFileSync(join(d, `jobs-${i + 1}.json`), JSON.stringify(j)));
    writeFileSync(
      join(d, "gh"),
      `#!/bin/bash
url="$2"; filtre="$4"
case "$url" in
  *event=push*) f=push.json ;;
  *event=schedule*) f=schedule.json ;;
  */actions/runs/*/jobs*) id="\${url#*/actions/runs/}"; f="jobs-\${id%%/*}.json" ;;
  */actions/workflows/*) echo 0; exit 0 ;;
  *) exit 1 ;;
esac
exec jq -r "$filtre" "$FIXTURES/$f"
`,
    );
    const r = spawnSync("bash", ["-c", script("Bon créneau et quelque chose de nouveau ?")], {
      env: {
        ...process.env,
        PATH: `${d}:${process.env.PATH}`,
        EVENT: "schedule",
        SHA: "abcdef0123456789",
        REPO: "o/r",
        RUN_ID: "999",
        RELANCE: "",
        GH_TOKEN: "faux",
        REVALIDATE_SECRET: "",
        FAUSSE_PROD: "1234567",
        FIXTURES: d,
        GITHUB_OUTPUT: sortie,
      },
      encoding: "utf8",
    });
    expect(r.status).toBe(0);
    return readFileSync(sortie, "utf8").trim();
  }

  it("un échec de panne passagère ne bloque pas le cron", () => {
    expect(precheck([PANNE])).toBe("go=true");
  });

  it("reprises bornées : 3 au plus, tous déclencheurs confondus", () => {
    expect(precheck([PANNE], [PANNE, PANNE])).toBe("go=true");
    expect(precheck([PANNE], [PANNE, PANNE, PANNE])).toBe("go=false");
  });

  it("refus « version illisible » de precheck : repris si le marqueur a réussi, sinon compté", () => {
    const refus = (marqueur: string) => ({
      jobs: [
        {
          name: "Créneau de mise en ligne",
          conclusion: "failure",
          steps: [
            etape("Bon créneau et quelque chose de nouveau ?", "failure"),
            etape("Refus rejouable (version en ligne illisible)", marqueur),
          ],
        },
      ],
    });
    expect(precheck([refus("success")])).toBe("go=true");
    expect(precheck([refus("skipped")])).toBe("go=false");
    // Les deux sortes de panne partagent le même plafond.
    expect(precheck([PANNE, refus("success")], [PANNE])).toBe("go=true");
    expect(precheck([PANNE, refus("success")], [PANNE, refus("success")])).toBe("go=false");
  });

  it("tout autre échec compte toujours", () => {
    expect(precheck([VRAI])).toBe("go=false");
    expect(precheck([PANNE, VRAI])).toBe("go=false");
    const autreJob = runJobs(true, [{ name: "notify", conclusion: "failure", steps: [] }]);
    expect(precheck([autreJob])).toBe("go=false");
    const autreEtape = runJobs(true);
    autreEtape.jobs[0]!.steps.push(etape("POST /api/v1/deploy", "failure"));
    expect(precheck([autreEtape])).toBe("go=false");
  });

  it("jobs illisibles : l'échec compte", () => {
    expect(precheck([{ message: "Not Found" }])).toBe("go=false");
  });
});

describe("typecheck · jamais évincé par la fusion suivante", () => {
  it("aucune file sur le typecheck ; celle du build reste, sans annuler un build en cours", () => {
    // Deux files séparées s'évinçaient l'une sans l'autre : typecheck annulé en attente, build
    // terminé pour rien, `deploy` sauté (run 52287857406, 28/12/2026).
    expect(job("typecheck")).toContain("runs-on:");
    expect(job("typecheck")).not.toMatch(/^ {4}concurrency:/m);
    expect(job("build")).toMatch(
      /\n {4}concurrency:\n {6}group: build-.*\n {6}cancel-in-progress: false\n(?! {6}queue)/,
    );
  });

  it("`deploy` attend toujours le typecheck", () => {
    expect(job("deploy")).toMatch(/^ {4}needs: \[build, typecheck\]$/m);
  });
});

describe("runbook R10 · le retour arrière n'est pas écrasé par le passage suivant", () => {
  it("désactiver le workflow, puis le réactiver après le revert sur main", () => {
    const r10 = readFileSync(
      join(process.cwd(), "docs/runbooks/R10-coolify-deploy-fail.md"),
      "utf8",
    );
    const retour = r10.slice(r10.indexOf("## Rollback"), r10.indexOf("## Escalation"));
    expect(retour).toMatch(
      /gh workflow disable deploy-coolify\.yml[\s\S]*revert[\s\S]*gh workflow enable deploy-coolify\.yml/,
    );
  });
});
