/**
 * Lot S-4 (plan § 3.3, décision D9) : une page secteur qui porte une épingle est mesurée par le
 * `lhci` post-déploiement. Les infographies sont en `loading="lazy"`, sous la ligne de
 * flottaison, `width`/`height` posés : LCP et CLS ne doivent pas bouger, et seule une mesure sur la
 * prod le dit.
 *
 * Posée en WARN d'abord (aucune ligne de base : « seuil aligné d'abord, blocage ensuite », AGENTS.md).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CLIENT_SECTOR_SLUGS } from "@/content/sectors";
import { estRouteAvecInfographies } from "@/server/epingles/routes-avec-infographies";

const lire = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8");
const WORKFLOW = lire(".github/workflows/lighthouse-prod.yml");
const desktop = JSON.parse(lire("lighthouserc.postdeploy.json")) as {
  ci: {
    assert: { assertMatrix: { matchingUrlPattern: string; assertions: Record<string, unknown> }[] };
  };
};

const URL_SECTEUR = /--url=https:\/\/axion-ia\.com(\/fr\/secteurs\/[a-z0-9_-]+)\s/;

describe("lhci post-déploiement : une page secteur qui peut porter une épingle", () => {
  const chemin = URL_SECTEUR.exec(WORKFLOW)?.[1] ?? "";

  it("une page secteur figure dans la liste des URL mesurées", () => {
    expect(chemin, "aucune --url=…/fr/secteurs/<secteur> dans le job lhci").not.toBe("");
  });

  it("cette page est un secteur réel ET dans la liste fermée des pages à épingles", () => {
    expect(CLIENT_SECTOR_SLUGS as readonly string[]).toContain(chemin.split("/").pop());
    expect(estRouteAvecInfographies(chemin)).toBe(true);
  });

  it("elle a sa propre entrée desktop, et la règle générale l'exclut (pas de double règle)", () => {
    const entrees = desktop.ci.assert.assertMatrix;
    const url = `https://axion-ia.com${chemin}`;
    const qui = entrees.filter((e) => new RegExp(e.matchingUrlPattern).test(url));
    expect(qui, "exactement une entrée doit s'appliquer à la page secteur").toHaveLength(1);
    const e = qui[0]!;
    for (const m of [
      "largest-contentful-paint",
      "cumulative-layout-shift",
      "total-blocking-time",
      "interaction-to-next-paint",
    ]) {
      expect(e.assertions[m], m).toBeDefined();
    }
  });

  it("CLS = 0 visé : seuil du contrat (≤ 0,05), jamais relâché pour cette page", () => {
    const url = `https://axion-ia.com${chemin}`;
    const e = desktop.ci.assert.assertMatrix.find((x) =>
      new RegExp(x.matchingUrlPattern).test(url),
    );
    const cls = e?.assertions["cumulative-layout-shift"] as [string, { maxNumericValue: number }];
    expect(cls[1].maxNumericValue).toBeLessThanOrEqual(0.05);
  });
});
