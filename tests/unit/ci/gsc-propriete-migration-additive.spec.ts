/**
 * P-gsc-12 B3 (étape 1) — la migration de la colonne de propriété est ADDITIVE et rejouable :
 * une colonne à valeur constante (aucune réécriture) et un verrou `CHECK … NOT VALID` (aucun
 * balayage) par table `gsc_*`. Aucun index, aucune clé touchée, aucune donnée touchée.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const NOM = "20261224140000_gsc_propriete";
const sql = readFileSync(
  path.join(process.cwd(), "prisma", "migrations", NOM, "migration.sql"),
  "utf8",
).replace(/--.*$/gm, "");

const TABLES = [
  "gsc_apparence_jours",
  "gsc_import_runs",
  "gsc_inspection_enrichi",
  "gsc_inspections",
  "gsc_page_jours",
  "gsc_page_requete_jours",
  "gsc_page_requete_semaines",
  "gsc_requetes",
];
const trouvees = (re: RegExp): string[] => [...sql.matchAll(re)].map((m) => m[1] as string).sort();

describe("migration gsc_propriete", () => {
  it("une colonne rejouable à défaut constant sur chacune des 8 tables", () => {
    expect(
      trouvees(
        /ALTER TABLE "(\w+)"\s+ADD COLUMN IF NOT EXISTS "propriete" VARCHAR\(200\) NOT NULL DEFAULT '';/g,
      ),
    ).toEqual(TABLES);
  });

  it("un verrou NOT VALID, posé une seule fois, sur chacune des 8 tables", () => {
    expect(
      trouvees(
        /ALTER TABLE "(\w+)"\s+ADD CONSTRAINT "\w+_propriete_site_check"\s+CHECK \("propriete" = ''\) NOT VALID;/g,
      ),
    ).toEqual(TABLES);
    expect(sql.match(/IF NOT EXISTS \(SELECT 1 FROM pg_constraint/g)).toHaveLength(8);
  });

  it("rien d'autre : ni suppression, ni index, ni donnée", () => {
    expect(sql).not.toMatch(
      /\b(DROP|DELETE|UPDATE|TRUNCATE|INSERT|INDEX|CREATE|RENAME|ALTER COLUMN)\b/i,
    );
    expect(sql.match(/ALTER TABLE/g)).toHaveLength(16);
  });
});
