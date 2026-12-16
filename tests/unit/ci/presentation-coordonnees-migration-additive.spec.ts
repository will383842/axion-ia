/**
 * La migration `presentation_coordonnees` (déclaration d'entreprise, 2026-12-10) est ADDITIVE : une table neuve,
 * sans clé étrangère ; `presentations_entreprise` n'est PAS touchée (son code est souvent lu sans `select` : une
 * colonne neuve ferait planter l'app ou le worker avant la migration). Le rollback met de côté, sans DROP.
 * Le test lit SA migration par son nom : l'arrivée d'une migration plus récente ne le fait pas rougir.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const DOSSIER = join(RACINE, "prisma", "migrations", "20261210090000_presentation_coordonnees");
const lire = (f: string) => readFileSync(join(DOSSIER, f), "utf8");
const instructions = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((i) => i.replace(/\s+/g, " ").trim())
    .filter(Boolean);

describe("migration presentation_coordonnees : additive", () => {
  it("les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });

  it("une seule instruction : CREATE TABLE de la table neuve", () => {
    const ins = instructions(lire("migration.sql"));
    expect(ins).toHaveLength(1);
    expect(ins[0]).toMatch(/^CREATE TABLE "presentation_coordonnees" \(/);
  });

  it("aucun DROP, ALTER, UPDATE, DELETE, clé étrangère ni énumération ; aucune table existante touchée", () => {
    const sql = lire("migration.sql");
    for (const i of instructions(sql))
      expect(i).not.toMatch(
        /\b(?:DROP|ALTER|UPDATE|DELETE|TRUNCATE|INSERT|RENAME|GRANT|REVOKE|COPY|REFERENCES|FOREIGN|TYPE|ENUM|DO)\b|\$\w*\$|\/\*/i,
      );
    expect(instructions(sql).join(" ")).not.toContain("presentations_entreprise");
    expect(sql.match(/CREATE TABLE/g)).toHaveLength(1);
  });

  it("les colonnes de personne sont des TEXT nullables (valeurs chiffrées), l'origine un VARCHAR(10)", () => {
    const sql = lire("migration.sql");
    expect(sql).toMatch(/"personne_prenom" TEXT,/);
    expect(sql).toMatch(/"personne_nom_famille" TEXT,/);
    expect(sql).toMatch(/"adresse" TEXT,/);
    expect(sql).toMatch(/"adresse_origine" VARCHAR\(10\),/);
    expect(sql).toMatch(/PRIMARY KEY \("presentation_id"\)/);
  });

  it("le rollback met de côté sans rien supprimer", () => {
    const sql = lire("rollback.sql");
    // Le code SQL seul : les commentaires peuvent dire « aucun DROP ».
    const code = instructions(sql).join(" ; ");
    expect(code).not.toMatch(/\bDROP\b/i);
    expect(code).not.toMatch(/\b(?:DELETE|TRUNCATE)\b/i);
    expect(sql).toMatch(/ALTER TABLE "presentation_coordonnees" SET SCHEMA "retrait"/);
  });

  it("le schéma Prisma : modèle neuf annoté, `presentations_entreprise` sans colonne neuve", () => {
    const schema = readFileSync(join(RACINE, "prisma", "schema.prisma"), "utf8");
    const modele = /model PresentationCoordonnees \{[\s\S]*?\n\}/.exec(schema)?.[0] ?? "";
    expect(modele).toContain('@@map("presentation_coordonnees")');
    expect(modele).not.toContain("@relation");
    expect(schema).toMatch(/\/\/\/ rgpd: dossier-client\nmodel PresentationCoordonnees/);
    const ancien = /model PresentationEntreprise \{[\s\S]*?\n\}/.exec(schema)?.[0] ?? "";
    expect(ancien).not.toMatch(/prenom|nomFamille|adresse|coordonnees/i);
  });
});
