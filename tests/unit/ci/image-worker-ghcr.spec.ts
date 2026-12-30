/**
 * Image du worker bâtie sur GitHub (GHCR), et de quoi la faire tirer par Coolify. SANS effet en
 * production tant que la bascule n'est pas faite (réglage Coolify + variable `WORKER_PAR_IMAGE`).
 *
 * Verrouille :
 *   · `build_worker` : à côté du build du site, sans groupe de concurrence, sans secret de build,
 *     sans appel à Coolify, et aucune de ses étapes ne met le run en échec ;
 *   · `worker-latest` n'est posé qu'une fois, dans `deploy`, après le site `finished`, jamais dans
 *     la garde, jamais bloquant pour le site ;
 *   · l'image porte son commit (`AXION_IMAGE_SHA`) ;
 *   · `Dockerfile.worker-pull` ne fait que tirer l'image, avec le même HEALTHCHECK ;
 *   · `Dockerfile.coolify-pull` (site) fait de même avec le HEALTHCHECK du `Dockerfile` ;
 *   · la bascule est manuelle, en essai par défaut, et ne peut pas viser le site ;
 *   · sans `WORKER_PAR_IMAGE`, la mise en ligne se comporte comme avant.
 */

import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { scriptEtape, texteJob } from "./_lire-workflow";

const lire = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const WORKFLOW = lire(".github/workflows/deploy-coolify.yml");
const sansCommentaires = (t: string) =>
  t
    .split("\n")
    .filter((l) => !l.trim().startsWith("#"))
    .join("\n");

const etapes = (job: string) => job.split(/\n(?= {6}- )/).slice(1);

describe("job build_worker", () => {
  const w = sansCommentaires(texteJob(WORKFLOW, "build_worker"));

  it("part avec le créneau, sans concurrence, et aucun job ne l'attend", () => {
    expect(w).toContain("\n    needs: precheck\n");
    expect(w).toContain("if: needs.precheck.outputs.go == 'true'");
    expect(w).not.toContain("concurrency:");
    expect(w).toContain("timeout-minutes: 25");
    expect(sansCommentaires(WORKFLOW)).not.toMatch(/needs:.*build_worker/);
  });

  it("bâtit Dockerfile.worker sans secret de build ni appel à Coolify", () => {
    expect(w).toContain("file: ./Dockerfile.worker");
    expect(w).toContain("BUILD_SHA=${{ github.sha }}");
    expect(w).toContain("axion-ia:worker-sha-${GITHUB_SHA:0:7}");
    expect(w).not.toMatch(/\n\s+secrets:/);
    expect([...w.matchAll(/secrets\.([A-Z_]+)/g)].map((m) => m[1])).toEqual(["GITHUB_TOKEN"]);
    expect(w).not.toContain("/api/v1/");
    expect(w).not.toContain("COOLIFY");
    expect(w).not.toContain(":latest");
  });

  it("aucune étape faillible ne met le job en échec (`precheck` compte les jobs rouges)", () => {
    const faillibles = etapes(w).filter((e) => /\n?\s+uses:/.test(e));
    expect(faillibles).toHaveLength(5);
    for (const e of faillibles) expect(e).toContain("continue-on-error: true");
    // « Bon commit » sort en 1 exprès : sans la tolérance, le job rougirait.
    const bonCommit = etapes(w).find((e) => e.includes("id: commit\n")) ?? "";
    expect(bonCommit).toContain("continue-on-error: true");
    // La construction est bornée AVANT le job : un délai du job, lui, le mettrait en échec.
    const construire = etapes(w).find((e) => e.includes("id: image")) ?? "";
    expect(construire).toMatch(/timeout-minutes: 15/);
  });
});

describe("worker-latest (job deploy)", () => {
  const d = texteJob(WORKFLOW, "deploy");
  const retag = 'docker buildx imagetools create -t "${IMAGE}:worker-latest" "${source}"';
  const etape = etapes(d).find((e) => e.includes("id: worker_latest")) ?? "";

  it("posé une seule fois, hors de la garde, après le site `finished`", () => {
    expect(sansCommentaires(WORKFLOW).split(retag).length - 1).toBe(1);
    expect(etape).toContain(retag);
    expect(d.indexOf("id: worker_latest")).toBeGreaterThan(d.indexOf("id: attente_site"));
    expect(d.indexOf("id: worker_latest")).toBeGreaterThan(d.indexOf("Purge Cloudflare cache"));
    expect(etape).toContain("steps.attente_site.outputs.site_fini == 'true'");
    expect(etape).toContain("steps.garde.outputs.saute != 'true'");
    expect(d).toContain("worker_image: ${{ steps.worker_latest.outputs.etat }}");
  });

  it("jamais bloquant ; `inchangee` hors main ou en retour forcé, `absente` sans image", () => {
    expect(etape).toContain("continue-on-error: true");
    expect(etape).toContain("timeout-minutes: 2");
    expect(etape).toContain("etat=inchangee");
    expect(etape).toContain("etat=absente");
    expect(etape).toContain('"${FORCER:-}" = "true"');
    expect(etape).not.toContain("exit 1");
  });

  it("aucune longue attente (elle retarderait le lot suivant), et seulement si le site sert ce commit", () => {
    expect(etape).not.toMatch(/\bseq\b/);
    const pauses = [...etape.matchAll(/\bsleep (\d+)/g)].map((m) => Number(m[1]));
    expect(pauses).toEqual([10, 5]);
    expect(etape).toContain("for lecture in 1 2 3; do");
    expect(etape).toContain("for essai in 1 2 3; do");
    expect(etape).toContain("x-axion-build-sha");
    expect(etape).toContain(`[[ "${"$"}{SHA}" == "${"$"}{servi}"* ]]`);
  });
});

describe("worker-latest : le vrai script de l'étape, `curl`, `docker` et `sleep` simulés", () => {
  const script = scriptEtape(
    texteJob(WORKFLOW, "deploy").replace(
      "      - name: Image du worker (worker-latest)\n        id: worker_latest\n",
      "      - id: worker_latest\n",
    ),
    "worker_latest",
  );
  const SHA = "0123456789abcdef0123456789abcdef01234567";
  const AUTRE = "fedcba9";
  const IMAGE = "ghcr.io/will383842/axion-ia";

  /**
   * `lectures[n]` : version servie à la (n+1)e lecture, "" pour aucune. Le numéro de lecture est
   * déduit des pauses de 10 s déjà faites.
   */
  const jouer = (lectures: [string, string, string], codeDocker = 0) => {
    const dir = mkdtempSync(join(tmpdir(), "worker-latest-"));
    try {
      const faux = (nom: string, corps: string) => {
        writeFileSync(join(dir, nom), `#!/usr/bin/env bash\n${corps}\n`);
        chmodSync(join(dir, nom), 0o755);
      };
      writeFileSync(join(dir, "lectures"), lectures.join("\n") + "\n");
      for (const f of ["pauses", "docker.log", "sortie"]) writeFileSync(join(dir, f), "");
      faux(
        "curl",
        `n=$(( $(grep -cx 10 "$FAUX/pauses") + 1 )); v=$(sed -n "\${n}p" "$FAUX/lectures")
printf 'HTTP/2 200\\r\\n'; [ -z "$v" ] || printf 'x-axion-build-sha: %s\\r\\n' "$v"`,
      );
      faux("docker", `echo "$*" >> "$FAUX/docker.log"; exit ${codeDocker}`);
      faux("sleep", `echo "$1" >> "$FAUX/pauses"`);
      execFileSync("bash", ["-e", "-c", script], {
        env: {
          ...process.env,
          PATH: `${dir}:${process.env.PATH}`,
          FAUX: dir,
          IMAGE,
          SHA,
          REF: "refs/heads/main",
          FORCER: "",
          GITHUB_OUTPUT: join(dir, "sortie"),
        },
      });
      const lignesDe = (f: string) =>
        readFileSync(join(dir, f), "utf8").split("\n").filter(Boolean);
      return {
        sortie: lignesDe("sortie"),
        docker: lignesDe("docker.log"),
        pauses: lignesDe("pauses").map(Number),
      };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  const court = SHA.slice(0, 7);
  const retag = `buildx imagetools create -t ${IMAGE}:worker-latest ${IMAGE}:worker-sha-${court}`;

  it("prête : le site sert ce commit, l'étiquette est posée", () => {
    expect(jouer([court, court, court])).toEqual({
      sortie: ["etat=prete"],
      docker: [retag],
      pauses: [],
    });
  });

  it("prête à la 3e lecture", () => {
    expect(jouer([AUTRE, "", court])).toEqual({
      sortie: ["etat=prete"],
      docker: [retag],
      pauses: [10, 10],
    });
  });

  it("illisible : aucune version lue, `docker` n'est pas appelé", () => {
    expect(jouer(["", "", ""])).toEqual({
      sortie: ["etat=illisible"],
      docker: [],
      pauses: [10, 10],
    });
  });

  it("autre commit servi : `docker` n'est pas appelé", () => {
    expect(jouer([AUTRE, AUTRE, AUTRE])).toEqual({
      sortie: ["etat=autre"],
      docker: [],
      pauses: [10, 10],
    });
  });

  it("image absente : trois essais, sans mettre l'étape en échec", () => {
    expect(jouer([court, court, court], 1)).toEqual({
      sortie: ["etat=absente"],
      docker: [retag, retag, retag],
      pauses: [5, 5],
    });
  });
});

describe("Dockerfile.worker", () => {
  it("porte le commit de l'image, vide quand Coolify bâtit depuis les sources", () => {
    const f = sansCommentaires(lire("Dockerfile.worker"));
    expect(f).toMatch(/^ARG BUILD_SHA$/m);
    expect(f).toContain("ENV AXION_IMAGE_SHA=${BUILD_SHA:-}");
    expect(f.indexOf("ENV AXION_IMAGE_SHA")).toBeGreaterThan(f.indexOf("AS runner"));
  });
});

const healthcheck = (f: string) => /^HEALTHCHECK .*\\\n.*$/m.exec(lire(f))?.[0];

describe("Dockerfile.coolify-pull", () => {
  const pull = sansCommentaires(lire("Dockerfile.coolify-pull"));

  it("tire `latest` et ne change rien d'autre à l'image", () => {
    expect(pull.match(/^FROM .*$/gm)).toEqual(["FROM ghcr.io/will383842/axion-ia:latest"]);
    const reste = pull.replace(/^HEALTHCHECK .*\\\n.*$/m, "");
    expect(reste).not.toMatch(/^\s*(RUN|ARG|ENV|USER|CMD|ENTRYPOINT|COPY|ADD|WORKDIR)\b/m);
  });

  it("recopie le HEALTHCHECK du site au caractère près", () => {
    expect(healthcheck("Dockerfile")).toContain("/api/healthz");
    expect(healthcheck("Dockerfile.coolify-pull")).toBe(healthcheck("Dockerfile"));
  });
});

describe("Dockerfile.worker-pull", () => {
  const pull = sansCommentaires(lire("Dockerfile.worker-pull"));

  it("tire `worker-latest` et ne change rien d'autre à l'image", () => {
    expect(pull.match(/^FROM .*$/gm)).toEqual(["FROM ghcr.io/will383842/axion-ia:worker-latest"]);
    // Hors HEALTHCHECK (et sa ligne de suite `CMD`, qui n'est pas une instruction).
    const reste = pull.replace(/^HEALTHCHECK .*\\\n.*$/m, "");
    expect(reste).not.toMatch(/^\s*(RUN|ARG|ENV|USER|CMD|ENTRYPOINT|COPY|ADD|WORKDIR)\b/m);
  });

  it("recopie le HEALTHCHECK au caractère près", () => {
    expect(healthcheck("Dockerfile.worker")).toContain("pgrep");
    expect(healthcheck("Dockerfile.worker-pull")).toBe(healthcheck("Dockerfile.worker"));
  });
});

describe("coolify-worker-source-image.yml", () => {
  const b = sansCommentaires(lire(".github/workflows/coolify-worker-source-image.yml"));

  it("manuel seulement, essai par défaut, sans droit GitHub, dans la file des mises en ligne", () => {
    const on = b.slice(b.indexOf("\non:\n"), b.indexOf("\npermissions:"));
    expect(on.match(/^ {2}\S+:/gm)).toEqual(["  workflow_dispatch:"]);
    expect(on).toMatch(/appliquer:\n(?: {8}.*\n)*? {8}default: false\n/);
    expect(b).toContain("\npermissions: {}\n");
    expect(b).toMatch(/group: deploy-coolify\n\s+cancel-in-progress: false\n\s+queue: max\n/);
  });

  it("refuse le site, et ne lance aucun déploiement", () => {
    const controles = b.indexOf('"${COOLIFY_WORKER_APP_UUID}" = "${COOLIFY_APP_UUID}"');
    expect(controles).toBeGreaterThan(0);
    expect(controles).toBeLessThan(b.indexOf("-X PATCH"));
    expect(b).toContain('"${CONFIRMATION}" != "BASCULER"');
    expect(b).not.toContain("/api/v1/deploy?");
    expect(b).not.toMatch(/\/api\/v1\/deploy"/);
    expect(b).not.toMatch(/-X POST/);
    // Le seul identifiant d'application écrit est celui du worker.
    expect(b).toContain('api="${COOLIFY_URL}/api/v1/applications/${COOLIFY_WORKER_APP_UUID}"');
    expect(b.match(/-X PATCH/g)).toHaveLength(1);
  });
});

describe("coolify-worker-source-image.yml › réponse de l'API et auto-déploiement", () => {
  const b = sansCommentaires(lire(".github/workflows/coolify-worker-source-image.yml"));
  // Une commande = une ligne logique (continuations recollées).
  const lignes = b.replace(/\\\n\s*/g, " ").split("\n");

  it("aucune réponse entière de l'API Coolify n'est affichée", () => {
    const appels = lignes.filter((l) => /\bcurl\b/.test(l));
    expect(appels).toHaveLength(3);
    for (const l of appels) {
      // Permis : corps jeté, gardé dans une variable, ou filtré par `jq` vers des champs nommés.
      const jete = l.includes("-o /dev/null");
      const variable = /reponse=\$\(curl\b/.test(l);
      const filtre = /\|\s*jq -c '\{\s*$/.test(l);
      expect(jete || variable || filtre, l.trim()).toBe(true);
    }
    // La variable gardée ne sert qu'à compter les déploiements actifs.
    const usages = lignes.filter((l) => /\$\{?reponse\b/.test(l));
    expect(usages).toHaveLength(1);
    expect(usages[0]).toContain(`printf '%s' "\${reponse}" | jq -r`);
    // Le filtre ne reprend jamais l'objet entier.
    const filtre = /jq -c '(\{[\s\S]*?\})'/.exec(b)?.[1] ?? "";
    // Liste EXACTE des champs affichés : en ajouter un (`settings` entier…) est une décision.
    const champs = filtre
      .slice(1, -1)
      .split(",")
      .map((c) => c.trim().replace(/\s+/g, " "));
    expect(champs).toEqual([
      "build_pack",
      "dockerfile_location",
      "git_branch",
      "health_check_enabled",
      "custom_healthcheck_found",
      'auto: (if (.settings|type)=="object" then .settings.is_auto_deploy_enabled else "non exposé" end)',
    ]);
    expect(b.match(/\bjq -c\b/g)).toHaveLength(1);
    expect(b).not.toMatch(/\btee\b|set -[a-z]*x/);
  });

  it("`pull` : échec si l'auto-déploiement reste actif, avertissement s'il n'est pas exposé", () => {
    expect(b).toContain('case "$(jq -r .auto <<<"$apres")" in');
    expect(b).toMatch(/true\) echo "::error::[^\n]*exit 1 ;;/);
    expect(b).toMatch(/\*\) echo "::warning::[^\n]*non exposé/);
  });
});

describe("sans WORKER_PAR_IMAGE, rien ne change en production", () => {
  const w = texteJob(WORKFLOW, "deploy_worker");
  const prete = etapes(w).find((e) => e.includes("Image du worker prête")) ?? "";

  it("l'étape « Image du worker prête » ne s'exécute que variable posée", () => {
    expect(prete).toContain(
      "if: ${{ vars.WORKER_PAR_IMAGE == 'true' && steps.perime.outputs.saute != 'true' }}",
    );
    // La variable n'est lue nulle part ailleurs.
    expect(sansCommentaires(WORKFLOW).split("vars.WORKER_PAR_IMAGE").length - 1).toBe(1);
    expect(sansCommentaires(w).split("WORKER_PAR_IMAGE").length - 1).toBe(1);
  });

  it("elle est après `perime` et avant le POST du worker", () => {
    const i = w.indexOf("Image du worker prête");
    expect(i).toBeGreaterThan(w.indexOf("id: perime"));
    expect(i).toBeLessThan(w.indexOf("POST /api/v1/deploy (worker"));
  });

  it("aucun autre workflow ne change le fichier de construction du worker", () => {
    const dossier = join(process.cwd(), ".github", "workflows");
    const citent = readdirSync(dossier)
      .filter((f) =>
        sansCommentaires(lire(`.github/workflows/${f}`)).includes("Dockerfile.worker-pull"),
      )
      .sort();
    expect(citent).toEqual(["coolify-worker-source-image.yml", "worker-image.yml"]);
  });

  it("image prête ou inchangée : le POST suit ; absente ou inconnue : échec avant le POST", () => {
    const script = scriptEtape(
      prete.replace("      - name:", "      - id: prete\n        name:"),
      "prete",
    );
    const code = (ETAT: string) => {
      try {
        execFileSync("bash", ["-e", "-c", script], { env: { ...process.env, ETAT } });
        return 0;
      } catch (e) {
        return (e as { status: number }).status;
      }
    };
    expect(code("prete")).toBe(0);
    expect(code("inchangee")).toBe(0);
    expect(code("absente")).toBe(1);
    expect(code("")).toBe(1);
    expect(code("illisible")).toBe(1);
    expect(code("autre")).toBe(1);
    expect(prete).toContain("Site illisible");
    expect(prete).toContain("Image du worker absente");
    expect(prete).toContain("gh workflow run deploy-coolify.yml --ref main");
  });
});
