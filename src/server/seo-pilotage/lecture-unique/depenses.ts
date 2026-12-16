/**
 * SOURCE UNIQUE des dépenses (lot C4 du plan I, 2026-12-07) : toute somme lue dans `CostLedger`
 * passe par ce module, en DOLLARS (la colonne est `costUsd`). Avant : l'accueil de la génération
 * (« Coût 7 j »), l'écran des coûts, la charge des liens et d'autres refaisaient chacun leur
 * somme. Le test `source-unique-des-chiffres.spec.ts` échoue si une autre agrégation réapparaît.
 *
 * Lecture seule. Argent : ne jamais convertir ici (l'euro, s'il est affiché, est calculé plus haut,
 * jamais stocké). Les erreurs sont laissées à l'appelant : une panne n'est pas « 0 $ ».
 */
import { Prisma } from "../../../../prisma/generated/client";
import type { PrismaClient } from "../../../../prisma/generated/client";
import { lireEquipe } from "../ecran/equipe";
import { periodesDepenses, type PeriodesDepenses } from "./periodes-paris";
import { PLAFOND_MENSUEL_EQUIPE_USD, PLAFOND_PASSAGE_EQUIPE_USD } from "./plafonds-equipe";

export type LecteurDepenses = Pick<PrismaClient, "costLedger">;

export interface FiltreDepenses {
  /** Dépenses à partir de cet instant (inclus). */
  readonly depuis?: Date;
  /** Dépenses d'un seul travail de génération. */
  readonly jobId?: string;
}

function ou(f: FiltreDepenses): Prisma.CostLedgerWhereInput {
  return {
    ...(f.jobId === undefined ? {} : { jobId: f.jobId }),
    ...(f.depuis === undefined ? {} : { timestamp: { gte: f.depuis } }),
  };
}

/** Total en dollars. */
export async function lireDepensesUsd(
  db: LecteurDepenses,
  filtre: FiltreDepenses = {},
): Promise<number> {
  const r = await db.costLedger.aggregate({ _sum: { costUsd: true }, where: ou(filtre) });
  return r._sum.costUsd ? Number(r._sum.costUsd) : 0;
}

/**
 * Dollars dépensés depuis un instant, sur les seules lignes dont `jobId` est un job de
 * `content_gen_jobs` (le générateur de contenus : visio, Qualiopi, équipe textes et photo, qui
 * écrivent aussi dans le registre, ne comptent pas). Sert le plafond de dépense par jour du
 * générateur ; le début de journée (Paris) est calculé par l'appelant.
 */
export async function lireDepensesGenerateurDepuisUsd(
  db: LecteurDepensesBrut,
  depuis: Date,
): Promise<number> {
  const rows = await db.$queryRaw<
    Array<{ total: number | string | null }>
  >`SELECT COALESCE(SUM("costUsd"), 0)::float8 AS total
      FROM cost_ledger
      WHERE "timestamp" >= ${depuis}
        AND "jobId" IN (SELECT id FROM content_gen_jobs)`;
  return Number(rows[0]?.total ?? 0);
}

export interface DepenseFournisseur {
  readonly provider: string;
  readonly costUsd: number;
  readonly tokensInput: number;
  readonly tokensOutput: number;
}

/** Dépenses par fournisseur depuis un instant. */
export async function lireDepensesParFournisseur(
  db: LecteurDepenses,
  depuis: Date,
): Promise<DepenseFournisseur[]> {
  const lignes = await db.costLedger.groupBy({
    by: ["provider"],
    _sum: { costUsd: true, tokensInput: true, tokensOutput: true },
    where: ou({ depuis }),
  });
  return lignes.map((p) => ({
    provider: p.provider,
    costUsd: p._sum.costUsd ? Number(p._sum.costUsd) : 0,
    tokensInput: p._sum.tokensInput ?? 0,
    tokensOutput: p._sum.tokensOutput ?? 0,
  }));
}

// ───────────────────────── C8a : dépenses par poste, 7 j / semaine ISO / mois (Paris) ─────────

/**
 * Montants en DIX-MILLIÈMES DE DOLLAR, entiers : la colonne `costUsd` est `Decimal(10,4)`, donc
 * toute somme est exacte en entiers. Les sommes (total = Σ postes = Σ fournisseurs) se font en
 * entiers ; l'arrondi n'a lieu qu'à l'affichage (`formaterDollars` : au cent, moitié vers le haut).
 */
export type Unites = number;

export const POSTES = [
  { cle: "visio", libelle: "Enregistrement des visios" },
  { cle: "panel_ia", libelle: "Panel de citations par les IA" },
  { cle: "pilotage", libelle: "Pilotage SEO (propositions)" },
  { cle: "equipe_maj", libelle: "Mises à jour d'articles (équipe)" },
  { cle: "equipe_fiches", libelle: "Fiches des collaborateurs (équipe)" },
  { cle: "generation", libelle: "Génération de contenus" },
  { cle: "autres", libelle: "Autres" },
] as const;
export type ClePoste = (typeof POSTES)[number]["cle"];

export interface MontantsPeriodes {
  readonly sept: Unites;
  readonly semaine: Unites;
  readonly mois: Unites;
}

export interface LignePoste extends MontantsPeriodes {
  readonly cle: ClePoste;
  readonly libelle: string;
  /** Lignes du mois avec des jetons mais 0 $ : prix inconnu du modèle → montant PEUT être sous-estimé. */
  readonly lignesSansPrix: number;
}

export interface LigneFournisseur extends MontantsPeriodes {
  readonly provider: string;
}

export interface DepensesJournal {
  readonly periodes: PeriodesDepenses;
  /** Les 7 postes, toujours présents (0 = vraiment rien, la lecture a réussi). */
  readonly postes: ReadonlyArray<LignePoste>;
  /** Σ des postes. Jamais recalculé ailleurs. */
  readonly total: MontantsPeriodes;
  /** Σ des fournisseurs = total (invariant testé). */
  readonly parFournisseur: ReadonlyArray<LigneFournisseur>;
  readonly lignesSansPrix: number;
}

/** Ligne brute rendue par la requête : un poste × un fournisseur. */
export interface LigneBruteDepenses {
  readonly poste: string;
  readonly provider: string;
  readonly sept: string | number | bigint | null;
  readonly semaine: string | number | bigint | null;
  readonly mois: string | number | bigint | null;
  readonly sansPrix: string | number | bigint | null;
}

const entier = (v: string | number | bigint | null): number => {
  if (v === null || v === undefined) return 0;
  const n = typeof v === "bigint" ? Number(v) : Number(v);
  return Number.isFinite(n) ? Math.round(n) : 0;
};

const CLES = new Set<string>(POSTES.map((p) => p.cle));

/** Pure : assemble les lignes brutes. Un poste inconnu retombe dans « autres » (rien ne se perd). */
export function assemblerDepensesJournal(
  lignes: ReadonlyArray<LigneBruteDepenses>,
  periodes: PeriodesDepenses,
): DepensesJournal {
  const postes = new Map<ClePoste, { sept: number; semaine: number; mois: number; sp: number }>(
    POSTES.map((p) => [p.cle, { sept: 0, semaine: 0, mois: 0, sp: 0 }]),
  );
  const fournisseurs = new Map<string, { sept: number; semaine: number; mois: number }>();
  for (const l of lignes) {
    const cle = (CLES.has(l.poste) ? l.poste : "autres") as ClePoste;
    const a = postes.get(cle)!;
    const sept = entier(l.sept);
    const semaine = entier(l.semaine);
    const mois = entier(l.mois);
    a.sept += sept;
    a.semaine += semaine;
    a.mois += mois;
    a.sp += entier(l.sansPrix);
    const f = fournisseurs.get(l.provider) ?? { sept: 0, semaine: 0, mois: 0 };
    f.sept += sept;
    f.semaine += semaine;
    f.mois += mois;
    fournisseurs.set(l.provider, f);
  }
  const listePostes: LignePoste[] = POSTES.map((p) => {
    const a = postes.get(p.cle)!;
    return {
      cle: p.cle,
      libelle: p.libelle,
      sept: a.sept,
      semaine: a.semaine,
      mois: a.mois,
      lignesSansPrix: a.sp,
    };
  });
  return {
    periodes,
    postes: listePostes,
    total: {
      sept: listePostes.reduce((t, p) => t + p.sept, 0),
      semaine: listePostes.reduce((t, p) => t + p.semaine, 0),
      mois: listePostes.reduce((t, p) => t + p.mois, 0),
    },
    parFournisseur: [...fournisseurs]
      .map(([provider, m]) => ({ provider, ...m }))
      .sort((x, y) => x.provider.localeCompare(y.provider)),
    lignesSansPrix: listePostes.reduce((t, p) => t + p.lignesSansPrix, 0),
  };
}

export type LecteurDepensesBrut = Pick<PrismaClient, "$queryRaw">;

/**
 * UNE requête groupée (poste × fournisseur), trois périodes en `FILTER`. Le poste se déduit de
 * l'identifiant de la tâche (`visio-…`), du job porteur (clé `porteur:<origine>:…`, charge
 * `poste`) ou du rôle ; une ligne rattachée à un vrai job de génération = « generation ».
 * Seules les lignes depuis la plus ancienne des trois bornes sont lues (au plus ~38 jours).
 */
export async function lireDepensesJournal(
  db: LecteurDepensesBrut,
  maintenant: Date = new Date(),
): Promise<DepensesJournal> {
  const p = periodesDepenses(maintenant);
  const plusAncienne = new Date(
    Math.min(p.depuis7j.getTime(), p.debutSemaine.getTime(), p.debutMois.getTime()),
  );
  const lignes = await db.$queryRaw<LigneBruteDepenses[]>(Prisma.sql`
    SELECT
      CASE
        WHEN cl."jobId" LIKE 'visio-%' THEN 'visio'
        WHEN j."inputPayload"->>'poste' = 'panel_ia' THEN 'panel_ia'
        WHEN j."idempotencyKey" LIKE 'porteur:pilotage:%' THEN 'pilotage'
        WHEN j."idempotencyKey" LIKE 'porteur:equipe_maj:%' THEN 'equipe_maj'
        WHEN cl."role" = 'equipe_page' THEN 'equipe_fiches'
        WHEN j."id" IS NOT NULL AND j."idempotencyKey" NOT LIKE 'porteur:%' THEN 'generation'
        ELSE 'autres'
      END AS poste,
      cl."provider"::text AS provider,
      COALESCE(SUM(cl."costUsd" * 10000) FILTER (WHERE cl."timestamp" >= ${p.depuis7j}), 0)::bigint::text AS sept,
      COALESCE(SUM(cl."costUsd" * 10000) FILTER (WHERE cl."timestamp" >= ${p.debutSemaine}), 0)::bigint::text AS semaine,
      COALESCE(SUM(cl."costUsd" * 10000) FILTER (WHERE cl."timestamp" >= ${p.debutMois}), 0)::bigint::text AS mois,
      COUNT(*) FILTER (
        WHERE cl."timestamp" >= ${p.debutMois}
          AND cl."costUsd" = 0 AND (cl."tokensInput" > 0 OR cl."tokensOutput" > 0)
      )::text AS "sansPrix"
    FROM cost_ledger cl
    LEFT JOIN content_gen_jobs j ON j."id" = cl."jobId"
    WHERE cl."timestamp" >= ${plusAncienne}
    GROUP BY 1, 2
  `);
  return assemblerDepensesJournal(lignes, p);
}

// ───────────────────────── Équipe SEO : lue dans les rapports, jamais dans le journal ─────────

export interface SemaineEquipe {
  readonly semaine: string;
  /** `null` = au moins un rapport de la semaine ne donne pas son coût : incomplet, pas zéro. */
  readonly unites: Unites | null;
  readonly nbRapports: number;
}

export interface DepensesEquipe {
  readonly semaines: ReadonlyArray<SemaineEquipe>;
  /** Σ des rapports reçus depuis le 1er du mois (Paris) ; `null` si l'un d'eux n'a pas de coût. */
  readonly moisUnites: Unites | null;
  readonly plafondPassageUsd: number;
  readonly plafondMensuelUsd: number;
  /** Cumul consommé du verrou serveur : pas encore lisible (lot L2) → `null` = indisponible. */
  readonly restantMensuelUnites: null;
}

export function assemblerDepensesEquipe(
  rapports: ReadonlyArray<{ semaine: string; recuLe: string; coutUsd: number | null }>,
  debutMois: Date,
): DepensesEquipe {
  const parSemaine = new Map<string, { somme: number; connu: boolean; n: number }>();
  let mois = 0;
  let moisConnu = true;
  for (const r of rapports) {
    const a = parSemaine.get(r.semaine) ?? { somme: 0, connu: true, n: 0 };
    a.n += 1;
    const dansMois = Date.parse(r.recuLe) >= debutMois.getTime();
    if (r.coutUsd === null) {
      a.connu = false;
      if (dansMois) moisConnu = false;
    } else {
      const u = Math.round(r.coutUsd * 10000);
      a.somme += u;
      if (dansMois) mois += u;
    }
    parSemaine.set(r.semaine, a);
  }
  return {
    semaines: [...parSemaine]
      .map(([semaine, a]) => ({
        semaine,
        unites: a.connu ? a.somme : null,
        nbRapports: a.n,
      }))
      .sort((x, y) => y.semaine.localeCompare(x.semaine)),
    moisUnites: moisConnu ? mois : null,
    plafondPassageUsd: PLAFOND_PASSAGE_EQUIPE_USD,
    plafondMensuelUsd: PLAFOND_MENSUEL_EQUIPE_USD,
    restantMensuelUnites: null,
  };
}

export interface DepensesLues {
  /** `null` = journal illisible : « indisponible », jamais 0 $. */
  readonly journal: DepensesJournal | null;
  readonly equipe: DepensesEquipe | null;
}

/** Lecture d'affichage complète. Chaque bloc échoue seul : une panne n'est jamais « 0 $ ». */
export async function lireDepenses(
  db: LecteurDepensesBrut & Pick<PrismaClient, "contentGenConfig">,
  maintenant: Date = new Date(),
): Promise<DepensesLues> {
  const periodes = periodesDepenses(maintenant);
  const [journal, equipe] = await Promise.all([
    lireDepensesJournal(db, maintenant).catch(() => null),
    lireEquipe(db).then((e) =>
      e ? assemblerDepensesEquipe(e.rapports, periodes.debutMois) : null,
    ),
  ]);
  return { journal, equipe };
}

/** « 12,35 $ » : arrondi AU CENT, moitié vers le haut, depuis des dix-millièmes entiers. */
export function formaterDollars(unites: Unites): string {
  const negatif = unites < 0;
  const cents = Math.floor((Math.abs(unites) + 50) / 100);
  const txt = new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
  return `${negatif ? "−" : ""}${txt}\u00a0$`;
}
