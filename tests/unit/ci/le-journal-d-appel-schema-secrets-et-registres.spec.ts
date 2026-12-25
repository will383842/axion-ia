/**
 * @vitest-environment node
 * Journal des déclarations d'appel : quatre gardes de TESTS, aucune migration, aucun changement de schéma.
 *
 *  (a) concordance schema.prisma / migration, y compris index ordinaires, valeurs par défaut et clé primaire ;
 *  (b) `personne_jointe`, `note`, `controle_motif` ne s'écrivent jamais en clair ;
 *  (c) `saisi_par`, `controle_par`, `campagne_exclue_par` sont des identifiants, jamais un nom ;
 *  (d) `appel_contact_id` et `campagne_exclue_par` sont couverts par les registres RGPD.
 *
 * Complète `demandes-appel-reel-migration-additive.spec.ts` (types, longueurs, nullité), sans le doubler.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { dechiffrerParole } from "@/lib/chiffrer-parole";
import {
  ParoleAppelTropLongue,
  preparerParoleAppel,
  preparerParolesAppel,
} from "@/server/equipe/demandes/parole-appel";

const RACINE = process.cwd();
const lire = (p: string): string => readFileSync(join(RACINE, p), "utf8");
const schema = lire("prisma/schema.prisma");
const sql = lire("prisma/migrations/20261218100000_demandes_appel_reel/migration.sql");

const modele = (nom: string): string => {
  const m = schema.match(new RegExp(`^model ${nom} \\{[\\s\\S]*?\\n\\}`, "m"));
  if (!m) throw new Error(`modèle ${nom} introuvable`);
  return m[0];
};
/** Le bloc de commentaires `///` juste au-dessus de la ligne d'un champ. */
const doc = (corps: string, champ: string): string => {
  const lignes = corps.split("\n");
  const i = lignes.findIndex((l) => new RegExp(`^\\s+${champ}\\s`).test(l));
  if (i < 0) throw new Error(`champ ${champ} introuvable`);
  const haut: string[] = [];
  for (let j = i - 1; j >= 0 && lignes[j]!.trim().startsWith("///"); j--) haut.unshift(lignes[j]!);
  return haut.join("\n");
};
const sansCommentaires = (t: string): string =>
  t
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*(?:\/\/|--).*$/gm, "")
    .replace(/([^:"'`])\/\/.*$/gm, "$1");

function fichiersSource(dir = "src", sortie: string[] = []): string[] {
  for (const nom of readdirSync(join(RACINE, dir))) {
    const rel = `${dir}/${nom}`;
    if (statSync(join(RACINE, rel)).isDirectory()) {
      if (nom !== "node_modules" && nom !== "__tests__") fichiersSource(rel, sortie);
    } else if (/\.(ts|tsx)$/.test(nom) && !/\.(spec|test)\.tsx?$/.test(nom)) sortie.push(rel);
  }
  return sortie;
}

// ───────────────────────── (a) concordance, au-delà des types ─────────────────────────
describe("(a) migration / schema.prisma : index, valeurs par défaut, clé primaire", () => {
  const TABLE = "team_member_demande_appels";
  const corps = modele("TeamMemberDemandeAppel");
  const colonnes = (liste: string): string[] =>
    liste.split(",").map((c) => c.trim().replace(/\(.*\)/, ""));
  /** Nom de colonne SQL d'un champ Prisma du modèle donné. */
  const colonneDe = (m: string, champ: string): string => {
    const l = m.split("\n").find((x) => new RegExp(`^\\s+${champ}\\s`).test(x));
    if (!l) throw new Error(`champ ${champ} introuvable`);
    return l.match(/@map\("(\w+)"\)/)?.[1] ?? champ;
  };
  /** Les index ordinaires déclarés par `@@index([a, b])` : colonnes SQL, dans l'ordre. */
  const indexOrdinaires = (m: string): string[][] =>
    [...m.matchAll(/@@index\(\[([^\]]+)\]/g)].map((x) =>
      colonnes(x[1]!).map((c) => colonneDe(m, c)),
    );
  const nomParDefaut = (table: string, cols: string[]): string => `${table}_${cols.join("_")}_idx`;
  const indexSql = (table: string): Map<string, { unique: boolean; cols: string[] }> => {
    const out = new Map<string, { unique: boolean; cols: string[] }>();
    for (const m of sql.matchAll(
      /CREATE (UNIQUE )?INDEX IF NOT EXISTS "(\w+)" ON "(\w+)"\(([^)]*)\)/g,
    )) {
      if (m[3] === table)
        out.set(m[2]!, {
          unique: Boolean(m[1]),
          cols: m[4]!.split(",").map((c) => c.trim().replace(/"/g, "")),
        });
    }
    return out;
  };

  it('clé primaire : @id sur `id` côté schéma, PRIMARY KEY ("id") nommée `<table>_pkey` côté SQL', () => {
    const ids = corps.split("\n").filter((l) => /\s@id\b/.test(l));
    expect(ids).toHaveLength(1);
    expect(ids[0]).toMatch(/^\s+id\s+String\s/);
    expect(ids[0]).toMatch(/@db\.Uuid/);
    expect(sql).toContain(`CONSTRAINT "${TABLE}_pkey" PRIMARY KEY ("id")`);
    expect(sql.match(/PRIMARY KEY/g)).toHaveLength(1);
    expect(corps).not.toMatch(/@@id\(/);
    expect(sql).toMatch(/"id" UUID NOT NULL,/);
  });

  it("valeurs par défaut : seule `declare_at` en porte une en SQL (CURRENT_TIMESTAMP), seule `declareAt` en porte une côté base dans le schéma", () => {
    const defautsSchema = corps
      .split("\n")
      .filter((l) => /@default\(/.test(l))
      .map((l) => ({
        champ: l.trim().split(/\s+/)[0]!,
        def: l.match(/@default\((.*?)\)(?:\s|$)/)![1]!,
      }));
    // `uuid()` est tiré par le client Prisma : aucune valeur par défaut SQL.
    const cote = defautsSchema.filter((d) => d.def !== "uuid()");
    expect(cote).toEqual([{ champ: "declareAt", def: "now()" }]);
    expect(defautsSchema.find((d) => d.champ === "id")?.def).toBe("uuid()");

    const create = sql.match(
      /CREATE TABLE IF NOT EXISTS "team_member_demande_appels" \(([\s\S]*?)\n\s*CONSTRAINT/,
    )![1]!;
    expect(
      [...create.matchAll(/"(\w+)" [A-Z()0-9]+(?: NOT NULL)? DEFAULT (\S+?),?\s/g)].map((m) => [
        m[1],
        m[2],
      ]),
    ).toEqual([["declare_at", "CURRENT_TIMESTAMP"]]);
    expect(create.match(/DEFAULT/g)).toHaveLength(1);
    // Aucun défaut sur les onze colonnes ajoutées à team_member_demandes.
    for (const a of sql.matchAll(/ALTER TABLE "team_member_demandes" ADD COLUMN[^;]*/g))
      expect(a[0]).not.toMatch(/DEFAULT/);
  });

  it("index ordinaires de la table : chaque @@index du schéma existe en SQL, au nom par défaut de Prisma, sur les mêmes colonnes dans le même ordre", () => {
    const attendus = indexOrdinaires(corps);
    expect(attendus).toEqual([
      ["demande_id", "declare_at"],
      ["controle", "declare_at"],
    ]);
    const reels = indexSql(TABLE);
    for (const cols of attendus) {
      const nom = nomParDefaut(TABLE, cols);
      expect(reels.get(nom), nom).toEqual({ unique: false, cols });
    }
    // Rien d'ordinaire en SQL que le schéma ne déclare pas.
    const ordinairesSql = [...reels].filter(([, v]) => !v.unique).map(([n]) => n);
    expect(ordinairesSql.sort()).toEqual(attendus.map((c) => nomParDefaut(TABLE, c)).sort());
  });

  it("index unique (demande_id, cle_envoi) : @@unique du schéma, nom explicite, identique en SQL", () => {
    const m = corps.match(/@@unique\(\[([^\]]+)\], map: "(\w+)"\)/);
    expect(m).not.toBeNull();
    const cols = colonnes(m![1]!).map((c) => colonneDe(corps, c));
    expect(cols).toEqual(["demande_id", "cle_envoi"]);
    expect(indexSql(TABLE).get(m![2]!)).toEqual({ unique: true, cols });
    expect(corps.match(/@@unique\(/g)).toHaveLength(1);
  });

  it("l'index partiel (remplace_id) est SQL seul : le schéma ne le déclare pas en @@unique, mais le documente", () => {
    expect(corps).not.toMatch(/@@unique\(\[remplaceId/);
    expect(schema).toContain("team_member_demande_appels_remplace_une_fois");
    expect(sql).toMatch(
      /CREATE UNIQUE INDEX IF NOT EXISTS "team_member_demande_appels_remplace_une_fois" ON "team_member_demande_appels"\("remplace_id"\) WHERE "remplace_id" IS NOT NULL;/,
    );
  });

  it("team_member_demandes : l'index (appel_etat, appel_jusqu_at) du schéma est celui de la migration", () => {
    const d = modele("TeamMemberDemande");
    const cols = ["appel_etat", "appel_jusqu_at"];
    expect(indexOrdinaires(d)).toContainEqual(cols);
    expect(
      indexSql("team_member_demandes").get(nomParDefaut("team_member_demandes", cols)),
    ).toEqual({
      unique: false,
      cols,
    });
    // L'unique partiel par siret : SQL seul, nommé dans le schéma.
    expect(
      indexSql("team_member_demandes").get("team_member_demandes_une_option_par_siret"),
    ).toEqual({
      unique: true,
      cols: ["siret"],
    });
    expect(d).toContain("une_option_par_siret");
  });

  it("apporteur_affectations_forcees : l'index (demande_id) de la migration est un @@index du schéma", () => {
    const m = modele("ApporteurAffectationForcee");
    expect(indexOrdinaires(m)).toContainEqual(["demande_id"]);
    expect(
      indexSql("apporteur_affectations_forcees").get(
        nomParDefaut("apporteur_affectations_forcees", ["demande_id"]),
      ),
    ).toEqual({ unique: false, cols: ["demande_id"] });
  });

  it("la migration ne crée aucun index que le schéma ignore sans le dire : 7 index = 3 ordinaires + 1 unique de la table + 2 partiels + 1 sur les affectations", () => {
    const tous = [...sql.matchAll(/CREATE (?:UNIQUE )?INDEX IF NOT EXISTS "(\w+)"/g)].map(
      (m) => m[1]!,
    );
    expect(tous).toHaveLength(7);
    for (const nom of tous) {
      const connu = schema.includes(`"${nom}"`) || schema.includes(nom);
      const parDefaut = /_idx$/.test(nom);
      expect(connu || parDefaut, nom).toBe(true);
    }
  });
});

// ───────────────────────── (b) jamais en clair ─────────────────────────
describe("(b) personne_jointe, note, controle_motif : jamais écrits en clair", () => {
  const CLE = process.env["PII_ENCRYPTION_KEY"];
  beforeEach(() => {
    process.env["PII_ENCRYPTION_KEY"] = "cd".repeat(32);
  });
  afterEach(() => {
    if (CLE === undefined) delete process.env["PII_ENCRYPTION_KEY"];
    else process.env["PII_ENCRYPTION_KEY"] = CLE;
  });

  const CHAMPS = ["personneJointe", "note", "controleMotif"] as const;

  it("le passage d'écriture rend du chiffré pour chacun des trois champs, qui se relit à l'identique", () => {
    for (const champ of CHAMPS) {
      const v = preparerParoleAppel(champ, "texte-témoin-xyz");
      expect(v, champ).not.toBeNull();
      expect(v, champ).not.toContain("texte-témoin-xyz");
      expect(v!.startsWith("enc:v1:"), champ).toBe(true);
      expect(dechiffrerParole(v!), champ).toBe("texte-témoin-xyz");
    }
    const tous = preparerParolesAppel({ personneJointe: "aa", note: "bb", controleMotif: "cc" });
    for (const champ of CHAMPS) expect(tous[champ]!.startsWith("enc:v1:"), champ).toBe(true);
  });

  it("sans clé de chiffrement : l'écriture est REFUSÉE, jamais repliée en clair", () => {
    delete process.env["PII_ENCRYPTION_KEY"];
    for (const champ of CHAMPS) expect(() => preparerParoleAppel(champ, "texte"), champ).toThrow();
    expect(() => preparerParolesAppel({ note: "texte" })).toThrow();
    process.env["PII_ENCRYPTION_KEY"] = "pas-une-cle";
    for (const champ of CHAMPS) expect(() => preparerParoleAppel(champ, "texte"), champ).toThrow();
  });

  it("un texte déjà chiffré est refusé (pas de double chiffrement) ; un texte trop long aussi, jamais coupé", () => {
    const deja = preparerParoleAppel("note", "abc")!;
    for (const champ of CHAMPS) expect(() => preparerParoleAppel(champ, deja), champ).toThrow();
    for (const champ of CHAMPS)
      expect(() => preparerParoleAppel(champ, "x".repeat(5000)), champ).toThrow(
        ParoleAppelTropLongue,
      );
  });

  it("aucun module de production n'écrit ces colonnes ailleurs que par `parole-appel.ts` (ou pour les vider)", () => {
    const ecritures =
      /\bteamMemberDemandeAppel\s*\.\s*(create|createMany|update|upsert)\s*\(|\bINSERT\s+INTO\s+"?team_member_demande_appels|\bUPDATE\s+"?team_member_demande_appels/i;
    const sensible = /\b(personneJointe|note|controleMotif)\s*:/;
    const fautifs: string[] = [];
    for (const f of fichiersSource()) {
      if (f.endsWith("equipe/demandes/parole-appel.ts")) continue;
      const t = sansCommentaires(lire(f));
      if (!ecritures.test(t)) continue;
      // Un écrivain du journal doit passer par `parole-appel`.
      if (!/from\s+["'][^"']*parole-appel["']/.test(t))
        fautifs.push(`${f} : n'importe pas parole-appel`);
      // Et ne jamais affecter une des trois colonnes à une valeur brute (hors résultat de `preparerParole*`).
      for (const l of t.split("\n")) {
        const m = l.match(/\b(personneJointe|note|controleMotif)\s*:\s*(.+?),?\s*$/);
        if (m && sensible.test(l) && !/preparerParole|paroles?\.\w+|null\b|\.\.\./.test(m[2]!))
          fautifs.push(`${f} : ${l.trim()}`);
      }
    }
    expect(fautifs).toEqual([]);
  });

  it("seul `parole-appel.ts` appelle `chiffrerParole`/`encryptPii` pour le journal : pas de chiffrement de son côté ailleurs", () => {
    const fautifs = fichiersSource("src/server/equipe/demandes").filter((f) => {
      if (f.endsWith("/parole-appel.ts")) return false;
      const t = sansCommentaires(lire(f));
      return /teamMemberDemandeAppel/.test(t) && /\b(?:chiffrerParole|encryptPii)\s*\(/.test(t);
    });
    expect(fautifs).toEqual([]);
  });

  it("le schéma et la migration marquent les trois colonnes TEXT et « chiffré »", () => {
    const corps = modele("TeamMemberDemandeAppel");
    for (const [champ, col] of [
      ["personneJointe", "personne_jointe"],
      ["note", "note"],
      ["controleMotif", "controle_motif"],
    ] as const) {
      expect(doc(corps, champ), champ).toMatch(/Chiffr/);
      expect(sql, col).toMatch(new RegExp(`"${col}" TEXT[,\\s]`));
    }
    expect(schema).toMatch(/\/\/\/ rgpd: dossier-client[^\n]*CHIFFRÉS/);
  });
});

// ───────────────────────── (c) identifiants, jamais un nom ─────────────────────────
describe("(c) saisi_par, controle_par, campagne_exclue_par : des identifiants, jamais un nom", () => {
  const colonnes = [
    ["TeamMemberDemandeAppel", "saisiPar", "saisi_par"],
    ["TeamMemberDemandeAppel", "controlePar", "controle_par"],
    ["TeamMemberDemande", "campagneExcluePar", "campagne_exclue_par"],
  ] as const;

  it("le schéma les déclare en texte court nullable (VarChar(64)) et dit « identifiant … jamais un nom »", () => {
    for (const [m, champ, col] of colonnes) {
      const corps = modele(m);
      const l = corps.split("\n").find((x) => new RegExp(`^\\s+${champ}\\s`).test(x))!;
      expect(l, champ).toMatch(
        new RegExp(`String\\?\\s+@map\\("${col}"\\)\\s+@db\\.VarChar\\(64\\)`),
      );
      expect(doc(corps, champ), champ).toMatch(/Identifiant d'administrateur, jamais un nom/);
    }
  });

  it("la migration les crée en VARCHAR(64) nullable, sans défaut", () => {
    expect(sql).toMatch(/"saisi_par" VARCHAR\(64\),/);
    expect(sql).toMatch(/"controle_par" VARCHAR\(64\),/);
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS "campagne_exclue_par" VARCHAR\(64\);/);
  });

  it("aucun écrivain n'y met un nom, un e-mail ou un libellé d'affichage", () => {
    const interdit = /\b(?:name|nom|prenom|fullName|displayName|label|email|mail)\b/i;
    const fautifs: string[] = [];
    for (const f of fichiersSource()) {
      const t = sansCommentaires(lire(f));
      for (const l of t.split("\n")) {
        const m = l.match(/\b(saisiPar|controlePar|campagneExcluePar)\s*:\s*(.+?),?\s*$/);
        if (!m) continue;
        const valeur = m[2]!;
        if (/^(?:null|undefined)$/.test(valeur)) continue;
        if (interdit.test(valeur)) fautifs.push(`${f} : ${l.trim()}`);
      }
    }
    expect(fautifs).toEqual([]);
  });

  it("l'effacement remet `campagne_exclue_par` à NULL (pas de nom conservé), par `updateMany`", () => {
    const t = sansCommentaires(lire("src/lib/rgpd-erase.ts"));
    expect(t).toMatch(/campagneExcluePar:\s*null/);
  });

  it("l'export client ne rend jamais `saisi_par`, `controle_*` ni `campagne_exclue_par`", () => {
    const t = sansCommentaires(lire("src/server/equipe/demandes/export-client.ts"));
    for (const interdite of ["controlePar", "controleMotif", "controleAt", "campagneExcluePar"])
      expect(t, interdite).not.toMatch(new RegExp(`\\b${interdite}\\b`));
    // `saisiPar` n'y sert qu'à décider d'une retenue (filtre/booléen), jamais à être rendu.
    for (const l of t.split("\n"))
      if (/saisiPar/.test(l)) expect(l, l).not.toMatch(/saisiPar\s*:\s*\w+\.saisiPar\s*,?\s*$/);
  });
});

// ───────────────────────── (d) registres RGPD ─────────────────────────
describe("(d) appel_contact_id et campagne_exclue_par figurent dans les registres RGPD", () => {
  const fiche = lire("docs/rgpd/demandes-garde.md");
  /** Une colonne est couverte si la fiche la nomme, ou si un motif `préfixe_*` la couvre. */
  const couverteParLaFiche = (col: string): boolean => {
    if (fiche.includes(col)) return true;
    return [...fiche.matchAll(/`(\w+_)\*`/g)].some((m) => col.startsWith(m[1]!));
  };

  it("la fiche du registre cite la table et couvre les deux colonnes (nom ou préfixe `appel_*` / `campagne_exclue_*`)", () => {
    expect(fiche).toContain("team_member_demande_appels");
    expect(fiche).toContain("team_member_demandes");
    expect(couverteParLaFiche("appel_contact_id")).toBe(true);
    expect(couverteParLaFiche("campagne_exclue_par")).toBe(true);
  });

  it("le schéma les porte avec la mention d'un identifiant sans clé étrangère, dans un modèle annoté `/// rgpd:` ou nommé par la fiche", () => {
    const d = modele("TeamMemberDemande");
    expect(d).toMatch(/appelContactId\s+String\?\s+@map\("appel_contact_id"\)\s+@db\.Uuid/);
    expect(doc(d, "appelContactId")).toMatch(/Identifiant du contact joint \(sans clé étrangère\)/);
    expect(d).not.toMatch(/appelContactId[^\n]*@relation/);
    // Le modèle du journal, lui, est annoté `rgpd: dossier-client` (registre lu par les gardes de dossier).
    const annoteAvant = schema.slice(0, schema.indexOf("model TeamMemberDemandeAppel {"));
    expect(annoteAvant.trimEnd().split("\n").slice(-6).join("\n")).toContain(
      "/// rgpd: dossier-client",
    );
  });

  it("l'effacement du client met l'exclusion de campagne à l'écart avec `campagne_exclue_par` à NULL (registre d'effacement)", () => {
    const t = lire("src/lib/rgpd-erase.ts");
    expect(t).toMatch(/campagneExclueMotif:\s*"effacement"/);
    expect(t).toMatch(/campagneExcluePar:\s*null/);
  });

  it("aucun autre registre de colonnes n'oublie l'une des deux : les modules d'export et d'effacement ne la rendent pas en clair", () => {
    for (const f of [
      "src/server/equipe/demandes/export-client.ts",
      "src/lib/rgpd-reseau-apporteur.ts",
    ]) {
      const t = sansCommentaires(lire(f));
      expect(t, f).not.toMatch(/\bcampagneExcluePar\s*:\s*\w+\.campagneExcluePar\b/);
    }
  });
});
