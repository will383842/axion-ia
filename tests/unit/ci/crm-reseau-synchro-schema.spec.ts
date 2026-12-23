/**
 * La table `crm_reseau_synchro` (fiche V2-22) reste TECHNIQUE : colonnes exactes, aucune clé
 * étrangère, aucune colonne de donnée personnelle ou d'argent, migration additive (un CREATE TABLE).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const NOM = "20261223120000_crm_reseau_synchro";
const lire = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8").replace(/\r\n/g, "\n");
const SCHEMA = lire("prisma/schema.prisma");
const SQL = lire(`prisma/migrations/${NOM}/migration.sql`);

const COLONNES = [
  "apporteur_id",
  "version",
  "empreinte",
  "empreinte_indicateurs",
  "emis_le",
  "crm_vu_le",
  "crm_empreinte",
  "acquitte_le",
  "empreinte_refusee",
  "refuse_le",
  "dernier_code",
  "dernier_essai_le",
  "created_at",
  "updated_at",
];
/** Définitions entières (type, longueur, nullabilité, défaut), espaces normalisés. */
const DEFINITIONS_SQL = [
  '"apporteur_id" UUID NOT NULL',
  '"version" INTEGER NOT NULL DEFAULT 0',
  '"empreinte" VARCHAR(64)',
  '"empreinte_indicateurs" VARCHAR(64)',
  '"emis_le" TIMESTAMPTZ(3)',
  '"crm_vu_le" TIMESTAMPTZ(3)',
  '"crm_empreinte" VARCHAR(64)',
  '"acquitte_le" TIMESTAMPTZ(3)',
  '"empreinte_refusee" VARCHAR(64)',
  '"refuse_le" TIMESTAMPTZ(3)',
  '"dernier_code" VARCHAR(32)',
  '"dernier_essai_le" TIMESTAMPTZ(3)',
  '"created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP',
  '"updated_at" TIMESTAMPTZ(3) NOT NULL',
];
const DEFINITIONS_MODELE = [
  'apporteurId String @id @map("apporteur_id") @db.Uuid',
  "version Int @default(0)",
  "empreinte String? @db.VarChar(64)",
  'empreinteIndicateurs String? @map("empreinte_indicateurs") @db.VarChar(64)',
  'emisLe DateTime? @map("emis_le") @db.Timestamptz(3)',
  'crmVuLe DateTime? @map("crm_vu_le") @db.Timestamptz(3)',
  'crmEmpreinte String? @map("crm_empreinte") @db.VarChar(64)',
  'acquitteLe DateTime? @map("acquitte_le") @db.Timestamptz(3)',
  'empreinteRefusee String? @map("empreinte_refusee") @db.VarChar(64)',
  'refuseLe DateTime? @map("refuse_le") @db.Timestamptz(3)',
  'dernierCode String? @map("dernier_code") @db.VarChar(32)',
  'dernierEssaiLe DateTime? @map("dernier_essai_le") @db.Timestamptz(3)',
  'createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(3)',
  'updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)',
];
const INTERDITE =
  /mail|courriel|(^|_)(nom|prenom|tel|telephone|adresse|siret|siren)(_|$)|iban|commission|montant|centimes|prix/i;

const modele = (schema: string) =>
  /^model CrmReseauSynchro \{\n([\s\S]*?)^\}/m.exec(schema)?.[1] ?? "";

/** Noms SQL des champs du modèle : `@map` s'il existe, sinon le nom du champ. */
const colonnesDuModele = (schema: string) =>
  modele(schema)
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "" && !l.startsWith("//") && !l.startsWith("@@"))
    .map((l) => /(?<!@)@map\("(\w+)"\)/.exec(l)?.[1] ?? l.split(/\s+/)[0] ?? "");

const instructions = (sql: string) =>
  sql
    .replace(/--.*$/gm, "")
    .split(";")
    .map((i) => i.replace(/\s+/g, " ").trim())
    .filter(Boolean);

const colonnesDuSql = (sql: string) =>
  [...sql.replace(/--.*$/gm, "").matchAll(/^\s*"(\w+)"\s+[A-Z]/gm)].map((m) => m[1] ?? "");

const definitionsDuSql = (sql: string) =>
  [...sql.replace(/--.*$/gm, "").matchAll(/^\s*("\w+"\s+[A-Z][^\n]*?),?$/gm)].map((m) =>
    (m[1] ?? "").replace(/\s+/g, " "),
  );

const definitionsDuModele = (schema: string) =>
  modele(schema)
    .split("\n")
    .map((l) => l.trim().replace(/\s+/g, " "))
    .filter((l) => l !== "" && !l.startsWith("//") && !l.startsWith("@@"));

describe("crm_reseau_synchro : une table technique", () => {
  it("le modèle et la migration portent exactement les mêmes colonnes attendues", () => {
    expect(colonnesDuModele(SCHEMA)).toEqual(COLONNES);
    expect(colonnesDuSql(SQL)).toEqual(COLONNES);
  });

  it("les types, longueurs et défauts sont ceux attendus, des deux côtés", () => {
    expect(definitionsDuSql(SQL)).toEqual(DEFINITIONS_SQL);
    expect(definitionsDuModele(SCHEMA)).toEqual(DEFINITIONS_MODELE);
    expect(SQL).toContain('CONSTRAINT "crm_reseau_synchro_pkey" PRIMARY KEY ("apporteur_id")');
  });

  it("contre-témoin : une longueur changée d'un seul côté est vue", () => {
    const sqlMute = SQL.replace("VARCHAR(64)", "VARCHAR(32)");
    expect(sqlMute).not.toBe(SQL);
    expect(definitionsDuSql(sqlMute)).not.toEqual(DEFINITIONS_SQL);
  });

  it("tout est facultatif sauf l'identifiant, le compteur (défaut 0) et les dates techniques", () => {
    const obligatoires = [...SQL.matchAll(/^\s*"(\w+)"\s+[^\n]*NOT NULL/gm)].map((m) => m[1]);
    expect(obligatoires).toEqual(["apporteur_id", "version", "created_at", "updated_at"]);
    expect(SQL).toMatch(/"version"\s+INTEGER NOT NULL DEFAULT 0,/);
    expect(SQL.match(/\bDEFAULT\b/g)).toHaveLength(2);
  });

  it("la migration n'est qu'un CREATE TABLE, sans clé étrangère", () => {
    const ins = instructions(SQL);
    expect(ins).toHaveLength(1);
    expect(ins[0]).toMatch(/^CREATE TABLE IF NOT EXISTS "crm_reseau_synchro" \(/);
    expect(ins[0]).not.toMatch(/\b(REFERENCES|FOREIGN)\b/i);
    expect(modele(SCHEMA)).not.toMatch(/@relation|ApporteurReseau/);
    expect(modele(SCHEMA)).toContain('@@map("crm_reseau_synchro")');
  });

  it("aucune colonne de donnée personnelle ou d'argent", () => {
    expect(colonnesDuModele(SCHEMA).filter((c) => INTERDITE.test(c))).toEqual([]);
    expect(colonnesDuSql(SQL).filter((c) => INTERDITE.test(c))).toEqual([]);
  });

  it("contre-témoin : une colonne e-mail ajoutée est vue", () => {
    const mute = SCHEMA.replace(
      "model CrmReseauSynchro {\n",
      "model CrmReseauSynchro {\n  email String?\n",
    );
    expect(mute).not.toBe(SCHEMA);
    expect(colonnesDuModele(mute).filter((c) => INTERDITE.test(c))).toEqual(["email"]);
    expect(colonnesDuModele(mute)).not.toEqual(COLONNES);
    for (const c of ["nom", "telephone", "iban", "commission_cents"]) {
      expect(INTERDITE.test(c), c).toBe(true);
    }
  });
});
