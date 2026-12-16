import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const NOM = "20261213100000_paiement_telegram_tables";
const DOSSIER = join(process.cwd(), "prisma/migrations", NOM);
const sql = readFileSync(join(DOSSIER, "migration.sql"), "utf8")
  .split("\n")
  .filter((l) => !l.trimStart().startsWith("--"))
  .join("\n");
const retour = readFileSync(join(DOSSIER, "rollback.sql"), "utf8");
const schema = readFileSync(join(process.cwd(), "prisma/schema.prisma"), "utf8");

const modele = (nom: string) =>
  new RegExp(`(?:///[^\\n]*\\n)+model ${nom} \\{[\\s\\S]*?\\n\\}`).exec(schema)?.[0] ?? "";

describe("migration des tables de paiement Telegram", () => {
  it("porte un horodatage unique", () => {
    const h = readdirSync(join(process.cwd(), "prisma/migrations"))
      .filter((d) => /^\d{14}_/.test(d))
      .map((d) => d.slice(0, 14));
    expect(h.filter((x) => x === NOM.slice(0, 14))).toHaveLength(1);
  });

  it("est additive : que des CREATE TABLE / INDEX, ni ALTER, DROP, clé étrangère ni énumération", () => {
    expect(sql).not.toMatch(/\bDROP\b|\bALTER\b|\bUPDATE\b|\bDELETE\b/i);
    expect(sql).not.toMatch(/REFERENCES|FOREIGN KEY|CREATE TYPE/i);
    const tables = [...sql.matchAll(/CREATE TABLE IF NOT EXISTS "([a-z_]+)"/g)].map((m) => m[1]);
    expect(tables).toEqual(["apporteur_paiement_telegram", "apporteur_paiement_telegram_jeton"]);
  });

  it("rollback prudent, sans DROP", () => {
    expect(retour).toMatch(/décision du fondateur/);
    expect(retour.split("\n").filter((l) => /^\s*DROP/i.test(l))).toEqual([]);
  });

  it("le repli du rollback renomme tables, clés ET index secondaires, avec le bon suffixe", () => {
    expect(retour).not.toContain("_20261210");
    const renommes = [...retour.matchAll(/ALTER INDEX "([a-z_]+)" RENAME TO "([a-z_0-9]+)"/g)];
    const noms = renommes.map((m) => m[1]);
    for (const idx of [
      "apporteur_paiement_telegram_pkey",
      "apporteur_paiement_telegram_autofacture_numero_key",
      "apporteur_paiement_telegram_apporteur_idx",
      "apporteur_paiement_telegram_jeton_pkey",
      "apporteur_paiement_telegram_jeton_expire_idx",
    ]) {
      expect(noms).toContain(idx);
    }
    for (const m of renommes) expect(m[2]).toBe(`${m[1]}_retire_20261213`);
    // Tout index créé par la migration est renommé par le repli.
    for (const c of sql.matchAll(/CREATE (?:UNIQUE )?INDEX IF NOT EXISTS "([a-z_]+)"/g)) {
      expect(noms).toContain(c[1]);
    }
  });

  it("le modèle du suivi suit la migration", () => {
    const m = modele("ApporteurPaiementTelegram");
    expect(m).toContain('@@map("apporteur_paiement_telegram")');
    expect(m).toContain("/// rgpd: technique — ");
    expect(m).not.toMatch(/@relation/);
    for (const c of [
      "autofacture_numero",
      "apporteur_id",
      "chat_id",
      "message_id",
      "annonce_at",
      "rappel_j3_at",
      "rappel_j5_at",
      "rappel_j0_at",
      "paye_at",
      "paye_via",
      "paye_par_admin_id",
      "created_at",
      "updated_at",
    ]) {
      expect(m).toContain(`@map("${c}")`);
      expect(sql).toContain(`"${c}"`);
    }
    expect(sql).toMatch(/CREATE UNIQUE INDEX[^;]+\("autofacture_numero"\)/);
  });

  it("le modèle du jeton suit la migration", () => {
    const m = modele("ApporteurPaiementTelegramJeton");
    expect(m).toContain('@@map("apporteur_paiement_telegram_jeton")');
    expect(m).toContain("/// rgpd: technique — ");
    expect(m).not.toMatch(/@relation/);
    expect(m).toMatch(/empreinte\s+String\s+@id @db\.Char\(64\)/);
    expect(m).toContain('map: "apporteur_paiement_telegram_jeton_expire_idx"');
    expect(sql).toContain('PRIMARY KEY ("empreinte")');
    for (const c of [
      "action",
      "autofacture_numero",
      "telegram_user_id",
      "montant_cents",
      "expire_at",
      "consomme_at",
      "created_at",
    ]) {
      expect(sql).toContain(`"${c}"`);
    }
    expect(sql).toMatch(/"apporteur_paiement_telegram_jeton_expire_idx"[^;]+\("expire_at"\)/);
  });
});
