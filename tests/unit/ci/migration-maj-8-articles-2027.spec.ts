import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = path.resolve(__dirname, "../../..");
const DOSSIER = "prisma/migrations/20261202130000_maj_8_articles_2027";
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

const corps = [...sql.matchAll(/\$axion_corps\$([\s\S]*?)\$axion_corps\$/g)].map((m) => m[1]!);

describe("migration de données maj_8_articles_2027", () => {
  it("cible les 8 slugs, locale fr seulement, un UPDATE par article", () => {
    for (const s of SLUGS) {
      expect(sql).toContain(`'${s}'`);
      expect(sql).toContain(`WHERE "locale" = 'fr' AND "slug" = '${s}'`);
    }
    expect(corps).toHaveLength(8);
    expect(sql).not.toMatch(/'en'/);
    for (const b of corps) expect(b).not.toMatch(/<h1/i);
  });

  it("n'emploie aucun mot interdit (certification, Qualiopi, CPF, OPCO, Grenoble…)", () => {
    for (const mot of [
      "certif",
      "qualiopi",
      "cpf",
      "opco",
      "financ",
      "grenoble",
      "aucun gain",
      "unique",
      "meilleur",
      "leader",
      "garant",
      "sans risque",
    ]) {
      expect(sql.toLowerCase(), mot).not.toContain(mot);
    }
  });

  it("chaque corps respecte la forme voulue : réponse directe 40-60 mots, 3 sources, liens permis, phrases ≤ 20 mots", () => {
    for (const b of corps) {
      const premier = /^<p>([\s\S]*?)<\/p>/.exec(b)![1]!;
      const n = premier.split(/\s+/).length;
      expect(n).toBeGreaterThanOrEqual(40);
      expect(n).toBeLessThanOrEqual(60);
      expect(b).toMatch(/<h2>[^<]*\?<\/h2>/);
      const sources = /<h2>Sources<\/h2><ol>([\s\S]*?)<\/ol>/.exec(b)![1]!;
      expect(sources.match(/<a href="https:\/\//g)!.length).toBeGreaterThanOrEqual(3);
      for (const l of b.matchAll(/href="(\/[^"]*)"/g)) {
        expect(["/fr", "/fr/blog", "/fr/contact", "/fr/tarifs"]).toContain(l[1]);
      }
      const texte = b
        .replace(/<h2>Sources<\/h2>[\s\S]*$/, "")
        .replace(/<\/(p|li|h2|h3)>/g, ". ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ");
      for (const phrase of texte.split(/(?<=[.!?;:])\s+/)) {
        expect(phrase.trim().split(/\s+/).length, phrase).toBeLessThanOrEqual(20);
      }
    }
  });

  it("sauvegarde avant l'UPDATE, idempotente, body_json remis à NULL, body_text recalculé", () => {
    const iSauv = sql.indexOf('INSERT INTO "maj_8_articles_sauvegarde"');
    const iMaj = sql.indexOf('UPDATE "article_translations"');
    expect(iSauv).toBeGreaterThan(0);
    expect(iSauv).toBeLessThan(iMaj);
    expect(sql).toContain('ON CONFLICT ("slug", "locale") DO NOTHING');
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS");
    expect(sql).toContain('"body_json" = NULL');
    expect(sql).toContain('"body_text" = btrim(regexp_replace');
    expect(sql).toContain('UPDATE "articles" a');
    expect(sql).not.toMatch(/\bDROP\b|\bDELETE\b/i);
  });

  it("remet à NULL faq_json et direct_answer, recalcule reading_time, détache les citations sans les supprimer", () => {
    expect(sql).toContain('"faq_json" = NULL');
    expect(sql).toContain('"direct_answer" = NULL');
    expect(sql).toContain('"reading_time" = (');
    expect(sql).toContain('UPDATE "content_citations"');
    expect(sql).toContain('SET "articleId" = NULL');
    expect(sql).not.toMatch(/DELETE\s+FROM\s+"?content_citations/i);
    for (const col of [
      "ancien_body_json",
      "ancien_body_text",
      "ancien_faq_json",
      "ancien_direct_answer",
      "ancien_reading_time",
      "citations_detachees",
    ]) {
      expect(sql, col).toContain(col);
      expect(rollback, col).toContain(col);
    }
  });

  it("le rollback restaure depuis la sauvegarde", () => {
    expect(rollback).toContain('FROM "maj_8_articles_sauvegarde" s');
    expect(rollback).toContain('"body" = s."ancien_body"');
  });

  it("les noms de colonnes existent dans schema.prisma (@map)", () => {
    const bloc = /model ArticleTranslation \{([\s\S]*?)\n\}/.exec(schema)![1]!;
    for (const col of [
      "title",
      "slug",
      "excerpt",
      "body",
      "body_json",
      "body_text",
      "meta_title",
      "meta_description",
      "updated_at",
      "locale",
      "article_id",
    ]) {
      expect(
        bloc.includes(`"${col}"`) ||
          new RegExp(
            `^\\s*${col.replace(/_(\w)/g, (_, c: string) => c.toUpperCase())}\\s`,
            "m",
          ).test(bloc),
        col,
      ).toBe(true);
    }
    expect(schema).toContain('@@map("article_translations")');
    expect(schema).toContain('@@map("articles")');
    const art = /model Article \{([\s\S]*?)\n\}/.exec(schema)![1]!;
    expect(art).toContain('@map("updated_at")');
  });
});
