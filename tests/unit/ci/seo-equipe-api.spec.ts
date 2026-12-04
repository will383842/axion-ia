/**
 * Lot 14 — workflow de secours de l'équipe SEO (crédits API, bascule sur 3 comptes).
 * Lecture du YAML et du script : on verrouille les garde-fous, pas le comportement de GitHub.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const racine = process.cwd();
const YAML = readFileSync(path.join(racine, ".github", "workflows", "seo-equipe-api.yml"), "utf8");
const SCRIPT = readFileSync(path.join(racine, "scripts", "seo-equipe", "verifier-cles.sh"), "utf8");
const TOUT = `${YAML}\n${SCRIPT}`;

describe("seo-equipe-api.yml : garde et déclenchement", () => {
  it("se déclenche à la demande et le mardi", () => {
    expect(YAML).toMatch(/workflow_dispatch:/);
    expect(YAML).toMatch(/cron:\s*"[^"]* \* \* 2"/);
  });

  it("saute si SEO_EQUIPE_SECOURS n'est pas exactement « true »", () => {
    expect(YAML).toMatch(/if:\s*vars\.SEO_EQUIPE_SECOURS == 'true'/);
  });

  it("prend le verrou de la semaine, jeton absent = arrêt propre", () => {
    expect(YAML).toContain("/api/admin/seo-equipe/verrou");
    expect(YAML).toContain("SEO_EQUIPE_JETON");
    expect(YAML).toMatch(/SEO_EQUIPE_JETON absent[^\n]*s'arrête proprement/);
    expect(YAML).toMatch(/409\)/);
  });
});

describe("seo-equipe-api.yml : clés API, ordre A → B → C", () => {
  it("teste les clés dans l'ordre A, B, C avant toute dépense", () => {
    expect(SCRIPT).toMatch(/for X in A B C/);
    const iA = YAML.indexOf("ANTHROPIC_API_KEY_COMPTE_A");
    const iB = YAML.indexOf("ANTHROPIC_API_KEY_COMPTE_B");
    const iC = YAML.indexOf("ANTHROPIC_API_KEY_COMPTE_C");
    expect(iA).toBeGreaterThan(-1);
    expect(iA).toBeLessThan(iB);
    expect(iB).toBeLessThan(iC);
    // Le test des clés précède l'étape de dépense.
    expect(YAML.indexOf("id: cles")).toBeLessThan(YAML.indexOf("id: passage"));
    expect(SCRIPT).toContain('"max_tokens\\":1');
  });

  it("la clé C est optionnelle (absente = ignorée, signalée)", () => {
    expect(SCRIPT).toMatch(/optionnelle/);
    expect(YAML).toMatch(/secrets absents/);
  });

  it("détecte « credit balance » et 401, au test comme pendant le passage", () => {
    expect(SCRIPT).toMatch(/credit balance/);
    expect(SCRIPT).toMatch(/"401"/);
    expect(YAML).toMatch(/test\("credit balance"; "i"\)/);
    expect(YAML).toMatch(/bascule sur la clé suivante/);
  });

  it("alerte Telegram par clé vide, sans valeur de clé dans le message", () => {
    expect(SCRIPT).toMatch(/clé API compte \$X vide/);
    expect(SCRIPT).toContain("TELEGRAM_BOT_TOKEN");
    const messages = SCRIPT.match(/alerte_telegram "[^"]*"/g) ?? [];
    expect(messages.length).toBeGreaterThan(0);
    for (const m of messages) expect(m).not.toMatch(/\$cle|\$\{!var|API_KEY/);
  });

  it("toutes les clés vides : alerte, verrou echoue, échec visible, aucune dépense", () => {
    expect(SCRIPT).toMatch(/toutes les clés API sont vides : la routine forfait Max reprend/);
    expect(YAML).toMatch(/"etat\\":\\"echoue\\"/);
    const i = YAML.indexOf("id: toutvide");
    const bloc = YAML.slice(i, YAML.indexOf("\n      - uses:", i));
    expect(bloc).toMatch(/steps\.cles\.outputs\.etat == 'vide'/);
    expect(bloc).toMatch(/exit 1/);
    // Les étapes de dépense ne tournent que si une clé est utilisable.
    const passage = YAML.slice(YAML.indexOf("id: passage"));
    expect(passage.slice(0, 400)).toMatch(/steps\.cles\.outputs\.etat == 'ok'/);
  });
});

describe("seo-equipe-api.yml : plafonds", () => {
  it("plafond par passage 30 $, mensuel 80 $, tours par rôle", () => {
    expect(YAML).toMatch(/PLAFOND_PASSAGE_USD: "30"/);
    expect(YAML).toMatch(/PLAFOND_MENSUEL_USD: "80"/);
    expect(YAML).toMatch(/TOURS_CHEF: "60"/);
    expect(YAML).toMatch(/TOURS_SPECIALISTE: "80"/);
    expect(YAML).toMatch(/TOURS_RELECTEUR: "40"/);
    expect(YAML).toContain("--max-turns");
    expect(YAML).toContain("--max-budget-usd");
    expect(YAML).toContain("total_cost_usd");
  });
});

describe("seo-equipe-api.yml : sécurité (dépôt public)", () => {
  it("aucun artefact", () => {
    expect(YAML).not.toMatch(/upload-artifact|download-artifact/);
  });

  it("jamais set -x ni mode debug", () => {
    expect(TOUT).not.toMatch(/(^|[;&|]\s*)set\s+-[a-z]*x/m);
    expect(TOUT).not.toMatch(/ACTIONS_STEP_DEBUG|ACTIONS_RUNNER_DEBUG|bash -x/);
  });

  it("la consigne est lue dans un fichier, jamais dans env:", () => {
    expect(YAML).toContain("docs/equipe-seo-geo/CONSIGNE.md");
    expect(YAML).not.toMatch(/inputs\.consigne|CONSIGNE:/);
    expect(YAML).not.toMatch(/\n\s+consigne:/);
  });

  it("les clés ne passent que par env: d'étape et sont masquées, jamais en argument", () => {
    expect(YAML).not.toMatch(/\$\{\{\s*secrets\.ANTHROPIC_API_KEY[^}]*\}\}[^\n]*\n\s+run:/);
    expect(TOUT).toContain("::add-mask::");
    // Chaque occurrence d'un secret dans le YAML est une valeur d'env: (clé: ${{ secrets.X }}).
    for (const l of YAML.split("\n").filter((x) => x.includes("${{ secrets."))) {
      expect(l, l).toMatch(/^\s+[A-Z_]+: \$\{\{ secrets\.[A-Z_]+ \}\}$/);
    }
    // curl lit l'en-tête secret sur stdin : aucune clé dans la ligne de commande.
    expect(SCRIPT).toMatch(/printf 'header = "x-api-key: %s"/);
    expect(TOUT).not.toMatch(/-H\s+"?x-api-key:\s*\$/);
    expect(TOUT).not.toMatch(/Authorization: Bearer \$/);
  });

  it("aucun texte de réponse dans le journal", () => {
    expect(YAML).not.toMatch(/\.result\)?\s*\}\}|jq -r '\.\[\] \| \.result/);
    expect(YAML).toMatch(/JAMAIS affiché/);
  });

  it("permissions minimales", () => {
    expect(YAML).toMatch(/^permissions:\n {2}contents: read$/m);
    expect(YAML).not.toMatch(/pull-requests:\s*write|id-token|packages:/);
  });
});
