/** La migration du moyen de réponse d'un message d'apporteur est ADDITIVE (une colonne facultative). */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(
    process.cwd(),
    "prisma",
    "migrations",
    "20261229120000_apporteur_messages_mode_reponse",
    "migration.sql",
  ),
  "utf8",
)
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");

describe("migration moyen de réponse : additive", () => {
  it("n'ajoute qu'une colonne facultative", () => {
    expect(sql.match(/ADD COLUMN IF NOT EXISTS/g)).toHaveLength(1);
    expect(sql).not.toMatch(/NOT NULL|DEFAULT/i);
  });

  it("ne retire, ne renomme et n'écrase rien", () => {
    expect(sql).not.toMatch(/\b(DROP|RENAME|DELETE|UPDATE|INSERT|TRUNCATE)\b/i);
  });
});
