/**
 * Plan 39 (39-1) : migrations `20261205090000_neutralisation_sans_suppression` (colonnes nullables) et
 * `20261205090100_cible_effacement_email_outbox` (une valeur d'énumération). Garde : additives seulement,
 * retours arrière inertes, dossiers triés après la dernière migration antérieure, `schema.prisma` inchangé.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(process.cwd(), "prisma", "migrations");
const COLONNES = "20261205090000_neutralisation_sans_suppression";
const VALEUR = "20261205090100_cible_effacement_email_outbox";
const lire = (d: string, f: string): string => readFileSync(join(RACINE, d, f), "utf8");

const sansCommentaires = (t: string): string =>
  t
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n");

function instructions(sql: string): string[] {
  return sansCommentaires(sql)
    .split(";")
    .map((i) => i.replace(/\s+/g, " ").trim())
    .filter((i) => i !== "");
}

const MOTS_INTERDITS = /\b(?:DROP|DELETE|UPDATE|INSERT|RENAME|TRUNCATE|NOT\s+NULL|DEFAULT)\b/i;
const AJOUT_COLONNE =
  /^ALTER TABLE "[a-z_]+" ADD COLUMN IF NOT EXISTS "[a-z_]+" (?:TIMESTAMPTZ\(3\)|VARCHAR\(64\))$/;
const AJOUT_VALEUR = `ALTER TYPE "cible_effacement" ADD VALUE IF NOT EXISTS 'email_outbox'`;

function fautesColonnes(sql: string): string[] {
  const fautes: string[] = [];
  const liste = instructions(sql);
  if (liste.length !== 5) fautes.push("5 instructions attendues");
  if (!liste.every((i) => AJOUT_COLONNE.test(i)))
    fautes.push("instruction hors ADD COLUMN IF NOT EXISTS nullable");
  if (MOTS_INTERDITS.test(sansCommentaires(sql))) fautes.push("mot interdit");
  return fautes;
}

function fautesValeur(sql: string): string[] {
  const fautes: string[] = [];
  const liste = instructions(sql);
  if (liste.length !== 1 || liste[0] !== AJOUT_VALEUR) fautes.push("instruction unique attendue");
  if (MOTS_INTERDITS.test(sansCommentaires(sql)) || /\bCOLUMN\b/i.test(sansCommentaires(sql)))
    fautes.push("mot interdit");
  return fautes;
}

describe("migration neutralisation_sans_suppression (colonnes)", () => {
  it("n'ajoute que des colonnes nullables, sans DROP/RENAME/DELETE/NOT NULL/DEFAULT", () => {
    expect(fautesColonnes(lire(COLONNES, "migration.sql"))).toEqual([]);
  });

  it("pose les 5 colonnes prévues par le plan", () => {
    const sql = sansCommentaires(lire(COLONNES, "migration.sql"));
    for (const [table, col] of [
      ["email_outbox", "efface_le"],
      ["client_contact_adresses", "efface_le"],
      ["apporteurs_reseau", "efface_le"],
      ["apporteur_reseau_retrait", "remis_le"],
      ["apporteur_reseau_retrait", "remis_par"],
    ]) {
      expect(sql).toMatch(new RegExp(`"${table}"\\s+ADD COLUMN IF NOT EXISTS "${col}"`));
    }
  });

  it("le retour arrière est vide hors commentaires", () => {
    expect(sansCommentaires(lire(COLONNES, "rollback.sql")).trim()).toBe("");
  });

  it("schema.prisma déclare désormais ces colonnes (39-2, 39-3 et 39-4 faits)", () => {
    const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
    const attendues: Array<[string, RegExp]> = [
      ["EmailOutbox", /"efface_le"/],
      ["ClientContactAdresse", /"efface_le"/],
      ["ApporteurReseau", /"efface_le"/],
      ["ApporteurReseauRetrait", /"remis_le"/],
      ["ApporteurReseauRetrait", /"remis_par"/],
    ];
    for (const [nom, motif] of attendues) {
      const bloc = schema.match(new RegExp(`model ${nom} \\{[\\s\\S]*?\\n\\}`))?.[0] ?? "";
      expect(bloc, nom).toMatch(motif);
    }
  });

  describe("contre-témoins : la garde rougit", () => {
    it.each([
      ["DROP COLUMN", `ALTER TABLE "email_outbox" DROP COLUMN "efface_le";`],
      [
        "NOT NULL",
        `ALTER TABLE "email_outbox" ADD COLUMN IF NOT EXISTS "efface_le" TIMESTAMPTZ(3) NOT NULL;`,
      ],
      [
        "DEFAULT",
        `ALTER TABLE "email_outbox" ADD COLUMN IF NOT EXISTS "efface_le" TIMESTAMPTZ(3) DEFAULT now();`,
      ],
      [
        "DELETE",
        `${sansCommentaires(lire(COLONNES, "migration.sql"))}\nDELETE FROM "email_outbox";`,
      ],
    ])("%s", (_nom, sql) => {
      expect(fautesColonnes(sql).length).toBeGreaterThan(0);
    });
  });
});

describe("migration cible_effacement_email_outbox (valeur d'énumération)", () => {
  it("ne contient, hors commentaires, que l'ADD VALUE IF NOT EXISTS attendu", () => {
    expect(instructions(lire(VALEUR, "migration.sql"))).toEqual([AJOUT_VALEUR]);
    expect(fautesValeur(lire(VALEUR, "migration.sql"))).toEqual([]);
  });

  it("le retour arrière est vide hors commentaires", () => {
    expect(sansCommentaires(lire(VALEUR, "rollback.sql")).trim()).toBe("");
  });

  it("contre-témoins : la garde rougit", () => {
    for (const sql of [
      `ALTER TYPE "cible_effacement" ADD VALUE 'email_outbox';`,
      `ALTER TYPE "cible_effacement" ADD VALUE IF NOT EXISTS 'autre';`,
      `${AJOUT_VALEUR};\nUPDATE "effacements_journal" SET "motif" = 'x';`,
    ]) {
      expect(fautesValeur(sql).length).toBeGreaterThan(0);
    }
  });
});

describe("ordre des dossiers", () => {
  it("les deux migrations sont après toutes les autres, la valeur après les colonnes", () => {
    const dossiers = readdirSync(RACINE)
      .filter((d) => /^\d{14}_/.test(d))
      .sort();
    const iColonnes = dossiers.indexOf(COLONNES);
    expect(iColonnes).toBeGreaterThan(
      dossiers.indexOf("20261204100000_cible_effacement_zoho_envoyes"),
    );
    expect(dossiers.indexOf(VALEUR)).toBe(iColonnes + 1);
  });
});
