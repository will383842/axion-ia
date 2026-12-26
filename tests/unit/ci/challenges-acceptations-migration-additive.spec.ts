/**
 * La migration M-CH2 `challenges_acceptations_presentation_lots` est ADDITIVE : tables neuves et colonnes nullables
 * sans défaut. Un seul retrait, un index unique, remplacé AVANT par des index partiels. Le rollback met de côté.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(process.cwd(), "prisma", "migrations");
const NOM = "20261226160000_challenges_acceptations_presentation_lots";
const M_CH1 = "20261226150000_challenges_paliers_origine_reglages";
const lire = (f: string, m = NOM) => readFileSync(join(RACINE, m, f), "utf8");
const plat = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .replace(/\s+/g, " ");
/** Le corps des fonctions est retiré : il se lit à part. */
const instructions = (sql: string) =>
  plat(sql.replace(/AS \$\$[\s\S]*?\$\$/g, "AS CORPS").replace(/DO \$\$[\s\S]*?\$\$/g, "DO CORPS"))
    .split(";")
    .map((i) => i.trim())
    .filter(Boolean);

const ANCIEN = "challenges_primes_challenge_id_apporteur_id_key";
const FONCTION = "challenges_primes_une_par_periode";
const NEUVES = [
  "challenges_acceptations",
  "presentations_contact",
  "challenges_remises_lots",
  "challenges_enveloppes",
  "challenges_decisions_journees",
];
const MODELES_NEUFS = [
  "ChallengeAcceptation",
  "PresentationContact",
  "ChallengeRemiseLot",
  "ChallengeEnveloppe",
  "ChallengeDecisionJournee",
];

const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
const bloc = (m: string) => schema.split(`model ${m} {`)[1]!.split("\n}")[0]!;
const colonnes = (b: string) =>
  [...b.matchAll(/^ {2}(\w+)\s+\w+\??(?:\s.*)?$/gm)].map(
    (l) => l[0].match(/(?<!@)@map\("(\w+)"\)/)?.[1] ?? l[1]!,
  );
const fonction = (sql: string) =>
  plat(
    sql.match(
      new RegExp(`CREATE OR REPLACE FUNCTION "${FONCTION}"[\\s\\S]*?LANGUAGE plpgsql;`),
    )![0],
  );

describe("migration M-CH2 (acceptations, présentation, lots) : additive", () => {
  it("les deux fichiers existent, après M-CH1", () => {
    expect(existsSync(join(RACINE, NOM, "migration.sql"))).toBe(true);
    expect(existsSync(join(RACINE, NOM, "rollback.sql"))).toBe(true);
    expect(readdirSync(RACINE)).toContain(M_CH1);
    expect(M_CH1 < NOM).toBe(true);
  });

  it("n'écrit, ne renomme et ne retire rien, sauf l'ancien index unique", () => {
    const ins = instructions(lire("migration.sql"));
    for (const i of ins) {
      expect(i).not.toMatch(/^(?:UPDATE|DELETE|TRUNCATE|INSERT)\b/i);
      expect(i).not.toMatch(
        /\b(?:TRUNCATE|RENAME|ALTER COLUMN|FOREIGN KEY|REFERENCES|CREATE TYPE)\b/i,
      );
    }
    expect(ins.filter((i) => /\bDROP\b/i.test(i))).toEqual([`DROP INDEX "${ANCIEN}"`]);
  });

  it("les index de remplacement sont créés avant le retrait, et couvrent toute prime", () => {
    const ins = instructions(lire("migration.sql"));
    const retrait = ins.findIndex((i) => i.startsWith("DROP INDEX"));
    const avant = ins.slice(0, retrait);
    expect(avant).toContain(
      'CREATE UNIQUE INDEX "challenges_primes_une_ordinaire_uniq" ON "challenges_primes"("challenge_id", "apporteur_id") WHERE "presente_id" IS NULL',
    );
    expect(avant).toContain(
      'CREATE UNIQUE INDEX "challenges_primes_une_par_presente_uniq" ON "challenges_primes"("challenge_id", "apporteur_id", "presente_id") WHERE "presente_id" IS NOT NULL',
    );
    expect(avant).toContain(
      'CREATE UNIQUE INDEX "challenges_primes_presente_une_fois_uniq" ON "challenges_primes"("presente_id", ("apporteur_id" = "presente_id")) WHERE "presente_id" IS NOT NULL AND "statut" <> \'refusee\'',
    );
  });

  it("sur une table existante : colonnes nullables sans défaut", () => {
    const ajouts = instructions(lire("migration.sql")).filter((i) =>
      /^ALTER TABLE "\w+" ADD COLUMN/.test(i),
    );
    expect(ajouts).toHaveLength(3);
    for (const i of ajouts) expect(i).not.toMatch(/NOT NULL|DEFAULT/i);
  });

  it("crée exactement les cinq tables neuves", () => {
    const crees = instructions(lire("migration.sql")).flatMap(
      (i) => i.match(/^CREATE TABLE "(\w+)"/)?.[1] ?? [],
    );
    expect(crees.sort()).toEqual([...NEUVES].sort());
  });

  it("schéma et migration portent les mêmes colonnes", () => {
    const sql = lire("migration.sql");
    const ajoutees = [...sql.matchAll(/ADD COLUMN "(\w+)"/g)].map((m) => m[1]!);
    const duSchema = ["ChallengeApporteur", "ChallengePrime", "ChallengePrimeVersement"].flatMap(
      (m) => colonnes(bloc(m).split("// M-CH2")[1]!),
    );
    expect(ajoutees.sort()).toEqual(duSchema.sort());
    for (const m of MODELES_NEUFS) {
      const table = bloc(m).match(/@@map\("(\w+)"\)/)![1]!;
      const corps = sql.split(`CREATE TABLE "${table}" (`)[1]!.split("\n);")[0]!;
      const enBase = [...corps.matchAll(/^ {4}"(\w+)" /gm)].map((l) => l[1]!);
      expect(enBase.sort(), table).toEqual(colonnes(bloc(m)).sort());
    }
  });

  it("la règle « une prime par période » de M-CH1 reste entière pour une prime ordinaire", () => {
    const neuve = fonction(lire("migration.sql"));
    const sansPresentation = neuve
      .replace(/IF \(NEW\."presente_id" IS NOT NULL\) <> EXISTS .*? RETURN NEW; END IF; /, "")
      .replace('AND p."presente_id" IS NULL ', "");
    expect(neuve).not.toBe(sansPresentation);
    expect(sansPresentation).toBe(fonction(lire("migration.sql", M_CH1)));
  });

  it("présentation et challenge de présentation vont ensemble, dans les deux sens", () => {
    expect(plat(lire("migration.sql"))).toContain(
      `IF (NEW."presente_id" IS NOT NULL) <> EXISTS ( SELECT 1 FROM "challenges_apporteur" ce WHERE ce."id" = NEW."challenge_id" AND ce."niveau" = 'cooptation' ) THEN RAISE EXCEPTION`,
    );
  });

  it("le rollback refuse aussi une correction, un lot ou une décision à la main en cours", () => {
    const brut = lire("rollback.sql");
    const refus = plat(brut.slice(0, brut.indexOf("CREATE UNIQUE INDEX")));
    expect(refus).toContain(
      `"montant_corrige_ht_cents" IS NOT NULL AND "statut" IN ('a_valider', 'validee')`,
    );
    expect(refus).toContain(`FROM "challenges_remises_lots" WHERE "statut" <> 'refuse'`);
    expect(refus).toContain(`FROM "challenges_decisions_journees" WHERE "annulee_le" IS NULL`);
    expect(refus).toContain(`WHERE "acceptation_requise" AND "statut" = 'publie'`);
    expect(refus).toContain(`WHERE "payable_le" > CURRENT_DATE AND "statut" = 'a_valider'`);
    expect(refus).toMatch(
      /LOCK TABLE [^;]*"challenges_remises_lots", "challenges_decisions_journees"/,
    );
  });

  it("le total versé ne dépasse pas la prime ; le rollback neutralise la garde sans la retirer", () => {
    const corps = (sql: string) =>
      plat(
        sql
          .split('FUNCTION "challenges_primes_versements_total"()')[1]
          ?.split("$$ LANGUAGE")[0]
          ?.split("$$")[1] ?? "",
      ).trim();
    const pose = corps(lire("migration.sql"));
    expect(pose).toContain(
      `UPDATE "challenges_primes" p SET "maj_at" = p."maj_at" WHERE p."id" = NEW."prime_id" RETURNING COALESCE(p."montant_corrige_ht_cents", p."montant_ht_cents") INTO plafond;`,
    );
    // Un complément EN ATTENTE n'engage rien : il se crée avant que la prime ne change de palier.
    expect(pose).toContain(`IF NEW."statut" <> 'validee' THEN RETURN NEW; END IF;`);
    expect(pose).toContain(`v."id" <> NEW."id" AND v."statut" IN ('validee', 'a_reprendre')`);
    expect(pose).toMatch(
      /IF plafond IS NULL OR deja \+ NEW\."montant_ht_cents" > plafond THEN RAISE EXCEPTION/,
    );
    // `OR REPLACE` : le déclencheur survit au rollback, la migration doit pouvoir être rejouée.
    expect(plat(lire("migration.sql"))).toContain(
      'CREATE OR REPLACE TRIGGER "challenges_primes_versements_total_trg" BEFORE INSERT OR UPDATE ON "challenges_primes_versements"',
    );
    expect(corps(lire("rollback.sql"))).toBe("BEGIN RETURN NEW; END;");
  });

  it("le rollback remet l'ancien index et l'ancienne fonction, et met tout le reste de côté", () => {
    const brut = lire("rollback.sql");
    const ins = instructions(brut);
    for (const i of ins) expect(i).not.toMatch(/\b(?:DELETE|TRUNCATE|UPDATE|INSERT)\b/i);
    // Renommé, cet index resterait unique sur TOUTES les primes après une repose : il est retiré.
    const PARTIEL = "challenges_primes_une_ordinaire_uniq";
    expect(ins.filter((i) => /\bDROP\b/i.test(i))).toEqual([`DROP INDEX "${PARTIEL}"`]);
    expect(ins).toContain(
      `CREATE UNIQUE INDEX "${ANCIEN}" ON "challenges_primes"("challenge_id", "apporteur_id")`,
    );
    expect(fonction(brut)).toBe(fonction(lire("migration.sql", M_CH1)));
    // Refus en premier s'il existe une prime de présentation.
    expect(brut.indexOf("RAISE EXCEPTION 'retour arrière refusé")).toBeGreaterThan(-1);
    expect(brut.indexOf("retour arrière refusé")).toBeLessThan(brut.indexOf("CREATE UNIQUE INDEX"));
    const sql = ins.join(";");
    const migration = lire("migration.sql");
    for (const t of NEUVES) expect(sql).toContain(`ALTER TABLE "${t}" RENAME TO`);
    for (const m of migration.matchAll(/ADD COLUMN "(\w+)"/g))
      expect(sql).toContain(`RENAME COLUMN "${m[1]}" TO`);
    for (const m of migration.matchAll(/CONSTRAINT "(\w+)"/g))
      expect(sql).toContain(`RENAME CONSTRAINT "${m[1]}" TO`);
    for (const m of migration.matchAll(/CREATE (?:UNIQUE )?INDEX "(\w+)"/g))
      if (m[1] !== PARTIEL) expect(sql).toContain(`ALTER INDEX "${m[1]}" RENAME TO`);
  });
});

describe("migration M-CH2 : les gardes des données personnelles", () => {
  const sql = plat(lire("migration.sql"));
  it("preuve en ajout seul et lignes jamais supprimées", () => {
    for (const d of [
      'CREATE TRIGGER "challenges_acceptations_ajout_seul_trg" BEFORE UPDATE OR DELETE ON "challenges_acceptations"',
      'CREATE TRIGGER "challenges_remises_lots_pas_de_delete_trg" BEFORE DELETE ON "challenges_remises_lots"',
      'CREATE TRIGGER "challenges_decisions_journees_pas_de_delete_trg" BEFORE DELETE ON "challenges_decisions_journees"',
      'NEW."ip_videe_le" IS NOT NULL AND OLD."ip_videe_le" IS NULL',
    ])
      expect(sql).toContain(d);
  });
  it("un lien coupé ou une adresse vidée ne gardent rien de la personne", () => {
    for (const c of [
      'CHECK ("presentateur_id" <> "presente_id")',
      'CHECK ("presentateur_id" IS NOT NULL OR "code_lien" IS NULL)',
      'CHECK ("adresse_videe_le" IS NULL OR "adresse_livraison" IS NULL)',
      'CHECK ("ip_videe_le" IS NULL OR "ip_hash" IS NULL)',
      'CHECK ("coupe_le" IS NOT NULL OR ("presentateur_id" IS NOT NULL',
    ])
      expect(sql).toContain(c);
  });
});
