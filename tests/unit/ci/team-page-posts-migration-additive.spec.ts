/**
 * La migration `team_page_posts` (fiche M3) est ADDITIVE : une table, trois index, une seule clé étrangère
 * (vers `team_members`, en cascade), aucune énumération Postgres. Le rollback met de côté sans rien supprimer.
 * Le test lit SA migration par son nom : l'arrivée d'une migration plus récente ne le fait pas rougir.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const DOSSIER = join(RACINE, "prisma", "migrations", "20261207170000_team_page_posts");
const lire = (f: string) => readFileSync(join(DOSSIER, f), "utf8");
const lireRacine = (...p: string[]) => readFileSync(join(RACINE, ...p), "utf8");
const instructions = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((i) => i.replace(/\s+/g, " ").trim())
    .filter(Boolean);

describe("migration team_page_posts : additive", () => {
  it("les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });
  it("un CREATE TABLE, un index unique et deux CREATE INDEX, rien d'autre", () => {
    const ins = instructions(lire("migration.sql"));
    expect(ins).toHaveLength(4);
    expect(ins[0]).toMatch(/^CREATE TABLE IF NOT EXISTS "team_page_posts" \(/);
    expect(ins[1]).toMatch(
      /^CREATE UNIQUE INDEX IF NOT EXISTS "team_page_posts_cle_studio_key" ON "team_page_posts"\("cle_studio"\)$/,
    );
    expect(ins[2]).toMatch(
      /^CREATE INDEX IF NOT EXISTS "team_page_posts_member_id_idx" ON "team_page_posts"\("member_id"\)$/,
    );
    expect(ins[3]).toMatch(
      /^CREATE INDEX IF NOT EXISTS "team_page_posts_etat_idx" ON "team_page_posts"\("etat"\)$/,
    );
  });
  it("aucun DROP, ALTER, énumération ; une seule REFERENCES, vers team_members en cascade", () => {
    const sql = lire("migration.sql");
    const sansLaCle = sql.replace(/REFERENCES "team_members"\("id"\) ON DELETE CASCADE/, "");
    for (const i of instructions(sansLaCle))
      expect(i).not.toMatch(
        /\b(?:DROP|ALTER|UPDATE|DELETE|TRUNCATE|INSERT|RENAME|GRANT|REVOKE|COPY|REFERENCES|FOREIGN|TYPE|ENUM|DO)\b|\$\w*\$|\/\*/i,
      );
    expect(sql.match(/REFERENCES/g)).toHaveLength(1);
    expect(sql.match(/REFERENCES "team_members"\("id"\) ON DELETE CASCADE/g)).toHaveLength(1);
  });
  it("réseau et état en listes fermées", () => {
    const sql = lire("migration.sql");
    expect(sql).toContain(`CHECK ("reseau" IN ('linkedin','instagram','facebook'))`);
    expect(sql).toContain(
      `CHECK ("etat" IN ('a_valider','programme','publie','retire_studio','archive','echec'))`,
    );
  });
  it("le rollback renomme seulement (rien n'est supprimé)", () => {
    expect(instructions(lire("rollback.sql"))).toEqual([
      "BEGIN",
      'ALTER TABLE IF EXISTS "team_page_posts" RENAME TO "team_page_posts_archive"',
      "COMMIT",
    ]);
  });
});

describe("team_page_posts : schéma et registres RGPD", () => {
  const schema = lireRacine("prisma", "schema.prisma");
  it("le modèle porte l'annotation dossier-client juste au-dessus et la cascade", () => {
    const i = schema.indexOf("model TeamPagePost {");
    expect(i).toBeGreaterThan(0);
    const avant = schema.slice(0, i).trimEnd().split("\n").pop();
    expect(avant).toBe("/// rgpd: dossier-client");
    const corps = schema.slice(i, schema.indexOf("\n}\n", i));
    expect(corps).toContain("onDelete: Cascade");
    expect(corps).toContain('@@map("team_page_posts")');
  });
  it("TeamMember ne gagne qu'une relation `posts`", () => {
    const i = schema.indexOf("model TeamMember {");
    const corps = schema.slice(i, schema.indexOf("\n}\n", i));
    expect(corps).toMatch(/^\s+posts\s+TeamPagePost\[\]\s*$/m);
  });
  it("le registre d'effacement et l'exclusion d'export nomment TeamPagePost", () => {
    expect(lireRacine("src", "lib", "rgpd-erase.ts")).toContain('modele: "TeamPagePost"');
    expect(lireRacine("src", "lib", "rgpd-dossier-client.ts")).toContain('modele: "TeamPagePost"');
  });
});
