/**
 * Garde — P-autonomie-12 : l'agent lancé par « Claude (crédit API) » ne tient aucun jeton GitHub.
 *
 * Il commite en local ; une étape SUIVANTE, hors agent, pousse après contrôle. Ce test lit le
 * workflow et rougit si l'agent retrouve `GH_TOKEN`, un secret autre que sa clé Anthropic, si le
 * checkout garde le jeton dans `.git/config`, ou si le job redemande `pull-requests: write`.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const YAML = readFileSync(join(process.cwd(), ".github/workflows/claude-credit-api.yml"), "utf8");

function etapes(): string[] {
  const corps = YAML.slice(YAML.indexOf("\n    steps:"));
  return corps.split(/\n      - (?=name:|uses:)/).slice(1);
}

function etape(nom: string): string {
  const e = etapes().find((x) => x.startsWith(`name: ${nom}`));
  expect(e, `étape « ${nom} » introuvable`).toBeDefined();
  return e as string;
}

const lancentClaude = () => etapes().filter((e) => /claude -p /.test(e));

describe("Claude (crédit API) — portée de l'agent (P-autonomie-12)", () => {
  it("deux étapes lancent l'agent", () => {
    expect(lancentClaude()).toHaveLength(2);
  });

  it("aucune étape qui lance `claude -p` ne reçoit GH_TOKEN ni GITHUB_TOKEN", () => {
    for (const e of lancentClaude()) {
      expect(e).not.toMatch(/GH_TOKEN/);
      expect(e).not.toMatch(/GITHUB_TOKEN/);
    }
  });

  it("le seul secret vu par l'agent est la clé Anthropic d'un compte", () => {
    for (const e of lancentClaude()) {
      const secrets = [...e.matchAll(/secrets\.([A-Za-z0-9_]+)/g)].map((m) => m[1]);
      expect(secrets.length).toBeGreaterThan(0);
      for (const s of secrets) expect(s).toMatch(/^ANTHROPIC_API_KEY_COMPTE_[ABC]$/);
    }
  });

  it("le checkout ne garde pas le jeton dans .git/config", () => {
    const checkout = etapes().find((e) => /^uses: actions\/checkout@/.test(e));
    expect(checkout).toBeDefined();
    expect(checkout).toMatch(/persist-credentials: false/);
  });

  it("le job n'a pas `pull-requests: write` (contents: write seulement)", () => {
    expect(YAML).not.toMatch(/pull-requests:\s*write/);
    const job = YAML.slice(YAML.indexOf("\n  claude:"), YAML.indexOf("\n    steps:"));
    expect(job).toMatch(/contents: write/);
  });

  it("l'agent n'est plus invité à pousser", () => {
    for (const e of lancentClaude()) {
      expect(e).toMatch(/Tu ne peux ni pousser ni ouvrir de PR/);
      expect(e).not.toMatch(/pousse la branche demandée/);
    }
  });

  describe("étape de poussée hors agent", () => {
    const pousser = etape("Pousser les branches commitées");

    it("tourne toujours, après l'agent et avant le Bilan et le Verdict", () => {
      expect(pousser).toMatch(/if: always\(\)/);
      const noms = etapes().map((e) => e.split("\n")[0]);
      const i = (n: string) => noms.findIndex((x) => x.includes(n));
      expect(i("Pousser les branches")).toBeGreaterThan(i("Claude (compte suivant)"));
      expect(i("Pousser les branches")).toBeLessThan(i("Bilan"));
      expect(i("Pousser les branches")).toBeLessThan(i("Verdict"));
    });

    it("est la seule étape à recevoir GITHUB_TOKEN", () => {
      const avec = etapes().filter((e) => /secrets\.GITHUB_TOKEN/.test(e));
      expect(avec).toHaveLength(1);
      expect(avec[0]).toBe(pousser);
    });

    it("refuse main, les noms hors consigne et chaque chemin interdit", () => {
      expect(pousser).toMatch(/\[ "\$b" = "main" \] && continue/);
      // Nom cité mot pour mot, jamais une sous-chaîne (« seo/x-1 » ne vaut pas « seo/x-12 »).
      expect(pousser).toMatch(/grep -Fxq -- "\$b" <<<"\$jetons"/);
      expect(pousser).not.toMatch(/grep -Fq -- "\$b" <<<"\$consigne"/);
      for (const chemin of [".github/", ".claude/", "prisma/migrations/", ".secrets/", ".env"]) {
        expect(pousser, chemin).toContain(chemin);
      }
      expect(pousser).toMatch(/--no-renames -z "refs\/remotes\/origin\/main\.\.\.\$ref"/);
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
      const i = (n: string) => noms.findIndex((x) => x.includes(n));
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

    it("chaque lancement passe par sudo -u agent-claude, avec la seule clé Anthropic préservée", () => {
      for (const e of lancentClaude()) {
        expect(e).toMatch(
          /sudo -u agent-claude -H --preserve-env=ANTHROPIC_API_KEY,CLAUDE_CODE_SUBPROCESS_ENV_SCRUB \\\n\s+env PATH=/,
        );
        expect(e).toMatch(/arreter_agent \|\|/);
      }
    });

    it("tous les processus de l'agent sont tués avant la poussée, qui lit un paquet git", () => {
      const pousser = etape("Pousser les branches commitées");
      expect(pousser.indexOf("arreter_agent")).toBeLessThan(pousser.indexOf('GH_TOKEN"'));
      expect(pousser).toMatch(/bundle create .* --branches "\^\$GITHUB_SHA"/);
      expect(pousser).not.toMatch(/git fetch[^\n]*GITHUB_WORKSPACE/);
      expect(YAML).toMatch(/kill -s KILL -- -1/);
    });

    it("aucun cache pnpm (le magasin est modifiable par l'agent)", () => {
      expect(YAML).not.toMatch(/^\s*cache:\s*pnpm/m);
    });

    it("le Verdict ne lance pas git dans le dépôt de l'agent", () => {
      expect(etape("Verdict")).toMatch(/git init -q "\$verif"; cd "\$verif"/);
    });
  });

  it("le Verdict lit les branches de l'étape de poussée et échoue si elle échoue", () => {
    const verdict = etape("Verdict");
    expect(verdict).toMatch(/steps\.pousser\.outputs\.branches/);
    expect(verdict).toMatch(/steps\.pousser\.outcome/);
    expect(verdict).toMatch(/candidates="\$POUSSEES"/);
  });
});
