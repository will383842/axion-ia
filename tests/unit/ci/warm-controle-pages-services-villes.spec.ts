/**
 * Job `warm` de `deploy-coolify.yml` — contrôle des pages services × villes.
 * Ces pages sont fabriquées à la demande (rien au build) ; l'étape les appelle après la mise
 * en ligne et doit échouer sur un noindex ou un statut non 200.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const WORKFLOW = readFileSync(
  path.join(process.cwd(), ".github", "workflows", "deploy-coolify.yml"),
  "utf8",
);
const ETAPE = WORKFLOW.slice(
  WORKFLOW.indexOf("Préchauffage + contrôle des pages services × villes"),
);

describe("deploy-coolify.yml — contrôle des pages services × villes", () => {
  it("lit les 5 sous-plans en ligne", () => {
    for (const svc of [
      "audit",
      "interventions",
      "implementation",
      "un-a-un",
      "sites-web-augmentes",
    ]) {
      expect(ETAPE).toContain(svc);
    }
    expect(ETAPE).toContain("/sitemap/services-villes-${svc}.xml");
  });

  it("échoue sur noindex (balise ou en-tête) et sur statut non 200, sans retour arrière", () => {
    expect(ETAPE).toMatch(/x-robots-tag:\.\*noindex/);
    expect(ETAPE).toMatch(/name="robots"/);
    expect(ETAPE).toContain('"${code}" != "200"');
    expect(ETAPE).toContain("exit 1");
    expect(ETAPE).not.toMatch(/rollback|redeploy/i);
  });

  it("s'exécute dans le job warm, après le déploiement réussi", () => {
    const warm = WORKFLOW.slice(WORKFLOW.indexOf("\n  warm:"));
    expect(warm).toContain("needs: deploy");
    expect(warm.indexOf("Préchauffage + contrôle des pages services × villes")).toBeGreaterThan(0);
  });

  it("borne la durée : curl -m 15 par page et 8 minutes sur l'étape", () => {
    expect(ETAPE).toContain("timeout-minutes: 8");
    expect(ETAPE).toMatch(/curl -sS -m 15 [^\n]*-D "\$\{hdr\}"/);
    expect(ETAPE).not.toMatch(/-m 40/);
  });

  it("alerte Telegram dans une étape dédiée, sur écart ET sur dépassement du délai", () => {
    const alerte = ETAPE.slice(ETAPE.indexOf("name: Alerte du contrôle services × villes"));
    expect(ETAPE).toContain("id: controle-villes");
    expect(alerte).toContain("if: failure() && steps.controle-villes.outcome == 'failure'");
    expect(alerte).toContain("/api/internal/deploy-notify");
    expect(alerte).toContain("X-Revalidate-Secret: ${REVALIDATE_SECRET}");
    expect(alerte).toContain("success:false");
    // le site est en ligne : le libellé le dit (catégorie DEPLOY_FAILED, sinon « déploiement échoué »)
    expect(alerte).toContain("Site EN LIGNE — contrôle SEO");
    // libellé court : le service refuse plus de 40 caractères
    expect(alerte).toContain('--arg deployResult "${court:0:40}"');
    // l'étape de contrôle n'envoie plus rien elle-même
    const controle = ETAPE.slice(0, ETAPE.indexOf("name: Alerte du contrôle services × villes"));
    expect(controle).not.toContain("deploy-notify");
  });

  it("l'alerte ne réutilise pas le sha nu : la déduplication de 600 s avalerait l'alerte du worker", () => {
    const depuis = ETAPE.slice(ETAPE.indexOf("name: Alerte du contrôle services × villes"));
    const alerte = depuis.slice(0, depuis.indexOf("notify — annonce"));
    expect(alerte).toContain('--arg sha "${GITHUB_SHA:0:8}-warm"');
    expect(alerte).not.toMatch(/--arg sha "\$\{GITHUB_SHA:0:8\}"/);
  });

  it("ne fabrique plus le code « 000000 » quand curl échoue", () => {
    expect(ETAPE).not.toMatch(/-w '%\{http_code\}'[^\n]*\|\| echo 000/);
    expect(ETAPE).toContain('code="${code:-000}"');
  });

  it("ne prétend plus que chaque GET est un rendu d'origine", () => {
    expect(WORKFLOW).not.toContain("chaque GET est un rendu");
  });
});
