/**
 * INVENTAIRE DES COLONNES CHIFFRÉES (#2464, PR-2 de la rotation de `PII_ENCRYPTION_KEY`). LECTURE SEULE.
 * Procédure : docs/runbooks/R30-rotation-cle-pii.md (blocage 1).
 *
 * Usage (depuis un clone du dépôt, avec `DATABASE_URL` ; aucune clé de chiffrement n'est nécessaire) :
 *   pnpm tsx scripts/securite/inventaire-colonnes-chiffrees.ts
 *
 * Parcourt TOUTES les colonnes texte (`text`, `varchar`, `citext`), JSON (`json`, `jsonb`) et binaires (`bytea`) du
 * schéma `public` et, pour chacune, COMPTE :
 *   - les valeurs qui COMMENCENT par `enc:v1:` ou `enc:v2:` ;
 *   - celles qui les CONTIENNENT (chiffré niché dans un JSON, ou dans un texte) ;
 *   - les binaires qui commencent par l'en-tête `AXB1`.
 * Puis compare au registre (`src/lib/pii-colonnes-chiffrees.ts`) : une colonne qui porte du chiffré sans figurer au
 * registre fait SORTIR EN ERREUR (code 1). Ce n'est PAS l'inverse : une colonne du registre sans trace en base (table
 * vide) n'est qu'un avertissement.
 *
 * Ne lit ni n'affiche JAMAIS une valeur : seulement des noms de tables, de colonnes et des comptes. Une seule
 * instruction `SELECT count(*)` par colonne, aucune écriture.
 *
 * ⚠️ Limite connue : pour une colonne JSON déjà au registre, on ne vérifie pas le CHEMIN du chiffré (une colonne
 * connue qui porterait aussi un chiffré ailleurs dans son JSON ne serait pas signalée). TODO PR-3 si besoin.
 */
import {
  CAS_SPECIAUX,
  COLONNES_CHIFFREES,
  type ColonneChiffree,
} from "@/lib/pii-colonnes-chiffrees";

type EntreeConnue = Partial<ColonneChiffree> & Pick<ColonneChiffree, "modele" | "champ">;

/** Registre + colonnes des cas spéciaux : connues, donc pas « absentes » (elles restent non couvertes). */
const CONNUES: ReadonlyArray<{ modele: string; champ: string }> = [
  ...COLONNES_CHIFFREES,
  ...CAS_SPECIAUX.filter((c) => c.genre !== "r2").map((c) => {
    const [modele = "", champ = ""] = c.nom.split(".");
    return { modele, champ };
  }),
];

export type TypeColonne = "texte" | "json" | "octets";

export interface ColonneSql {
  table: string;
  colonne: string;
  type: TypeColonne;
}

export interface ComptageColonne extends ColonneSql {
  lignes: number;
  /** Commencent par `enc:v1:`. */
  v1: number;
  /** Commencent par `enc:v2:`. */
  v2: number;
  /** Contiennent `enc:v1:` ou `enc:v2:` (n'importe où). */
  contient: number;
  /** Binaires commençant par `AXB1`. */
  axb1: number;
}

/** Le sous-ensemble de Prisma dont le script a besoin. */
export interface ClientInventaire {
  $queryRawUnsafe<T = unknown>(sql: string): Promise<T>;
}

/** Le sous-ensemble de `Prisma.dmmf.datamodel.models` dont on a besoin. */
export interface ModeleDmmf {
  readonly name: string;
  readonly dbName?: string | null;
  readonly fields: ReadonlyArray<{ readonly name: string; readonly dbName?: string | null }>;
}

export interface RapportInventaire {
  comptages: ComptageColonne[];
  /** `table.colonne` portant du chiffré SANS figurer au registre : l'inventaire échoue. */
  absentes: string[];
  /** `table.colonne` du registre sans trace de chiffré en base (information seulement). */
  sansTrace: string[];
  /** Entrées du registre qui ne correspondent à aucun modèle/champ du schéma (registre périmé). */
  inconnues: string[];
}

const PREFIXE_V1 = "enc:v1:";
const PREFIXE_V2 = "enc:v2:";

/** Entre guillemets doubles (les noms viennent d'`information_schema`, mais on échappe quand même). */
export function ident(nom: string): string {
  return `"${nom.replace(/"/g, '""')}"`;
}

export function typeDe(dataType: string, udtName: string): TypeColonne | null {
  if (dataType === "bytea") return "octets";
  if (dataType === "json" || dataType === "jsonb") return "json";
  if (
    dataType === "text" ||
    dataType === "character varying" ||
    dataType === "character" ||
    udtName === "citext"
  ) {
    return "texte";
  }
  return null;
}

/** La requête de comptage d'une colonne : des `count(*)` seulement, jamais une valeur. */
export function requeteComptage(c: ColonneSql): string {
  const t = ident(c.table);
  const col = ident(c.colonne);
  if (c.type === "octets") {
    return (
      `SELECT count(*) AS lignes, 0 AS v1, 0 AS v2, 0 AS contient, ` +
      `count(*) FILTER (WHERE substring(${col} from 1 for 4) = decode('41584231', 'hex')) AS axb1 FROM ${t}`
    );
  }
  const texte = `${col}::text`;
  return (
    `SELECT count(*) AS lignes, ` +
    `count(*) FILTER (WHERE left(${texte}, ${PREFIXE_V1.length}) = '${PREFIXE_V1}') AS v1, ` +
    `count(*) FILTER (WHERE left(${texte}, ${PREFIXE_V2.length}) = '${PREFIXE_V2}') AS v2, ` +
    `count(*) FILTER (WHERE position('${PREFIXE_V1}' in ${texte}) > 0 ` +
    `OR position('${PREFIXE_V2}' in ${texte}) > 0) AS contient, 0 AS axb1 FROM ${t}`
  );
}

export const REQUETE_COLONNES =
  `SELECT c.table_name AS table_name, c.column_name AS column_name, c.data_type AS data_type, c.udt_name AS udt_name ` +
  `FROM information_schema.columns c ` +
  `JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name ` +
  `WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE' AND c.table_name <> '_prisma_migrations' ` +
  `ORDER BY c.table_name, c.ordinal_position`;

const enMajuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Noms SQL (`table.colonne`) des entrées du registre, déduits du schéma Prisma (`@@map`, `@map`). Une entrée qui ne
 * retombe sur aucun modèle ou champ est rendue dans `inconnues` : le registre est périmé, on ne devine pas.
 */
export function nomsSqlDuRegistre(
  modeles: readonly ModeleDmmf[],
  registre: ReadonlyArray<EntreeConnue> = CONNUES,
): { sql: Set<string>; inconnues: string[] } {
  const sql = new Set<string>();
  const inconnues: string[] = [];
  for (const entree of registre) {
    const modele = modeles.find((m) => m.name === enMajuscule(entree.modele));
    const champ = modele?.fields.find((f) => f.name === entree.champ);
    if (!modele || !champ) {
      inconnues.push(`${entree.modele}.${entree.champ}`);
      continue;
    }
    sql.add(`${modele.dbName ?? modele.name}.${champ.dbName ?? champ.name}`);
  }
  return { sql, inconnues };
}

const nombre = (v: unknown): number => (typeof v === "bigint" ? Number(v) : Number(v ?? 0));

export async function inventaireColonnesChiffrees(opts: {
  client: ClientInventaire;
  modeles: readonly ModeleDmmf[];
  registre?: ReadonlyArray<EntreeConnue>;
  journal?: (ligne: string) => void;
}): Promise<RapportInventaire> {
  const journal = opts.journal ?? (() => undefined);
  const { sql: connues, inconnues } = nomsSqlDuRegistre(opts.modeles, opts.registre);

  const colonnes =
    await opts.client.$queryRawUnsafe<
      Array<{ table_name: string; column_name: string; data_type: string; udt_name: string }>
    >(REQUETE_COLONNES);

  const rapport: RapportInventaire = { comptages: [], absentes: [], sansTrace: [], inconnues };
  const avecTrace = new Set<string>();

  for (const c of colonnes) {
    const type = typeDe(c.data_type, c.udt_name);
    if (type === null) continue;
    const cible: ColonneSql = { table: c.table_name, colonne: c.column_name, type };
    const lignes = await opts.client.$queryRawUnsafe<
      Array<Record<"lignes" | "v1" | "v2" | "contient" | "axb1", unknown>>
    >(requeteComptage(cible));
    const r = lignes[0];
    const comptage: ComptageColonne = {
      ...cible,
      lignes: nombre(r?.lignes),
      v1: nombre(r?.v1),
      v2: nombre(r?.v2),
      contient: nombre(r?.contient),
      axb1: nombre(r?.axb1),
    };
    if (comptage.v1 + comptage.v2 + comptage.contient + comptage.axb1 === 0) continue;

    const nom = `${comptage.table}.${comptage.colonne}`;
    avecTrace.add(nom);
    rapport.comptages.push(comptage);
    const auRegistre = connues.has(nom);
    if (!auRegistre) rapport.absentes.push(nom);
    journal(
      `${nom} [${comptage.type}] : lignes=${comptage.lignes} v1=${comptage.v1} v2=${comptage.v2} ` +
        `contient=${comptage.contient} axb1=${comptage.axb1} ${auRegistre ? "registre" : "ABSENTE DU REGISTRE"}`,
    );
  }

  rapport.sansTrace = [...connues].filter((nom) => !avecTrace.has(nom)).sort();
  return rapport;
}

async function principal(): Promise<void> {
  const { prisma } = await import("@/lib/prisma");
  const { Prisma } = await import("../../prisma/generated/client");
  console.log("MODE : INVENTAIRE (lecture seule ; seuls des noms et des comptes sortent)");
  const rapport = await inventaireColonnesChiffrees({
    client: prisma as unknown as ClientInventaire,
    modeles: Prisma.dmmf.datamodel.models as unknown as readonly ModeleDmmf[],
    journal: (l) => console.log(l),
  });
  for (const nom of rapport.sansTrace)
    console.log(`AVERTISSEMENT registre sans trace en base : ${nom}`);
  for (const nom of rapport.inconnues)
    console.log(`ERREUR entrée du registre inconnue du schéma : ${nom}`);
  for (const nom of rapport.absentes)
    console.log(`ERREUR colonne chiffrée absente du registre : ${nom}`);
  const echec = rapport.absentes.length + rapport.inconnues.length;
  console.log(
    echec === 0
      ? `Inventaire complet : ${rapport.comptages.length} colonne(s) chiffrée(s), toutes au registre.`
      : `Inventaire INCOMPLET : ${rapport.absentes.length} absente(s) du registre, ${rapport.inconnues.length} entrée(s) inconnue(s).`,
  );
  if (echec > 0) process.exitCode = 1;
}

if (process.argv[1]?.endsWith("inventaire-colonnes-chiffrees.ts")) {
  principal().then(
    () => process.exit(process.exitCode ?? 0),
    (e: unknown) => {
      // Ni `e.message` (une erreur Prisma peut citer des arguments) : le nom ou le code seulement.
      const code = (e as { code?: unknown } | null)?.code;
      console.error(
        "inventaire-colonnes-chiffrees : échec :",
        typeof code === "string" ? code : e instanceof Error ? e.name : "erreur",
      );
      process.exit(1);
    },
  );
}
