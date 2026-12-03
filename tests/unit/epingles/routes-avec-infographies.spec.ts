import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  ROUTES_AVEC_INFOGRAPHIES,
  estRouteAvecInfographies,
} from "../../../src/server/epingles/routes-avec-infographies";

describe("ROUTES_AVEC_INFOGRAPHIES (liste fermée de départ)", () => {
  it("chaque entrée désigne une page qui existe", () => {
    for (const r of ROUTES_AVEC_INFOGRAPHIES)
      expect(existsSync(join(process.cwd(), r.fichierPage)), r.fichierPage).toBe(true);
  });
  it("tous les motifs sont FR, sans slash final ni doublon", () => {
    const m = ROUTES_AVEC_INFOGRAPHIES.map((r) => r.motif);
    expect(new Set(m).size).toBe(m.length);
    for (const x of m) expect(x).toMatch(/^\/fr(\/[a-z0-9\-[\]]+)+$/);
  });
  it("reconnaît les pages du plan § 3.2", () => {
    for (const c of [
      "/fr/secteurs",
      "/fr/secteurs/btp_immobilier",
      "/fr/formations/secteurs",
      "/fr/blog/un-article-quelconque",
      "/fr/implementation",
      "/fr/implementation/agents",
      "/fr/implementation/par-fonction",
      "/fr/implementation/par-fonction/service-client",
      "/fr/sites-web-augmentes/chatbot-rag",
      "/fr/roi",
      "/fr/a-propos",
      "/fr/equipe/williams",
      "/fr/journee-ia",
    ])
      expect(estRouteAvecInfographies(c), c).toBe(true);
  });
  it("refuse les pages hors liste, les valeurs inconnues, EN et les personas", () => {
    for (const c of [
      "/fr",
      "/fr/secteurs/inconnu",
      "/fr/secteurs/btp_immobilier/audit",
      "/fr/implementation/par-fonction/inconnu",
      "/fr/equipe/une-persona",
      "/en/roi",
      "/fr/roi/",
      "/fr/blog",
      "/fr/blog/Majuscule",
      "/fr/implantations/auvergne-rhone-alpes/grenoble",
    ])
      expect(estRouteAvecInfographies(c), c).toBe(false);
  });
  // S-3 : un test lira chaque page.tsx listée et exigera l'import du composant.
  it.todo("chaque page.tsx listée importe InfographiesDeLaPage (S-3)");
});
