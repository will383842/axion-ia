// Le ping IndexNow du déploiement soumet aussi à Bing : il doit passer par la garde de quota,
// et ne jamais pouvoir bloquer une mise en ligne.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const texte = readFileSync(join(process.cwd(), ".github/workflows/deploy-coolify.yml"), "utf8");
const debut = texte.indexOf("\n  indexnow:\n");
const bloc = texte.slice(debut, texte.indexOf("\n  warm:\n", debut));

describe("ping IndexNow du déploiement", () => {
  it("reçoit l'interrupteur et le plafond de la garde de quota (variables du dépôt)", () => {
    expect(debut).toBeGreaterThan(0);
    expect(bloc).toContain("BING_QUOTA_GARDE_ENABLED: ${{ vars.BING_QUOTA_GARDE_ENABLED }}");
    expect(bloc).toContain("BING_QUOTA_PLAFOND_JOUR: ${{ vars.BING_QUOTA_PLAFOND_JOUR }}");
  });
  it("aucun autre job ne l'attend : il ne bloque aucune mise en ligne", () => {
    expect(texte).not.toMatch(/^ {4}needs:.*\bindexnow\b/m);
    expect(texte).not.toMatch(/^ {6}- indexnow$/m);
  });
});
