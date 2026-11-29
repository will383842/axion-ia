/**
 * Lot L6 — l'offre « Commercial·e terrain B2B » (slug `business-developer-ia`) est retirée
 * du catalogue (décision de Will, 2026-11-29) :
 *  - la graine de contenu est supprimée et le slug est déclaré archivé ;
 *  - un nouveau semis ne la recrée pas et passe hors ligne la ligne déjà en base ;
 *  - aucune donnée n'est supprimée (les candidatures reçues restent).
 * La redirection 301 est couverte par `tests/unit/redirects/business-developer-ia-retiree.spec.ts`.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { SLUGS_OFFRES_ARCHIVEES } from "./plan";

const RACINE = path.resolve(__dirname, "../../../..");
const lire = (p: string) => readFileSync(path.join(RACINE, p), "utf8");

const SLUG = "business-developer-ia";

describe("offre business-developer-ia retirée du semis", () => {
  it("le slug est déclaré archivé", () => {
    expect(SLUGS_OFFRES_ARCHIVEES).toContain(SLUG);
  });

  it("la graine de contenu a été supprimée", () => {
    expect(existsSync(path.join(RACINE, "careers-gen", `${SLUG}.json`))).toBe(false);
  });

  it("le slug a quitté le semis et les listes d'images", () => {
    const input = JSON.parse(lire("careers_seed_input.json")) as {
      postes: Array<{ slug: string }>;
    };
    expect(input.postes.map((p) => p.slug)).not.toContain(SLUG);
    expect(lire("careers-gen/careers-images.json")).not.toContain(SLUG);
    expect(lire("src/content/careers/careers-images.ts")).not.toContain(SLUG);
  });

  it("le semis ne peut pas la recréer et n'archive que les slugs retirés", () => {
    const seed = lire("scripts/seed-careers-offers.ts");
    // Un seed saute tout slug archivé : aucun upsert ne peut le republier.
    expect(seed).toMatch(
      /if \(SLUGS_OFFRES_ARCHIVEES\.includes\(p\.slug\)\) \{[\s\S]*?continue;/,
    );
    // L'archivage ne vise QUE la liste. Sans le filtre `slug`, un semis passerait
    // hors ligne TOUTES les offres publiées à chaque exécution.
    const i = seed.indexOf("prisma.jobOffer.updateMany(");
    expect(i, "updateMany d'archivage absent").toBeGreaterThan(-1);
    const bloc = seed.slice(i, seed.indexOf("});", i) + 3);
    expect(bloc).toMatch(
      /where:\s*\{\s*slug:\s*\{\s*in:\s*\[\.\.\.SLUGS_OFFRES_ARCHIVEES\]\s*\},\s*status:\s*\{\s*not:\s*"archived"\s*\}\s*\}/,
    );
    expect(bloc).toMatch(/data:\s*\{\s*status:\s*"archived"\s*\}/);
  });
});
