// L'aperçu « Mobile » de Ma page web charge `…/ma-page/apercu/cadre` dans une iframe same-origin. Ce chemin, et
// LUI SEUL dans l'espace apporteur, peut être cadré, et seulement par le site lui-même : `SAMEORIGIN` +
// `frame-ancestors 'self'`. Tout le reste de l'espace garde `DENY` et `frame-ancestors 'none'`.
import { describe, expect, it } from "vitest";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";

import nextConfig from "../../../next.config";

type Regle = { source: string; headers: { key: string; value: string }[] };

async function entetes(chemin: string): Promise<Record<string, string>> {
  const regles = (await nextConfig.headers!()) as Regle[];
  const sortie: Record<string, string> = {};
  for (const r of regles) {
    if (getPathMatch(r.source)(chemin) === false) continue;
    for (const h of r.headers) sortie[h.key.toLowerCase()] = h.value; // la dernière règle gagne
  }
  return sortie;
}

const BASE = "/apporteur/dossier/6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b/jeton";

describe("cadrage de l'aperçu Mobile", () => {
  it("`…/ma-page/apercu/cadre` : SAMEORIGIN et frame-ancestors 'self'", async () => {
    const e = await entetes(`${BASE}/ma-page/apercu/cadre`);
    expect(e["x-frame-options"]).toBe("SAMEORIGIN");
    expect(e["content-security-policy"]).toContain("frame-ancestors 'self'");
    expect(e["content-security-policy"]).not.toContain("frame-ancestors 'none'");
    expect(e["x-robots-tag"]).toContain("noindex");
  });

  it.each(["/ma-page/apercu", "/ma-page", "/supports", ""])(
    "`%s` : jamais cadrable (DENY, frame-ancestors 'none')",
    async (suite) => {
      const e = await entetes(`${BASE}${suite}`);
      expect(e["x-frame-options"]).toBe("DENY");
      expect(e["content-security-policy"]).toContain("frame-ancestors 'none'");
    },
  );
});
