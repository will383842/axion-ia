/**
 * Les tables `apporteur_reseau_opposition` et `crm_reseau_dementi` : colonnes et types exacts, CHECK,
 * aucune clé étrangère, ni coordonnées ni argent, migration additive. Elles sont liées à une personne :
 * `rgpd: dossier-client`. Opposition : exclusions motivées tant qu'aucun code ne l'écrit. Démenti : écrit par
 * la console, rendu à part dans `reseauApporteurs` et conservé à l'effacement, motifs à l'appui.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXCLUSIONS_EXPORT_DOSSIER } from "@/lib/rgpd-dossier-client";
import { EXCEPTIONS_EFFACEMENT_DOSSIER } from "@/lib/rgpd-erase";

const NOM = "20261224090000_crm_reseau_retours";
const lire = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8").replace(/\r\n/g, "\n");
const SCHEMA = lire("prisma/schema.prisma");
const SQL = lire(`prisma/migrations/${NOM}/migration.sql`);

const INTERDITE =
  /mail|courriel|(^|_)(nom|prenom|tel|telephone|adresse|siret|siren)(_|$)|iban|commission|montant|centimes|prix/i;

const TABLES = [
  {
    table: "apporteur_reseau_opposition",
    modele: "ApporteurReseauOpposition",
    cle: "apporteur_id",
    check: `CHECK ("source" IN ('crm_optout', 'crm_newsletter'))`,
    sql: [
      '"apporteur_id" UUID NOT NULL',
      '"opposee_le" TIMESTAMPTZ(3) NOT NULL',
      '"source" TEXT NOT NULL',
      '"event_id" TEXT',
      '"created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP',
      '"updated_at" TIMESTAMPTZ(3) NOT NULL',
    ],
    prisma: [
      'apporteurId String @id @map("apporteur_id") @db.Uuid',
      'opposeeLe DateTime @map("opposee_le") @db.Timestamptz(3)',
      "source String",
      'eventId String? @map("event_id")',
      'createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(3)',
      'updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)',
    ],
  },
  {
    table: "crm_reseau_dementi",
    modele: "CrmReseauDementi",
    cle: "presentation_id",
    check: `CHECK ("dementi_par" IN ('entreprise', 'personne'))`,
    sql: [
      '"presentation_id" UUID NOT NULL',
      '"dementi_par" TEXT NOT NULL',
      '"saisi_le" TIMESTAMPTZ(3) NOT NULL',
      '"confirme_le" TIMESTAMPTZ(3)',
      '"emis_le" TIMESTAMPTZ(3)',
      '"acquitte_le" TIMESTAMPTZ(3)',
      '"resultat" TEXT',
      '"refuse_le" TIMESTAMPTZ(3)',
      '"dernier_code" TEXT',
      '"dernier_essai_le" TIMESTAMPTZ(3)',
      '"essais" INTEGER NOT NULL DEFAULT 0',
      '"created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP',
      '"updated_at" TIMESTAMPTZ(3) NOT NULL',
    ],
    prisma: [
      'presentationId String @id @map("presentation_id") @db.Uuid',
      'dementiPar String @map("dementi_par")',
      'saisiLe DateTime @map("saisi_le") @db.Timestamptz(3)',
      'confirmeLe DateTime? @map("confirme_le") @db.Timestamptz(3)',
      'emisLe DateTime? @map("emis_le") @db.Timestamptz(3)',
      'acquitteLe DateTime? @map("acquitte_le") @db.Timestamptz(3)',
      "resultat String?",
      'refuseLe DateTime? @map("refuse_le") @db.Timestamptz(3)',
      'dernierCode String? @map("dernier_code")',
      'dernierEssaiLe DateTime? @map("dernier_essai_le") @db.Timestamptz(3)',
      "essais Int @default(0)",
      'createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(3)',
      'updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)',
    ],
  },
];

const modele = (nom: string) =>
  new RegExp(`^model ${nom} \\{\\n([\\s\\S]*?)^\\}`, "m").exec(SCHEMA)?.[1] ?? "";

const instructions = SQL.replace(/--.*$/gm, "")
  .split(";")
  .map((i) => i.trim())
  .filter(Boolean);

const definitionsDuSql = (instruction: string) =>
  [...instruction.matchAll(/^\s*("\w+"\s+[A-Z][^\n]*?),?$/gm)].map((m) =>
    (m[1] ?? "").replace(/\s+/g, " "),
  );

const definitionsDuModele = (nom: string) =>
  modele(nom)
    .split("\n")
    .map((l) => l.trim().replace(/\s+/g, " "))
    .filter((l) => l !== "" && !l.startsWith("//") && !l.startsWith("@@"));

describe("retours du réseau : deux tables liées à une personne", () => {
  it("la migration n'est que deux CREATE TABLE IF NOT EXISTS, sans clé étrangère", () => {
    expect(instructions).toHaveLength(2);
    for (const [i, t] of TABLES.entries()) {
      expect(instructions[i]?.startsWith(`CREATE TABLE IF NOT EXISTS "${t.table}" (`)).toBe(true);
      expect(instructions[i]).not.toMatch(/\b(REFERENCES|FOREIGN)\b/i);
    }
  });

  describe.each(TABLES)("$table", (t) => {
    const instruction = () => instructions[TABLES.indexOf(t)] ?? "";

    it("colonnes, types, nullabilité et défauts exacts des deux côtés", () => {
      expect(definitionsDuSql(instruction())).toEqual(t.sql);
      expect(definitionsDuModele(t.modele)).toEqual(t.prisma);
      expect(modele(t.modele)).toContain(`@@map("${t.table}")`);
      expect(modele(t.modele)).not.toContain("@relation");
    });

    it("clé primaire et CHECK", () => {
      expect(instruction()).toContain(`CONSTRAINT "${t.table}_pkey" PRIMARY KEY ("${t.cle}")`);
      expect(instruction()).toContain(t.check);
    });

    it("annotée dossier-client, sans colonne de coordonnées ou d'argent", () => {
      expect(SCHEMA).toMatch(new RegExp(`/// rgpd: dossier-client\\nmodel ${t.modele} \\{`));
      const colonnes = definitionsDuSql(instruction()).map((d) => d.split('"')[1] ?? "");
      expect(colonnes.filter((c) => INTERDITE.test(c))).toEqual([]);
    });
  });

  const motif = (liste: ReadonlyArray<{ modele: string; motif: string }>, nom: string) =>
    liste.find((e) => e.modele === nom)?.motif ?? "";

  it("opposition : absence d'export et d'effacement déclarée avec son motif", () => {
    const nom = "ApporteurReseauOpposition";
    expect(motif(EXCLUSIONS_EXPORT_DOSSIER, nom)).toMatch(/aucun code ne la lit ni ne l'écrit/);
    expect(motif(EXCEPTIONS_EFFACEMENT_DOSSIER, nom)).toMatch(/aucun code ne la lit ni ne l'écrit/);
  });

  it("démenti : rendu à part à l'export, conservé à l'effacement, plus de « table encore vide »", () => {
    const exporte = motif(EXCLUSIONS_EXPORT_DOSSIER, "CrmReseauDementi");
    const efface = motif(EXCEPTIONS_EFFACEMENT_DOSSIER, "CrmReseauDementi");
    expect(exporte).toContain("« reseauApporteurs »");
    expect(exporte).toContain("`presenteePar`, champ `dementi`");
    expect(efface).toContain("aucune coordonnée, seulement la référence de la présentation");
    expect(efface).toContain("remplacées par le marqueur d'effacement");
    for (const m of [exporte, efface]) {
      expect(m).not.toMatch(/table encore vide|aucun code ne la lit/);
    }
  });
});
