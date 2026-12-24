/**
 * Conservation des mesures techniques du pilotage (P-mesure-7). Politique écrite :
 * `docs/runbooks/R41-series-datees-et-conservation.md`.
 *
 * Trois sources : `robot_ia_jours`, `gsc_inspection_enrichi`, `seo_series_jour`. Aucune ne porte de
 * donnée de personne ; aucune autre table n'est touchée ici.
 *
 * Règle : un mois de détail n'est supprimé que s'il est ENTIÈREMENT plus vieux que la conservation,
 * et seulement après que son cumul a été calculé, écrit, relu et vérifié DANS LA MÊME transaction.
 * Un mois marqué purgé (`purge_le`) est scellé : son cumul n'est plus jamais réécrit.
 *
 * Interrupteurs, tous ÉTEINTS par défaut (`"true"` exact) :
 *  - `SEO_SERIES_DATEES_ENABLED` : cumule les mois finis (n'efface rien) ;
 *  - `SEO_CONSERVATION_PURGE_ENABLED` : supprime le détail ancien ;
 *  - `SEO_CONSERVATION_A_BLANC_ENABLED` : compte ce qui serait supprimé, n'efface rien
 *    (l'emporte sur la purge).
 */
import type { Prisma, PrismaClient } from "../../../../prisma/generated/client";
import { TYPE_AUCUN } from "../inspection/enrichis";
import { estTableAbsente } from "../interrupteur";
import { seriesDateesActives } from "./ecrire";

type Env = Readonly<Record<string, string | undefined>>;

export const CONSERVATION_DETAIL_JOURS = 400;
const LOT_LECTURE = 5000;
/** Un cumul calculé moins de 7 jours après la fin du mois est recalculé : des jours sont encore relus. */
const STABILISATION_MS = 7 * 86_400_000;
export const SERIES_CONSERVEES = [
  "sources-site",
  "hote",
  "images",
  "coherence-plan",
  "tendances-indexation",
] as const;

type Tables = Pick<
  PrismaClient,
  "robotIaJour" | "gscInspectionEnrichi" | "seoSerieJour" | "seoSerieMois"
>;
export type BaseConservation = Tables & Pick<PrismaClient, "$transaction">;

export interface Bornes {
  readonly gte: Date;
  readonly lt: Date;
}

interface Cumul {
  readonly nbLignes: number;
  readonly valeur: Prisma.InputJsonObject;
}

interface Source {
  readonly cle: string;
  premier(db: Tables): Promise<Date | null>;
  compter(db: Tables, bornes: Bornes): Promise<number>;
  cumuler(db: Tables, bornes: Bornes): Promise<Cumul>;
  supprimer(db: Tables, bornes: Bornes): Promise<number>;
}

const enJour = (d: Date): string => d.toISOString().slice(0, 10);

/**
 * L'UNIQUE suppression de la conservation. Liste FERMÉE de tables techniques : y ajouter une table
 * qui porte une donnée de personne est interdit.
 */
async function supprimerDetail(
  db: Tables,
  table: "robotIaJour" | "gscInspectionEnrichi" | "seoSerieJour",
  where: object,
): Promise<number> {
  const t = db[table] as unknown as {
    deleteMany(a: { where: object }): Promise<{ count: number }>;
  };
  return (await t.deleteMany({ where })).count;
}

/** Lecture par lots d'identifiants : la mémoire reste bornée sur un mois chargé. */
async function parLots<L extends { id: number }>(
  lire: (cursor: number | null) => Promise<readonly L[]>,
  traiter: (l: L) => void,
): Promise<number> {
  let curseur: number | null = null;
  let total = 0;
  for (;;) {
    const lot: readonly L[] = await lire(curseur);
    for (const l of lot) traiter(l);
    total += lot.length;
    if (lot.length < LOT_LECTURE) return total;
    curseur = lot[lot.length - 1]!.id;
  }
}

const page = (curseur: number | null) => ({
  orderBy: { id: "asc" as const },
  take: LOT_LECTURE,
  ...(curseur === null ? {} : { cursor: { id: curseur }, skip: 1 }),
});

const ROBOTS: Source = {
  cle: "robots-ia",
  premier: async (db) =>
    (await db.robotIaJour.findFirst({ orderBy: { date: "asc" }, select: { date: true } }))?.date ??
    null,
  compter: (db, date) => db.robotIaJour.count({ where: { date } }),
  async cumuler(db, date) {
    const parCle = new Map<
      string,
      { robot: string; famille: string; familleChemin: string; nombre: number }
    >();
    const jours = new Set<string>();
    let total = 0;
    const nbLignes = await parLots(
      (c) => db.robotIaJour.findMany({ where: { date }, ...page(c) }),
      (l) => {
        const k = `${l.robot}|${l.famille}|${l.familleChemin}`;
        const e = parCle.get(k) ?? {
          robot: l.robot,
          famille: l.famille,
          familleChemin: l.familleChemin,
          nombre: 0,
        };
        parCle.set(k, { ...e, nombre: e.nombre + l.nombre });
        total += l.nombre;
        jours.add(enJour(l.date));
      },
    );
    // Contrôle indépendant : la somme calculée par la base.
    const somme = await db.robotIaJour.aggregate({ where: { date }, _sum: { nombre: true } });
    if ((somme._sum.nombre ?? 0) !== total) throw new Error("cumul_incoherent");
    return { nbLignes, valeur: { jours: jours.size, total, lignes: [...parCle.values()] } };
  },
  supprimer: (db, date) => supprimerDetail(db, "robotIaJour", { date }),
};

type TotalType = {
  pages: number;
  elements: number;
  valides: number;
  erreurs: number;
  avertissements: number;
};

/**
 * Un état (pas un flux) : le cumul garde la DERNIÈRE visite du mois de chaque page, tous types
 * confondus. Un type absent de cette visite a disparu, même s'il figurait à une visite précédente.
 */
const ENRICHIS: Source = {
  cle: "enrichis",
  premier: async (db) =>
    (await db.gscInspectionEnrichi.findFirst({ orderBy: { jour: "asc" }, select: { jour: true } }))
      ?.jour ?? null,
  compter: (db, jour) => db.gscInspectionEnrichi.count({ where: { jour } }),
  async cumuler(db, jour) {
    type Etat = Omit<TotalType, "pages"> & { type: string };
    const derniers = new Map<string, { jour: string; types: Etat[] }>();
    const jours = new Set<string>();
    const nbLignes = await parLots(
      (c) =>
        db.gscInspectionEnrichi.findMany({
          where: { jour },
          select: {
            id: true,
            chemin: true,
            jour: true,
            type: true,
            elements: true,
            valides: true,
            erreurs: true,
            avertissements: true,
          },
          ...page(c),
        }),
      (l) => {
        const j = enJour(l.jour);
        jours.add(j);
        let visite = derniers.get(l.chemin);
        if (visite && visite.jour > j) return;
        if (!visite || visite.jour < j) {
          visite = { jour: j, types: [] };
          derniers.set(l.chemin, visite);
        }
        // Une ligne à zéro dit « disparu », ou « aucun » : elle ne porte pas de type.
        if (l.elements === 0) return;
        visite.types.push({
          type: l.type,
          elements: l.elements,
          valides: l.valides,
          erreurs: l.erreurs,
          avertissements: l.avertissements,
        });
      },
    );
    const types: Record<string, TotalType> = {};
    const aucun: Etat = {
      type: TYPE_AUCUN,
      elements: 0,
      valides: 0,
      erreurs: 0,
      avertissements: 0,
    };
    for (const visite of derniers.values()) {
      for (const d of visite.types.length > 0 ? visite.types : [aucun]) {
        const t = types[d.type];
        types[d.type] = {
          pages: (t?.pages ?? 0) + 1,
          elements: (t?.elements ?? 0) + d.elements,
          valides: (t?.valides ?? 0) + d.valides,
          erreurs: (t?.erreurs ?? 0) + d.erreurs,
          avertissements: (t?.avertissements ?? 0) + d.avertissements,
        };
      }
    }
    return {
      nbLignes,
      valeur: { jours: jours.size, pages: derniers.size, types },
    };
  },
  supprimer: (db, jour) => supprimerDetail(db, "gscInspectionEnrichi", { jour }),
};

/** Séries datées : le cumul garde le dernier relevé du mois. */
function serie(cle: string): Source {
  return {
    cle: `serie:${cle}`,
    premier: async (db) =>
      (
        await db.seoSerieJour.findFirst({
          where: { cle },
          orderBy: { jour: "asc" },
          select: { jour: true },
        })
      )?.jour ?? null,
    compter: (db, jour) => db.seoSerieJour.count({ where: { cle, jour } }),
    async cumuler(db, jour) {
      let dernierJour = "";
      let dernier: Prisma.JsonValue = null;
      const nbLignes = await parLots(
        (c) => db.seoSerieJour.findMany({ where: { cle, jour }, ...page(c) }),
        (l) => {
          if (enJour(l.jour) < dernierJour) return;
          dernierJour = enJour(l.jour);
          dernier = l.valeur;
        },
      );
      return { nbLignes, valeur: { nbJours: nbLignes, dernierJour, dernier } };
    },
    supprimer: (db, jour) => supprimerDetail(db, "seoSerieJour", { cle, jour }),
  };
}

const SOURCES: readonly Source[] = [ROBOTS, ENRICHIS, ...SERIES_CONSERVEES.map(serie)];

/** JSON à clés triées : Postgres (`jsonb`) ne rend pas les clés dans l'ordre d'écriture. */
function stable(v: unknown): string {
  return JSON.stringify(v, (_, x: unknown) =>
    typeof x === "object" && x !== null && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)))
      : x,
  );
}

/** Écrit le cumul d'un mois, puis le RELIT et le compare au détail. Lève au moindre écart. */
async function ecrireCumulVerifie(
  db: Tables,
  source: Source,
  mois: Date,
  bornes: Bornes,
  maintenant: Date,
): Promise<number> {
  const { nbLignes, valeur } = await source.cumuler(db, bornes);
  // Détail parti depuis notre comptage (un autre passage a purgé) : ne rien écrire par-dessus.
  if (nbLignes === 0) throw new Error("mois_vide");
  const where = { cle_mois: { cle: source.cle, mois } };
  const donnees = { valeur, nbLignes, calculeLe: maintenant };
  await db.seoSerieMois.upsert({
    where,
    create: { cle: source.cle, mois, ...donnees },
    update: donnees,
  });
  const relu = await db.seoSerieMois.findUnique({ where });
  if (
    !relu ||
    // L'écriture a pris le verrou de la ligne : si un autre passage l'a scellée, on annule tout.
    relu.purgeLe !== null ||
    relu.nbLignes !== (await source.compter(db, bornes)) ||
    stable(relu.valeur) !== stable(valeur)
  ) {
    throw new Error("cumul_non_verifie");
  }
  return nbLignes;
}

export type ModeConservation = "eteinte" | "a_blanc" | "reelle";

export type IssueConservation =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly mode: ModeConservation;
      readonly cumules: number;
      readonly purgeables: number;
      readonly supprimees: number;
      /** Mois scellés où du détail est réapparu : laissé en place, jamais cumulé par-dessus. */
      readonly anomalies: number;
      readonly erreurs: number;
    };

export async function tacheConservation(deps: {
  readonly prisma: BaseConservation;
  readonly env?: Env;
  readonly maintenant?: () => Date;
}): Promise<IssueConservation> {
  const env = deps.env ?? process.env;
  const series = seriesDateesActives(env);
  const mode: ModeConservation =
    env["SEO_CONSERVATION_A_BLANC_ENABLED"] === "true"
      ? "a_blanc"
      : env["SEO_CONSERVATION_PURGE_ENABLED"] === "true"
        ? "reelle"
        : "eteinte";
  if (!series && mode === "eteinte") return { issue: "saute", motif: "conservation_eteinte" };

  const { prisma } = deps;
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const aujourdhui = Date.parse(`${enJour(maintenant)}T00:00:00Z`);
  const coupure = new Date(aujourdhui - CONSERVATION_DETAIL_JOURS * 86_400_000);
  const moisCourant = new Date(`${enJour(maintenant).slice(0, 7)}-01T00:00:00Z`);
  const bilan = { cumules: 0, purgeables: 0, supprimees: 0, anomalies: 0, erreurs: 0 };

  for (const source of SOURCES) {
    const premier = await source.premier(prisma);
    if (!premier) continue;
    let mois = new Date(`${enJour(premier).slice(0, 7)}-01T00:00:00Z`);
    for (; mois < moisCourant; mois = moisSuivant(mois)) {
      const bornes = { gte: mois, lt: moisSuivant(mois) };
      // Purgeable : le mois ENTIER est plus vieux que la conservation.
      const ancien = bornes.lt <= coupure;
      try {
        const lignes = await source.compter(prisma, bornes);
        if (lignes === 0) continue;
        const existant = await prisma.seoSerieMois.findUnique({
          where: { cle_mois: { cle: source.cle, mois } },
        });
        if (existant?.purgeLe) {
          bilan.anomalies += 1;
          continue;
        }
        if (ancien) bilan.purgeables += lignes;
        if (ancien && mode === "reelle") {
          bilan.supprimees += await prisma.$transaction(
            async (tx) => {
              const attendu = await ecrireCumulVerifie(tx, source, mois, bornes, maintenant);
              const supprimees = await source.supprimer(tx, bornes);
              // Une ligne arrivée entre le cumul et la suppression : tout est annulé.
              if (supprimees !== attendu) throw new Error("suppression_differente_du_cumul");
              await tx.seoSerieMois.update({
                where: { cle_mois: { cle: source.cle, mois } },
                data: { purgeLe: maintenant },
              });
              return supprimees;
            },
            { timeout: 120_000, maxWait: 30_000 },
          );
          bilan.cumules += 1;
        } else if (
          series &&
          (existant?.nbLignes !== lignes ||
            existant.calculeLe.getTime() < bornes.lt.getTime() + STABILISATION_MS)
        ) {
          await prisma.$transaction(
            (tx) => ecrireCumulVerifie(tx, source, mois, bornes, maintenant),
            { timeout: 120_000, maxWait: 30_000 },
          );
          bilan.cumules += 1;
        }
      } catch (e) {
        if (estTableAbsente(e)) throw e;
        bilan.erreurs += 1;
      }
    }
  }
  return { issue: "fait", mode, ...bilan };
}

function moisSuivant(m: Date): Date {
  return new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1));
}
