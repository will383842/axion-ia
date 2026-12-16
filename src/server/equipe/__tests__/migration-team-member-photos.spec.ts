// S-10 (PLAN A0-01, PR 1) : la migration de l'historique des photos est additive et réversible sans DROP.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "prisma/migrations/20261210120000_team_member_photos");
const sansCommentaires = (sql: string) =>
  sql
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n");

const instructions = (sql: string) =>
  sql
    .split(";")
    .map((i) => i.trim())
    .filter((i) => i.length > 0);

const LISTE_BLANCHE = [
  /^CREATE TABLE "team_member_photos"\s*\(/,
  /^CREATE (UNIQUE )?INDEX "team_member_photos_\w+" ON "team_member_photos"\s*\(/,
];
const instructionsHorsListeBlanche = (sql: string) =>
  instructions(sql).filter((i) => !LISTE_BLANCHE.some((re) => re.test(i)));

describe("migration team_member_photos (S-10)", () => {
  const migration = sansCommentaires(readFileSync(join(DOSSIER, "migration.sql"), "utf8"));
  const rollback = sansCommentaires(readFileSync(join(DOSSIER, "rollback.sql"), "utf8"));

  it("ne contient que des instructions de la liste blanche, toutes sur team_member_photos", () => {
    expect(instructionsHorsListeBlanche(migration)).toEqual([]);
    expect(instructions(migration).length).toBeGreaterThan(0);
  });

  it("la liste blanche refuse un index sur une autre table (preuve du rouge)", () => {
    const piege = `${migration}\nCREATE INDEX "team_members_x_idx" ON "team_members"("id");`;
    expect(instructionsHorsListeBlanche(piege)).toHaveLength(1);
    const piege2 = `${migration}\nCREATE INDEX "team_member_photos_x" ON "team_members"("id");`;
    expect(instructionsHorsListeBlanche(piege2)).toHaveLength(1);
  });

  it("ne déclare ni clé étrangère ni référence", () => {
    expect(migration).not.toMatch(/FOREIGN\s+KEY|REFERENCES/i);
    const creees = [...migration.matchAll(/CREATE\s+TABLE\s+"([^"]+)"/gi)].map((m) => m[1]);
    expect(creees).toEqual(["team_member_photos"]);
  });

  it("porte les deux CHECK de l'état et de l'origine", () => {
    expect(migration).toContain("team_member_photos_etat_check");
    expect(migration).toContain(
      "'en_examen','refusee','non_publiee','publiee','precedente','retiree'",
    );
    expect(migration).toContain("team_member_photos_origine_check");
    expect(migration).toContain("'espace','ma_page','reprise'");
  });

  it("n'a pas d'index unique partiel (dérive Prisma)", () => {
    expect(migration).not.toMatch(/CREATE\s+UNIQUE\s+INDEX[^;]*\bWHERE\b/i);
  });

  it("rollback.sql met la table de côté sans DROP", () => {
    expect(rollback).not.toMatch(/\b(DROP|DELETE|TRUNCATE|UPDATE|INSERT)\b/i);
    for (const alter of rollback.match(/ALTER\s+TABLE\s+[^\n;]*/gi) ?? []) {
      expect(alter).toMatch(/^ALTER\s+TABLE\s+"team_member_photos"/i);
    }
    expect(rollback).toContain('ALTER TABLE "team_member_photos" SET SCHEMA "retrait"');
  });

  it("les colonnes du CREATE TABLE sont exactement celles du modèle TeamMemberPhoto", () => {
    const schema = readFileSync(join(process.cwd(), "prisma/schema.prisma"), "utf8");
    const bloc = /model TeamMemberPhoto \{([\s\S]*?)\n\}/.exec(schema)?.[1] ?? "";
    const champs: string[] = [];
    for (const ligne of bloc.split("\n")) {
      const l = ligne.trim();
      if (l === "" || l.startsWith("//") || l.startsWith("@@")) continue;
      const [nom, type] = l.split(/\s+/);
      if (!nom || !type) continue;
      if (/@relation/.test(l)) continue;
      champs.push(/@map\("([^"]+)"\)/.exec(l)?.[1] ?? nom);
    }
    const corps =
      /CREATE TABLE "team_member_photos"\s*\(([\s\S]*)\)\s*$/.exec(
        instructions(migration).find((i) => i.startsWith("CREATE TABLE")) ?? "",
      )?.[1] ?? "";
    const colonnes = corps
      .split("\n")
      .map((l) => /^\s*"([^"]+)"\s/.exec(l)?.[1])
      .filter((c): c is string => Boolean(c));
    expect([...colonnes].sort()).toEqual([...champs].sort());
    expect(colonnes.length).toBeGreaterThan(20);
  });
});
