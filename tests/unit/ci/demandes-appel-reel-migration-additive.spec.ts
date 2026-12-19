/**
 * La migration « demandes_appel_reel » (lot 1) est UNE seule migration, ADDITIVE : une table neuve sans clé
 * étrangère, onze colonnes nullables sans défaut sur team_member_demandes, trois index ordinaires, un index unique
 * ordinaire (demande_id, cle_envoi) et deux index uniques PARTIELS au texte exact. Le test lit SA migration par son nom.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const DOSSIER = join(RACINE, "prisma", "migrations", "20261218100000_demandes_appel_reel");
const lire = (f: string) => readFileSync(join(DOSSIER, f), "utf8");
const schema = readFileSync(join(RACINE, "prisma", "schema.prisma"), "utf8");
const modele = (nom: string) => {
  const m = schema.match(new RegExp(`(?:^///.*\\n)*^model ${nom} \\{[\\s\\S]*?\\n\\}`, "m"));
  if (!m) throw new Error(`modèle ${nom} introuvable`);
  return m[0];
};
const instructions = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((i) => i.replace(/\s+/g, " ").trim())
    .filter(Boolean);

const PARTIEL_REMPLACE =
  'CREATE UNIQUE INDEX IF NOT EXISTS "team_member_demande_appels_remplace_une_fois" ON "team_member_demande_appels"("remplace_id") WHERE "remplace_id" IS NOT NULL';
const PARTIEL_OPTION = `CREATE UNIQUE INDEX IF NOT EXISTS "team_member_demandes_une_option_par_siret" ON "team_member_demandes"("siret") WHERE "appel_etat" IN ('option','essai')`;

describe("migration demandes_appel_reel : additive", () => {
  const ins = instructions(lire("migration.sql"));
  const sansPartiels = ins.filter((i) => i !== PARTIEL_REMPLACE && i !== PARTIEL_OPTION);

  it("les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });

  it("aucune instruction destructrice, clé étrangère, énumération ni CHECK (hors les deux index partiels exacts)", () => {
    for (const i of sansPartiels)
      expect(i).not.toMatch(
        /\b(?:DROP|UPDATE|DELETE|TRUNCATE|INSERT|RENAME|GRANT|REVOKE|COPY|REFERENCES|FOREIGN|TYPE|ENUM|CHECK|DO|WHERE)\b|\$\w*\$|\/\*/i,
      );
    expect(lire("migration.sql")).not.toMatch(/SET NOT NULL|DEFAULT '/i);
  });

  it("les deux index partiels sont présents, au texte exact", () => {
    expect(ins).toContain(PARTIEL_REMPLACE);
    expect(ins).toContain(PARTIEL_OPTION);
  });

  it("les onze colonnes ajoutées à team_member_demandes sont NULLABLES, sans défaut", () => {
    const ajouts = ins.filter((i) => i.startsWith("ALTER TABLE"));
    expect(ajouts).toHaveLength(11);
    for (const a of ajouts)
      expect(a).toMatch(
        /^ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "\w+" (?:TIMESTAMPTZ\(3\)|VARCHAR\(\d+\)|SMALLINT|UUID)$/,
      );
  });

  it("les trois colonnes neuves sont exactes, l'index partiel est par siret", () => {
    for (const c of [
      '"siret_origine" VARCHAR(12)',
      '"c2_demande_at" TIMESTAMPTZ(3)',
      '"appel_pris_at" TIMESTAMPTZ(3)',
    ])
      expect(ins).toContain(`ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS ${c}`);
    expect(lire("migration.sql")).not.toContain("une_option_par_siren");
  });

  it("une table créée, sept index, tout rejouable, aucun défaut texte", () => {
    const tables = ins.filter((i) => i.startsWith("CREATE TABLE"));
    expect(tables).toHaveLength(1);
    expect(tables[0]).toMatch(/^CREATE TABLE IF NOT EXISTS "team_member_demande_appels" /);
    // Seul défaut admis : l'horodatage de déclaration.
    expect([...tables[0]!.matchAll(/DEFAULT\s+(\S+)/g)].map((m) => m[1])).toEqual([
      "CURRENT_TIMESTAMP,",
    ]);
    expect(ins.filter((i) => /^CREATE (?:UNIQUE )?INDEX IF NOT EXISTS/.test(i))).toHaveLength(7);
    expect(ins.filter((i) => /^CREATE (?:UNIQUE )?INDEX(?! IF NOT EXISTS)/.test(i))).toEqual([]);
    expect(
      ins
        .filter((i) => /^(?:CREATE TABLE|ALTER TABLE)/.test(i))
        .every((i) => /IF NOT EXISTS/.test(i)),
    ).toBe(true);
    // Pas trop large : 1 table + 11 colonnes + 7 index, rien d'autre ; rien sur team_member_suivis.
    expect(ins).toHaveLength(19);
    expect(lire("migration.sql")).not.toContain("team_member_suivis");
    expect(lire("migration.sql")).not.toMatch(/"apporteur_id", ?"declare_at"/);
  });

  it("schema.prisma porte le modèle, les onze champs nullables, les annotations RGPD, aucune relation", () => {
    const d = modele("TeamMemberDemande");
    for (const c of [
      "appelJusquAt",
      "appelProlongations",
      "appelContactId",
      "appelEtat",
      "c2EnvoyeAt",
      "campagneExclueAt",
      "campagneExclueMotif",
      "campagneExcluePar",
      "siretOrigine",
      "c2DemandeAt",
      "appelPrisAt",
    ])
      expect(d).toMatch(new RegExp(`${c}\\s+\\w+\\?`));
    const a = modele("TeamMemberDemandeAppel");
    expect(a).toContain('@@map("team_member_demande_appels")');
    expect(a).toContain("/// rgpd: dossier-client");
    expect(a).not.toMatch(/@relation/);
    expect(modele("TeamMemberDemandeAppel")).toContain("remplace_une_fois");
    expect(a).toMatch(/cleEnvoi\s+String\?\s+@map\("cle_envoi"\) @db\.Uuid/);
    expect(a).toContain(
      '@@unique([demandeId, cleEnvoi], map: "team_member_demande_appels_demande_id_cle_envoi_key")',
    );
    expect(ins).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS "team_member_demande_appels_demande_id_cle_envoi_key" ON "team_member_demande_appels"("demande_id","cle_envoi")',
    );
    expect(d).toContain("une_option_par_siret");
    expect(d).not.toContain("une_option_par_siren");
    expect(schema).not.toMatch(/^enum \w*Appel/im);
  });

  it("le rollback : garde RAISE EXCEPTION d'abord, puis met de côté sans rien supprimer (ni table ni colonne)", () => {
    const brut = lire("rollback.sql");
    const sansCommentaires = brut
      .split(/\r?\n/)
      .filter((l) => !l.trim().startsWith("--"))
      .join("\n");
    // Le bloc DO de garde est le premier acte de la transaction.
    expect(sansCommentaires).toMatch(/^\s*BEGIN;\s*DO \$\$/);
    const garde = sansCommentaires.match(/DO \$\$[\s\S]*?\$\$;/)?.[0] ?? "";
    expect(garde).toContain(`EXECUTE 'SELECT count(*) FROM "team_member_demande_appels"' INTO n`);
    expect(garde).toContain("IF n > 0 THEN");
    expect(garde).toContain(
      'EXISTS (SELECT 1 FROM "team_member_demandes" WHERE "appel_etat" IS NOT NULL OR "regime" = \'appel_v4\')',
    );
    expect(garde.match(/RAISE EXCEPTION/g)).toHaveLength(2);
    const r = instructions(sansCommentaires.replace(/DO \$\$[\s\S]*?\$\$;/, ""));
    expect(r.filter((i) => !/^(?:BEGIN|COMMIT)$/.test(i))).toEqual([
      'DROP INDEX IF EXISTS "team_member_demandes_une_option_par_siret"',
      'DROP INDEX IF EXISTS "team_member_demandes_appel_etat_appel_jusqu_at_idx"',
      'DROP INDEX IF EXISTS "apporteur_affectations_forcees_demande_id_idx"',
      'CREATE SCHEMA IF NOT EXISTS "retrait"',
      'ALTER TABLE IF EXISTS "team_member_demande_appels" SET SCHEMA "retrait"',
    ]);
    expect(sansCommentaires).not.toMatch(/DROP\s+(?:TABLE|COLUMN)|DROP CONSTRAINT/i);
    expect(brut).toContain("Les 11 colonnes");
    expect(brut).toContain("_prisma_migrations");
    expect(brut).toMatch(/seconde fois/);
  });

  it("variante RENAME du rollback : la table, sa clé primaire ET chacun des index de la migration", () => {
    const renames = [
      ...lire("rollback.sql").matchAll(/^--\s+ALTER (TABLE|INDEX) "(\w+)" RENAME TO "(\w+)";?$/gm),
    ];
    const attendus = [
      "team_member_demande_appels",
      "team_member_demande_appels_pkey",
      ...ins
        .filter((i) =>
          /^CREATE (?:UNIQUE )?INDEX IF NOT EXISTS "team_member_demande_appels_/.test(i),
        )
        .map((i) => i.match(/"(\w+)"/)![1]!),
    ];
    expect(renames.map((m) => m[2]).sort()).toEqual([...attendus].sort());
    for (const m of renames) expect(m[3]).toBe(`${m[2]}_retiree`);
  });
});

/**
 * Concordance migration / schéma : pour la table neuve et les 11 colonnes, chaque @map, chaque type et chaque
 * longueur du schéma doit être celui de la ligne SQL (et la nullité aussi). Le test rougit si l'un des deux bouge seul.
 */
describe("migration demandes_appel_reel : concordance avec schema.prisma", () => {
  type Col = { sql: string; nullable: boolean };

  /** Type SQL attendu d'un champ Prisma, d'après son type et ses attributs natifs. */
  function typeAttendu(ligne: string): string {
    const natif = ligne.match(/@db\.(\w+)(?:\((\d+)\))?/);
    if (natif) {
      const [, nom, n] = natif;
      const base = (
        {
          VarChar: "VARCHAR",
          Uuid: "UUID",
          Timestamptz: "TIMESTAMPTZ",
          SmallInt: "SMALLINT",
        } as Record<string, string>
      )[nom!];
      if (!base) throw new Error(`type natif non géré : ${nom}`);
      return n ? `${base}(${n})` : base;
    }
    if (/^\s*\w+\s+String\b/.test(ligne)) return "TEXT";
    throw new Error(`type non déduit : ${ligne}`);
  }

  /** Les champs d'un modèle, par nom de colonne : la ligne du schéma et la nullité. Le type n'est déduit que pour les colonnes que la migration porte. */
  function champsDuModele(nom: string): Map<string, { ligne: string; nullable: boolean }> {
    const out = new Map<string, { ligne: string; nullable: boolean }>();
    for (const l of modele(nom).split("\n")) {
      const f = l.match(/^\s+(\w+)\s+(\w+)(\?)?(?:\s|$)/);
      if (!f || l.trim().startsWith("//") || l.trim().startsWith("@@")) continue;
      const map = l.match(/@map\("(\w+)"\)/);
      out.set(map ? map[1]! : f[1]!, { ligne: l, nullable: Boolean(f[3]) });
    }
    return out;
  }
  const lu = (champs: ReturnType<typeof champsDuModele>, nom: string): Col | undefined => {
    const c = champs.get(nom);
    return c && { sql: typeAttendu(c.ligne), nullable: c.nullable };
  };

  const sql = lire("migration.sql");
  const tableSql = (() => {
    const corps = sql.match(
      /CREATE TABLE IF NOT EXISTS "team_member_demande_appels" \(([\s\S]*?)CONSTRAINT/,
    )![1]!;
    const out = new Map<string, Col>();
    for (const c of corps.split(",\n").flatMap((p) => p.split(/,\s+(?=")/))) {
      const m = c
        .trim()
        .match(
          /^"(\w+)" (TEXT|UUID|SMALLINT|VARCHAR\(\d+\)|TIMESTAMPTZ\(\d\))( NOT NULL)?(?: DEFAULT .*)?,?$/,
        );
      if (m) out.set(m[1]!, { sql: m[2]!, nullable: !m[3] });
    }
    return out;
  })();
  const colonnesSql = new Map<string, Col>(
    [
      ...sql.matchAll(
        /ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "(\w+)" (TEXT|UUID|SMALLINT|VARCHAR\(\d+\)|TIMESTAMPTZ\(\d\))( NOT NULL)?/g,
      ),
    ].map((m) => [m[1]!, { sql: m[2]!, nullable: !m[3] }]),
  );

  it("la table neuve : 21 colonnes, mêmes noms, types, longueurs et nullité", () => {
    const prisma = champsDuModele("TeamMemberDemandeAppel");
    expect(tableSql.size).toBe(21);
    expect([...prisma.keys()].sort()).toEqual([...tableSql.keys()].sort());
    for (const [nom, c] of tableSql) expect(lu(prisma, nom), nom).toEqual(c);
  });

  it("les 11 colonnes ajoutées à team_member_demandes : mêmes types, longueurs et nullité", () => {
    const prisma = champsDuModele("TeamMemberDemande");
    expect(colonnesSql.size).toBe(11);
    for (const [nom, c] of colonnesSql) expect(lu(prisma, nom), nom).toEqual(c);
  });
});
