/**
 * M1 de l'espace client (ADR 0086, lot L2) est ADDITIVE : trois tables neuves, rien d'existant touché.
 * Jetons et adresse invitée : des empreintes seulement. Le retour arrière met de côté, sans rien détruire.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const NOM = "20261227150000_espace_client_acces";
const MIGRATIONS = path.join(process.cwd(), "prisma", "migrations");
const lire = (f: string) => readFileSync(path.join(MIGRATIONS, NOM, f), "utf8");
const TABLES = [
  ["espace_client_membres", "EspaceClientMembre"],
  ["espace_client_liens", "EspaceClientLien"],
  ["espace_client_sessions", "EspaceClientSession"],
] as const;

const instructions = (sql: string): string[] =>
  sql
    .replace(/--.*$/gm, "")
    .replace(/\s+/g, " ")
    .split(";")
    .map((i) => i.trim())
    .filter(Boolean);

/** Les deux seuls réglages permis : l'attente d'un verrou est bornée, puis remise à sa valeur. */
const BORNE = "SET lock_timeout = '5s'";
const REMISE = "RESET lock_timeout";

/** Les instructions qui ne sont ni un de ces réglages, ni la création d'une table ou d'un index. */
const intrus = (sql: string): string[] => {
  const nos = TABLES.map(([t]) => t).join("|");
  const permise = new RegExp(
    `^CREATE (?:TABLE "(?:${nos})" \\(|(?:UNIQUE )?INDEX "espace_client_\\w+" ON "(?:${nos})"\\()`,
  );
  return instructions(sql).filter((i) => i !== BORNE && i !== REMISE && !permise.test(i));
};

const migration = lire("migration.sql");
const schema = readFileSync(path.join(process.cwd(), "prisma", "schema.prisma"), "utf8");
const tableSql = (t: string) => migration.split(`CREATE TABLE "${t}" (`)[1]!.split("\n);")[0]!;

describe("migration espace_client_acces : additive", () => {
  it("ne crée que les trois tables et leurs index", () => {
    expect(intrus(migration)).toEqual([]);
    expect(migration.match(/CREATE TABLE/g)).toHaveLength(TABLES.length);
  });

  it.each([
    'ALTER TABLE "clients" ADD COLUMN "x" INT;',
    'DROP TABLE "espace_client_liens";',
    'CREATE INDEX "espace_client_x" ON "clients"("id");',
    'UPDATE "clients" SET "siren" = NULL;',
    "CREATE TYPE r AS ENUM ('a');",
    "SET lock_timeout = '0';",
    "SET session_replication_role = replica;",
    "RESET ALL;",
  ])("contre-témoin : %s", (ajout) => {
    expect(intrus(`${migration}\n${ajout}`)).toHaveLength(1);
  });

  it("borne l'attente d'un verrou en tête et la remet à la fin, une seule fois", () => {
    const toutes = instructions(migration);
    expect([toutes[0], toutes.at(-1)]).toEqual([BORNE, REMISE]);
    expect(toutes.filter((i) => /lock_timeout/.test(i))).toHaveLength(2);
  });

  it("est postérieure à 20261227090000", () => {
    expect(readdirSync(MIGRATIONS)).toContain(NOM);
    expect(NOM > "20261227090000").toBe(true);
  });

  it.each(TABLES)("%s : le schéma et la migration portent les mêmes colonnes", (t, modele) => {
    const enBase = [...tableSql(t).matchAll(/^ {4}"(\w+)" /gm)].map((l) => l[1]!);
    const bloc = schema.split(`model ${modele} {`)[1]!.split("\n}")[0]!;
    const duSchema = [...bloc.matchAll(/^ {2}(\w+)\s+(?:String|DateTime)\??\s.*$/gm)].map(
      (l) => l[0].match(/(?<!@)@map\("(\w+)"\)/)?.[1] ?? l[1]!,
    );
    expect(enBase.sort()).toEqual(duSchema.sort());
    expect(bloc).toContain(`@@map("${t}")`);
  });

  it("la clé vers la personne suit une fusion : composée, CASCADE, différable", () => {
    expect(instructions(migration).join(" ")).toContain(
      'FOREIGN KEY ("contact_id", "client_id") REFERENCES "client_contacts"("id", "client_id") ' +
        "ON DELETE RESTRICT ON UPDATE CASCADE DEFERRABLE INITIALLY IMMEDIATE",
    );
    expect(migration).not.toMatch(/ON DELETE (?:CASCADE|SET NULL)/);
  });

  it("l'adresse invitée : son empreinte seulement, obligatoire, unique parmi les vivants", () => {
    const membres = tableSql("espace_client_membres");
    expect(membres.match(/^ {4}"\w*(?:mail|adresse|courriel)\w*".*$/gm)).toEqual([
      '    "email_hash" VARCHAR(64) NOT NULL,',
    ]);
    expect(membres).toContain(`CHECK ("email_hash" ~ '^[0-9a-f]{64}$')`);
    expect(instructions(migration)).toContain(
      'CREATE UNIQUE INDEX "espace_client_membres_un_vivant_par_email" ' +
        'ON "espace_client_membres"("client_id", "email_hash") WHERE "retire_le" IS NULL',
    );
  });

  it("jetons : une seule colonne, contrainte à la forme d'une empreinte", () => {
    for (const t of ["espace_client_liens", "espace_client_sessions"]) {
      expect(tableSql(t).match(/^ {4}"\w*(?:token|jeton)\w*"/gm)).toEqual(['    "token_hash"']);
      expect(tableSql(t)).toContain(`CHECK ("token_hash" ~ '^[0-9a-f]{64}$')`);
    }
  });

  it("le retour arrière ne fait que renommer, tout ce que la migration crée", () => {
    const retour = instructions(lire("rollback.sql"));
    expect([retour[0], retour.at(-1)]).toEqual(["BEGIN", "COMMIT"]);
    for (const i of retour.slice(1, -1)) {
      expect(i).toMatch(/^ALTER (?:TABLE|INDEX) "espace_client_\w+" RENAME .*_r1227"$/);
    }
    const tout = retour.join(";");
    for (const m of migration.matchAll(/CONSTRAINT "(\w+)"/g)) {
      expect(tout).toContain(`RENAME CONSTRAINT "${m[1]}" TO`);
    }
    for (const m of migration.matchAll(/INDEX "(\w+)"/g)) {
      expect(tout).toContain(`ALTER INDEX "${m[1]}" RENAME TO`);
    }
    for (const [t] of TABLES) expect(tout).toContain(`ALTER TABLE "${t}" RENAME TO`);
  });
});
