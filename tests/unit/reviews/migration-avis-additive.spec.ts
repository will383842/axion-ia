import { readFileSync } from "node:fs";
import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

const NOM = "20261206130000_avis_collaborateurs_invitations";
const brut = readFileSync(`prisma/migrations/${NOM}/migration.sql`, "utf8");
const code = brut
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");

describe("migration avis : strictement additive", () => {
  it("ni DROP, ni ALTER TYPE, ni DELETE, ni TRUNCATE, ni RENAME", () => {
    expect(code).not.toMatch(/\bDROP\b/i);
    expect(code).not.toMatch(/\bALTER\s+TYPE\b/i);
    // « ON DELETE SET NULL / RESTRICT » des clés étrangères est permis ; l'instruction DELETE non.
    expect(code.replace(/ON DELETE/gi, "")).not.toMatch(/\bDELETE\b/i);
    expect(code).not.toMatch(/\bTRUNCATE\b/i);
    expect(code).not.toMatch(/\bRENAME\b/i);
  });
  it("aucune colonne ajoutée à une table existante n'est NOT NULL sans DEFAULT", () => {
    const ajouts = [...code.matchAll(/ADD COLUMN[^,;]*/gi)].map((m) => m[0]);
    expect(ajouts.length).toBeGreaterThanOrEqual(10);
    for (const a of ajouts) {
      if (/NOT NULL/i.test(a)) expect(a, a).toMatch(/DEFAULT/i);
    }
  });
  it("ne touche à customer_reviews que par ADD COLUMN, UPDATE offre, contraintes et index", () => {
    const alters = [...code.matchAll(/ALTER TABLE "customer_reviews"\s+([A-Z]+(?: [A-Z]+)?)/g)].map(
      (m) => m[1],
    );
    for (const a of alters) expect(["ADD COLUMN", "ADD CONSTRAINT"]).toContain(a);
  });
  it("crée les deux tables et les clés", () => {
    expect(code).toMatch(/CREATE TABLE "review_invitations"/);
    expect(code).toMatch(/CREATE TABLE "collaborator_reviews"/);
    expect(code).toMatch(
      /UNIQUE INDEX[^;]*"review_invitations"\("public", "motif", "entite_type", "entite_id"\)/,
    );
    expect(code).toMatch(/collaborator_reviews[^;]*invitation_id/i);
  });
  it("collaborator_reviews porte la photo facultative (C2), review_invitations la relance (C6)", () => {
    for (const c of [
      "photo_storage_path",
      "photo_url",
      "photo_alt",
      "relance_at",
      "relance_count",
    ]) {
      expect(code).toContain(`"${c}"`);
    }
  });
  it("customer_reviews reçoit author_role et company_size (C7)", () => {
    expect(code).toMatch(/ADD COLUMN "author_role"/);
    expect(code).toMatch(/ADD COLUMN "company_size"/);
  });
  it("review_invitations porte revocation_motif (M07) et l'index (email_hash, cree_at) (M08)", () => {
    expect(code).toMatch(/"revocation_motif" VARCHAR\(40\),/);
    for (const m of ["remise_temoignage", "client_refuse", "litige", "autre"]) {
      expect(code).toContain(`'${m}'`);
    }
    expect(code).toMatch(
      /INDEX "review_invitations_email_hash_cree_at_idx" ON "review_invitations"\("email_hash", "cree_at"\)/,
    );
  });
  it("l'horodatage est le plus grand du dossier (C8 : après 20261206110000)", () => {
    const tous = readdirSync("prisma/migrations")
      // Les migrations postérieures et additives (pages des collaborateurs M1a, annonce d'un challenge) la suivent légitimement.
      .filter(
        (d) =>
          /^\d{14}_/.test(d) &&
          !d.endsWith("_equipe_pages_v1a") &&
          !d.endsWith("_pages_collaborateurs_v1b") &&
          !d.endsWith("_equipe_examen_pages") &&
          !d.endsWith("_demandes_fenetre_rappel") &&
          !d.endsWith("_apporteurs_challenges_annonce_affiche"),
      )
      .sort();
    expect(tous[tous.length - 1]).toBe(NOM);
    expect(NOM.slice(0, 14) > "20261206110000").toBe(true);
  });
  it("porte son retour arrière en commentaire", () => {
    expect(brut).toMatch(/retour arrière/i);
  });
});
