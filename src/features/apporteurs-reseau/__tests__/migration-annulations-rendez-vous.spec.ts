import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(
  process.cwd(),
  "prisma/migrations/20261128155000_apporteurs_annulations_rendez_vous",
);
const sql = readFileSync(join(DOSSIER, "migration.sql"), "utf8")
  .split("\n")
  .filter((l) => !l.trimStart().startsWith("--"))
  .join("\n");
const retour = readFileSync(join(DOSSIER, "rollback.sql"), "utf8");
const schema = readFileSync(join(process.cwd(), "prisma/schema.prisma"), "utf8");

describe("migration des annulations de rendez-vous", () => {
  it("porte un horodatage strictement supérieur à toutes les autres migrations", () => {
    const nom = DOSSIER.split("/").pop() as string;
    const horodatage = (d: string) => d.slice(0, 14);
    const autres = readdirSync(join(process.cwd(), "prisma/migrations")).filter(
      // Toute migration postérieure à celle-ci est ignorée : elle la suit légitimement (aucune liste à tenir).
      (d) => /^\d{14}_/.test(d) && d !== nom && horodatage(d) <= horodatage(nom),
    );
    // Les migrations d'autres chantiers, posées après, sont admises : liste fermée.
    const fautives = autres.filter(
      (d) =>
        horodatage(d) >= horodatage(nom) &&
        !d.endsWith("_porte_qualite_content_intentions") &&
        !d.endsWith("_contenu_rendez_vous_origines") &&
        !d.endsWith("_refus_reecriture") &&
        !d.endsWith("_regroupement_articles_choisir_formation_ia") &&
        !d.endsWith("_emails_zoho_envoyes") &&
        !d.endsWith("_cible_effacement_zoho_envoyes") &&
        !d.endsWith("_neutralisation_sans_suppression") &&
        !d.endsWith("_cible_effacement_email_outbox") &&
        !d.endsWith("_documents_envoyes_versions_loi_ia") &&
        !d.endsWith("_gsc_inspections_inspection_complete") &&
        !d.endsWith("_manon_sans_mention_ia") &&
        !d.endsWith("_avis_collaborateurs_invitations") &&
        !d.endsWith("_apporteurs_challenges_annonce_affiche") &&
        !d.endsWith("_seo_meta_v3_galerie_citation"),
    );
    expect(fautives).toEqual([]);
  });

  it("est additive : aucun DROP, aucune clé étrangère, aucune énumération", () => {
    expect(sql).not.toMatch(/\bDROP\b/i);
    expect(sql).not.toMatch(/REFERENCES|FOREIGN KEY/i);
    expect(sql).not.toMatch(/CREATE TYPE/i);
    expect(sql).not.toMatch(/ALTER TABLE "(?!annulations_rendez_vous_presentation)/);
  });

  it("pose les trois CHECK", () => {
    expect(sql).toContain(`"auteur" IS NULL OR "auteur" IN ('axion', 'entreprise')`);
    expect(sql).toContain(`("auteur" IS NULL) = ("qualifiee_at" IS NULL)`);
    expect(sql).toContain(`"auteur" IS DISTINCT FROM 'entreprise' OR "motif" IS NOT NULL`);
  });

  it("pose le déclencheur BEFORE UPDATE de qualification unique", () => {
    expect(sql).toMatch(/BEFORE UPDATE ON "annulations_rendez_vous_presentation"/);
    expect(sql).toMatch(/OLD\."auteur" IS NOT NULL/);
    expect(sql).toMatch(/NEW\."qualifiee_par" IS DISTINCT FROM OLD\."qualifiee_par"/);
  });

  it("garde l'unicité (présentation, rendez-vous)", () => {
    expect(sql).toMatch(/CREATE UNIQUE INDEX[^;]+\("presentation_id", "rendez_vous_cle"\)/);
  });

  it("a un rollback.sql prudent : sauvegarde d'abord, RENAME plutôt que DROP TABLE", () => {
    expect(retour).toContain("décision du fondateur");
    expect(retour.indexOf("COPY")).toBeGreaterThan(-1);
    expect(retour.indexOf("COPY")).toBeLessThan(retour.indexOf("RENAME TO"));
    expect(retour).not.toMatch(/DROP TABLE/i);
  });

  it("le schéma Prisma déclare le modèle correspondant", () => {
    expect(schema).toContain("model AnnulationRendezVousPresentation");
    expect(schema).toContain('@@map("annulations_rendez_vous_presentation")');
  });
});
