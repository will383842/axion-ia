/**
 * ⛔ AUCUNE STATISTIQUE PAR APPORTEUR SUR LE JOURNAL D'APPEL (RGPD, lot 8 de l'appel réel).
 *
 * Le journal des déclarations d'appel (`team_member_demande_appels`) et l'état d'option (`appel_etat` de
 * `team_member_demandes`) disent ce qu'un apporteur a fait de ses appels. Les compter ou les regrouper par
 * apporteur en ferait un profilage de personnes. Hors EXPORT (art. 15, SES lignes), EFFACEMENT (art. 17) et
 * `chiffres-page.ts` (chiffres de la page publique, sans identité), aucun fichier de `src/` ne fait de
 * `groupBy`, `count` ni `aggregate` sur ces données, ni en SQL brut (`GROUP BY`, `COUNT(`).
 *
 * Angle mort avoué : une lecture complète suivie d'un comptage en mémoire n'est pas vue ; c'est l'affaire de la
 * relecture. Contre-témoins ci-dessous : chaque forme interdite est reconnue, une lecture simple ne l'est pas.
 */
import { describe, expect, it } from "vitest";
import {
  argumentDAppel,
  lire,
  sansCommentaires,
  sourcesExigeesSous,
  estUnTest,
} from "./sources-du-circuit-visio";

const AUTORISES: readonly string[] = [
  "src/lib/rgpd-reseau-apporteur.ts", // export art. 15 de l'apporteur
  "src/server/equipe/demandes/export-client.ts", // export art. 15 du client
  "src/lib/rgpd-erase.ts", // effacement
  "src/server/equipe/chiffres/chiffres-page.ts", // chiffres de la page, sans identité
  // Résumé du jour : TOTAUX GLOBAUX seulement (aucune clé ni regroupement par apporteur, verrouillé par
  // `telegram-sans-donnees-personnelles.spec.ts` : ni `apporteur_id`, ni `GROUP BY` dans ce fichier).
  "src/server/equipe/demandes/resume-du-jour.ts",
];

const AGREGAT_JOURNAL = /\.\s*teamMemberDemandeAppel\s*\.\s*(groupBy|count|aggregate)\s*\(/g;
const AGREGAT_DEMANDE = /\.\s*teamMemberDemande\s*\.\s*(groupBy|count|aggregate)\s*\(/g;
const SQL_BRUT_ETAT = /team_member_demande_appels|appel_etat/i;
const SQL_AGREGAT = /group\s+by|count\s*\(/i;

/** Les formes interdites présentes dans un code source (commentaires retirés). */
export function agregatsInterdits(source: string): string[] {
  const code = sansCommentaires(source);
  const out: string[] = [];
  for (const m of code.matchAll(AGREGAT_JOURNAL)) out.push(`journal.${m[1]}`);
  for (const m of code.matchAll(AGREGAT_DEMANDE)) {
    const arg = argumentDAppel(code, (m.index ?? 0) + m[0].length - 1);
    if (/\bappelEtat\b/.test(arg)) out.push(`appelEtat.${m[1]}`);
  }
  for (const m of code.matchAll(/\$queryRaw|\$queryRawUnsafe|\$executeRaw|Prisma\.sql/g)) {
    const morceau = code.slice(m.index ?? 0, (m.index ?? 0) + 1500);
    if (SQL_BRUT_ETAT.test(morceau) && SQL_AGREGAT.test(morceau)) out.push("sql-brut");
  }
  return out;
}

describe("le journal d'appel n'a aucune statistique par apporteur", () => {
  const fichiers = sourcesExigeesSous(["src"]).filter((f) => !estUnTest(f));

  it("la garde regarde bien le code (sinon elle serait verte pour rien)", () => {
    expect(fichiers.length).toBeGreaterThan(500);
    for (const f of AUTORISES) expect(fichiers, f).toContain(f);
  });

  it("aucun groupBy, count ni aggregate du journal ou de appel_etat hors export, effacement et chiffres-page", () => {
    const fautifs = fichiers
      .filter((f) => !AUTORISES.includes(f))
      .map((f) => [f, agregatsInterdits(lire(f))] as const)
      .filter(([, fautes]) => fautes.length > 0);
    expect(
      fautifs,
      "pas de profilage d'apporteur par ses appels : lire ses propres lignes, jamais les compter ou les regrouper",
    ).toEqual([]);
  });

  describe("contre-témoins", () => {
    const VUES: ReadonlyArray<readonly [string, string, string]> = [
      [
        "groupBy du journal",
        "await prisma.teamMemberDemandeAppel.groupBy({ by: ['apporteurId'] })",
        "journal.groupBy",
      ],
      ["count du journal", "await tx.teamMemberDemandeAppel.count({ where })", "journal.count"],
      [
        "aggregate du journal",
        "await db\n  .teamMemberDemandeAppel\n  .aggregate({ _count: true })",
        "journal.aggregate",
      ],
      [
        "groupBy sur appelEtat",
        "prisma.teamMemberDemande.groupBy({ by: ['apporteurId', 'appelEtat'] })",
        "appelEtat.groupBy",
      ],
      [
        "count filtré sur appelEtat",
        "prisma.teamMemberDemande.count({ where: { appelEtat: 'option' } })",
        "appelEtat.count",
      ],
      [
        "SQL brut du journal",
        "await prisma.$queryRaw`SELECT apporteur_id, COUNT(*) FROM team_member_demande_appels GROUP BY 1`",
        "sql-brut",
      ],
      [
        "SQL brut d'appel_etat",
        "prisma.$queryRaw(Prisma.sql`select count(*) from team_member_demandes where appel_etat = 'option'`)",
        "sql-brut",
      ],
    ];
    for (const [nom, code, attendu] of VUES) {
      it(`voit : ${nom}`, () => expect(agregatsInterdits(code)).toContain(attendu));
    }
    const PERMISES = [
      "prisma.teamMemberDemandeAppel.findMany({ where: { apporteurId } })",
      "prisma.teamMemberDemande.count({ where: { siret } })", // compte existant, sans appel_etat
      "// prisma.teamMemberDemandeAppel.count()",
      "prisma.$queryRaw`SELECT 1 FROM clients GROUP BY id`",
    ];
    for (const code of PERMISES) {
      it(`ne voit pas : ${code}`, () => expect(agregatsInterdits(code)).toEqual([]));
    }
  });
});
