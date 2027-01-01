/**
 * La migration `challenges_paliers_origine_reglages` est ADDITIVE : tables neuves et colonnes
 * nullables sans défaut sur les tables existantes. Le rollback met de côté sans rien supprimer.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(process.cwd(), "prisma", "migrations");
const NOM = "20261226150000_challenges_paliers_origine_reglages";
const lire = (f: string) => readFileSync(join(RACINE, NOM, f), "utf8");
const instructions = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((i) => i.replace(/\s+/g, " ").trim())
    .filter(Boolean);

const EXISTANTES = ["challenges_apporteur", "challenges_primes"];
const NEUVES = [
  "challenges_paliers",
  "challenges_primes_versements",
  "ventes_origine",
  "challenges_reglages",
  "challenges_historique",
];

describe("migration challenges_paliers_origine_reglages : additive", () => {
  it("les deux fichiers existent, horodatage après les migrations des challenges", () => {
    expect(existsSync(join(RACINE, NOM, "migration.sql"))).toBe(true);
    expect(existsSync(join(RACINE, NOM, "rollback.sql"))).toBe(true);
    const avant = readdirSync(RACINE).filter(
      // M-CH2 et la colonne « réservé après » viennent après, par construction.
      (d) =>
        /challenges/.test(d) &&
        d !== NOM &&
        !d.endsWith("_acceptations_presentation_lots") &&
        !d.endsWith("_challenges_reserve_apres"),
    );
    for (const d of avant) expect(d < NOM).toBe(true);
  });

  it("n'écrit, ne retire et ne renomme rien", () => {
    for (const i of instructions(lire("migration.sql"))) {
      expect(i).not.toMatch(/^(?:DROP|UPDATE|DELETE|TRUNCATE|INSERT)\b/i);
      expect(i).not.toMatch(/\b(?:DROP|TRUNCATE|RENAME|ALTER COLUMN)\b/i);
    }
  });

  it("sur une table existante : colonnes nullables sans défaut, ou contrainte", () => {
    const modifs = instructions(lire("migration.sql")).filter((i) => i.startsWith("ALTER TABLE"));
    for (const i of modifs.filter((m) => EXISTANTES.some((t) => m.includes(`"${t}" ADD COLUMN`)))) {
      expect(i).not.toMatch(/NOT NULL|DEFAULT/i);
    }
    expect(modifs.some((i) => i.includes(`"challenges_apporteur" ADD COLUMN "niveau"`))).toBe(true);
    expect(modifs.some((i) => i.includes(`"challenges_primes" ADD COLUMN "palier_rang"`))).toBe(
      true,
    );
  });

  it("crée exactement les cinq tables neuves, sans clé étrangère ni énumération", () => {
    const ins = instructions(lire("migration.sql"));
    const crees = ins.flatMap((i) => i.match(/^CREATE TABLE "(\w+)"/)?.[1] ?? []);
    expect([...crees].sort()).toEqual([...NEUVES].sort());
    for (const i of ins) expect(i).not.toMatch(/FOREIGN KEY|REFERENCES|CREATE TYPE/i);
  });

  it("le rollback met de côté : aucune suppression de table, de colonne ni de ligne", () => {
    const ins = instructions(lire("rollback.sql"));
    for (const i of ins) expect(i).not.toMatch(/\b(?:DROP|DELETE|TRUNCATE|UPDATE|INSERT)\b/i);
    const sql = ins.join(";");
    for (const t of NEUVES) expect(sql).toContain(`ALTER TABLE "${t}" RENAME TO`);
    const colonnes = [...lire("migration.sql").matchAll(/ADD COLUMN "(\w+)"/g)].map((m) => m[1]);
    for (const c of colonnes) expect(sql).toContain(`RENAME COLUMN "${c}" TO`);
  });

  it("les gardes de la base : par niveau, et l'ancienne règle remise au retour arrière", () => {
    const fonction = (sql: string) =>
      sql.split('FUNCTION "challenges_primes_une_par_periode"()')[1]?.split("$$ LANGUAGE")[0] ?? "";
    const pose = fonction(lire("migration.sql"));
    const niveau =
      /^\s*AND COALESCE\(ce\."niveau", 'mensuel'\) = COALESCE\(autre\."niveau", 'mensuel'\)\n/m;
    expect(pose).toMatch(niveau);
    expect(fonction(lire("rollback.sql"))).toBe(pose.replace(niveau, ""));
    expect(lire("migration.sql")).toMatch(/BEFORE UPDATE OR DELETE ON "challenges_historique"/);
    expect(lire("migration.sql")).toMatch(/BEFORE DELETE ON "challenges_primes_versements"/);
  });

  it("chaque colonne M-CH1 du schéma est dans la migration", () => {
    const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
    const bloc = (m: string) => schema.split(`model ${m} {`)[1]!.split("\n}")[0]!;
    const noms = (b: string) =>
      [...b.matchAll(/^ {2}(\w+)\s+\w+\??\s.*$/gm)].map(
        (l) => l[0].match(/(?<!@)@map\("(\w+)"\)/)?.[1] ?? l[1]!,
      );
    const sql = lire("migration.sql");
    for (const m of ["ChallengeApporteur", "ChallengePrime"])
      for (const c of noms(bloc(m).split("// M-CH1")[1]!.split("// M-CH2")[0]!))
        expect(sql, c).toContain(`ADD COLUMN "${c}"`);
    for (const m of [
      "ChallengePalier",
      "ChallengePrimeVersement",
      "VenteOrigine",
      "ChallengeReglage",
      "ChallengeHistorique",
    ]) {
      const table = bloc(m).match(/@@map\("(\w+)"\)/)![1]!;
      const corps = sql.split(`CREATE TABLE "${table}" (`)[1]!.split("\n);")[0]!;
      for (const c of noms(bloc(m).split("// M-CH2")[0]!))
        expect(corps, `${table}.${c}`).toContain(`"${c}" `);
    }
  });
});
