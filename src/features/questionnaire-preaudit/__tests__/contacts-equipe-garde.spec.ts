// @vitest-environment node
/**
 * Garde d'architecture V8 : le module qui convertit les collaborateurs en personnes de la fiche
 * n'ENVOIE rien (ni file d'e-mails, ni BullMQ, ni Zoho), ne SUPPRIME rien, et ne pose aucune valeur
 * d'énumération nouvelle. `completer-fiche.ts` n'importe aucun expéditeur non plus. La migration est
 * additive et son retour arrière ne supprime aucune personne.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = path.resolve(__dirname, "../../../..");
const lire = (rel: string) => readFileSync(path.join(RACINE, rel), "utf8");
const sansCommentaires = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const FICHIERS = [
  "src/features/questionnaire-preaudit/contacts-equipe.ts",
  "src/features/questionnaire-preaudit/proposition-adresse.ts",
];

describe("contacts-equipe : aucun envoi, aucune suppression", () => {
  for (const rel of FICHIERS) {
    const src = sansCommentaires(lire(rel));
    it(`${rel} n'importe ni enqueueEmail, ni la file BullMQ, ni Zoho`, () => {
      expect(src).not.toMatch(
        /enqueueEmail|bullmq|server\/queue|zoho|zepto|nodemailer|email-outbox|emailOutbox/i,
      );
    });
    it(`${rel} ne supprime rien`, () => {
      expect(src).not.toMatch(/\.delete(Many)?\(|\bDELETE\b/);
    });
  }

  it("completer-fiche.ts n'importe aucun expéditeur", () => {
    const src = sansCommentaires(lire("src/features/questionnaire-preaudit/completer-fiche.ts"));
    expect(src).not.toMatch(/enqueueEmail|bullmq|zoho/i);
  });

  it("l'action console n'exporte que des fonctions asynchrones (fichier « use server »)", () => {
    const src = lire("src/features/dossier-client/actions-collaborateurs.ts");
    expect(src.startsWith('"use server"')).toBe(true);
    expect(src).not.toMatch(/export\s+(type|interface|const)\b/);
  });
});

describe("migration contacts_collaborateurs_preaudit : additive", () => {
  const dossier = "prisma/migrations/20261218100000_contacts_collaborateurs_preaudit";
  const sql = sansCommentaires(lire(`${dossier}/migration.sql`).replace(/^--.*$/gm, ""));
  it("ajoute deux colonnes nullables, une clé SET NULL, un index ; rien d'autre", () => {
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS "preaudit_questionnaire_id" UUID;/);
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS "preaudit_membre_empreinte" VARCHAR\(64\);/);
    expect(sql).toMatch(/ON DELETE SET NULL/);
    expect(sql).toMatch(/CREATE INDEX IF NOT EXISTS "client_contacts_preaudit_idx"/);
    expect(sql.replace(/ON DELETE SET NULL ON UPDATE CASCADE/, "")).not.toMatch(
      /\bDROP\b|\bRENAME\b|\bDELETE\b|\bUPDATE\b|\bINSERT\b|CREATE TYPE|ALTER TYPE|NOT NULL/i,
    );
  });
  it("le retour arrière retire les deux colonnes sans supprimer de personne", () => {
    const rb = lire(`${dossier}/rollback.sql`).replace(/^--.*$/gm, "");
    expect(rb).toMatch(/DROP COLUMN IF EXISTS "preaudit_questionnaire_id"/);
    expect(rb).toMatch(/DROP COLUMN IF EXISTS "preaudit_membre_empreinte"/);
    expect(rb).not.toMatch(/DELETE|TRUNCATE|DROP TABLE/i);
  });
  it("l'origine reste une valeur existante : aucune nouvelle valeur d'énumération dans le schéma", () => {
    const schema = lire("prisma/schema.prisma");
    const bloc = /enum ContactOrigine \{([\s\S]*?)\n\}/.exec(schema)?.[1] ?? "";
    const valeurs = bloc
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l !== "" && !l.startsWith("///") && !l.startsWith("@@"));
    expect(valeurs).toEqual(["saisie", "calendly", "reprise_client", "mention"]);
  });
});
