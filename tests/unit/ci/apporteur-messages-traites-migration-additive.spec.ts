/** La migration de l'état « répondu » d'un message d'apporteur est ADDITIVE (deux colonnes facultatives). */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(
    process.cwd(),
    "prisma",
    "migrations",
    "20261228200000_apporteur_messages_traites",
    "migration.sql",
  ),
  "utf8",
)
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");

describe("migration messages traités : additive", () => {
  it("n'ajoute que deux colonnes facultatives", () => {
    expect(sql.match(/ADD COLUMN IF NOT EXISTS/g)).toHaveLength(2);
    expect(sql).not.toMatch(/NOT NULL|DEFAULT/i);
  });

  it("ne retire, ne renomme et n'écrase rien", () => {
    expect(sql).not.toMatch(/\b(DROP|RENAME|DELETE|UPDATE|INSERT|TRUNCATE)\b/i);
  });
});
