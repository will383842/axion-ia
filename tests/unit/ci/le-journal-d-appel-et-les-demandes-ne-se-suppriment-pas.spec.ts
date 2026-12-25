/**
 * ⛔ LE JOURNAL D'APPEL ET LES DEMANDES NE SE SUPPRIMENT PAS (RGPD, lot 8 de l'appel réel).
 *
 * « On ne purge pas les personnes » : l'effacement NEUTRALISE (`updateMany` : note, personne jointe, motif de
 * contrôle à NULL ; demandes mises à l'écart de la campagne), il ne supprime jamais. Les lignes sont la preuve
 * d'une déclaration et d'une réservation (art. 17(3)(b) et (e)). Aucun fichier de `src/` n'appelle donc `delete`
 * ni `deleteMany` sur `teamMemberDemandeAppel` ou `teamMemberDemande`, ni `DELETE FROM` / `TRUNCATE` en SQL brut
 * sur `team_member_demande_appels` ou `team_member_demandes`.
 *
 * Angle mort avoué : un `delete` par une variable d'accesseur (`const m = prisma.teamMemberDemande; m.delete`) n'est
 * pas vu. Contre-témoins ci-dessous : chaque forme interdite est reconnue, un `update` ne l'est pas.
 */
import { describe, expect, it } from "vitest";
import { estUnTest, lire, sansCommentaires, sourcesExigeesSous } from "./sources-du-circuit-visio";

const SUPPRESSION_PRISMA = /\.\s*teamMemberDemande(?:Appel)?\s*\.\s*(delete|deleteMany)\s*\(/g;
const SUPPRESSION_SQL =
  /(?:delete\s+from|truncate(?:\s+table)?)\s+(?:only\s+)?(?:"?public"?\s*\.\s*)?"?team_member_demande(?:s|_appels)\b/gi;

/** Les suppressions présentes dans un code source (commentaires retirés). */
export function suppressions(source: string): string[] {
  const code = sansCommentaires(source);
  return [
    ...[...code.matchAll(SUPPRESSION_PRISMA)].map((m) => `prisma.${m[1]}`),
    ...[...code.matchAll(SUPPRESSION_SQL)].map(() => "sql"),
  ];
}

describe("le journal d'appel et les demandes ne se suppriment pas", () => {
  const fichiers = sourcesExigeesSous(["src"]).filter((f) => !estUnTest(f));

  it("la garde regarde bien le code (sinon elle serait verte pour rien)", () => {
    expect(fichiers.length).toBeGreaterThan(500);
    expect(fichiers).toContain("src/lib/rgpd-erase.ts");
  });

  it("aucun delete, deleteMany, DELETE FROM ni TRUNCATE sur ces deux tables", () => {
    const fautifs = fichiers
      .map((f) => [f, suppressions(lire(f))] as const)
      .filter(([, s]) => s.length > 0);
    expect(fautifs, "neutraliser (updateMany), jamais supprimer :").toEqual([]);
  });

  describe("contre-témoins", () => {
    const VUES: ReadonlyArray<readonly [string, string]> = [
      ["delete du journal", "await prisma.teamMemberDemandeAppel.delete({ where: { id } })"],
      ["deleteMany du journal", "await tx.teamMemberDemandeAppel.deleteMany({ where })"],
      ["delete des demandes", "await prisma.teamMemberDemande.delete({ where: { id } })"],
      ["deleteMany des demandes", "await db\n  .teamMemberDemande\n  .deleteMany({})"],
      [
        "DELETE FROM du journal",
        'await prisma.$executeRaw`DELETE FROM "team_member_demande_appels"`',
      ],
      [
        "delete from des demandes",
        "prisma.$executeRaw`delete from public.team_member_demandes where 1=1`",
      ],
      ["TRUNCATE", "prisma.$executeRawUnsafe('TRUNCATE TABLE \"team_member_demande_appels\"')"],
    ];
    for (const [nom, code] of VUES) {
      it(`voit : ${nom}`, () => expect(suppressions(code).length).toBeGreaterThan(0));
    }
    const PERMISES = [
      "prisma.teamMemberDemandeAppel.updateMany({ where, data: { note: null } })",
      "prisma.teamMemberDemande.update({ where, data })",
      "prisma.teamMemberSuivi.deleteMany({ where })",
      "// prisma.teamMemberDemande.delete()",
      "DELETE FROM team_member_photos",
    ];
    for (const code of PERMISES) {
      it(`ne voit pas : ${code}`, () => expect(suppressions(code)).toEqual([]));
    }
  });
});
