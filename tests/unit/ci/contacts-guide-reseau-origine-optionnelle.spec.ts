/**
 * Migration `20261108150000_contacts_guide_reseau_origine_optionnelle` (page « Recevoir le guide »,
 * lot S2 v2) : l'origine vit dans `guide_reseau_origines` et au CRM ; les colonnes d'origine de
 * `contacts_guide_reseau` deviennent NULLABLES. ADDITIVE : on relâche une contrainte, rien d'autre.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const NOM = "20261108150000_contacts_guide_reseau_origine_optionnelle";
const MIGRATIONS = join(process.cwd(), "prisma", "migrations");
const DOSSIER = join(MIGRATIONS, NOM);
const sansCommentaires = (t: string): string =>
  t
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n");
const lire = (f: string): string => readFileSync(join(DOSSIER, f), "utf8");

describe("migration contacts_guide_reseau_origine_optionnelle", () => {
  it("est horodatée APRÈS la création de la table ; seules les migrations additives des lots guide réseau 3 et 4 la suivent", () => {
    const dossiers = readdirSync(MIGRATIONS)
      .filter((d) => /^\d{14}_/.test(d))
      .sort();
    expect(dossiers).toContain("20261108140000_contacts_guide_reseau");
    // Liste fermée des migrations postérieures : toute autre doit être ajoutée ici sciemment.
    // Migrations de chantiers tardifs, tolérées par suffixe (absentes = sans effet).
    const tardives = [
      "_regroupement_articles_choisir_formation_ia",
      "_team_members_page_apporteur",
      "_g9_3_galerie_doublons_renommages",
      "_epingles_sur_page",
      "_image_bank_faq_liens_fiche",
      "_piece_apporteur_type_autre",
      "_piece_apporteur_type_photo",
      "_apporteur_connexions",
      "_emails_zoho_envoyes",
      "_cible_effacement_zoho_envoyes",
      "_neutralisation_sans_suppression",
      "_cible_effacement_email_outbox",
      "_documents_envoyes_versions_loi_ia",
      "_gsc_inspections_inspection_complete",
      "_manon_sans_mention_ia",
      "_avis_collaborateurs_invitations",
      "_seo_meta_v3_galerie_citation",
    ];
    expect(
      dossiers
        .slice(dossiers.indexOf(NOM) + 1)
        // Toute migration postérieure au plafond est ignorée : elle suit légitimement (aucune liste à tenir pour elles).
        .filter((d) => d.slice(0, 14) <= "20261202150000")
        .filter((d) => !tardives.some((s) => d.endsWith(s))),
    ).toEqual([
      "20261111210000_contacts_guide_reseau_infos_facultatives",
      "20261112000000_contacts_guide_reseau_preuve_statut",
      "20261112100000_guide_reseau_origines_crm",
      "20261112110000_oppositions_effacement_demande",
      "20261112120000_oppositions_conv_ref",
      "20261112140000_cibles_reseau",
      "20261115153000_guides_reseau_versions",
      "20261118100000_emails_manuels",
      "20261118120000_cible_effacement_emails_manuels",
      "20261118140000_client_contact_identite_devis_conditions",
      "20261120090000_observatoire_score_consentement",
      "20261125090000_apporteurs_validation_rendez_vous",
      "20261125120000_apporteurs_classement_motif",
      "20261125130000_apporteurs_rdv_motifs",
      "20261125150000_apporteur_resiliation",
      "20261126090000_devis_journee_ia",
      "20261126120000_garanties_journee_ia",
      "20261126130000_add_article_embedding_voyage",
      "20261126130000_coverage_scope_national",
      "20261126140000_apporteurs_tva_figee",
      "20261126150000_apporteur_changement_iban",
      "20261127100000_barometre_questionnaire_reponses",
      "20261127110000_apporteur_messages_recus",
      "20261127120000_apporteurs_challenges",
      "20261127130000_team_members",
      "20261127200000_apporteurs_releve_mensuel",
      "20261127230000_pilotage_seo_mesure",
      "20261127235000_porte_qualite_tables",
      "20261128000000_chaine_editoriale_tables",
      "20261128010000_team_invite_envoi",
      "20261128010064_pilotage_seo_robots_ia",
      "20261128100000_apporteurs_controle_registre",
      "20261128110000_apporteurs_annexes_versionnees",
      "20261128120000_apporteurs_purge_rgpd",
      "20261128140000_apporteurs_numeros_pieces_uniques",
      "20261128150000_apporteurs_numeros_pieces_reservation",
      "20261128155000_apporteurs_annulations_rendez_vous",
      "20261128160000_porte_qualite_content_intentions",
      "20261128170000_pilotage_seo_geo_panel",
      "20261128180000_apporteurs_avenants",
      "20261128190000_pilotage_seo_journal",
      "20261128194000_bing_pages_semaine",
      "20261128195000_contenu_rendez_vous_origines",
      "20261128201000_apporteurs_rotation_rib",
      "20261128202000_apporteurs_challenges_primes",
      "20261128213000_apporteurs_file_attente",
      "20261202090000_apporteurs_presentation_registre",
      "20261202090000_refus_reecriture",
      "20261202120000_apporteurs_prise_en_charge_societe",
      "20261202130000_maj_8_articles_2027",
      "20261202150000_dette_null_8_articles_2027",
    ]);
    expect(dossiers.indexOf(NOM)).toBeGreaterThan(
      dossiers.indexOf("20261108140000_contacts_guide_reseau"),
    );
  });

  it("ne fait que relâcher NOT NULL de mot, reseau, compte_ref, version_m1 (post_ref l'est déjà)", () => {
    const sql = sansCommentaires(lire("migration.sql"));
    const instructions = sql
      .split(";")
      .map((i) => i.trim())
      .filter(Boolean);
    expect(instructions).toHaveLength(4);
    for (const col of ["mot", "reseau", "compte_ref", "version_m1"]) {
      expect(instructions).toContain(
        `ALTER TABLE "contacts_guide_reseau" ALTER COLUMN "${col}" DROP NOT NULL`,
      );
    }
  });

  it("aucun DROP de colonne ou de table, aucun DELETE / UPDATE / INSERT / TRUNCATE / RENAME", () => {
    const sql = sansCommentaires(lire("migration.sql"));
    const sansRelachement = sql.replace(/DROP NOT NULL/g, "");
    for (const re of [
      /\bDROP\b/i,
      /\bDELETE\b/i,
      /\bUPDATE\b/i,
      /\bINSERT\b/i,
      /\bTRUNCATE\b/i,
      /\bRENAME\b/i,
    ]) {
      expect(sansRelachement).not.toMatch(re);
    }
  });

  it("documente l'ordre de livraison dans la migration", () => {
    expect(lire("migration.sql")).toMatch(/ORDRE DE LIVRAISON/);
  });

  it("rollback.sql : remet NOT NULL derrière un garde-fou, sans rien supprimer ni modifier", () => {
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
    const r = sansCommentaires(lire("rollback.sql"));
    expect(r.match(/SET NOT NULL/g)).toHaveLength(4);
    expect(r).toMatch(/IF EXISTS/);
    expect(r).not.toMatch(/\b(DELETE|UPDATE|TRUNCATE|DROP)\b/i);
  });

  it("le schéma Prisma déclare les cinq colonnes d'origine optionnelles", () => {
    const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
    const modele = schema.slice(schema.indexOf("model ContactGuideReseau {"));
    const bloc = modele.slice(0, modele.indexOf("\n}"));
    for (const champ of ["mot", "reseau", "compteRef", "postRef", "versionM1"]) {
      expect(bloc).toMatch(new RegExp(`\\n  ${champ}\\s+String\\?`));
    }
  });
});
