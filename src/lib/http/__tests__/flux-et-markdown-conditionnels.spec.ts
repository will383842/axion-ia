import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// H6 — garde : les réponses machine à fort volume de recrawl passent par `reponseConditionnelle`.
// Un retour à `new Response(xml, …)` brut ferait repartir 100 % du corps à chaque revalidation.
const RACINE = path.resolve(__dirname, "../../..");
const ROUTES = [
  "app/api/markdown/[type]/[slug]/route.ts",
  ...["actualites", "avis", "blog", "cas-concrets", "faq", "ressources"].map(
    (s) => `app/[locale]/${s}/feed.xml/route.ts`,
  ),
];

describe("H6 : lecture conditionnelle des flux et du Markdown", () => {
  for (const r of ROUTES) {
    it(`${r} répond via reponseConditionnelle avec la requête reçue`, () => {
      const src = readFileSync(path.join(RACINE, r), "utf8");
      expect(src).toContain("reponseConditionnelle(req,");
      expect(src).toMatch(/GET\(\s*req:/);
    });
  }
});
