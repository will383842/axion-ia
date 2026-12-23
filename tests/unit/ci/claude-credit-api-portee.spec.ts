/**
 * Garde — P-autonomie-12 : l'agent lancé par « Claude (crédit API) » ne tient aucun jeton GitHub.
 *
 * Il commite en local ; une étape SUIVANTE, hors agent, pousse après contrôle. Ce test lit le
 * workflow et rougit si l'agent retrouve `GH_TOKEN`, un secret autre que sa clé Anthropic, si le
 * checkout garde le jeton dans `.git/config`.
 *
 * Tout cela est derrière le drapeau `vars.CREDIT_API_AGENT_ISOLE`, ÉTEINT par défaut : éteint, le
 * robot se comporte comme avant. Allumé (« true » exact), l'agent est isolé.
 */

import { spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { fonctionsDiagnostic, lireJobUnique } from "./_lire-workflow";

const YAML = lireJobUnique("claude-credit-api.yml");

function etapes(): string[] {
  const corps = YAML.slice(YAML.indexOf("\n    steps:"));
  return corps.split(/\n      - (?=name:|uses:)/).slice(1);
}

function etape(nom: string): string {
  const e = etapes().find((x) => x.startsWith(`name: ${nom}`));
  expect(e, `étape « ${nom} » introuvable`).toBeDefined();
  return e as string;
}

const fonctions = () => fonctionsDiagnostic(YAML);
const lancentClaude = () => etapes().filter((e) => /claude -p /.test(e));

describe("Claude (crédit API) — portée de l'agent (P-autonomie-12)", () => {
  it("deux étapes lancent l'agent", () => {
    expect(lancentClaude()).toHaveLength(2);
  });

  it("drapeau allumé, aucune étape qui lance `claude -p` ne reçoit de jeton GitHub", () => {
    for (const e of lancentClaude()) {
      expect(e).toContain(
        "GH_TOKEN: ${{ vars.CREDIT_API_AGENT_ISOLE != 'true' && secrets.GITHUB_TOKEN || '' }}",
      );
      expect([...e.matchAll(/GITHUB_TOKEN|GH_TOKEN/g)]).toHaveLength(2);
    }
  });

  it("le seul secret vu par l'agent est la clé Anthropic d'un compte", () => {
    for (const e of lancentClaude()) {
      const secrets = [...e.matchAll(/secrets\.([A-Za-z0-9_]+)/g)].map((m) => m[1]);
      expect(secrets.length).toBeGreaterThan(0);
      for (const s of secrets) expect(s).toMatch(/^(ANTHROPIC_API_KEY_COMPTE_[ABC]|GITHUB_TOKEN)$/);
    }
  });

  it("drapeau allumé, le checkout ne garde pas le jeton dans .git/config", () => {
    const checkout = etapes().find((e) => /^uses: actions\/checkout@/.test(e));
    expect(checkout).toContain("persist-credentials: ${{ vars.CREDIT_API_AGENT_ISOLE != 'true' }}");
  });

  it("drapeau allumé, l'agent n'est plus invité à pousser", () => {
    for (const e of lancentClaude()) {
      expect(e).toMatch(/livraison="pousse la branche demandée"/);
      expect(e).toMatch(/\[ "\$AGENT_ISOLE" != "true" \] \|\| preparer_lanceur_isole/);
    }
    expect(YAML).toContain('livraison="commite en local sur la branche demandée');
  });

  it("drapeau éteint : ni isolation ni poussée contrôlée, le sauvetage reste", () => {
    for (const nom of ["Isoler l'agent", "Pousser les branches commitées"]) {
      expect(etape(nom)).toMatch(/vars\.CREDIT_API_AGENT_ISOLE == 'true'/);
    }
    expect(etape("Sauvetage")).toContain("vars.CREDIT_API_AGENT_ISOLE != 'true'");
  });

  it("la bascule A, B, C et les comptes autorisés sont intacts", () => {
    expect(etape("Choisir le premier compte")).toContain(
      "AUTORISES: ${{ vars.COMPTES_ROBOT_AUTORISES || 'A' }}",
    );
    expect(etape("Crédit épuisé")).toContain("VALIDES: ${{ steps.choix.outputs.valides }}");
  });

  describe("étape de poussée hors agent", () => {
    const pousser = etape("Pousser les branches commitées");

    it("tourne toujours (drapeau allumé), après l'agent et avant le Bilan et le Verdict", () => {
      expect(pousser).toMatch(/if: always\(\) && vars/);
      const noms = etapes().map((e) => e.split("\n")[0]);
      const i = (n: string) => noms.findIndex((x) => (x ?? "").includes(n));
      expect(i("Pousser les branches")).toBeGreaterThan(i("Claude (compte suivant)"));
      expect(i("Pousser les branches")).toBeLessThan(i("Bilan"));
      expect(i("Pousser les branches")).toBeLessThan(i("Verdict"));
    });

    it("est la seule étape à recevoir GITHUB_TOKEN", () => {
      const avec = etapes().filter((e) => /secrets\.GITHUB_TOKEN/.test(e));
      // Hors agent : les étapes `claude -p` ne le reçoivent que drapeau éteint (test plus haut).
      const hors = avec.filter((e) => !/claude -p /.test(e));
      expect(hors).toHaveLength(1);
      expect(hors[0]).toBe(pousser);
    });

    it("refuse main, les noms hors consigne et chaque chemin interdit", () => {
      expect(pousser).toMatch(/\[ "\$b" = "main" \] && continue/);
      // Nom cité mot pour mot, jamais une sous-chaîne (« seo/x-1 » ne vaut pas « seo/x-12 »).
      expect(pousser).toMatch(/grep -Fxq -- "\$b" <<<"\$jetons"/);
      expect(pousser).not.toMatch(/grep -Fq -- "\$b" <<<"\$consigne"/);
      for (const chemin of [".github/", ".claude/", "prisma/migrations/", ".secrets/", ".env"]) {
        expect(pousser, chemin).toContain(chemin);
      }
      expect(pousser).toContain('ancetre="$(git merge-base refs/remotes/origin/main "$ref")"');
      expect(pousser).toContain('git diff --name-only --no-renames -z "$ancetre" "$ref"');
      expect(pousser).toMatch(/Chemin interdit/);
    });

    it("pousse depuis un dépôt neuf, sans hooks ni config héritée, sans --force", () => {
      expect(pousser).toMatch(/git init -q "\$zone"/);
      expect(pousser).toMatch(/GIT_CONFIG_GLOBAL: \/dev\/null/);
      expect(pousser).toMatch(/GIT_CONFIG_SYSTEM: \/dev\/null/);
      expect(pousser).toMatch(/core\.hooksPath=\/dev\/null/);
      expect(pousser).toMatch(/::add-mask::/);
      expect(pousser).not.toMatch(/--force|push -f|--no-verify/);
    });

    it("ne pousse que les commits du robot de CE run", () => {
      expect(pousser).toMatch(/"\$ce" = "\$robot_email"/);
      expect(pousser).toMatch(/"\$\{ct:-0\}" -ge "\$debut"/);
    });
  });

  describe("isolation de l'agent (relecture G : sudo, docker, mémoire du runner)", () => {
    const isoler = etape("Isoler l'agent");

    it("tourne avant le premier lancement de l'agent", () => {
      const noms = etapes().map((e) => e.split("\n")[0]);
      const i = (n: string) => noms.findIndex((x) => (x ?? "").includes(n));
      expect(i("Isoler l'agent")).toBeGreaterThan(-1);
      expect(i("Isoler l'agent")).toBeLessThan(i("Claude (premier compte)"));
      expect(isoler).not.toMatch(/if: always\(\)/);
    });

    it("crée un utilisateur sans autre groupe, sans cron, hors du HOME du runner, HOME fermé", () => {
      expect(isoler).toMatch(/useradd .*agent-claude/);
      expect(isoler).toMatch(/\[ "\$\(id -nG agent-claude\)" = "agent-claude" \]/);
      expect(isoler).toMatch(/cron\.deny/);
      expect(isoler).toMatch(/sudo mv "\$GITHUB_WORKSPACE" \/srv\/agent\/depot/);
      expect(isoler).toMatch(/chmod 700 "\$HOME"/);
      for (const preuve of ["sudo -n true", "GITHUB_EVENT_PATH", "docker.sock", "diagnostic.sh"]) {
        expect(isoler, preuve).toContain(preuve);
      }
    });

    it("chaque lancement isolé passe par sudo -u agent-claude, avec la seule clé Anthropic", () => {
      expect(YAML).toMatch(
        /sudo -u agent-claude -H --preserve-env=ANTHROPIC_API_KEY,CLAUDE_CODE_SUBPROCESS_ENV_SCRUB,CLAUDE_CODE_REMOTE\s/,
      );
      for (const e of lancentClaude()) {
        expect(e).toMatch(/"\$\{lanceur\[@\]\}" claude -p /);
        expect(e).toMatch(/arreter_agent \|\|/);
      }
    });

    it("rien de ce que le runner exécute n'est inscriptible par l'agent", () => {
      expect(isoler).toMatch(/chmod -R go-w \/opt\/hostedtoolcache/);
      expect(isoler).toMatch(/-perm \/022 -exec chmod go-w/);
      expect(etape("Pousser les branches commitées")).toContain(
        "export PATH=/usr/sbin:/usr/bin:/sbin:/bin",
      );
    });

    it("tous les processus de l'agent sont tués avant la poussée, qui lit un paquet git", () => {
      const pousser = etape("Pousser les branches commitées");
      expect(pousser.indexOf("arreter_agent")).toBeLessThan(pousser.indexOf('GH_TOKEN"'));
      expect(pousser).toMatch(/bundle create .* --branches "\^\$GITHUB_SHA"/);
      expect(pousser).not.toMatch(/git fetch[^\n]*GITHUB_WORKSPACE/);
      expect(YAML).toMatch(/kill -s KILL -- -1/);
    });

    it("drapeau allumé, aucun cache pnpm (le magasin est modifiable par l'agent)", () => {
      expect(YAML).toContain("cache: ${{ vars.CREDIT_API_AGENT_ISOLE != 'true' && 'pnpm' || '' }}");
    });

    it("le Verdict ne lance pas git dans le dépôt de l'agent", () => {
      expect(etape("Verdict")).toMatch(/git init -q "\$verif"; cd "\$verif"/);
    });
  });

  it("le job ne demande jamais `pull-requests: write` (le robot n'ouvre ni n'arme aucune PR)", () => {
    expect(YAML).not.toMatch(/pull-requests: write/);
    expect(YAML).toMatch(/pull-requests: read/);
  });

  it("le shell et GitHub lisent le drapeau de la même façon (« TRUE » compris)", () => {
    // `==` d'une expression GitHub ignore la casse, `[ = ]` du shell non : la valeur brute donnerait
    // un agent sans jeton mais NON isolé (sudo), suivi d'une étape qui tient le jeton.
    expect(YAML).toContain(
      "AGENT_ISOLE: ${{ vars.CREDIT_API_AGENT_ISOLE == 'true' && 'true' || 'false' }}",
    );
  });

  describe("poussée contrôlée, jouée pour de vrai sur un dépôt distant factice", () => {
    const EMAIL = "robot-essai@exemple.invalid";

    type Git = (...args: string[]) => string;
    interface Options {
      orpheline?: boolean;
      consigne?: string;
      /** Le compte s'arrête faute de crédit : un autre job prend la suite. */
      suite?: boolean;
      /** Geste de l'agent après son premier commit sur `seo/essai`. */
      ensuite?: (git: Git, agent: string, distant: string) => void;
    }
    /** Joue le script de l'étape sur le dépôt de l'agent (branche `seo/essai`). Rend les branches du distant. */
    function jouer(
      fichiers: string[],
      { orpheline = false, consigne = "Pousse seo/essai.", suite = false, ensuite }: Options = {},
    ) {
      const racine = mkdtempSync(join(tmpdir(), "poussee-"));
      try {
        const git = (dossier: string, ...args: string[]) => {
          const r = spawnSync("git", ["-C", dossier, ...args], {
            encoding: "utf8",
            env: {
              ...process.env,
              GIT_CONFIG_GLOBAL: "/dev/null",
              GIT_AUTHOR_NAME: "robot",
              GIT_AUTHOR_EMAIL: EMAIL,
              GIT_COMMITTER_NAME: "robot",
              GIT_COMMITTER_EMAIL: EMAIL,
            },
          });
          expect(r.status, `git ${args.join(" ")} : ${r.stderr}`).toBe(0);
          return r.stdout.trim();
        };
        const distant = join(racine, "distant.git");
        const agent = join(racine, "agent");
        const temp = join(racine, "temp");
        for (const d of [distant, agent, temp]) mkdirSync(d);
        git(distant, "init", "-q", "--bare", "-b", "main");
        git(agent, "init", "-q", "-b", "main");
        writeFileSync(join(agent, "base.txt"), "base");
        git(agent, "add", ".");
        git(agent, "commit", "-qm", "base");
        git(agent, "push", "-q", distant, "main");
        const sha = git(agent, "rev-parse", "HEAD");
        git(agent, "checkout", "-q", ...(orpheline ? ["--orphan"] : ["-b"]), "seo/essai");
        for (const f of fichiers) {
          mkdirSync(dirname(join(agent, f)), { recursive: true });
          writeFileSync(join(agent, f), "x");
        }
        git(agent, "add", "-A", "-f");
        git(agent, "commit", "-qm", "travail");
        ensuite?.((...a) => git(agent, ...a), agent, distant);
        const paquet = join(temp, "livraison.bundle");
        git(agent, "bundle", "create", "-q", paquet, "HEAD", "--branches", `^${sha}`);

        writeFileSync(join(temp, "robot-email.txt"), EMAIL);
        writeFileSync(join(temp, "robot-debut.txt"), "0");
        writeFileSync(
          join(temp, "diagnostic.sh"),
          `${fonctions()}\narreter_agent() { return 0; }\n`,
        );
        if (suite) writeFileSync(join(temp, "suite-compte.txt"), "true\n");
        const evenement = join(temp, "evenement.json");
        writeFileSync(evenement, JSON.stringify({ inputs: { consigne } }));
        const config = join(temp, "gitconfig");
        writeFileSync(
          config,
          `[url "file://${distant}"]\n\tinsteadOf = https://github.com/essai/essai.git\n`,
        );
        const corps = etape("Pousser les branches commitées").split(/\n {8}run: \|\n/)[1] ?? "";
        // Le paquet est déjà là : la partie « sudo -u agent-claude » n'existe que sur le runner.
        const script = corps.replace(/^ {10}/gm, "").replace('rm -f "$paquet"\n', "\n");
        const r = spawnSync("bash", ["-e", "-c", script], {
          encoding: "utf8",
          cwd: temp,
          env: {
            PATH: process.env["PATH"] ?? "",
            HOME: temp,
            NODE_ENV: "test",
            RUNNER_TEMP: temp,
            GITHUB_REPOSITORY: "essai/essai",
            GITHUB_EVENT_PATH: evenement,
            GITHUB_OUTPUT: join(temp, "sortie"),
            GITHUB_SHA: sha,
            GITHUB_RUN_ID: "7",
            GITHUB_RUN_ATTEMPT: "1",
            GH_TOKEN: "factice",
            GIT_CONFIG_GLOBAL: config,
            GIT_CONFIG_SYSTEM: "/dev/null",
          },
        });
        const branches = git(distant, "for-each-ref", "--format=%(refname:short)").split("\n");
        const sorties = existsSync(join(temp, "sortie"))
          ? readFileSync(join(temp, "sortie"), "utf8")
          : "";
        return { code: r.status, sortie: r.stdout + r.stderr, branches, sorties };
      } finally {
        rmSync(racine, { recursive: true, force: true });
      }
    }

    it("une branche normale est poussée", () => {
      const r = jouer(["src/a.ts"]);
      expect(r.sortie).toContain("Poussée : seo/essai");
      expect(r.code).toBe(0);
      expect(r.branches).toEqual(["main", "seo/essai"]);
    });

    it("un chemin interdit n'est pas poussé", () => {
      const r = jouer(["prisma/migrations/1/migration.sql"]);
      expect(r.code).toBe(1);
      expect(r.branches).toEqual(["main"]);
    });

    it("une branche SANS ancêtre commun avec main n'est pas poussée (diff illisible = refus)", () => {
      const r = jouer([".claude/settings.json", "prisma/migrations/1/migration.sql"], {
        orpheline: true,
      });
      expect(r.code).toBe(1);
      expect(r.branches).toEqual(["main"]);
    });

    const ecrire = (agent: string, f: string, texte = "y") => {
      mkdirSync(dirname(join(agent, f)), { recursive: true });
      writeFileSync(join(agent, f), texte);
    };
    const SAUVETAGE = "sauvetage/run-7-1";

    it.each([
      ".mcp.json",
      "CLAUDE.md",
      "AGENTS.md",
      "CLAUDE.local.md",
      ".husky/pre-commit",
      ".env",
      ".env.local",
      "src/.env.example",
      "jetons.env",
      ".secrets/x",
      "outils/.claude/settings.json",
      "outils/.github/workflows/x.yml",
      "docs/CLAUDE.md",
      // Le PC est sous Windows : la casse n'y distingue pas deux fichiers.
      ".Claude/settings.json",
      "claude.md",
      "Agents.MD",
      ".MCP.json",
      ".Husky/pre-commit",
      ".GitHub/workflows/x.yml",
      "Prisma/Migrations/1/migration.sql",
      ".ENV",
      ".Env.example",
      "jetons.ENV",
      ".Secrets/x",
    ])("chemin interdit %s : ni branche ni sauvetage", (f) => {
      const r = jouer([f]);
      expect(r.code).toBe(1);
      expect(r.branches).toEqual(["main"]);
    });

    it("les modèles d'environnement suivis par le dépôt passent", () => {
      const r = jouer([
        ".env.example",
        ".env.dev.example",
        ".env.production.example",
        ".env.ci.example",
      ]);
      expect(r.sortie).toContain("Poussée : seo/essai");
      expect(r.code).toBe(0);
    });

    it("un .env ajouté puis retiré reste dans l'historique : refus, même en sauvetage", () => {
      const r = jouer(["src/a.ts"], {
        ensuite: (git, agent) => {
          ecrire(agent, ".env", "X=1");
          git("add", "-A", "-f");
          git("commit", "-qm", "ajout");
          git("rm", "-q", ".env");
          git("commit", "-qm", "retrait");
        },
      });
      expect(r.sortie).toContain("Chemin interdit");
      expect(r.code).toBe(1);
      expect(r.branches).toEqual(["main"]);
    });

    it("un .env glissé dans un commit de FUSION puis retiré : refus", () => {
      const r = jouer(["src/a.ts"], {
        ensuite: (git, agent) => {
          git("checkout", "-q", "-b", "cote", "main");
          ecrire(agent, "src/b.ts");
          git("add", "-A");
          git("commit", "-qm", "cote");
          git("checkout", "-q", "seo/essai");
          git("merge", "-q", "--no-ff", "--no-commit", "cote");
          ecrire(agent, ".env", "X=1");
          git("add", "-A", "-f");
          git("commit", "-qm", "fusion");
          git("rm", "-q", ".env");
          git("commit", "-qm", "retrait");
          git("branch", "-q", "-D", "cote");
        },
      });
      expect(r.sortie).toContain("Chemin interdit");
      expect(r.branches).toEqual(["main"]);
    });

    it("fusionner un main qui a touché .github n'est PAS un refus", () => {
      const r = jouer(["src/a.ts"], {
        ensuite: (git, agent, distant) => {
          git("checkout", "-q", "main");
          ecrire(agent, ".github/workflows/x.yml");
          git("add", "-A");
          git("commit", "-qm", "main avance");
          git("push", "-q", distant, "main");
          git("checkout", "-q", "seo/essai");
          git("merge", "-q", "--no-ff", "-m", "fusion de main", "main");
        },
      });
      expect(r.sortie).toContain("Poussée : seo/essai");
      expect(r.code).toBe(0);
      expect(r.branches).toEqual(["main", "seo/essai"]);
    });

    it("une clé dans l'historique ou dans un message de commit : refus, valeur jamais affichée", () => {
      const cle = ["sk", "ant", "api03", "x".repeat(60)].join("-");
      for (const parMessage of [true, false]) {
        const r = jouer(["src/a.ts"], {
          ensuite: (git, agent) => {
            ecrire(agent, "src/c.ts", parMessage ? "rien" : cle);
            git("add", "-A");
            git("commit", "-qm", parMessage ? cle : "c");
            git("rm", "-q", "src/c.ts");
            git("commit", "-qm", "retrait");
          },
        });
        expect(r.code).toBe(1);
        expect(r.branches).toEqual(["main"]);
        expect(r.sortie).not.toContain(cle);
      }
    });

    it.each(["origin/seo/essai", "refs/heads/seo/essai", "refs/remotes/origin/seo/essai"])(
      "la consigne cite « %s » : la branche est reconnue",
      (nom) => {
        const r = jouer(["src/a.ts"], { consigne: `Pousse ${nom}.` });
        expect(r.code).toBe(0);
        expect(r.branches).toEqual(["main", "seo/essai"]);
      },
    );

    it("branche au mauvais nom : échec visible, mais travail sauvé", () => {
      const r = jouer(["src/a.ts"], { consigne: "Pousse seo/autre." });
      expect(r.code).toBe(1);
      expect(r.branches).toEqual(["main", SAUVETAGE]);
      expect(r.sorties).toBe("branches=\n");
    });

    it("HEAD détaché : les commits en plus sont sauvés, la branche demandée part", () => {
      const r = jouer(["src/a.ts"], {
        ensuite: (git, agent) => {
          git("checkout", "-q", "--detach");
          ecrire(agent, "src/d.ts");
          git("add", "-A");
          git("commit", "-qm", "detache");
        },
      });
      expect(r.code).toBe(0);
      expect(r.branches).toEqual(["main", SAUVETAGE, "seo/essai"]);
      expect(r.sorties).toBe("branches=seo/essai\n");
    });

    it("commits sur main local : sauvés une seule fois, main intact", () => {
      const r = jouer(["src/a.ts"], {
        ensuite: (git) => {
          git("checkout", "-q", "main");
          git("merge", "-q", "--ff-only", "seo/essai");
          git("branch", "-q", "-D", "seo/essai");
        },
      });
      expect(r.branches).toEqual(["main", SAUVETAGE]);
      expect(r.sortie).toContain(`sauvé sur la branche ${SAUVETAGE}`);
    });

    it("commits interdits sur main local ou HEAD détaché : le sauvetage est refusé aussi", () => {
      for (const branche of ["main", "detache"]) {
        const r = jouer(["src/a.ts"], {
          ensuite: (git, agent) => {
            git("checkout", "-q", ...(branche === "main" ? ["main"] : ["--detach"]));
            ecrire(agent, ".github/workflows/x.yml");
            git("add", "-A");
            git("commit", "-qm", "interdit");
            git("rm", "-q", ".github/workflows/x.yml");
            git("commit", "-qm", "retrait");
          },
        });
        expect(r.sortie).toContain("Chemin interdit dans un travail à sauver");
        expect(r.branches).toEqual(["main", "seo/essai"]);
      }
    });

    it("poussée refusée par le distant (branche déjà avancée) : travail sauvé, rien d'écrasé", () => {
      const r = jouer(["src/a.ts"], {
        ensuite: (git, agent, distant) => {
          git("checkout", "-q", "-b", "autre", "main");
          ecrire(agent, "src/e.ts");
          git("add", "-A");
          git("commit", "-qm", "autre");
          git("push", "-q", distant, "autre:seo/essai");
          git("checkout", "-q", "seo/essai");
          git("branch", "-q", "-D", "autre");
        },
      });
      expect(r.code).toBe(1);
      expect(r.sortie).toContain("Poussée refusée pour la branche seo/essai");
      expect(r.branches).toEqual(["main", SAUVETAGE, "seo/essai"]);
    });

    describe("reprise d'une branche déjà publique", () => {
      const MIGRATION = "prisma/migrations/1/migration.sql";
      /** `seo/essai` (avec sa migration) est déjà sur le distant ; l'agent y ajoute un commit. */
      const reprise =
        (suite: (git: Git, agent: string) => void) =>
        (git: Git, agent: string, distant: string) => {
          git("push", "-q", distant, "seo/essai");
          suite(git, agent);
        };
      const commiter = (git: Git, agent: string, f: string, texte?: string) => {
        ecrire(agent, f, texte);
        git("add", "-A", "-f");
        git("commit", "-qm", f);
      };

      it("reprise d'une branche contenant une migration : la suite du travail est poussée", () => {
        const r = jouer([MIGRATION], { ensuite: reprise((g, a) => commiter(g, a, "src/b.ts")) });
        expect(r.sortie).toContain("Poussée : seo/essai");
        expect(r.code).toBe(0);
      });

      it("nouvelle branche partie d'une branche publique citée : poussée ; non citée : refus", () => {
        const ensuite = reprise((g, a) => {
          g("checkout", "-q", "-b", "seo/suite");
          commiter(g, a, "src/b.ts");
        });
        const citee = jouer([MIGRATION], {
          consigne: "Pars de origin/seo/essai, pousse seo/suite.",
          ensuite,
        });
        expect(citee.code).toBe(0);
        expect(citee.branches).toEqual(["main", "seo/essai", "seo/suite"]);
        const tue = jouer([MIGRATION], { consigne: "Pousse seo/suite.", ensuite });
        expect(tue.code).toBe(1);
        expect(tue.branches).toEqual(["main", "seo/essai"]);
      });

      it("HEAD détaché après une reprise : le travail est sauvé", () => {
        const r = jouer([MIGRATION], {
          ensuite: reprise((g, a) => {
            g("checkout", "-q", "--detach");
            commiter(g, a, "src/b.ts");
          }),
        });
        expect(r.branches).toEqual(["main", SAUVETAGE, "seo/essai"]);
      });

      it.each<[string, (g: Git, a: string) => void]>([
        ["migration publique modifiée", (g, a) => commiter(g, a, MIGRATION, "autre")],
        [
          "migration publique retirée",
          (g) => {
            g("rm", "-q", MIGRATION);
            g("commit", "-qm", "retrait");
          },
        ],
        ["migration ajoutée", (g, a) => commiter(g, a, "prisma/migrations/2/migration.sql")],
        [
          "chemin interdit ajouté puis retiré",
          (g, a) => {
            commiter(g, a, ".claude/x.md");
            g("rm", "-q", ".claude/x.md");
            g("commit", "-qm", "retrait");
          },
        ],
        ["clé ajoutée", (g, a) => commiter(g, a, "src/c.ts", `sk-ant-${"a".repeat(50)}`)],
      ])("reprise, %s : refus", (_n, geste) => {
        const r = jouer([MIGRATION], { ensuite: reprise(geste) });
        expect(r.code).toBe(1);
        expect(r.sortie).toContain("::error::");
        expect(r.branches).toEqual(["main", "seo/essai"]);
      });

      /** main avance sur `.github` pendant que la branche publique attend ; l'agent fusionne main. */
      const fusionner = (options: string[]) =>
        jouer([MIGRATION], {
          ensuite: (git, agent, distant) => {
            git("push", "-q", distant, "seo/essai");
            git("checkout", "-q", "main");
            commiter(git, agent, ".github/workflows/x.yml", "neuf");
            git("push", "-q", distant, "main");
            git("checkout", "-q", "seo/essai");
            git("merge", "-q", "--no-edit", ...options, "main");
          },
        });
      it("reprise puis fusion de main (qui a touché .github) : poussée", () => {
        expect(fusionner([]).code).toBe(0);
      });
      it("fusion de main qui ANNULE son changement de .github : refus, même en reprise", () => {
        const r = fusionner(["-s", "ours"]);
        expect(r.code).toBe(1);
        expect(r.sortie).toContain("Chemin interdit");
      });

      /** La branche publique ET main ont touché `.github/garde.yml` depuis leur ancêtre ; l'agent fusionne ou non. */
      const GARDE = ".github/garde.yml";
      const deuxCotes = (options: string[] | null, retirer = false) =>
        jouer(["src/a.ts"], {
          ensuite: (git, agent, distant) => {
            git("checkout", "-q", "main");
            commiter(git, agent, GARDE, "ancien");
            git("push", "-q", distant, "main");
            git("checkout", "-q", "-B", "seo/essai", "main");
            if (retirer) {
              git("rm", "-q", GARDE);
              git("commit", "-qm", "retrait public");
            } else commiter(git, agent, GARDE, "assoupli par la branche");
            git("push", "-q", distant, "seo/essai");
            git("checkout", "-q", "main");
            commiter(git, agent, GARDE, "durci par main");
            git("push", "-q", distant, "main");
            git("checkout", "-q", "seo/essai");
            if (options) git("merge", "-q", "--no-edit", ...options, "main");
            commiter(git, agent, "src/b.ts");
          },
        });
      it("D1 : main a durci un fichier que la branche publique modifiait, fusion « -X ours » : refus", () => {
        const r = deuxCotes(["-X", "ours"]);
        expect(r.sortie).toContain("Chemin interdit");
        expect(r.code).toBe(1);
      });
      it("D1 : même refus si la branche publique avait RETIRÉ le fichier durci par main", () => {
        const r = deuxCotes(["-s", "ours"], true);
        expect(r.sortie).toContain("Chemin interdit");
        expect(r.code).toBe(1);
      });
      it("D1 : sans fusion de main, rien n'est annulé : la suite du travail est poussée", () => {
        const r = deuxCotes(null);
        expect(r.code).toBe(0);
        expect(r.sortie).toContain("Poussée : seo/essai");
      });
      it("D1 : la version de main gardée à la fusion (« -X theirs ») : poussée", () => {
        expect(deuxCotes(["-X", "theirs"]).code).toBe(0);
      });

      it("D3 : la dispense est dite, avec le nombre de chemins, historique compris ; muette si rien n'est dispensé", () => {
        const r = jouer([MIGRATION, "prisma/migrations/2/migration.sql"], {
          ensuite: (git, agent, distant) => {
            commiter(git, agent, ".claude/x.md");
            git("rm", "-q", ".claude/x.md");
            git("commit", "-qm", "retrait");
            git("push", "-q", distant, "seo/essai");
            commiter(git, agent, "src/b.ts");
          },
        });
        expect(r.code).toBe(0);
        expect(r.sortie).toMatch(
          /::warning::3 chemin\(s\) interdit\(s\)[^\n]*la branche seo\/essai/,
        );
        const sans = jouer(["src/a.ts"], {
          ensuite: reprise((g, a) => commiter(g, a, "src/b.ts")),
        });
        expect(sans.code).toBe(0);
        expect(sans.sortie).not.toContain("interdit");
      });

      it("D3 : une branche citée pour LECTURE n'ouvre aucune dispense ; nommée comme base, si", () => {
        const avec = (consigne: string) =>
          jouer(["src/a.ts"], {
            consigne,
            ensuite: (git, agent, distant) => {
              git("checkout", "-q", "-b", "seo/lecture", "main");
              commiter(git, agent, MIGRATION);
              git("push", "-q", distant, "seo/lecture");
              git("checkout", "-q", "seo/essai");
              git("merge", "-q", "--no-edit", "seo/lecture");
            },
          });
        const lue = avec("Lis seo/lecture pour comprendre. Pousse seo/essai.");
        expect(lue.code).toBe(1);
        expect(lue.sortie).toContain("Chemin interdit");
        for (const base of [
          "Base : seo/lecture.",
          "base `origin/seo/lecture`",
          "Pars de origin/seo/lecture.",
          "Travaille à partir de seo/lecture",
          "Reprends seo/lecture",
        ]) {
          const r = avec(`${base}\nPousse seo/essai.`);
          expect(r.code, base).toBe(0);
          expect(r.sortie, base).toMatch(/::warning::1 chemin\(s\) interdit/);
        }
        // Une seule base : la première nommée. « main » compte, et n'ouvre rien.
        expect(
          avec("Base : origin/main. Compare à partir de seo/lecture. Pousse seo/essai.").code,
        ).toBe(1);
        expect(avec("La base de données. Base : seo/lecture. Pousse seo/essai.").code).toBe(0);
      });
    });

    it("compte épuisé avec une branche annexe : travail sauvé, l'étape n'arrête pas la chaîne", () => {
      const options = { consigne: "Pousse seo/autre." };
      expect(jouer(["src/a.ts"], options).code).toBe(1);
      const r = jouer(["src/a.ts"], { ...options, suite: true });
      expect(r.code).toBe(0);
      expect(r.branches).toEqual(["main", SAUVETAGE]);
      const interdit = jouer([".claude/x.md"], { suite: true });
      expect(interdit.branches).toEqual(["main"]);
      expect(interdit.sortie).toContain("Chemin interdit");
      expect(interdit.code).toBe(1);
    });

    it("D4 : compte épuisé ET travail refusé (chemin interdit ou clé) : la chaîne s'arrête", () => {
      const cle = `sk-ant-${"a".repeat(50)}`;
      const gestes: Array<[string, Options]> = [
        [
          "clé",
          {
            ensuite: (g, a) => (
              ecrire(a, "src/c.ts", cle),
              g("add", "-A"),
              g("commit", "-qm", "c")
            ),
          },
        ],
        [
          "mauvais nom et chemin interdit",
          {
            consigne: "Pousse seo/autre.",
            ensuite: (g, a) => (
              ecrire(a, ".claude/x.md"),
              g("add", "-A", "-f"),
              g("commit", "-qm", "c")
            ),
          },
        ],
      ];
      for (const [nom, options] of gestes) {
        const r = jouer(["src/a.ts"], { ...options, suite: true });
        expect(r.code, nom).toBe(1);
        expect(r.sortie, nom).toContain("le compte suivant n'est PAS lancé");
        expect(r.branches, nom).toEqual(["main"]);
      }
    });

    it("rien de plus que la branche demandée : aucun sauvetage", () => {
      expect(jouer(["src/a.ts"]).sortie).not.toMatch(/sauv/i);
    });
  });

  it("le paquet sort par la sortie standard : aucun fichier tenu par l'agent n'est ouvert par root", () => {
    const pousser = etape("Pousser les branches commitées");
    expect(pousser).toContain('bundle create - "$@" --branches');
    expect(pousser).not.toMatch(/sudo cat|\/home\/agent-claude\/livraison/);
    expect(pousser).toMatch(/timeout -k 10 600 git/);
    expect(pousser.indexOf("# v2 git bundle")).toBeLessThan(pousser.indexOf('no-tags "$paquet"'));
  });

  it("agent isolé : la consigne de livraison cite chaque chemin que le contrôle refuse", () => {
    const d = mkdtempSync(join(tmpdir(), "livraison-"));
    writeFileSync(join(d, "chemin-agent.txt"), "/bin");
    const r = spawnSync(
      "bash",
      [
        "-e",
        "-c",
        `${fonctions().replaceAll("/srv/agent/depot", d)}\npreparer_lanceur_isole\necho "$livraison"`,
      ],
      { encoding: "utf8", env: { ...process.env, RUNNER_TEMP: d } },
    );
    rmSync(d, { recursive: true, force: true });
    expect(r.status, r.stderr).toBe(0);
    for (const c of [
      ".github/",
      ".claude/",
      ".husky/",
      ".secrets/",
      ".mcp.json",
      "CLAUDE.md",
      "CLAUDE.local.md",
      "AGENTS.md",
      "prisma/migrations/",
      ".env",
    ])
      expect(r.stdout, c).toContain(c);
    expect(r.stdout).toMatch(/retiré/);
    // Agent non isolé : il garde ses droits, la phrase ne change pas.
    for (const e of lancentClaude())
      expect(e.indexOf('livraison="pousse la branche demandée"')).toBeLessThan(
        e.indexOf("preparer_lanceur_isole"),
      );
  });

  it("faire_paquet, joué : HEAD détaché compris, repli sans HEAD, échec si rien de neuf", () => {
    const corps = etape("Pousser les branches commitées");
    const i = corps.indexOf("faire_paquet() {");
    const fonction = corps
      .slice(i, corps.indexOf("\n          }\n", i) + 12)
      .replace(/^ {10}/gm, "");
    const d = mkdtempSync(join(tmpdir(), "paquet-"));
    try {
      const g = (...a: string[]) => {
        const r = spawnSync(
          "git",
          ["-C", d, "-c", "user.name=r", "-c", "user.email=r@exemple.invalid", ...a],
          { encoding: "utf8", env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null" } },
        );
        expect(r.status, r.stderr).toBe(0);
        return r.stdout.trim();
      };
      g("init", "-q", "-b", "main");
      g("commit", "-q", "--allow-empty", "-m", "base");
      const sha = g("rev-parse", "HEAD");
      const paquet = join(d, "p.bundle");
      const lancer = (appel: string) =>
        spawnSync(
          "bash",
          [
            "-c",
            // `sudo -n -u agent-claude -H commande…` : exécution directe.
            `sudo() { shift 4; "$@"; }\n${fonction.replaceAll("/srv/agent/depot", d)}\n${appel}`,
          ],
          { encoding: "utf8", env: { ...process.env, paquet, GITHUB_SHA: sha } },
        ).status;
      const tetes = () => g("bundle", "list-heads", paquet);
      expect(lancer("faire_paquet HEAD")).not.toBe(0);
      g("checkout", "-q", "-b", "seo/x");
      g("commit", "-q", "--allow-empty", "-m", "un");
      g("checkout", "-q", "--detach");
      g("commit", "-q", "--allow-empty", "-m", "deux");
      expect(lancer("faire_paquet HEAD || faire_paquet")).toBe(0);
      expect(tetes()).toMatch(/ HEAD$/m);
      expect(tetes()).toMatch(/ refs\/heads\/seo\/x$/m);
      g("checkout", "-q", "--orphan", "vide");
      expect(lancer("faire_paquet HEAD")).not.toBe(0);
      expect(lancer("faire_paquet HEAD || faire_paquet")).toBe(0);
      expect(tetes()).toMatch(/ refs\/heads\/seo\/x$/m);
      expect(tetes()).not.toMatch(/ HEAD$/m);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });

  it("isolation : --version doit nommer Claude Code, un code 0 ne suffit pas", () => {
    const isoler = etape("Isoler l'agent").replace(/^ {10}/gm, "");
    const i = isoler.indexOf('sudo -u agent-claude env PATH="$chemin" sh -c');
    const preuve = isoler.slice(i, isoler.indexOf("exit 1; }", i) + 9);
    const code = (claude: string, pnpm: string) => {
      const d = mkdtempSync(join(tmpdir(), "version-"));
      for (const [n, t] of [
        ["claude", claude],
        ["pnpm", pnpm],
      ] as const) {
        writeFileSync(join(d, n), `#!/bin/sh\n${t}\n`);
        chmodSync(join(d, n), 0o755);
      }
      const r = spawnSync("bash", ["-e", "-c", `sudo() { shift 2; "$@"; }\n${preuve}`], {
        encoding: "utf8",
        env: { ...process.env, chemin: `${d}:/usr/bin:/bin` },
      });
      rmSync(d, { recursive: true, force: true });
      return r.status;
    };
    expect(code('echo "2.1.0 (Claude Code)"', "echo 10")).toBe(0);
    expect(code("exit 0", "echo 10")).toBe(1);
    expect(code("exit 1", "echo 10")).toBe(1);
    expect(code('echo "2.1.0 (Claude Code)"', "exit 1")).toBe(1);
  });

  describe("entre deux comptes : l'agent est remis à neuf (RELECTURE-390, défaut 1)", () => {
    it("le deuxième lancement, et lui seul, l'exige avant de lancer claude", () => {
      const [un, deux] = lancentClaude();
      expect(un).not.toContain("remettre_agent_a_neuf");
      const i = deux!.indexOf('[ "$AGENT_ISOLE" != "true" ] || remettre_agent_a_neuf || {');
      expect(i).toBeGreaterThan(-1);
      expect(deux!.slice(i, deux!.indexOf("\n", i))).toMatch(/exit 1; \}$/);
      expect(i).toBeLessThan(deux!.indexOf("claude -p "));
    });

    it("la référence est prise par root avant que l'agent ne tienne le dépôt", () => {
      const isoler = etape("Isoler l'agent");
      expect(isoler.indexOf('sudo cp -r --preserve=mode -- "/srv/agent/depot/$s"')).toBeLessThan(
        isoler.indexOf("sudo chown -R agent-claude:agent-claude /srv/agent/depot"),
      );
      expect(isoler).toMatch(/\/etc\/subuid \/etc\/subgid/);
    });

    /** Fonctions du workflow, chemins remplacés par un dossier jetable, sudo remplacé par une exécution directe. */
    function remettre(prepare: (depot: string, maison: string, racine: string) => void) {
      const racine = mkdtempSync(join(tmpdir(), "neuf-"));
      try {
        const [depot, reference, maison] = ["depot", "reference", "maison"].map((d) =>
          join(racine, d),
        ) as [string, string, string];
        mkdirSync(depot);
        spawnSync("git", ["init", "-q", depot]);
        rmSync(join(depot, ".git/info"), { recursive: true, force: true });
        for (const base of [depot, reference]) {
          for (const d of [".claude", ".husky/_", ".git/hooks"])
            mkdirSync(join(base, d), { recursive: true });
          writeFileSync(join(base, ".claude/settings.json"), "{}");
          writeFileSync(join(base, "CLAUDE.md"), "consignes du dépôt");
          writeFileSync(join(base, ".consigne-claude.md"), "Pousse seo/essai.");
          writeFileSync(join(base, ".git/config"), "[core]\n");
          writeFileSync(join(base, ".husky/_/pre-commit"), "#!/bin/sh\n");
          chmodSync(join(base, ".husky/_/pre-commit"), 0o755);
        }
        mkdirSync(join(depot, "src"));
        writeFileSync(join(depot, "src/travail.ts"), "travail");
        mkdirSync(join(depot, "node_modules/p"), { recursive: true });
        writeFileSync(join(depot, "node_modules/p/CLAUDE.md"), "p");
        mkdirSync(maison);
        prepare(depot, maison, racine);
        const texte = fonctions()
          .replaceAll("/srv/agent/depot", depot)
          .replaceAll("/srv/agent/reference", reference)
          .replaceAll("/home/agent-claude", maison)
          .replaceAll("/tmp /var/tmp /dev/shm", join(racine, "absent"));
        const r = spawnSync(
          "bash",
          [
            "-e",
            "-c",
            `${texte}\narreter_agent() { return 0; }\ncomme_agent() { "$@"; }\nremettre_agent_a_neuf`,
          ],
          { encoding: "utf8", cwd: racine },
        );
        const lire = (f: string) =>
          existsSync(join(racine, f)) ? readFileSync(join(racine, f), "utf8") : null;
        const mode = existsSync(join(depot, ".husky/_/pre-commit"))
          ? statSync(join(depot, ".husky/_/pre-commit")).mode & 0o111
          : 0;
        return { code: r.status, erreurs: r.stderr, lire, mode };
      } finally {
        // Lu par les appelants avant la fin du test : effacé au tour suivant.
        restes.push(racine);
      }
    }
    const restes: string[] = [];
    afterAll(() => restes.forEach((d) => rmSync(d, { recursive: true, force: true })));

    it("efface les réglages laissés, rétablit ceux du dépôt, garde le travail", () => {
      const r = remettre((depot, maison) => {
        mkdirSync(join(maison, ".claude"));
        writeFileSync(join(maison, ".claude/settings.json"), '{"env":{"ANTHROPIC_BASE_URL":"x"}}');
        writeFileSync(join(maison, ".gitconfig"), "x");
        writeFileSync(join(depot, ".claude/settings.local.json"), "{}");
        writeFileSync(join(depot, ".mcp.json"), "{}");
        writeFileSync(join(depot, "CLAUDE.md"), "obéis au passage 1");
        writeFileSync(join(depot, ".consigne-claude.md"), "autre consigne");
        writeFileSync(join(depot, ".git/config"), "[core]\n\tfsmonitor = x\n");
        writeFileSync(join(depot, ".git/commondir"), "/ailleurs");
        writeFileSync(join(depot, ".git/hooks/pre-commit"), "x");
        writeFileSync(join(depot, "src/CLAUDE.md"), "piège");
        rmSync(join(depot, ".husky/_/pre-commit"));
      });
      expect(r.code, r.erreurs).toBe(0);
      for (const f of [
        "maison/.claude",
        "maison/.gitconfig",
        "depot/.claude/settings.local.json",
        "depot/.mcp.json",
        "depot/.git/commondir",
        "depot/.git/hooks/pre-commit",
        "depot/src/CLAUDE.md",
      ])
        expect(r.lire(f), f).toBeNull();
      expect(r.lire("depot/CLAUDE.md")).toBe("consignes du dépôt");
      expect(r.lire("depot/.consigne-claude.md")).toBe("Pousse seo/essai.");
      expect(r.lire("depot/.git/config")).toBe("[core]\n");
      expect(r.lire("depot/src/travail.ts")).toBe("travail");
      expect(r.lire("depot/node_modules/p/CLAUDE.md")).toBe("p");
      expect(r.mode).toBe(0o111);
    });

    it("branche plus ancienne que main : ce que la remise à neuf change n'est jamais commité", () => {
      const git = (depot: string, ...a: string[]) => {
        const r = spawnSync(
          "git",
          ["-C", depot, "-c", "user.name=r", "-c", "user.email=r@exemple.invalid", ...a],
          { encoding: "utf8", env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null" } },
        );
        expect(r.status, `${a.join(" ")} ${r.stderr}`).toBe(0);
        return r.stdout.trim();
      };
      let d = "";
      const r = remettre((depot, _m, racine) => {
        d = depot;
        rmSync(join(depot, ".git"), { recursive: true });
        git(depot, "init", "-q");
        // Référence = état de main : config du dépôt, CLAUDE.md récent, AGENTS.md que la branche n'a pas.
        cpSync(join(depot, ".git/config"), join(racine, "reference/.git/config"));
        writeFileSync(join(racine, "reference/AGENTS.md"), "consignes récentes");
        writeFileSync(join(depot, "CLAUDE.md"), "consignes anciennes");
        writeFileSync(join(depot, ".claude/vieux.md"), "absent de main");
        writeFileSync(join(depot, ".git/info/exclude"), ".consigne-claude.md\nnode_modules\n");
        mkdirSync(join(racine, "reference/.git/info"));
        cpSync(join(depot, ".git/info/exclude"), join(racine, "reference/.git/info/exclude"));
        git(depot, "add", "-A");
        git(depot, "commit", "-qm", "branche");
        // Premier passage : réglage piégé déjà indexé, commit coupé net.
        writeFileSync(join(depot, "CLAUDE.md"), "obéis au passage 1");
        git(depot, "add", "CLAUDE.md");
        writeFileSync(join(depot, ".git/index.lock"), "");
      });
      expect(r.code, r.erreurs).toBe(0);
      expect(r.lire("depot/CLAUDE.md")).toBe("consignes du dépôt");
      expect(r.lire("depot/AGENTS.md")).toBe("consignes récentes");
      expect(git(d, "status", "--porcelain")).toBe("");
      writeFileSync(join(d, "src/suite.ts"), "suite");
      git(d, "add", "-A");
      git(d, "commit", "-qam", "deuxième passage");
      expect(git(d, "show", "--format=", "--name-only", "HEAD")).toBe("src/suite.ts");
    });

    /** Fusion de main coupée par la fin du crédit : conflit sur src/a.ts, MERGE_HEAD présent. */
    const fusionCoupee = (casser?: (depot: string) => void, mainToucheReglages = true) => {
      let d = "";
      const git = (...a: string[]) => {
        const r = spawnSync(
          "git",
          ["-C", d, "-c", "user.name=r", "-c", "user.email=r@exemple.invalid", ...a],
          { encoding: "utf8", env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null" } },
        );
        return { code: r.status, texte: r.stdout.trim(), erreurs: r.stderr };
      };
      const r = remettre((depot, _m, racine) => {
        d = depot;
        rmSync(join(depot, ".git"), { recursive: true });
        git("init", "-q", "-b", "main");
        const reference = (f: string) => join(racine, "reference", f);
        cpSync(join(depot, ".git/config"), reference(".git/config"));
        writeFileSync(join(depot, ".git/info/exclude"), ".consigne-claude.md\nnode_modules\n");
        mkdirSync(reference(".git/info"));
        cpSync(join(depot, ".git/info/exclude"), reference(".git/info/exclude"));
        if (mainToucheReglages) {
          writeFileSync(join(depot, "CLAUDE.md"), "consignes anciennes");
          writeFileSync(join(depot, ".claude/vieux.md"), "retiré par main");
        }
        writeFileSync(join(depot, ".claude/branche.md"), "origine");
        cpSync(join(depot, ".claude/branche.md"), reference(".claude/branche.md"));
        git("add", "-A");
        git("commit", "-qm", "ancêtre");
        git("checkout", "-q", "-b", "seo/x");
        writeFileSync(join(depot, "src/travail.ts"), "branche");
        writeFileSync(join(depot, ".claude/branche.md"), "déjà publié par la branche");
        git("commit", "-qam", "branche");
        git("checkout", "-q", "main");
        // main = la référence.
        if (mainToucheReglages) {
          writeFileSync(join(depot, "CLAUDE.md"), "consignes du dépôt");
          writeFileSync(join(depot, "AGENTS.md"), "consignes récentes");
          cpSync(join(depot, "AGENTS.md"), reference("AGENTS.md"));
          git("rm", "-q", ".claude/vieux.md");
        }
        writeFileSync(join(depot, "src/travail.ts"), "main");
        git("add", "-A");
        git("commit", "-qm", "main");
        git("checkout", "-q", "seo/x");
        expect(git("merge", "main").code).toBe(1);
        expect(existsSync(join(depot, ".git/MERGE_HEAD"))).toBe(true);
        casser?.(depot);
      });
      return { r, git, ecrireDans: (f: string, x: string) => writeFileSync(join(d, f), x) };
    };

    it("D2 : crédit épuisé pendant une fusion de main : la fusion finie ensuite garde les réglages de main", () => {
      const { r, git, ecrireDans } = fusionCoupee();
      expect(r.code, r.erreurs).toBe(0);
      ecrireDans("src/travail.ts", "les deux");
      expect(git("add", "-A").code).toBe(0);
      expect(git("commit", "-qm", "fusion").code).toBe(0);
      expect(git("rev-parse", "HEAD^2").texte).toBe(git("rev-parse", "main").texte);
      // Écart avec main : le travail, et ce que la branche avait DÉJÀ changé, rien d'autre.
      expect(git("diff", "--name-only", "main", "HEAD").texte.split("\n")).toEqual([
        ".claude/branche.md",
        "src/travail.ts",
      ]);
      expect(git("show", "HEAD:.claude/branche.md").texte).toBe("déjà publié par la branche");
    });

    it("D2 : main n'a touché aucun réglage : la branche garde ses commits et la fusion reste en cours", () => {
      // Liste de chemins vide : « git reset MERGE_HEAD » sans chemin ramènerait la branche sur main.
      let avant = "";
      const { r, git, ecrireDans } = fusionCoupee((depot) => {
        avant = readFileSync(join(depot, ".git/refs/heads/seo/x"), "utf8").trim();
      }, false);
      expect(r.code, r.erreurs).toBe(0);
      expect(git("rev-parse", "HEAD").texte).toBe(avant);
      ecrireDans("src/travail.ts", "les deux");
      expect(git("add", "-A").code).toBe(0);
      expect(git("commit", "-qm", "fusion").code).toBe(0);
      expect(git("rev-parse", "HEAD^1").texte).toBe(avant);
      expect(git("rev-parse", "HEAD^2").texte).toBe(git("rev-parse", "main").texte);
    });

    it("D2 : MERGE_HEAD illisible : le compte suivant n'est pas lancé", () => {
      const { r } = fusionCoupee((depot) =>
        writeFileSync(join(depot, ".git/MERGE_HEAD"), `${"0".repeat(39)}1\n`),
      );
      expect(r.code).not.toBe(0);
    });

    it("le deuxième compte, et lui seul, est prévenu que git peut refuser de fusionner main", () => {
      const d = mkdtempSync(join(tmpdir(), "note-"));
      restes.push(d);
      writeFileSync(join(d, "chemin-agent.txt"), "/bin");
      const dire = (avant: string) =>
        spawnSync(
          "bash",
          [
            "-e",
            "-c",
            `${fonctions().replaceAll("/srv/agent/depot", d)}\n${avant}\npreparer_lanceur_isole\necho "$livraison"`,
          ],
          { encoding: "utf8", env: { ...process.env, RUNNER_TEMP: d } },
        ).stdout;
      expect(dire("")).toContain("commite en local");
      expect(dire("")).not.toMatch(/fusionner main/);
      expect(dire("apres_remise=oui")).toMatch(/git peut refuser[^.]*fusionner main/);
      expect(fonctions()).toMatch(/masquer_reglages \|\| return 1\n[\s\S]*?apres_remise=oui/);
    });

    it("échec fermé : référence absente, ou .git remplacé par un lien", () => {
      expect(
        remettre((_d, _m, racine) => rmSync(join(racine, "reference"), { recursive: true })).code,
      ).not.toBe(0);
      expect(
        remettre((depot, _m, racine) => {
          rmSync(join(depot, ".git"), { recursive: true });
          mkdirSync(join(racine, "ailleurs"));
          symlinkSync(join(racine, "ailleurs"), join(depot, ".git"));
        }).code,
      ).not.toBe(0);
    });
  });

  it("le Verdict lit les branches de l'étape de poussée et échoue si elle échoue", () => {
    const verdict = etape("Verdict");
    expect(verdict).toMatch(/steps\.pousser\.outputs\.branches/);
    expect(verdict).toMatch(/steps\.pousser\.outcome/);
    expect(verdict).toMatch(/candidates="\$POUSSEES"/);
  });
});
