/**
 * M2 de l'espace client (ADR 0086, lot L6) est ADDITIVE : une table neuve en ajout seul, un index sur les
 * liens, et un CHECK élargi. Aucune ligne écrite ni supprimée. Le retour arrière met de côté, sans rien
 * détruire, et accepte des lignes qui portent déjà `entreprise_changee`. Le comportement des CHECK et des
 * déclencheurs est prouvé sur Postgres : `tests/integration/emails-manuels/espace-client-journal.spec.ts`.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { MOTIFS_DE_RETRAIT } from "@/server/espace-client/acces/journal";

const NOM = "20261227193000_espace_client_journal";
const M1 = "20261227150000_espace_client_acces";
const TABLE = "espace_client_journal";
const MIGRATIONS = path.join(process.cwd(), "prisma", "migrations");
const lire = (dossier: string, f: string) =>
  readFileSync(path.join(MIGRATIONS, dossier, f), "utf8");
const migration = lire(NOM, "migration.sql");
const retour = lire(NOM, "rollback.sql");

const plat = (sql: string): string => sql.replace(/--.*$/gm, "").replace(/\s+/g, " ");
/** Coupe aux `;`, sauf dans le corps `$$ … $$` d'une fonction. */
const instructions = (sql: string): string[] =>
  plat(sql)
    .split(/;(?=(?:[^$]|\$(?!\$))*(?:\$\$(?:[^$]|\$(?!\$))*\$\$(?:[^$]|\$(?!\$))*)*$)/)
    .map((i) => i.trim())
    .filter(Boolean);

const BORNE = "SET lock_timeout = '5s'";
const REMISE = "RESET lock_timeout";
const CHECK_MOTIF =
  'ALTER TABLE "espace_client_membres" DROP CONSTRAINT "espace_client_membres_retire_motif_check", ' +
  'ADD CONSTRAINT "espace_client_membres_retire_motif_check" CHECK ("retire_motif" IN (' +
  `${MOTIFS_DE_RETRAIT.map((m) => `'${m}'`).join(", ")}))`;
const PERMISES = [
  new RegExp(`^CREATE TABLE "${TABLE}" \\(`),
  new RegExp(`^CREATE INDEX "${TABLE}_\\w+" ON "${TABLE}"\\(`),
  /^CREATE INDEX "espace_client_liens_nature_cree_le_idx" ON "espace_client_liens"\("nature", "cree_le"\)$/,
  new RegExp(`^CREATE FUNCTION "${TABLE}_garde"\\(\\) RETURNS trigger `),
  new RegExp(`^CREATE TRIGGER "${TABLE}_\\w+" BEFORE [A-Z ]+ ON "${TABLE}" `),
];
const intrus = (sql: string): string[] =>
  instructions(sql).filter(
    (i) => ![BORNE, REMISE, CHECK_MOTIF].includes(i) && !PERMISES.some((p) => p.test(i)),
  );

/** Les valeurs d'une liste `"colonne" IN (…)` d'un CHECK nommé. */
const liste = (sql: string, contrainte: string): string[] => {
  const corps = plat(sql).split(`"${contrainte}" CHECK (`)[1]?.split("))")[0] ?? "";
  return [...corps.matchAll(/'(\w+)'/g)].map((m) => m[1] as string);
};

describe("migration espace_client_journal : additive", () => {
  it("ne crée que le journal, ses index, sa garde, l'index des liens et le CHECK élargi", () => {
    expect(intrus(migration)).toEqual([]);
    expect(instructions(migration)).toHaveLength(11);
    expect(instructions(migration)).toContain(CHECK_MOTIF);
  });

  it.each([
    'ALTER TABLE "clients" ADD COLUMN "x" INT;',
    'ALTER TABLE "espace_client_membres" DROP CONSTRAINT "espace_client_membres_role_check";',
    'DROP TABLE "espace_client_liens";',
    'UPDATE "espace_client_membres" SET "retire_motif" = NULL;',
    'DELETE FROM "espace_client_journal";',
    'CREATE INDEX "x" ON "clients"("id");',
    "SET session_replication_role = replica;",
  ])("contre-témoin : %s", (ajout) => {
    expect(intrus(`${migration}\n${ajout}`)).toHaveLength(1);
  });

  it("borne l'attente d'un verrou en tête et la remet à la fin", () => {
    const toutes = instructions(migration);
    expect([toutes[0], toutes.at(-1)]).toEqual([BORNE, REMISE]);
  });

  it("vient après M1, dont elle élargit le CHECK sans rien en retirer", () => {
    expect(readdirSync(MIGRATIONS)).toEqual(expect.arrayContaining([M1, NOM]));
    expect(NOM > M1).toBe(true);
    const avant = liste(lire(M1, "migration.sql"), "espace_client_membres_retire_motif_check");
    expect(avant).toHaveLength(7);
    expect([...avant, "entreprise_changee"].sort()).toEqual([...MOTIFS_DE_RETRAIT].sort());
  });

  it("le journal admet les motifs du code, et les rôles de M1", () => {
    expect(liste(migration, `${TABLE}_motif_check`)).toEqual([...MOTIFS_DE_RETRAIT]);
    // Les rôles de M1 sont ceux du code : tenu par `espace-client/__tests__/roles-et-pieces.spec.ts`.
    const deM1 = liste(lire(M1, "migration.sql"), "espace_client_membres_role_check");
    expect(deM1).toHaveLength(4);
    expect(liste(migration, `${TABLE}_role_check`)).toEqual(deM1);
  });

  it("aucune clé étrangère, aucune colonne nominative", () => {
    expect(plat(migration)).not.toMatch(/REFERENCES|FOREIGN KEY/i);
    const table = migration.split(`CREATE TABLE "${TABLE}" (`)[1]!.split("\n);")[0]!;
    expect([...table.matchAll(/^ {4}"(\w+)" /gm)].map((m) => m[1])).toEqual([
      "id",
      "client_id",
      "membre_id",
      "action",
      "motif",
      "role",
      "acteur_type",
      "acteur_id",
      "piece_type",
      "piece_id",
      "cree_le",
    ]);
  });
});

describe("retour arrière du journal", () => {
  it("ne fait que renommer, dans une transaction : aucun DROP", () => {
    const toutes = instructions(retour);
    expect([toutes[0], toutes[1], toutes.at(-1)]).toEqual([
      "BEGIN",
      "SET LOCAL lock_timeout = '5s'",
      "COMMIT",
    ]);
    for (const i of toutes.slice(2, -1)) {
      expect(i).toMatch(
        /^ALTER (?:TABLE|INDEX|FUNCTION) "espace_client_\w+"(?:\(\))? RENAME .*_r1228"$/,
      );
    }
    expect(plat(retour)).not.toMatch(/\b(?:DROP|DELETE|TRUNCATE|UPDATE)\b/i);
  });

  it("met de côté tout ce que la migration crée", () => {
    const tout = plat(retour);
    for (const m of migration.matchAll(/CONSTRAINT "(espace_client_journal\w+)"/g)) {
      expect(tout).toContain(`RENAME CONSTRAINT "${m[1]}" TO`);
    }
    for (const m of migration.matchAll(/CREATE INDEX "(\w+)"/g)) {
      expect(tout).toContain(`ALTER INDEX "${m[1]}" RENAME TO`);
    }
    expect(tout).toContain(`ALTER FUNCTION "${TABLE}_garde"() RENAME TO`);
    expect(tout).toContain(`ALTER TABLE "${TABLE}" RENAME TO`);
  });

  it("ne remet pas l'ancienne liste de motifs : une ligne `entreprise_changee` la violerait", () => {
    expect(plat(retour)).not.toContain("retire_motif_check");
  });
});
