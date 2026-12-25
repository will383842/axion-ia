/**
 * La migration `admin_codes_secours` est ADDITIVE : une table, un index unique, une clé étrangère.
 * Son rollback ne retire que cette table.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "prisma", "migrations", "20261220100000_admin_codes_secours");
const lire = (f: string) => readFileSync(join(DOSSIER, f), "utf8");
const sansCommentaires = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .trim();

describe("migration admin_codes_secours", () => {
  it("ne contient ni DROP ni DELETE ni TRUNCATE (« ON DELETE CASCADE » exclu)", () => {
    const sql = sansCommentaires(lire("migration.sql")).replace(/ON DELETE CASCADE/gi, "");
    expect(sql).not.toMatch(/\b(?:DROP|DELETE|TRUNCATE)\b/i);
  });
  it("n'altère aucune table existante", () => {
    expect(sansCommentaires(lire("migration.sql"))).not.toMatch(/\bALTER\b/i);
  });
  it("crée l'index unique (admin_user_id, code_hash) et la clé étrangère en CASCADE", () => {
    const sql = sansCommentaires(lire("migration.sql"));
    expect(sql).toMatch(
      /CREATE UNIQUE INDEX[^;]*ON "admin_codes_secours"\("admin_user_id", "code_hash"\);/,
    );
    expect(sql).toMatch(
      /FOREIGN KEY \("admin_user_id"\) REFERENCES "admin_users"\("id"\) ON DELETE CASCADE/,
    );
  });
  it("le rollback ne retire que cette table", () => {
    const sql = sansCommentaires(lire("rollback.sql"));
    const instructions = sql
      .split(";")
      .map((i) => i.trim())
      .filter((i) => i && !/^(BEGIN|COMMIT)$/i.test(i));
    expect(instructions).toEqual(['DROP TABLE IF EXISTS "admin_codes_secours"']);
  });
  it("le modèle Prisma est aligné sur la migration", () => {
    const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
    const debut = schema.indexOf("model AdminCodeSecours {");
    expect(debut).toBeGreaterThan(-1);
    const bloc = schema.slice(debut, schema.indexOf("\n}", debut));
    expect(bloc).toContain('@@map("admin_codes_secours")');
    expect(bloc).toContain("onDelete: Cascade");
    expect(bloc).toContain("@@unique([adminUserId, codeHash])");
  });
});
