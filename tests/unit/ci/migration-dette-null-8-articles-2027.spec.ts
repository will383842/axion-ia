import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = path.resolve(__dirname, "../../..");
const DOSSIER = "prisma/migrations/20261202150000_dette_null_8_articles_2027";
const sql = readFileSync(path.join(RACINE, DOSSIER, "migration.sql"), "utf8");
const rollback = readFileSync(path.join(RACINE, DOSSIER, "rollback.sql"), "utf8");
const schema = readFileSync(path.join(RACINE, "prisma/schema.prisma"), "utf8");

const SLUGS = [
  "ai-act-impact-eti-france-2026",
  "3-quick-wins-ia-operationnels-2026",
  "audit-conformite-ai-act-france-2026",
  "formation-ia-tourcoing-top-10",
  "formation-ia-saint-etienne-guide-pratique",
  "formation-ia-houilles-pme",
  "formation-ia-angers",
  "audit-conformite-ia-rgpd-gonesse",
];
const COLONNES = ["key_takeaway", "expert_quote_name", "expert_quote_title", "expert_quote_text"];

describe("migration de données dette_null_8_articles_2027", () => {
  it("cible les mêmes 8 slugs que #2680, locale fr seulement, dans la sauvegarde et l'UPDATE", () => {
    for (const s of SLUGS) expect(sql.split(`'${s}'`).length - 1, s).toBe(2);
    expect(sql).not.toMatch(/'en'/);
    expect(sql.match(/t\."locale" = 'fr'/g)).toHaveLength(2);
  });

  it("est postérieure à la migration #2680", () => {
    const toutes = readdirSync(path.join(RACINE, "prisma/migrations")).filter(
      (d) =>
        /^\d{14}_/.test(d) &&
        !d.endsWith("_equipe_pages_v1a") &&
        !d.endsWith("_pages_collaborateurs_v1b") &&
        !d.endsWith("_equipe_examen_pages") &&
        !d.endsWith("_demandes_fenetre_rappel") &&
        !d.endsWith("_team_members_page_apporteur") &&
        !d.endsWith("_manon_sans_mention_ia") &&
        !d.endsWith("_avis_collaborateurs_invitations") &&
        !d.endsWith("_apporteurs_challenges_annonce_affiche") &&
        !d.endsWith("_g9_3_galerie_doublons_renommages") &&
        !d.endsWith("_epingles_sur_page") &&
        !d.endsWith("_image_bank_faq_liens_fiche") &&
        !d.endsWith("_piece_apporteur_type_autre") &&
        !d.endsWith("_piece_apporteur_type_photo") &&
        !d.endsWith("_apporteur_connexions") &&
        !d.endsWith("_emails_zoho_envoyes") &&
        !d.endsWith("_cible_effacement_zoho_envoyes") &&
        !d.endsWith("_neutralisation_sans_suppression") &&
        !d.endsWith("_cible_effacement_email_outbox") &&
        !d.endsWith("_documents_envoyes_versions_loi_ia") &&
        !d.endsWith("_gsc_inspections_inspection_complete") &&
        !d.endsWith("_seo_meta_v3_galerie_citation"),
    );
    expect(toutes).toContain(path.basename(DOSSIER));
    expect(path.basename(DOSSIER).slice(0, 14)).toBe(
      toutes
        .map((d) => d.slice(0, 14))
        .sort()
        .at(-1),
    );
  });

  it("sauvegarde avant l'UPDATE, idempotente, sans DROP ni DELETE", () => {
    expect(sql.indexOf('INSERT INTO "dette_null_8_articles_sauvegarde"')).toBeGreaterThan(0);
    expect(sql.indexOf('INSERT INTO "dette_null_8_articles_sauvegarde"')).toBeLessThan(
      sql.indexOf('UPDATE "articles"'),
    );
    expect(sql).toContain('ON CONFLICT ("slug") DO NOTHING');
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS");
    expect(sql).not.toMatch(/\bDROP\b|\bDELETE\b|\bTRUNCATE\b/i);
    expect(rollback).not.toMatch(/\bDROP\b|\bDELETE\b|\bTRUNCATE\b/i);
  });

  it("remet à NULL les 4 colonnes, les sauvegarde et les restaure", () => {
    for (const c of COLONNES) {
      expect(sql, c).toContain(`"${c}" = NULL`);
      expect(sql, c).toContain(`"ancien_${c}"`);
      expect(rollback, c).toContain(`"${c}" = s."ancien_${c}"`);
    }
    expect(rollback).toContain('FROM "dette_null_8_articles_sauvegarde" s');
  });

  it("les colonnes existent dans schema.prisma (@map) sur le modèle Article", () => {
    const art = /model Article \{([\s\S]*?)\n\}/.exec(schema)![1]!;
    for (const c of COLONNES) expect(art, c).toContain(`@map("${c}")`);
    expect(art).toContain('@map("updated_at")');
  });
});
