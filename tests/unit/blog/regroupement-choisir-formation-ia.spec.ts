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
  const champs = [
    ...SQL.matchAll(
      /(?:title|excerpt|meta_title|meta_description|direct_answer) = '((?:[^']|'')*)'/g,
    ),
  ]
    .map((m) => m[1])
    .join("\n");
  expect(corps.length).toBeGreaterThan(500);
  return `${champs}\n${corps}`;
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
});
