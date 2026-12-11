/**
 * Regroupement de 7 articles « certification » en « Bien choisir une formation IA ».
 * La migration est une migration de DONNÉES : on la lit comme du texte (sans base).
 *
 * Mutation qui fait rougir : remettre le mot « certification » dans le corps, retirer un
 * ancien slug de la liste, ou ajouter un DELETE / DROP.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SQL = readFileSync(
  join(
    process.cwd(),
    "prisma/migrations/20261202100000_regroupement_articles_choisir_formation_ia/migration.sql",
  ),
  "utf8",
);

const CIBLE = "certification-formation-ia-professionnelle-france-2026";
const ANCIENS = [
  "meilleures-certifications-ia-france-2026-comparatif",
  "comparatif-meilleures-certifications-ia-france-2026",
  "certification-formation-ia-france-2026",
  "certification-formation-ia-professionnelle-france-2026-caluire-et-cuire",
  "certification-formation-ia-professionnelle-france-2026-ajaccio",
  "certification-ia-managers-lhay-les-roses",
];

/** Le texte publié : titre, extrait, métas, corps, réponse directe. */
function texteNouvelArticle(): string {
  const corps = /\$corps\$([\s\S]*?)\$corps\$/.exec(SQL)?.[1] ?? "";
  const corpsEn = /\$corpsen\$([\s\S]*?)\$corpsen\$/.exec(SQL)?.[1] ?? "";
  // Toute valeur littérale écrite par la migration (colonne = '…'), FR, EN, alt d'image…
  // hors valeurs techniques (statut, palier d'indexation).
  const champs = [...SQL.matchAll(/\b(\w+) = '((?:[^']|'')*)'/g)]
    .filter((m) => !["status", "indexation_tier", "locale", "old_locale", "slug"].includes(m[1]!))
    .map((m) => m[2])
    .join("\n");
  // Tags et catégorie neutres insérés (tuples de VALUES).
  const neutres = [
    ...SQL.matchAll(/\(gen_random_uuid\(\), '((?:[^']|'')*)', '((?:[^']|'')*)', '((?:[^']|'')*)'/g),
  ]
    .map((m) => `${m[1]} ${m[2]} ${m[3]}`)
    .join("\n");
  expect(corps.length).toBeGreaterThan(500);
  expect(corpsEn.length).toBeGreaterThan(500);
  expect(neutres.length).toBeGreaterThan(50);
  return `${champs}\n${neutres}\n${corps}\n${corpsEn}`;
}

describe("regroupement « Bien choisir une formation IA »", () => {
  it("cible un seul slug conservé et redirige les six autres", () => {
    expect(SQL).toContain(`v_cible_slug CONSTANT text := '${CIBLE}'`);
    for (const slug of ANCIENS) expect(SQL).toContain(`'${slug}'`);
    expect(ANCIENS).not.toContain(CIBLE);
    expect(ANCIENS).toHaveLength(6);
    expect(SQL).toMatch(/INSERT INTO article_slug_history/);
    expect(SQL).toMatch(/ON CONFLICT \(old_locale, old_slug\)/);
  });

  it("archive les anciens (sortie du sitemap) sans jamais supprimer", () => {
    expect(SQL).toMatch(/SET status = 'archived'/);
    const code = SQL.split(/\r?\n/)
      .filter((l) => !l.trimStart().startsWith("--"))
      .join("\n");
    expect(code).not.toMatch(/\bDELETE\b/i);
    expect(code).not.toMatch(/\bDROP\b/i);
    expect(code).not.toMatch(/\bTRUNCATE\b/i);
  });

  it("est idempotente et sans effet si la cible est absente", () => {
    expect(SQL).toMatch(/IF v_cible_id IS NULL THEN[\s\S]*RETURN;/);
    expect(SQL).toMatch(/title IS DISTINCT FROM 'Bien choisir une formation IA'/);
    expect(SQL).toMatch(/AND a\.status <> 'archived'/);
    expect(SQL).toMatch(/a\.id <> v_cible_id/);
  });

  it("le nouveau texte porte le bon titre", () => {
    expect(texteNouvelArticle()).toContain("Bien choisir une formation IA");
  });

  it.each([
    ["certification", /certif/i],
    ["Qualiopi", /qualiopi/i],
    ["CPF", /\bCPF\b/],
    ["OPCO", /\bOPCO\b/i],
    ["financement", /financ/i],
    ["Grenoble", /grenoble/i],
    ["exclusivité", /exclusi/i],
  ])("le nouveau texte ne mentionne pas « %s »", (_nom, motif) => {
    expect(texteNouvelArticle()).not.toMatch(motif);
  });

  it("présente Axion IA comme une start-up avec des collaborateurs", () => {
    const t = texteNouvelArticle();
    expect(t).toMatch(/start-up/i);
    expect(t).toMatch(/collaborateurs/i);
  });

  it("remet la cible dans le sitemap : tier_1_indexable, published_at gardé sinon now()", () => {
    expect(SQL).toMatch(/indexation_tier = 'tier_1_indexable'/);
    expect(SQL).toMatch(/published_at = COALESCE\(published_at, now\(\)\)/);
    expect(SQL).toMatch(/quality_score/);
  });

  it("repointe les redirections existantes des six archivés vers la cible", () => {
    expect(SQL).toMatch(
      /UPDATE article_slug_history\s+SET article_id = v_cible_id[\s\S]*?ANY \(v_anciens\)/,
    );
  });

  it("recalcule body_text et reading_time au lieu de les vider", () => {
    expect(SQL).not.toMatch(/body_text\s*=\s*NULL/i);
    expect(SQL).toMatch(/body_text = btrim\(regexp_replace/);
    expect(SQL).toMatch(/reading_time = \(/);
  });

  it("neutralise sources, alt d'image, tags, catégorie et traduction EN", () => {
    expect(SQL).toMatch(/UPDATE content_citations/);
    expect(SQL).toMatch(/featured_image_alt_fr = /);
    expect(SQL).toMatch(/featured_image_alt_en = /);
    expect(SQL).toMatch(/UPDATE article_tags_on_articles/);
    expect(SQL).toMatch(/SET category_id = v_cat_neutre/);
    expect(SQL).toMatch(/locale = 'en'/);
  });

  it("les motifs de neutralisation couvrent les mots interdits", () => {
    const motifSql = /v_mots CONSTANT text := '([^']+)'/.exec(SQL)?.[1] ?? "";
    // \m / \M (bornes de mot PostgreSQL) -> \b en JavaScript.
    const motif = new RegExp(motifSql.replace(/\\[mM]/g, "\\b"), "i");
    for (const mot of ["Certification IA", "qualiopi", "CPF", "OPCO", "financement"]) {
      expect(mot).toMatch(motif);
    }
    expect("formation IA").not.toMatch(motif);
  });

  it("sauvegarde les lignes touchées avant tout UPDATE et fournit un retour arrière", () => {
    const iSauv = SQL.indexOf("INSERT INTO regroupement_formation_ia_sauvegarde");
    const iMaj = SQL.indexOf("UPDATE article_translations");
    expect(iSauv).toBeGreaterThan(0);
    expect(iSauv).toBeLessThan(iMaj);
    expect(SQL).toContain('CREATE TABLE IF NOT EXISTS "regroupement_formation_ia_sauvegarde"');
    expect(SQL).toContain("ON CONFLICT (source, ligne_id) DO NOTHING");
    const rollback = readFileSync(
      join(
        process.cwd(),
        "prisma",
        "migrations",
        "20261202100000_regroupement_articles_choisir_formation_ia",
        "rollback.sql",
      ),
      "utf8",
    );
    for (const source of [
      "article_translations",
      "articles",
      "content_citations",
      "article_tags_on_articles",
      "article_slug_history",
    ]) {
      expect(SQL).toContain(`'${source}'`);
      expect(rollback).toContain(`s.source = '${source}'`);
    }
    expect(rollback).not.toMatch(/DELETE|DROP/i);
  });
});
