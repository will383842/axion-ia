import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = path.resolve(__dirname, "../../../..");
const NOM = readdirSync(path.join(RACINE, "prisma/migrations")).find((d) =>
  d.endsWith("_apporteurs_challenges_annonce_affiche"),
);
const lire = (f: string) =>
  readFileSync(path.join(RACINE, "prisma/migrations", NOM ?? "", f), "utf8");
const sansCommentaires = (s: string) => s.replace(/--.*$/gm, "");

describe("migration de l'annonce et de l'affiche d'un challenge", () => {
  it("existe, avec rollback.sql", () => {
    expect(NOM).toBeDefined();
    expect(existsSync(path.join(RACINE, "prisma/migrations", NOM ?? "", "rollback.sql"))).toBe(
      true,
    );
  });
  it("additive : seulement ADD COLUMN et CREATE TABLE / INDEX, jamais DROP, UPDATE ni INSERT", () => {
    const sql = sansCommentaires(lire("migration.sql"));
    expect(sql).toMatch(/ALTER TABLE "challenges_apporteur"/);
    expect(sql).toMatch(/CREATE TABLE "challenges_annonces"/);
    expect(sql).not.toMatch(/\bDROP\b|\bUPDATE\b|\bINSERT\b|\bDELETE\b|CREATE TYPE|ALTER TYPE/i);
    expect(sql).not.toMatch(/\bREFERENCES\b|FOREIGN KEY/i);
  });
  it("les cinq colonnes sont nullables, sans valeur par défaut : la migration n'écrit rien", () => {
    const sql = sansCommentaires(lire("migration.sql"));
    const ajouts = sql.match(/ADD COLUMN[^,;]*/g) ?? [];
    expect(ajouts).toHaveLength(5);
    for (const a of ajouts) expect(a, a).not.toMatch(/NOT NULL|DEFAULT/i);
    for (const col of [
      "annonce_decision",
      "annonce_decidee_par",
      "annonce_decidee_at",
      "annonce_terminee_at",
      "affiche",
    ])
      expect(sql).toContain(`"${col}"`);
  });
  it("décision : liste fermée par CHECK (vide = jamais d'annonce)", () => {
    const sql = lire("migration.sql");
    expect(sql).toMatch(
      /"annonce_decision" IS NULL OR "annonce_decision" IN \('a_envoyer', 'envoyee', 'expiree', 'annulee'\)/,
    );
  });
  it("table des annonces : clé primaire (challenge, apporteur), issue fermée, sans clé étrangère", () => {
    const sql = lire("migration.sql");
    expect(sql).toMatch(/PRIMARY KEY \("challenge_id", "apporteur_id"\)/);
    expect(sql).toMatch(
      /"issue" IN \('envoye', 'en_validation', 'retenu', 'fiche_retiree', 'deja_au_journal'\)/,
    );
    expect(sql).toMatch(/"cree_at" TIMESTAMPTZ\(3\) NOT NULL DEFAULT CURRENT_TIMESTAMP/);
  });
  it("rollback : jamais DROP (mise de côté par RENAME)", () => {
    const rb = lire("rollback.sql");
    expect(sansCommentaires(rb)).not.toMatch(/\bDROP\b/i);
    expect(rb).toMatch(/RENAME/);
  });
  it("le modèle Prisma de la table existe et porte son commentaire RGPD ; ChallengeApporteur n'a pas d'apporteurId", () => {
    const schema = readFileSync(path.join(RACINE, "prisma/schema.prisma"), "utf8");
    expect(schema).toMatch(/\/\/\/ rgpd: dossier-client\nmodel ChallengeAnnonce \{/);
    expect(schema).toMatch(/@@id\(\[challengeId, apporteurId\]\)/);
    const m = /model ChallengeApporteur \{[\s\S]*?\n\}/.exec(schema)?.[0] ?? "";
    for (const f of [
      "annonceDecision",
      "annonceDecideePar",
      "annonceDecideeAt",
      "annonceTermineeAt",
      "affiche",
    ])
      expect(m).toContain(f);
    expect(m).not.toMatch(/apporteurId/);
  });
});
