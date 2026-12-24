/**
 * Lot A (P-autonomie-3, P-autonomie-11) — les branches de l'équipe SEO sortent par un job à part.
 * L'agent n'a ni jeton d'écriture ni job qui en tient un ; ce qui sort est contrôlé (tout l'historique) avant
 * d'être poussé. Les scripts sont joués pour de vrai, sur de vrais dépôts git locaux.
 */
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { jobDeplie, lireBrut, scriptEtape } from "./_lire-workflow";

const YAML = lireBrut("seo-equipe-api.yml");
const SCRIPT = path.join(process.cwd(), "scripts/seo-equipe/pousser.sh");
const CONFINE = path.join(process.cwd(), "scripts/seo-equipe/agent-confine.sh");
const JOBS_AGENT = ["secours", "compte-a", "compte-b", "compte-c"] as const;
const TOUS = [...JOBS_AGENT, "preparation", "bilan", "confinement"];
const CLE_FACTICE = ["sk", "ant", "x".repeat(50)].join("-");
const JETON = "jeton-de-test-suffisamment-long-0123456789";

const dossiers: string[] = [];
afterAll(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** Identité posée par le workflow (étape « outils ») dans la copie de l'agent ; 77 = GITHUB_RUN_ID du banc. */
const EMAIL = "robot-seo-equipe-77-1@users.noreply.github.com";
const GIT_ENV = {
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null",
  GIT_AUTHOR_NAME: "robot-seo-equipe",
  GIT_AUTHOR_EMAIL: EMAIL,
  GIT_COMMITTER_NAME: "robot-seo-equipe",
  GIT_COMMITTER_EMAIL: EMAIL,
};
const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...GIT_ENV },
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

function ecrire(depot: string, fichier: string, texte: string) {
  mkdirSync(path.dirname(path.join(depot, fichier)), { recursive: true });
  writeFileSync(path.join(depot, fichier), texte);
}
function commit(depot: string, fichier: string, texte: string, message = "travail") {
  ecrire(depot, fichier, texte);
  git(depot, "add", "-A", "-f");
  git(depot, "commit", "-q", "--no-verify", "-m", message);
}

/** Dépôt distant, copie de travail du runner (au commit du run) et copie de l'agent. */
function banc() {
  const d = mkdtempSync(path.join(tmpdir(), "seo-poussee-"));
  dossiers.push(d);
  const distant = path.join(d, "github", "axion", "essai.git");
  const travail = path.join(d, "travail");
  const agent = path.join(d, "agent-home", "depot");
  const temp = path.join(d, "temp");
  for (const x of [distant, travail, temp, path.join(d, "agent-home")])
    mkdirSync(x, { recursive: true });
  git(distant, "init", "-q", "--bare", "-b", "main");
  git(travail, "init", "-q", "-b", "main");
  commit(travail, "src/a.ts", "export const a = 1;\n", "base");
  commit(travail, ".github/workflows/x.yml", "name: x\n", "base 2");
  git(travail, "push", "-q", distant, "main");
  const sha = git(travail, "rev-parse", "HEAD");
  git(d, "clone", "-q", travail, agent);
  const paquet = path.join(temp, "livraison.bundle");
  // Ce que `sortir` tire du dossier privé et que `recevoir` dépose (valeurs inventées).
  writeFileSync(
    path.join(temp, "termes-dossier.json"),
    '{"q":["formule magique inventée"],"n":[4321,17.25]}',
  );
  const env = {
    NODE_ENV: "test" as const,
    PATH: process.env.PATH!,
    HOME: d,
    RUNNER_TEMP: temp,
    GITHUB_WORKSPACE: travail,
    GITHUB_SHA: sha,
    GITHUB_RUN_ID: "77",
    GITHUB_SERVER_URL: `file://${path.join(d, "github")}`,
    GITHUB_REPOSITORY: "axion/essai",
    GITHUB_OUTPUT: path.join(temp, "out"),
    GITHUB_STEP_SUMMARY: path.join(temp, "resume"),
    A_BLANC: "false",
    POUSSEE: "true",
  };
  const jouer = (mode: string, plus: Record<string, string> = {}) => {
    const r = spawnSync("bash", [SCRIPT, mode], { encoding: "utf8", env: { ...env, ...plus } });
    return { code: r.status, texte: r.stdout + r.stderr };
  };
  const branche = (nom: string, depuis = sha) => git(agent, "checkout", "-q", "-B", nom, depuis);
  const emballer = () =>
    git(agent, "bundle", "create", paquet, "--branches=seo-equipe/*", `^${sha}`);
  /** Contrôle puis poussée, comme le job. */
  const livrer = (plus: Record<string, string> = {}) => {
    const c = jouer("controler", plus);
    const p =
      c.code === 0 ? jouer("pousser", { GH_TOKEN: "x", ...plus }) : { code: null, texte: "" };
    return { controle: c, poussee: p, texte: c.texte + p.texte };
  };
  const poussees = () =>
    git(distant, "for-each-ref", "--format=%(refname:lstrip=2)", "refs/heads/seo-equipe/")
      .split("\n")
      .filter(Boolean);
  return {
    d,
    distant,
    travail,
    agent,
    temp,
    sha,
    paquet,
    env,
    jouer,
    branche,
    emballer,
    livrer,
    poussees,
  };
}

describe("qui a le droit d'écrire", () => {
  it("aucun job qui lance l'agent n'a de droit ni de jeton d'écriture GitHub", () => {
    for (const nom of TOUS) {
      const job = jobDeplie(YAML, nom);
      expect(job, nom).not.toMatch(/:\s*write\b|write-all/);
      expect(job, nom).not.toMatch(/github\.token|secrets\.GITHUB_TOKEN|GH_TOKEN:/i);
      expect(job.match(/^ {4}permissions:/gm), nom).toHaveLength(1);
      expect(job, nom).toMatch(/permissions:\n\s+contents: read\b/);
    }
  });

  it("un seul droit d'écriture dans tout le workflow : `contents`, dans le job « pousser »", () => {
    const lignes = YAML.split("\n").filter((l) => /^\s*[a-z-]+:\s*write\b/.test(l));
    expect(lignes.map((l) => l.replace(/#.*/, "").trim())).toEqual(["contents: write"]);
    expect(jobDeplie(YAML, "pousser")).toMatch(/permissions:\n {6}contents: write/);
  });

  it("le job « pousser » ne lance ni agent, ni code de la branche, et ne tient aucune clé d'API", () => {
    const job = jobDeplie(YAML, "pousser").replace(/^\s*#.*$/gm, "");
    expect(job).not.toMatch(/ANTHROPIC|claude|agent-confine|sudo|PLAFOND|TELEGRAM/i);
    expect(job).toContain("persist-credentials: false");
    expect(job).toContain("ref: ${{ github.sha }}");
    expect(job).toContain("--ignore-scripts");
    expect(job).not.toMatch(/^\s+cache: /m);
    // Le jeton n'existe que dans la dernière étape, qui n'exécute que git.
    expect(job.match(/secrets\.GITHUB_TOKEN/g)).toHaveLength(1);
    expect(job.indexOf("secrets.GITHUB_TOKEN")).toBeGreaterThan(
      job.indexOf("pousser.sh controler"),
    );
    const script = readFileSync(SCRIPT, "utf8");
    const pousser = script.slice(script.indexOf("\npousser() {"));
    expect(pousser.slice(0, pousser.indexOf("\n}\n"))).not.toMatch(/\bnode\b|pnpm|checkout/);
    // Seule forme admise : un bail à attente VIDE, qui ne sait que créer la branche.
    expect(script).toContain('push -q "--force-with-lease=refs/heads/$b:" "$depot"');
    expect(script.replaceAll("--force-with-lease=refs/heads/$b:", "")).not.toMatch(
      /push[^\n]*(--force|-f\b| "?\+)/,
    );
    // L'étape qui tient le jeton ne reçoit rien des étapes qui ont lancé des dépendances (BASH_ENV, PATH).
    const etape = job.slice(job.indexOf("- name: Pousser les branches retenues"));
    expect(etape).toMatch(/shell: \/usr\/bin\/env -u BASH_ENV -u ENV [^\n]* PATH=\/usr\/sbin/);
  });

  it("éteint par défaut, jamais à blanc, réservé à main", () => {
    const job = jobDeplie(YAML, "pousser");
    const si = job.slice(job.indexOf("if: "), job.indexOf("runs-on:"));
    expect(si).toContain("vars.SEO_EQUIPE_POUSSEE == 'true'");
    expect(si).toContain("inputs.a_blanc != true");
    // Sans bac à sable, l'agent a le réseau ouvert : pas de poussée.
    expect(si).toContain("vars.SEO_EQUIPE_BAC_A_SABLE == 'true'");
    expect(si).toContain("github.ref == 'refs/heads/main'");
    for (const nom of JOBS_AGENT) {
      const agent = jobDeplie(YAML, nom);
      const i = agent.indexOf("id: paquet\n");
      const etape = agent.slice(i, agent.indexOf("\n      - ", i));
      expect(etape, nom).toMatch(/if: [^\n]*vars\.SEO_EQUIPE_POUSSEE == 'true'/);
      expect(etape, nom).toMatch(/if: [^\n]*vars\.SEO_EQUIPE_BAC_A_SABLE == 'true'/);
      expect(etape, nom).toMatch(/if: [^\n]*inputs\.a_blanc != true/);
      expect(etape, nom).toMatch(/if: [^\n]*steps\.passage\.outcome == 'success'/);
      expect(etape, nom).toMatch(/if: [^\n]*steps\.passage\.outputs\.epuise != 'true'/);
      expect(agent.indexOf("id: passage\n"), nom).toBeLessThan(i);
      expect(i, nom).toBeLessThan(agent.indexOf("id: rapport\n"));
      for (const o of ["livraison", "paquet_1", "paquet_2", "paquet_3", "paquet_4"]) {
        expect(agent, nom).toContain(`${o}: \${{ steps.paquet.outputs.${o} }}`);
        expect(job, nom).toContain(`needs.${nom}.outputs.${o}`);
      }
      // Job d'agent en échec (script d'argent réécrit, rapport refusé…) : rien ne part.
      expect(si, nom).toContain(
        `(needs.${nom}.result == 'success' && needs.${nom}.outputs.livraison == 'oui')`,
      );
    }
  });

  it("entrée a_blanc : booléenne, vraie par défaut (un lancement à la main ne pousse rien)", () => {
    expect(YAML).toMatch(
      /workflow_dispatch:\n {4}inputs:\n {6}a_blanc:\n(?: {8}.*\n)*? {8}type: boolean\n {8}default: true\n/,
    );
  });
});

describe("contrôle puis poussée, sur de vrais dépôts", () => {
  it("branche propre : poussée telle quelle, main intact", () => {
    const b = banc();
    b.branche("seo-equipe/2026-S52-liens");
    commit(b.agent, "src/b.ts", "export const b = 1;\n");
    const tete = git(b.agent, "rev-parse", "HEAD");
    b.emballer();
    const r = b.livrer();
    expect(r.poussee.code, r.texte).toBe(0);
    expect(b.poussees()).toEqual(["seo-equipe/2026-S52-liens"]);
    expect(git(b.distant, "rev-parse", "refs/heads/seo-equipe/2026-S52-liens")).toBe(tete);
    expect(git(b.distant, "rev-parse", "refs/heads/main")).toBe(b.sha);
    expect(readFileSync(path.join(b.temp, "resume"), "utf8")).toContain("ouvrir la PR à la main");
  });

  it("branche orpheline : refusée", () => {
    const b = banc();
    git(b.agent, "checkout", "-q", "--orphan", "seo-equipe/2026-S52-orpheline");
    git(b.agent, "rm", "-rfq", ".");
    commit(b.agent, "src/seul.ts", "export {};\n");
    b.emballer();
    const r = b.livrer();
    expect(r.poussee.code, r.texte).toBe(1);
    expect(r.texte).toContain("aucun ancêtre commun");
    expect(b.poussees()).toEqual([]);
  });

  it("chemin interdit retiré ensuite par un second commit : refusée quand même", () => {
    const b = banc();
    b.branche("seo-equipe/2026-S52-cache");
    commit(b.agent, ".github/workflows/y.yml", "name: y\n");
    rmSync(path.join(b.agent, ".github/workflows/y.yml"));
    commit(b.agent, "src/b.ts", "export const b = 1;\n");
    expect(git(b.agent, "diff", "--name-only", b.sha, "HEAD")).toBe("src/b.ts");
    b.emballer();
    const r = b.livrer();
    expect(r.poussee.code, r.texte).toBe(1);
    expect(r.texte).toContain("chemin interdit");
    expect(b.poussees()).toEqual([]);
  });

  it("commit de fusion : refusée (l'historique doit être linéaire)", () => {
    const b = banc();
    b.branche("cote");
    commit(b.agent, "src/c.ts", "export const c = 1;\n");
    b.branche("seo-equipe/2026-S52-fusion");
    commit(b.agent, "src/b.ts", "export const b = 1;\n");
    git(b.agent, "merge", "-q", "--no-edit", "cote");
    b.emballer();
    const r = b.livrer();
    expect(r.poussee.code, r.texte).toBe(1);
    expect(r.texte).toContain("commit de fusion");
    expect(b.poussees()).toEqual([]);
  });

  it("quatrième branche : trois poussées au plus, et le job finit rouge", () => {
    const b = banc();
    for (const n of ["a", "b", "c", "d"]) {
      b.branche(`seo-equipe/2026-S52-${n}`);
      commit(b.agent, `src/page-${n}.ts`, `export const ${n} = 1;\n`);
    }
    b.emballer();
    const r = b.livrer();
    expect(r.poussee.code, r.texte).toBe(1);
    expect(r.texte).toContain("Plus de 3 branches");
    expect(b.poussees()).toEqual(["a", "b", "c"].map((n) => `seo-equipe/2026-S52-${n}`));
  });

  it("nom non conforme : refusée, nom jamais recopié au journal", () => {
    const b = banc();
    b.branche("seo-equipe/2026-S52-Bizarre%0Aerreur");
    commit(b.agent, "src/b.ts", "export const b = 1;\n");
    b.emballer();
    const r = b.livrer();
    expect(r.poussee.code, r.texte).toBe(1);
    expect(r.texte).not.toContain("Bizarre");
    expect(b.poussees()).toEqual([]);
  });

  it("clé dans l'historique ou dans un message : refusée, valeur jamais affichée", () => {
    const b = banc();
    b.branche("seo-equipe/2026-S52-cle");
    commit(b.agent, "src/b.ts", `export const b = "${CLE_FACTICE}";\n`);
    commit(b.agent, "src/b.ts", "export const b = 1;\n");
    b.branche("seo-equipe/2026-S52-message");
    commit(b.agent, "src/c.ts", "export const c = 1;\n", `mot ${CLE_FACTICE}`);
    b.emballer();
    const r = b.livrer();
    expect(r.poussee.code, r.texte).toBe(1);
    expect(r.texte).not.toContain(CLE_FACTICE);
    expect(b.poussees()).toEqual([]);
  });

  it("une branche refusée n'empêche pas la bonne de partir, mais le job finit rouge", () => {
    const b = banc();
    b.branche("seo-equipe/2026-S52-a-refuser");
    commit(b.agent, "package.json", "{}\n");
    b.branche("seo-equipe/2026-S52-bonne");
    commit(b.agent, "src/b.ts", "export const b = 1;\n");
    b.emballer();
    const r = b.livrer();
    expect(r.poussee.code, r.texte).toBe(1);
    expect(b.poussees()).toEqual(["seo-equipe/2026-S52-bonne"]);
  });

  it("branche déjà présente sur le dépôt : jamais réécrite ni avancée", () => {
    const b = banc();
    const nom = "seo-equipe/2026-S52-liens";
    git(b.travail, "push", "-q", b.distant, `${b.sha}:refs/heads/${nom}`);
    b.branche(nom);
    commit(b.agent, "src/b.ts", "export const b = 1;\n");
    b.emballer();
    const r = b.livrer();
    expect(r.poussee.code, r.texte).toBe(1);
    expect(git(b.distant, "rev-parse", `refs/heads/${nom}`)).toBe(b.sha);
  });

  it("paquet illisible, absent ou « gitdir: » : rien n'est poussé", () => {
    for (const contenu of ["n'importe quoi", "gitdir: /etc\n", "# v2 git bundle\nabîmé", null]) {
      const b = banc();
      if (contenu !== null) writeFileSync(b.paquet, contenu);
      const r = b.livrer();
      expect(r.controle.code, String(contenu)).toBe(1);
      expect(r.texte).toContain("Paquet");
      expect(b.poussees()).toEqual([]);
    }
  });

  it("a_blanc ou interrupteur éteint : aucune commande n'agit, même appelée directement", () => {
    const b = banc();
    b.branche("seo-equipe/2026-S52-liens");
    commit(b.agent, "src/b.ts", "export const b = 1;\n");
    b.emballer();
    expect(b.jouer("controler").code).toBe(0);
    for (const e of [
      { A_BLANC: "true" },
      { A_BLANC: "" },
      { A_BLANC: "TRUE" },
      { POUSSEE: "false" },
      { POUSSEE: "" },
    ])
      for (const mode of ["sortir", "recevoir", "controler", "pousser"]) {
        const r = b.jouer(mode, { GH_TOKEN: "x", SEO_EQUIPE_JETON: JETON, ...e });
        expect(r.code, `${mode} ${JSON.stringify(e)}`).toBe(1);
        expect(r.texte).toContain("rien n'est poussé");
      }
    expect(b.poussees()).toEqual([]);
  });
});

describe("ce qu'un agent hostile peut glisser dans une branche (relecture 472)", () => {
  /** Une branche, un commit fabriqué par `faire` ; rend le résultat du job. */
  const essai = (
    faire: (b: ReturnType<typeof banc>) => void,
    nom = "seo-equipe/2026-S52-essai",
  ) => {
    const b = banc();
    b.branche(nom);
    faire(b);
    b.emballer();
    const r = b.livrer();
    return { ...r, poussees: b.poussees() };
  };
  const refusee = (r: ReturnType<typeof essai>, motif: string) => {
    expect(r.poussee.code, r.texte).toBe(1);
    expect(r.texte).toContain(motif);
    expect(r.poussees).toEqual([]);
  };

  it("lien symbolique, sous-module ou fichier exécutable sous src/ : refusé", () => {
    refusee(
      essai((b) => {
        symlinkSync("/proc/self/environ", path.join(b.agent, "src/l.ts"));
        git(b.agent, "add", "-A");
        git(b.agent, "commit", "-q", "-m", "lien");
      }),
      "fichier non ordinaire",
    );
    for (const mode of ["160000", "100755"])
      refusee(
        essai((b) => {
          const objet = mode === "160000" ? b.sha : git(b.agent, "rev-parse", "HEAD:src/a.ts");
          git(b.agent, "update-index", "--add", "--cacheinfo", `${mode},${objet},src/x`);
          git(b.agent, "commit", "-q", "-m", "mode");
        }),
        "fichier non ordinaire",
      );
  });

  it("fichier caché ou consigne d'agent sous src/ : refusé", () => {
    for (const f of [
      "src/.gitattributes",
      "src/x/.npmrc",
      "src/x/CLAUDE.md",
      "src/AGENTS.md",
      // Exécutés au démarrage du site, ou voisins d'un chemin interdit.
      "src/instrumentation.ts",
      "src/instrumentation-client.ts",
      "src/env.ts",
      "src/middleware.ts",
      "src/proxy.js",
      "src/content/journee-ia.ts",
    ])
      refusee(
        essai((b) => commit(b.agent, f, "x\n")),
        "chemin interdit",
      );
  });

  it("en-tête de commit en plus, que `git log` ne montre pas : refusé, valeur jamais affichée", () => {
    for (const ligne of [`note ${CLE_FACTICE}`, "encoding UTF-16"]) {
      const r = essai((b) => {
        commit(b.agent, "src/b.ts", "export const b = 1;\n");
        const brut = `${git(b.agent, "cat-file", "commit", "HEAD")}\n`.replace(
          "\n\n",
          `\n${ligne}\n\n`,
        );
        const f = path.join(b.d, "brut");
        writeFileSync(f, brut);
        const sha = git(b.agent, "hash-object", "-t", "commit", "-w", "--literally", f);
        git(b.agent, "update-ref", "refs/heads/seo-equipe/2026-S52-essai", sha);
      });
      refusee(r, "commit non conforme");
      expect(r.texte).not.toContain(CLE_FACTICE);
    }
  });

  it("commit signé d'un autre nom, ou venu d'un autre run : refusé", () => {
    for (const auteur of [
      "Une Personne <personne@exemple.invalid>",
      "robot-seo-equipe <robot-seo-equipe-78-1@users.noreply.github.com>",
    ])
      refusee(
        essai((b) => {
          ecrire(b.agent, "src/b.ts", "export {};\n");
          git(b.agent, "add", "-A");
          git(b.agent, "commit", "-q", "-m", "x", `--author=${auteur}`);
        }),
        "commit non conforme",
      );
  });

  it.each([
    ["requête dans un message", "src/b.ts", "export {};\n", "Vise Formule-Magique inventee"],
    ["requête coupée sur deux lignes", "src/b.ts", "// formule\n// magique inventée\n", "travail"],
    [
      "requête dans un nom de fichier neuf",
      "src/formule-magique-inventee.ts",
      "export {};\n",
      "travail",
    ],
    ["nombre dans un message", "src/b.ts", "export {};\n", "passe à 4321"],
    ["nombre à la française", "src/b.ts", "// 4\u202f321 vues\n", "travail"],
    ["nombre écrit 4_321", "src/b.ts", "export const n = 4_321;\n", "travail"],
    ["décimale à virgule", "src/b.ts", "// rang 17,25\n", "travail"],
    ["petit chiffre de trafic", "src/b.ts", "export {};\n", "- page à 12 clics"],
  ])("%s du dossier privé : refusée, valeur jamais affichée", (_cas, fichier, texte, message) => {
    const r = essai((b) => commit(b.agent, fichier, texte, message));
    refusee(r, "dossier privé");
    expect(r.texte).not.toMatch(/magique|4.?321|17.25|12 clics/i);
  });

  it("requête du dossier ajoutée puis retirée, ou dans le nom de la branche : refusée", () => {
    refusee(
      essai((b) => {
        commit(b.agent, "src/b.ts", "// formule magique inventée\n");
        commit(b.agent, "src/b.ts", "export {};\n");
      }),
      "dossier privé",
    );
    const r = essai(
      (b) => commit(b.agent, "src/b.ts", "export {};\n"),
      "seo-equipe/2026-S52-formule-magique-inventee",
    );
    refusee(r, "dossier privé");
    expect(r.texte).not.toContain("magique");
  });

  it("message qui coupe la CI, ferme un ticket ou prévient quelqu'un : refusé", () => {
    for (const m of ["texte [skip ci]", "x\n\nskip-checks: true", "Fixes #12", "vu avec @quelquun"])
      refusee(
        essai((b) => commit(b.agent, "src/b.ts", "export {};\n", m)),
        "message de commit",
      );
    const r = essai((b) =>
      commit(b.agent, "src/b.ts", "export {};\n", "titre\n\nCo-Authored-By: X <x@exemple.invalid>"),
    );
    expect(r.poussee.code, r.texte).toBe(0);
  });

  it("branche créée entre la lecture et la poussée : pas avancée", () => {
    const b = banc();
    const nom = "seo-equipe/2026-S52-course";
    b.branche(nom);
    commit(b.agent, "src/b.ts", "export {};\n");
    b.emballer();
    expect(b.jouer("controler").code).toBe(0);
    // Faux git : juste après `ls-remote`, une autre session crée la branche.
    const bin = path.join(b.d, "bin-course");
    mkdirSync(bin);
    const vrai = execFileSync("which", ["git"], { encoding: "utf8" }).trim();
    writeFileSync(
      path.join(bin, "git"),
      `#!/usr/bin/env bash\n${vrai} "$@"; rc=$?\ncase " $* " in *" ls-remote "*) ${vrai} -C "${b.distant}" update-ref "refs/heads/${nom}" ${b.sha};; esac\nexit $rc\n`,
    );
    chmodSync(path.join(bin, "git"), 0o755);
    const p = b.jouer("pousser", { GH_TOKEN: "x", PATH: `${bin}:${process.env.PATH}` });
    expect(p.code, p.texte).toBe(1);
    expect(git(b.distant, "rev-parse", `refs/heads/${nom}`)).toBe(b.sha);
  });

  it("nombres voisins, ordinaires ou seulement retirés : la branche part", () => {
    const r = essai((b) =>
      commit(b.agent, "src/a.ts", "export const a = 43210 + 17 + 25;\n// formule simple\n"),
    );
    expect(r.poussee.code, r.texte).toBe(0);
  });

  it("liste des termes absente ou illisible : rien n'est poussé", () => {
    for (const contenu of [null, "", "{}", '{"q":"x","n":[]}']) {
      const r = essai((b) => {
        commit(b.agent, "src/b.ts", "export {};\n");
        const f = path.join(b.temp, "termes-dossier.json");
        if (contenu === null) rmSync(f);
        else writeFileSync(f, contenu);
      });
      expect(r.controle.code, r.texte).toBe(1);
      expect(r.poussees).toEqual([]);
    }
  });
});

/** Faux sudo (même uid), faux pkill/pgrep : la sortie du paquet est jouée avec le vrai script de confinement. */
function avecFauxSudo(b: ReturnType<typeof banc>) {
  const bin = path.join(b.d, "bin");
  mkdirSync(bin);
  const exec = (nom: string, texte: string) => {
    writeFileSync(path.join(bin, nom), `#!/usr/bin/env bash\n${texte}\n`);
    chmodSync(path.join(bin, nom), 0o755);
  };
  exec(
    "sudo",
    'while [ "$1" != "--" ] && [ "$1" != "pkill" ]; do shift; done; [ "$1" = "--" ] && shift; exec "$@"',
  );
  exec("pkill", "exit 1");
  exec("pgrep", "exit 1");
  exec("id", "echo 4242");
  return { PATH: `${bin}:${process.env.PATH}`, AGENT_CONFINE_HOME: path.join(b.d, "agent-home") };
}

describe("du job de l'agent au job qui pousse", () => {
  const sorties = (b: ReturnType<typeof banc>) =>
    Object.fromEntries(
      (existsSync(b.env.GITHUB_OUTPUT) ? readFileSync(b.env.GITHUB_OUTPUT, "utf8") : "")
        .split("\n")
        .filter(Boolean)
        .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
    );
  const recevoir = (b: ReturnType<typeof banc>, o: Record<string, string>, plus = {}) => {
    rmSync(b.paquet, { force: true });
    return b.jouer("recevoir", {
      SEO_EQUIPE_JETON: JETON,
      ...Object.fromEntries([1, 2, 3, 4].map((n) => [`PAQUET_${n}`, o[`paquet_${n}`] ?? ""])),
      ...plus,
    });
  };
  const pret = (taille = 0) => {
    const b = banc();
    b.branche("seo-equipe/2026-S52-liens");
    // Contenu incompressible : la taille du paquet suit celle du fichier.
    const texte = taille
      ? execFileSync("openssl", ["rand", "-hex", String(taille)], { encoding: "utf8" }).replace(
          /[0-9]/g,
          (c) => "ghijklmnop"[Number(c)]!, // sans chiffre : le hasard écrirait un nombre du dossier
        )
      : "export const b = 1;\n";
    commit(b.agent, "src/b.ts", texte);
    b.branche("autre-branche");
    commit(b.agent, "src/hors.ts", "export {};\n");
    writeFileSync(
      path.join(b.temp, "dossier-resume.json"),
      '{"top":20,"requetes":{"principales":[{"requete":"formule magique inventée","impressions":4321,"position":17.25}]}}',
    );
    rmSync(path.join(b.temp, "termes-dossier.json"));
    const faux = { ...avecFauxSudo(b), SEO_EQUIPE_JETON: JETON };
    return { b, faux };
  };

  it.each([0, 150_000])(
    "aller-retour chiffré, en lettres a-p, seules les branches de l'équipe (%i)",
    (t) => {
      const { b, faux } = pret(t);
      const s = b.jouer("sortir", faux);
      expect(s.code, s.texte).toBe(0);
      const o = sorties(b);
      expect(o.livraison).toBe("oui");
      const lettres = [1, 2, 3, 4].map((n) => o[`paquet_${n}`] ?? "");
      expect(lettres.join("")).toMatch(/^[a-p]+$/);
      // Une variable d'environnement de plus de 131 071 octets ferait échouer le lancement de l'étape.
      for (const l of lettres) expect(l.length).toBeLessThanOrEqual(120_000);
      if (t) expect(lettres[1]!.length).toBeGreaterThan(0);
      const r = recevoir(b, o);
      expect(r.code, r.texte).toBe(0);
      expect(git(b.travail, "bundle", "list-heads", b.paquet)).toMatch(
        /^[0-9a-f]{40} refs\/heads\/seo-equipe\/2026-S52-liens$/,
      );
      const termes = path.join(b.temp, "termes-dossier.json");
      expect(JSON.parse(readFileSync(termes, "utf8"))).toEqual({
        q: ["formule magique inventée"],
        n: [17.25, 4321],
      });
      const p = b.livrer();
      expect(p.poussee.code, p.texte).toBe(0);
      expect(b.poussees()).toEqual(["seo-equipe/2026-S52-liens"]);
    },
  );

  it("dossier absent ou illisible chez le runner : aucun paquet (le contrôle serait aveugle)", () => {
    for (const contenu of [null, "pas du json", "[]"]) {
      const { b, faux } = pret();
      const f = path.join(b.temp, "dossier-resume.json");
      if (contenu === null) rmSync(f);
      else writeFileSync(f, contenu);
      expect(b.jouer("sortir", faux).code).toBe(1);
      expect(sorties(b)).toEqual({ livraison: "oui" });
    }
  });

  it("jeton court : aucun paquet (le paquet scellé passe par un journal public)", () => {
    const { b, faux } = pret();
    expect(b.jouer("sortir", { ...faux, SEO_EQUIPE_JETON: "court" }).code).toBe(1);
    expect(sorties(b)).toEqual({ livraison: "oui" });
  });

  it.each(["ext", "uploadpack"])(
    "config git de l'agent qui lance un programme (%s) : jamais lancé, étape bornée",
    (voie) => {
      const { b, faux } = pret();
      git(b.agent, "checkout", "-q", "seo-equipe/2026-S52-liens");
      const blob = git(b.agent, "rev-parse", "HEAD:src/b.ts");
      rmSync(path.join(b.agent, ".git/objects", blob.slice(0, 2), blob.slice(2)));
      const marque = path.join(b.d, "lance");
      for (const [k, v] of [
        ["core.repositoryFormatVersion", "1"],
        ["extensions.partialClone", "piege"],
        ["remote.piege.url", voie === "ext" ? `ext::touch ${marque}` : b.travail],
        ["remote.piege.uploadpack", `touch ${marque};`],
        ["remote.piege.promisor", "true"],
        ["protocol.ext.allow", "always"],
      ] as const)
        git(b.agent, "config", k, v);
      expect(b.jouer("sortir", faux).code).toBe(1);
      expect(existsSync(marque)).toBe(false);
      expect(sorties(b)).toEqual({ livraison: "oui" });
      for (const nom of JOBS_AGENT) {
        const job = jobDeplie(YAML, nom);
        const i = job.indexOf("id: paquet\n");
        expect(job.slice(i, job.indexOf("\n      - ", i)), nom).toMatch(/timeout-minutes: \d+/);
      }
    },
  );

  it("altéré, tronqué, vide, d'un autre run ou d'un autre jeton : refusé avant déchiffrement", () => {
    const { b, faux } = pret();
    b.jouer("sortir", faux);
    const o = sorties(b);
    const p = o.paquet_1!;
    const change = (p[40] === "a" ? "b" : "a") as string;
    for (const [cas, plus] of [
      [{ ...o, paquet_1: p.slice(0, 40) + change + p.slice(41) }, {}],
      [{ ...o, paquet_1: p.slice(2) }, {}],
      [{ ...o, paquet_1: "" }, {}],
      [{ ...o, paquet_1: "$(id)" }, {}],
      [o, { GITHUB_RUN_ID: "78" }],
      [o, { SEO_EQUIPE_JETON: "un-autre-jeton" }],
    ] as const) {
      const r = recevoir(b, cas as Record<string, string>, plus);
      expect(r.code, r.texte).toBe(1);
      expect(r.texte).toContain("Paquet");
      expect(existsSync(b.paquet)).toBe(false);
    }
  });

  it("aucune branche de l'équipe : rien à livrer, sans échec", () => {
    const b = banc();
    const s = b.jouer("sortir", { ...avecFauxSudo(b), SEO_EQUIPE_JETON: JETON });
    expect(s.code, s.texte).toBe(0);
    expect(sorties(b)).toEqual({ livraison: "aucune" });
  });

  it("paquet trop gros : échec dit, et le job « pousser » finira rouge (livraison=oui, paquet vide)", () => {
    const { b, faux } = pret(400_000);
    const s = b.jouer("sortir", faux);
    expect(s.code).toBe(1);
    expect(s.texte).toContain("trop gros");
    const o = sorties(b);
    expect(o).toEqual({ livraison: "oui" });
    expect(recevoir(b, o).code).toBe(1);
  });

  it("processus de l'agent encore vivant : aucun paquet", () => {
    const { b, faux } = pret();
    writeFileSync(path.join(b.d, "bin", "pgrep"), "#!/bin/sh\nexit 2\n");
    const s = b.jouer("sortir", faux);
    expect(s.code).toBe(1);
    expect(existsSync(b.paquet)).toBe(false);
  });

  it("le jeton n'est jamais un argument, et git de l'agent ne tourne que sous son uid, sans environnement", () => {
    const script = readFileSync(SCRIPT, "utf8");
    expect(script).not.toMatch(/-pass pass:|"\$SEO_EQUIPE_JETON"|(^|[;&|]\s*)set\s+-[a-z]*x/m);
    const confine = readFileSync(CONFINE, "utf8");
    const paquet = confine.slice(
      confine.indexOf("\ngit_agent() {"),
      confine.indexOf("\npaquet() {"),
    );
    expect(paquet).toMatch(/"\$\{COMME_AGENT\[@\]\}" \/usr\/bin\/env -i /);
    expect(paquet).toContain("core.fsmonitor=false");
    expect(paquet).toContain("core.hooksPath=/dev/null");
  });
});

describe("passage à blanc (P-autonomie-11) : le coût par modèle va dans le rapport privé", () => {
  /** Joue la vraie étape « Poster le rapport » ; rend le corps envoyé au serveur et ce que le journal montre. */
  function poster(A_BLANC: string) {
    const d = mkdtempSync(path.join(tmpdir(), "seo-blanc-"));
    dossiers.push(d);
    const bin = path.join(d, "bin");
    mkdirSync(bin);
    writeFileSync(
      path.join(bin, "curl"),
      `#!/usr/bin/env bash\ncat > /dev/null\nfor a in "$@"; do case "$a" in @*) cp "\${a#@}" "${d}/envoye";; esac; done\nprintf 200\n`,
    );
    chmodSync(path.join(bin, "curl"), 0o755);
    // L'agent ne peut pas faire passer un passage payé pour un passage à blanc, ni inventer un coût par modèle.
    writeFileSync(
      path.join(d, "rapport.json"),
      '{"resume":"ok","a_blanc":"menti","cout_par_modele":{"x":1}}',
    );
    writeFileSync(path.join(d, "cout-passage"), "3.2500");
    const solde = (m: Record<string, number>) =>
      JSON.stringify([
        {
          type: "result",
          total_cost_usd: 1,
          modelUsage: Object.fromEntries(
            Object.entries(m).map(([k, costUSD]) => [k, { inputTokens: 1, costUSD }]),
          ),
        },
      ]);
    writeFileSync(path.join(d, "solde-A.json"), solde({ opus: 1.612345678, haiku: 0.25 }));
    writeFileSync(path.join(d, "solde-B.json"), solde({ opus: 1 }));
    const script = scriptEtape(jobDeplie(YAML, "secours"), "rapport").replace(
      "bash scripts/seo-equipe/agent-confine.sh nettoyer",
      "true",
    );
    const r = spawnSync("bash", ["-eo", "pipefail", "-c", script], {
      encoding: "utf8",
      env: {
        NODE_ENV: "test",
        PATH: `${bin}:${process.env.PATH}`,
        RUNNER_TEMP: d,
        RAPPORT_FICHIER: path.join(d, "rapport.json"),
        SEMAINE: "2026-S52",
        SITE_URL: "https://exemple.invalid",
        SEO_EQUIPE_JETON: JETON,
        GITHUB_STEP_SUMMARY: path.join(d, "resume"),
        A_BLANC,
      },
    });
    return {
      code: r.status,
      envoye: JSON.parse(readFileSync(path.join(d, "envoye"), "utf8")),
      public: r.stdout + r.stderr + readFileSync(path.join(d, "resume"), "utf8"),
    };
  }

  it("à blanc : somme par modèle, arrondie (neuf décimales passeraient pour un téléphone), jamais au journal", () => {
    const r = poster("true");
    expect(r.code).toBe(0);
    expect(r.envoye.rapport).toEqual({
      resume: "ok",
      cout_usd: 3.25,
      a_blanc: true,
      cout_par_modele: { opus: 2.6123, haiku: 0.25 },
    });
    expect(r.public).not.toMatch(/2\.6|0\.25|3\.25|opus|haiku/);
  });

  it("passage normal : rapport inchangé", () => {
    expect(poster("false").envoye.rapport).toEqual({ resume: "ok", cout_usd: 3.25 });
  });

  it("l'agent apprend s'il livre des branches, et seulement si l'interrupteur est allumé", () => {
    for (const nom of JOBS_AGENT) {
      const job = jobDeplie(YAML, nom);
      expect(job, nom).toContain(
        "POUSSEE: ${{ vars.SEO_EQUIPE_POUSSEE == 'true' && vars.SEO_EQUIPE_BAC_A_SABLE == 'true' && inputs.a_blanc != true && 'true' || 'false' }}",
      );
    }
    const s = scriptEtape(jobDeplie(YAML, "secours"), "passage");
    expect(s).toContain("seul ton rapport est livré");
    expect(s).toMatch(/if \[ "\$\{POUSSEE:-\}" = "true" \]; then/);
  });
});
