/**
 * Alerte Telegram quand la réservation de dépense du secours SEO est refusée (plafond atteint).
 * Lecture statique du YAML : appel présent dans la branche de refus, aucun montant, jamais bloquant.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const YAML = readFileSync(
  path.join(process.cwd(), ".github", "workflows", "seo-equipe-api.yml"),
  "utf8",
);
const debut = YAML.indexOf("- name: Réserver la dépense");
const fin = YAML.indexOf("\n      - name:", debut + 1);
const reserver = YAML.slice(debut, fin);
const refus = reserver.slice(reserver.indexOf('if [ "$rc" = "2" ]'));
const fonction = reserver.slice(
  reserver.indexOf("alerter_plafond() {"),
  reserver.indexOf("budgets="),
);

describe("seo-equipe-api.yml : alerte Telegram de plafond", () => {
  it("appelle l'alerte dans la branche de refus, avec le secret existant", () => {
    expect(refus.slice(0, refus.indexOf("continue"))).toContain("alerter_plafond");
    expect(fonction).toContain("api.telegram.org");
    expect(reserver).toContain("secrets.TELEGRAM_BOT_TOKEN");
    expect(reserver).toContain("secrets.TELEGRAM_CHAT_ID");
  });
  it("met le motif de refus lu dans le message, sans aucun chiffre de montant", () => {
    const texte = /text=([^"]*)"/.exec(fonction)?.[1] ?? "";
    expect(texte).toContain("refus de réservation");
    expect(texte).toContain("$1");
    expect(refus).toContain("s/^refus=//p");
    expect(refus.slice(0, refus.indexOf("continue"))).toContain('alerter_plafond "$motif"');
    expect(texte).not.toMatch(
      /\$[A-Z_]*(USD|PLAFOND|BUDGET|DEMANDE)|\d+[.,]\d+|€|\$\s?\d{2,}|\d+\s?(usd|eur)/i,
    );
    expect(fonction).not.toMatch(/\$(\{)?(demande|budget|PLAFOND)/);
  });
  it("ne fait jamais échouer le workflow et n'alerte qu'une fois", () => {
    expect(fonction).toContain("-K -");
    expect(fonction).not.toMatch(/curl[^\n]*bot\$TELEGRAM/);
    expect(fonction).toContain("--max-time 10");
    expect(fonction).toContain("|| true");
    expect(fonction).toContain('alerte_plafond_envoyee" = "non"');
  });
});
