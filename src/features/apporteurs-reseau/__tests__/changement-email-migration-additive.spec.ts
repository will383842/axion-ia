/**
 * LA MIGRATION DU CHANGEMENT D'ADRESSE E-MAIL EST ADDITIVE (plan 2026-12-12, lot 1).
 *
 * Pendant une mise en ligne, l'application et le worker ne tournent pas le même code, et la migration est jouée
 * par l'application seule. Donc : UNE table NEUVE, aucune clé étrangère, aucun DROP, aucune colonne ni aucune
 * modification sur `apporteurs_reseau` ou une autre table existante, aucune énumération Postgres. Rien n'écrit
 * ni ne lit cette table au lot 1. Retour arrière : la table reste.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = path.resolve(__dirname, "../../../..");
const MIGRATION = "prisma/migrations/20261212090000_apporteur_changement_email/migration.sql";
const lire = (rel: string) => readFileSync(path.join(RACINE, rel), "utf8");
const sansCommentaires = (sql: string) => sql.replace(/--.*$/gm, "");
const TABLE = "apporteur_changements_email";

/** Une analyse qui rend les fautes ; le contre-témoin la nourrit d'un texte muté. */
function fautes(sqlBrut: string): string[] {
  const sql = sansCommentaires(sqlBrut);
  // Les corps de fonctions (`$$ … $$`) contiennent des RAISE : on les retire avant de lire les instructions.
  const instructions = sql.replace(/\$\$[\s\S]*?\$\$/g, " ");
  const out: string[] = [];
  if (/\bDROP\b/i.test(instructions)) out.push("DROP");
  if (/\bRENAME\b/i.test(instructions)) out.push("renommage");
  if (/\bREFERENCES\b|\bFOREIGN\s+KEY\b/i.test(instructions)) out.push("clé étrangère");
  if (/\bCREATE\s+TYPE\b|\bALTER\s+TYPE\b|\bADD\s+VALUE\b/i.test(instructions)) {
    out.push("énumération ou type");
  }
  for (const m of instructions.matchAll(
    /\bALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?"?(\w+)"?/gi,
  )) {
    if (m[1] !== TABLE) out.push(`ALTER TABLE ${m[1]}`);
  }
  for (const m of instructions.matchAll(
    /\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?"?(\w+)"?/gi,
  )) {
    if (m[1] !== TABLE) out.push(`CREATE TABLE ${m[1]}`);
  }
  for (const m of instructions.matchAll(/\bON\s+"?(\w+)"?\s*(?:\(|FOR|$)/gim)) {
    if (m[1] !== TABLE) out.push(`objet sur ${m[1]}`);
  }
  const sansTriggers = instructions.replace(/CREATE\s+TRIGGER[\s\S]*?;/gi, " ");
  if (/\b(UPDATE|DELETE\s+FROM|INSERT\s+INTO|TRUNCATE)\b/i.test(sansTriggers)) {
    out.push("écriture de données");
  }
  if (/apporteurs_reseau/i.test(instructions)) out.push("touche apporteurs_reseau");
  return out;
}

describe("la migration du changement d'adresse e-mail est additive", () => {
  const sql = lire(MIGRATION);

  it("crée exactement une table, rien d'autre", () => {
    const creees = [...sansCommentaires(sql).matchAll(/CREATE TABLE\s+"(\w+)"/g)].map((m) => m[1]);
    expect(creees).toEqual([TABLE]);
  });

  it("ni DROP, ni clé étrangère, ni énumération, ni modification d'une table existante", () => {
    expect(fautes(sql)).toEqual([]);
  });

  it("contre-témoins : chaque faute interdite fait rougir la garde", () => {
    expect(fautes(sql + '\nDROP TABLE "x";')).toContain("DROP");
    expect(fautes(sql + '\nALTER TABLE "apporteurs_reseau" ADD COLUMN "z" TEXT;')).toContain(
      "ALTER TABLE apporteurs_reseau",
    );
    expect(fautes(sql + "\nCREATE TYPE \"nouveau\" AS ENUM ('a');")).toContain(
      "énumération ou type",
    );
    expect(
      fautes(
        sql +
          `\nALTER TABLE "${TABLE}" ADD FOREIGN KEY ("a") REFERENCES "apporteurs_reseau"("id");`,
      ),
    ).toContain("clé étrangère");
    expect(fautes(sql + '\nCREATE INDEX "i" ON "apporteurs_reseau" ("email_hash");')).toContain(
      "objet sur apporteurs_reseau",
    );
    expect(fautes(sql + `\nUPDATE "${TABLE}" SET "statut" = 'expiree';`)).toContain(
      "écriture de données",
    );
  });

  it("porte l'index UNIQUE partiel : une seule demande à confirmer par apporteur", () => {
    const s = sansCommentaires(sql);
    expect(s).toMatch(
      /CREATE UNIQUE INDEX "apporteur_changements_email_une_ouverte"\s+ON "apporteur_changements_email" \("apporteur_id"\)\s+WHERE "statut" = 'a_confirmer'/,
    );
  });

  it("contraint le statut, l'origine et le chiffrement v2 des deux adresses (sauf ligne effacée)", () => {
    const s = sansCommentaires(sql);
    for (const statut of [
      "a_confirmer",
      "confirmee",
      "opposee",
      "annulee",
      "remplacee",
      "expiree",
      "abandonnee",
      "annulee_retour",
    ]) {
      expect(s, statut).toContain(`'${statut}'`);
    }
    expect(s).toMatch(/"origine" IN \('espace', 'console'\)/);
    const chiffre = /CONSTRAINT "apporteur_changements_email_chiffre" CHECK \(([\s\S]*?)\n\);/.exec(
      s,
    )?.[1];
    expect(chiffre, "CHECK de chiffrement absent").toBeDefined();
    expect(chiffre).toContain('"efface_at" IS NOT NULL');
    // Ligne effacée : les deux adresses ET leurs deux empreintes à NULL.
    for (const col of ["ancien_email", "nouvel_email", "ancien_email_hash", "nouvel_email_hash"]) {
      expect(chiffre, col).toContain(`"${col}" IS NULL`);
    }
    expect(chiffre).toContain('"ancien_email" ~');
    expect(chiffre).toContain('"nouvel_email" ~');
    // Le même motif que le CHECK de l'IBAN : le FORMAT complet d'`encryptPii` v2, pas un simple préfixe.
    const motif = "^enc:v2:[0-9a-f]{24}:[0-9a-f]+:[0-9a-f]{32}$";
    expect(chiffre!.split(motif).length - 1).toBe(2);
    expect(
      lire("prisma/migrations/20261126150000_apporteur_changement_iban/migration.sql"),
    ).toContain(motif);
    // Une adresse NULL sans effacement ne doit pas passer (NULL ~ motif vaut NULL, qu'un CHECK accepte).
    expect(chiffre).toMatch(/COALESCE\("ancien_email" ~/);
    expect(chiffre).toMatch(/COALESCE\("nouvel_email" ~/);
  });

  it("une ligne ne se supprime ni ne se vide d'un coup : déclencheurs DELETE et TRUNCATE", () => {
    const s = sansCommentaires(sql);
    expect(s).toMatch(
      /CREATE TRIGGER "apporteur_changements_email_no_delete"\s+BEFORE DELETE ON "apporteur_changements_email"\s+FOR EACH ROW/,
    );
    expect(s).toMatch(
      /CREATE TRIGGER "apporteur_changements_email_no_truncate"\s+BEFORE TRUNCATE ON "apporteur_changements_email"\s+FOR EACH STATEMENT/,
    );
    // Aucun déclencheur d'UPDATE : la neutralisation RGPD (adresses vidées) et la rotation de clé réécrivent la ligne.
    expect(s).not.toMatch(/BEFORE\s+(?:INSERT\s+OR\s+)?UPDATE/i);
  });

  it("le schéma Prisma suit la migration : sans relation, sans énumération, annoté « dossier-client »", () => {
    const schema = lire("prisma/schema.prisma");
    const modele = /(?:\/\/\/[^\n]*\n)+model ApporteurChangementEmail \{[\s\S]*?\n\}/.exec(
      schema,
    )?.[0];
    expect(modele, "modèle absent").toBeDefined();
    expect(modele).toContain("/// rgpd: dossier-client");
    expect(modele).toContain('@@map("apporteur_changements_email")');
    expect(modele).toMatch(/statut\s+String\s+@default\("a_confirmer"\)/);
    expect(modele).not.toContain("@relation");
    expect(schema).not.toMatch(/enum\s+StatutChangementEmail/i);
    // `apporteurs_reseau` ne gagne rien : le modèle ApporteurReseau ne cite pas la table neuve.
    const fiche = /model ApporteurReseau \{[\s\S]*?\n\}/.exec(schema)?.[0] ?? "";
    expect(fiche).not.toMatch(/ChangementEmail/);
    // Chaque nom d'index du schéma existe dans le SQL (sinon Prisma verrait une dérive).
    for (const m of modele!.matchAll(/map: "(\w+)"/g)) {
      expect(sql, m[1]).toContain(`"${m[1]}"`);
    }
  });

  it("les colonnes du modèle sont celles de la table", () => {
    const schema = lire("prisma/schema.prisma");
    const modele = /model ApporteurChangementEmail \{[\s\S]*?\n\}/.exec(schema)?.[0] ?? "";
    const dansModele = [...modele.matchAll(/(?<!@)@map\("(\w+)"\)/g)].map((m) => m[1] as string);
    // `id` n'a pas de @map : même nom dans le schéma et dans la table.
    dansModele.push("id", "statut", "origine");
    const create = /CREATE TABLE "apporteur_changements_email" \(([\s\S]*?)\n\);/.exec(
      sansCommentaires(sql),
    )?.[1] as string;
    const dansTable = [...create.matchAll(/^\s*"(\w+)"\s+[A-Z]/gm)].map((m) => m[1] as string);
    expect([...new Set(dansModele)].sort()).toEqual([...dansTable].sort());
  });
});
