/**
 * @vitest-environment node
 * Le choix « rappel une heure avant la fin d'une offre » : présent dans l'export des données de l'apporteur, neutralisé
 * (jamais supprimé) par l'effacement, dans la même transaction que le reste. Rougit si l'un des deux branchements saute.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (p: string): string => readFileSync(join(process.cwd(), p), "utf8");
const sansCommentaires = (t: string): string =>
  t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

describe("rappel avant la fin d'une offre : RGPD", () => {
  it("l'export de l'apporteur porte son choix", () => {
    const t = sansCommentaires(lire("src/lib/rgpd-reseau-apporteur.ts"));
    expect(t).toContain("readonly rappelAvantFinOffre: boolean");
    expect(t).toMatch(/rappelAvantFinOffre:\s*await rappelGardeActif\(a\.id\)/);
  });

  it("l'effacement le neutralise dans la transaction, sans aucune suppression", () => {
    const t = sansCommentaires(lire("src/features/apporteurs-reseau/retrait.ts"));
    expect(t).toMatch(/await neutraliserRappelGarde\(tx, apporteurId\)/);
    expect(sansCommentaires(lire("src/lib/rgpd-erase.ts"))).toMatch(
      /await neutraliserRappelGarde\(prisma, a\.id\)/,
    );
    const r = sansCommentaires(lire("src/server/equipe/demandes/rappel-garde.ts"));
    expect(r).not.toMatch(/\.(delete|deleteMany)\s*\(/);
  });
});
