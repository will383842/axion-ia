/**
 * M4 de l'espace client (ADR 0086, lot L8) est ADDITIVE : une table neuve en ajout seul, rien d'autre. Le
 * retour arrière met de côté, sans rien détruire. Le comportement des CHECK et des déclencheurs est prouvé
 * sur Postgres : `tests/integration/emails-manuels/espace-client-restitutions.spec.ts`.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const NOM = "20261228100000_espace_client_restitutions";
const M2 = "20261227193000_espace_client_journal";
const TABLE = "espace_client_restitutions";
const MIGRATIONS = path.join(process.cwd(), "prisma", "migrations");
const lire = (f: string) => readFileSync(path.join(MIGRATIONS, NOM, f), "utf8");
const migration = lire("migration.sql");
const retour = lire("rollback.sql");

const plat = (sql: string): string => sql.replace(/--.*$/gm, "").replace(/\s+/g, " ");
/** Coupe aux `;`, sauf dans le corps `$$ … $$` d'une fonction. */
const instructions = (sql: string): string[] =>
  plat(sql)
    .split(/;(?=(?:[^$]|\$(?!\$))*(?:\$\$(?:[^$]|\$(?!\$))*\$\$(?:[^$]|\$(?!\$))*)*$)/)
    .map((i) => i.trim())
    .filter(Boolean);

const BORNE = "SET lock_timeout = '5s'";
const REMISE = "RESET lock_timeout";
const PERMISES = [
  new RegExp(`^CREATE TABLE "${TABLE}" \\(`),
  new RegExp(`^CREATE (?:UNIQUE )?INDEX "${TABLE}_\\w+" ON "${TABLE}"\\(`),
  new RegExp(`^CREATE FUNCTION "${TABLE}_garde"\\(\\) RETURNS trigger `),
  new RegExp(`^CREATE TRIGGER "${TABLE}_\\w+" BEFORE [A-Z ]+ ON "${TABLE}" `),
];
const intrus = (sql: string): string[] =>
  instructions(sql).filter((i) => i !== BORNE && i !== REMISE && !PERMISES.some((p) => p.test(i)));

describe("migration espace_client_restitutions : additive", () => {
  it("ne crée que la table, ses deux index, sa garde et ses déclencheurs", () => {
    expect(intrus(migration)).toEqual([]);
    expect(instructions(migration)).toHaveLength(8);
  });

  it.each([
    'ALTER TABLE "clients" ADD COLUMN "x" INT;',
    'DROP TABLE "espace_client_liens";',
    'UPDATE "enrollments" SET "taux_presence_pct" = NULL;',
    `DELETE FROM "${TABLE}";`,
    'CREATE INDEX "x" ON "clients"("id");',
    "SET session_replication_role = replica;",
  ])("contre-témoin : %s", (ajout) => {
    expect(intrus(`${migration}\n${ajout}`)).toHaveLength(1);
  });

  it("borne l'attente d'un verrou en tête et la remet à la fin", () => {
    const toutes = instructions(migration);
    expect([toutes[0], toutes.at(-1)]).toEqual([BORNE, REMISE]);
  });

  it("vient après M2", () => {
    expect(readdirSync(MIGRATIONS)).toEqual(expect.arrayContaining([M2, NOM]));
    expect(NOM > M2).toBe(true);
  });

  it("aucune clé étrangère, aucune colonne sur une personne", () => {
    expect(plat(migration)).not.toMatch(/REFERENCES|FOREIGN KEY/i);
    const table = migration.split(`CREATE TABLE "${TABLE}" (`)[1]!.split("\n);")[0]!;
    expect([...table.matchAll(/^ {4}"(\w+)" /gm)].map((m) => m[1])).toEqual([
      "id",
      "session_id",
      "client_id",
      "presence_pct",
      "presence_effectif",
      "satisfaction_dixiemes",
      "satisfaction_effectif",
      "publie_le",
    ]);
  });

  it("la garde ne connaît aucune sortie, pas même l'effacement", () => {
    expect(plat(migration)).not.toMatch(/current_setting|RETURN (?:OLD|NEW)/i);
  });

  it("l'en-tête dit quoi faire avant de la rejouer", () => {
    expect(migration).toContain("RESTITUTION_DEPUIS");
    expect(migration).toContain(`INSERT INTO "${TABLE}" SELECT * FROM "${TABLE}_r1228"`);
    expect(migration).toContain("Il ne se joue qu'UNE fois");
  });
});

describe("retour arrière des restitutions", () => {
  it("ne fait que renommer, dans une transaction : rien n'est détruit", () => {
    const toutes = instructions(retour);
    expect([toutes[0], toutes[1], toutes.at(-1)]).toEqual([
      "BEGIN",
      "SET LOCAL lock_timeout = '5s'",
      "COMMIT",
    ]);
    for (const i of toutes.slice(2, -1)) {
      expect(i).toMatch(
        /^ALTER (?:TABLE|INDEX|FUNCTION) "espace_client_restitutions\w*"(?:\(\))? RENAME TO "espace_client_restitutions_r1228\w*"$/,
      );
    }
    expect(plat(retour)).not.toMatch(/\b(?:DROP|DELETE|TRUNCATE|UPDATE)\b/i);
  });

  it("met de côté la table, ses index et sa fonction", () => {
    const tout = plat(retour);
    for (const m of migration.matchAll(/CREATE (?:UNIQUE )?INDEX "(\w+)"/g)) {
      expect(tout).toContain(`ALTER INDEX "${m[1]}" RENAME TO`);
    }
    expect(tout).toContain(`ALTER INDEX "${TABLE}_pkey" RENAME TO`);
    expect(tout).toContain(`ALTER FUNCTION "${TABLE}_garde"() RENAME TO`);
    expect(tout).toContain(`ALTER TABLE "${TABLE}" RENAME TO`);
  });
});
