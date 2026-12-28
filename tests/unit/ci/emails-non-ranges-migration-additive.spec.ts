/**
 * La migration `emails_non_ranges` (lot « e-mails non rangés », PR 1) est ADDITIVE : une table neuve,
 * rien d'existant touché. Le retour arrière refuse de s'exécuter dès qu'une ligne existe.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CATEGORIE_SANS_TEXTE,
  CATEGORIES_NON_RANGES,
  DOSSIERS_NON_RANGES,
  SITUATIONS_NON_RANGES,
} from "@/features/emails-non-ranges/valeurs";
import { COLONNES_CHIFFREES } from "@/lib/pii-colonnes-chiffrees";

const MIGRATIONS = join(process.cwd(), "prisma", "migrations");
const nom = readdirSync(MIGRATIONS).find((n) => n.endsWith("_emails_non_ranges")) ?? "absente";
const lire = (f: string): string =>
  readFileSync(join(MIGRATIONS, nom, f), "utf8")
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n");
const modele = (): string =>
  readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8").match(
    /\/\/\/ rgpd: dossier-client\nmodel EmailNonRange \{[\s\S]*?\n\}/,
  )?.[0] ?? "";

const COLONNES = ["adresseChiffree", "nomChiffre", "objetChiffre", "extraitChiffre"];

describe("migration emails_non_ranges : additive", () => {
  it("vient après la migration 20261228100000 et ne contient que CREATE TABLE et CREATE INDEX", () => {
    expect(nom.slice(0, 14) > "20261228100000", nom).toBe(true);
    const instructions = lire("migration.sql")
      .split(";")
      .map((i) => i.trim())
      .filter(Boolean);
    for (const i of instructions) {
      expect(i).toMatch(
        /^(CREATE TABLE "emails_non_ranges"|CREATE (UNIQUE )?INDEX "emails_non_ranges_\w+"\s+ON "emails_non_ranges")/,
      );
    }
    expect(instructions.filter((i) => i.startsWith("CREATE TABLE"))).toHaveLength(1);
  });

  it("aucune clé étrangère, aucun type, aucune écriture", () => {
    expect(lire("migration.sql")).not.toMatch(
      /\b(REFERENCES|FOREIGN KEY|DROP|DELETE|UPDATE|INSERT|RENAME|TRUNCATE|ALTER|CREATE TYPE)\b/i,
    );
  });

  it("un message Zoho n'a qu'une ligne ; la base refuse une valeur en clair dans chaque colonne chiffrée", () => {
    const sql = lire("migration.sql");
    expect(sql).toMatch(
      /CREATE UNIQUE INDEX "emails_non_ranges_zoho_message_id_key"\s+ON "emails_non_ranges" \("zoho_message_id"\)/,
    );
    for (const c of ["adresse_chiffree", "nom_chiffre", "objet_chiffre", "extrait_chiffre"]) {
      expect(sql, c).toMatch(new RegExp(`CHECK \\("${c}" LIKE 'enc:v%'\\)`));
    }
  });

  it.each([
    ["dossier", DOSSIERS_NON_RANGES],
    ["categorie", CATEGORIES_NON_RANGES],
    ["situation", SITUATIONS_NON_RANGES],
  ] as const)(
    "%s : le CHECK porte exactement les valeurs du fichier partagé",
    (colonne, valeurs) => {
      const sql = lire("migration.sql");
      const liste = new RegExp(`CHECK \\("${colonne}" IN\\s+\\(([^)]*)\\)\\)`).exec(sql)?.[1] ?? "";
      expect([...liste.matchAll(/'([^']*)'/g)].map((m) => m[1])).toEqual([...valeurs]);
      // Chaque valeur tient dans la colonne.
      const taille = Number(new RegExp(`"${colonne}"\\s+VARCHAR\\((\\d+)\\)`).exec(sql)?.[1]);
      expect(Math.max(...valeurs.map((v) => v.length))).toBeLessThanOrEqual(taille);
    },
  );

  it("la catégorie des boîtes dpo et handicap n'admet ni objet ni extrait", () => {
    expect(CATEGORIES_NON_RANGES).toContain(CATEGORIE_SANS_TEXTE);
    expect(lire("migration.sql").replace(/\s+/g, " ")).toContain(
      `CHECK ("categorie" <> '${CATEGORIE_SANS_TEXTE}' OR ("objet_chiffre" IS NULL AND "extrait_chiffre" IS NULL))`,
    );
  });

  it("le retour arrière refuse une table qui contient une ligne, et compte avant de retirer", () => {
    const sql = lire("rollback.sql");
    expect(sql).toMatch(/LOCK TABLE "emails_non_ranges" IN ACCESS EXCLUSIVE MODE/);
    expect(sql).toMatch(/IF EXISTS \(SELECT 1 FROM "emails_non_ranges"\)[\s\S]*RAISE EXCEPTION/);
    expect(sql.indexOf("RAISE EXCEPTION")).toBeLessThan(sql.indexOf("DROP TABLE"));
    expect(sql).not.toMatch(/\b(DELETE|TRUNCATE|CASCADE)\b/i);
  });
});

describe("modèle EmailNonRange", () => {
  it("est annoté RGPD, sans relation ni colonne de corps", () => {
    expect(modele()).not.toBe("");
    expect(modele()).not.toMatch(/@relation/);
    expect(modele()).not.toMatch(/\bcorps\w*\s+String/i);
  });

  it("ses quatre colonnes chiffrées sont au registre de rotation, avec leur date de mise à jour", () => {
    const auRegistre = COLONNES_CHIFFREES.filter((c) => c.modele === "emailNonRange");
    expect(auRegistre.map((c) => c.champ).sort()).toEqual([...COLONNES].sort());
    for (const c of auRegistre) {
      expect(c).toMatchObject({ cle: "id", format: "v1", majAt: "updatedAt" });
    }
    // Aucune colonne `…Chiffre(e)` du modèle n'échappe au registre.
    const duModele = [...modele().matchAll(/^\s+(\w+Chiffree?)\s/gm)].map((m) => m[1]);
    expect(duModele.sort()).toEqual([...COLONNES].sort());
  });
});
