/**
 * La table `crm_reseau_candidat_synchro` (ADR 0051 § m) : migration purement additive, aucune clé
 * étrangère, aucune donnée nominative, colonnes du modèle et du SQL identiques.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const NOM = "20261229100000_crm_reseau_candidat_synchro";
const lire = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8").replace(/\r\n/g, "\n");
const SQL = lire(`prisma/migrations/${NOM}/migration.sql`).replace(/--[^\n]*/g, "");
const MODELE = /model CrmReseauCandidatSynchro \{\n([\s\S]*?)\n\}/.exec(
  lire("prisma/schema.prisma"),
)![1]!;

describe("migration de la table des prospects envoyés au CRM", () => {
  it("n'ajoute qu'une table et ses index", () => {
    const instructions = SQL.split(";")
      .map((s) => s.trim())
      .filter(Boolean);
    expect(instructions).toHaveLength(3);
    expect(instructions[0]).toMatch(/^CREATE TABLE "crm_reseau_candidat_synchro"/);
    for (const i of instructions.slice(1)) expect(i).toMatch(/^CREATE (UNIQUE )?INDEX/);
    expect(SQL).not.toMatch(/\b(DROP|ALTER|UPDATE|DELETE|INSERT|REFERENCES|TRUNCATE)\b/i);
  });

  it("colonnes du SQL et du modèle identiques, aucune donnée nominative", () => {
    const sql = [...SQL.matchAll(/^\s+"(\w+)" [A-Z]/gm)].map((m) => m[1]!);
    const modele = MODELE.split("\n")
      .map((l) => l.trim())
      .filter((l) => /^[a-z]\w*\s/.test(l))
      .map((l) => /@map\("(\w+)"\)/.exec(l)?.[1] ?? l.split(/\s+/)[0]!);
    expect(sql.sort()).toEqual(modele.sort());
    for (const colonne of sql)
      expect(colonne).not.toMatch(
        /mail|(^|_)(nom|prenom|tel|adresse|siret|siren)(_|$)|iban|montant/,
      );
  });
});
