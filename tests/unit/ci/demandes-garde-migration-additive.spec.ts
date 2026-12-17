/**
 * La migration « demandes_garde » (lot L2) est UNE seule migration, ADDITIVE et NULLABLE : dix-huit colonnes
 * nullables sur team_member_demandes, deux tables sans clé étrangère, aucune énumération Postgres. Le test lit
 * SA migration par son nom : l'arrivée d'une migration plus récente ne le fait pas rougir.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const DOSSIER = join(RACINE, "prisma", "migrations", "20261216230000_demandes_garde");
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

describe("migration demandes_garde : additive", () => {
  it("les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });

  it("aucune instruction destructrice, aucune clé étrangère, aucune énumération, aucun CHECK", () => {
    for (const i of instructions(lire("migration.sql")))
      expect(i).not.toMatch(
        /\b(?:DROP|UPDATE|DELETE|TRUNCATE|INSERT|RENAME|GRANT|REVOKE|COPY|REFERENCES|FOREIGN|TYPE|ENUM|CHECK|DO)\b|\$\w*\$|\/\*/i,
      );
    expect(lire("migration.sql")).not.toMatch(/SET NOT NULL|DEFAULT '/i);
  });

  it("les dix-huit colonnes ajoutées à team_member_demandes sont NULLABLES, sans défaut", () => {
    const ajouts = instructions(lire("migration.sql")).filter((i) => i.startsWith("ALTER TABLE"));
    expect(ajouts).toHaveLength(18);
    for (const a of ajouts) {
      expect(a).toMatch(
        /^ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "\w+" (?:TIMESTAMPTZ\(3\)|VARCHAR\(\d+\)|TEXT)$/,
      );
    }
  });

  it("deux tables créées, cinq index, tout rejouable", () => {
    const ins = instructions(lire("migration.sql"));
    expect(ins.filter((i) => i.startsWith("CREATE TABLE")).map((i) => i.split(" ")[5])).toEqual([
      '"apporteur_blocages_declaration"',
      '"apporteur_indisponibilites"',
    ]);
    expect(ins.filter((i) => /^CREATE (?:UNIQUE )?INDEX IF NOT EXISTS/.test(i))).toHaveLength(6);
    expect(ins.filter((i) => /^CREATE (?:UNIQUE )?INDEX(?! IF NOT EXISTS)/.test(i))).toEqual([]);
    expect(
      ins
        .filter((i) => /^(?:CREATE TABLE|ALTER TABLE)/.test(i))
        .every((i) => /IF NOT EXISTS/.test(i)),
    ).toBe(true);
  });

  it("schema.prisma porte les mêmes colonnes, les annotations RGPD, aucune relation", () => {
    const d = modele("TeamMemberDemande");
    for (const c of [
      "regime",
      "gardeJusquAt",
      "promesseClientAt",
      "rappelGardeEnvoyeAt",
      "secondEssaiAvantAt",
      "clientCreneau",
      "verification",
      "derogationMotif",
    ])
      expect(d).toMatch(new RegExp(`${c}\\s+\\w+\\?`));
    expect(modele("ApporteurBlocageDeclaration")).toContain("/// rgpd: technique");
    expect(modele("ApporteurIndisponibilite")).toContain("/// rgpd: dossier-client");
    expect(modele("ApporteurBlocageDeclaration")).not.toMatch(/@relation/);
    expect(modele("ApporteurIndisponibilite")).not.toMatch(/@relation/);
    expect(schema).not.toMatch(/^enum \w*(?:Garde|Blocage|Indispo)/im);
  });

  it("le rollback met de côté sans rien supprimer", () => {
    const ins = instructions(lire("rollback.sql"));
    expect(ins.filter((i) => !/^(?:BEGIN|COMMIT)$/.test(i))).toEqual([
      'CREATE SCHEMA IF NOT EXISTS "retrait"',
      'ALTER TABLE IF EXISTS "apporteur_blocages_declaration" SET SCHEMA "retrait"',
      'ALTER TABLE IF EXISTS "apporteur_indisponibilites" SET SCHEMA "retrait"',
    ]);
    const migration = lire("migration.sql");
    const noms = [
      ...migration.matchAll(/CONSTRAINT "([^"]+_pkey)"/g),
      ...migration.matchAll(
        /CREATE (?:UNIQUE )?INDEX IF NOT EXISTS "([^"]+)" ON "(?:apporteur_blocages_declaration|apporteur_indisponibilites)"/g,
      ),
    ].map((m) => m[1]);
    expect(noms).toHaveLength(7);
    for (const nom of noms)
      expect(lire("rollback.sql")).toContain(`ALTER INDEX "${nom}" RENAME TO`);
  });
});
