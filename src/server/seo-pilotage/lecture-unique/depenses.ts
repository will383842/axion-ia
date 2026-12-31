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
import { lirePlafondsEquipe, type PlafondsEquipeUsd } from "./plafonds-equipe";

export type LecteurDepenses = Pick<PrismaClient, "costLedger">;

export interface FiltreDepenses {
  /** Dépenses à partir de cet instant (inclus). */
  readonly depuis?: Date;
  /** Dépenses d'un seul travail de génération. */
  readonly jobId?: string;
  /** Dépenses d'un seul rôle (colonne `role`). */
  readonly role?: string;
}

function ou(f: FiltreDepenses): Prisma.CostLedgerWhereInput {
  return {
    ...(f.jobId === undefined ? {} : { jobId: f.jobId }),
    ...(f.role === undefined ? {} : { role: f.role }),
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
 * P-mesure-10 : total d'une période [depuis, avant[. `null` si le registre n'a AUCUNE ligne sur la
 * période : « pas mesuré » n'est pas « zéro dépense ».
 */
export async function lireDepensesEntreUsd(
  db: LecteurDepenses,
  depuis: Date,
  avant: Date,
): Promise<number | null> {
  const r = await db.costLedger.aggregate({
    _sum: { costUsd: true },
    _count: { _all: true },
    where: { timestamp: { gte: depuis, lt: avant } },
  });
  return r._count._all > 0 ? Number(r._sum.costUsd ?? 0) : null;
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

export interface CoutJobRole {
  readonly jobId: string | null;
  readonly role: string | null;
  readonly costUsd: number;
}

/**
 * Lignes de coût (job × rôle) d'une fenêtre, rôle renseigné : la lecture des tableaux de la chaîne
 * éditoriale (suivi, analyse hebdomadaire). `avant` borne la fin (exclue) ; `limite` borne le nombre
 * de lignes lues (l'appelant demande une ligne de plus pour savoir qu'il y a troncature). Les
 * erreurs sont laissées à l'appelant : une panne n'est pas « 0 $ ».
 */
export async function lireCoutsParJobEtRole(
  db: LecteurDepenses,
  f: { readonly depuis: Date; readonly avant?: Date; readonly limite?: number },
): Promise<CoutJobRole[]> {
  const lignes = await db.costLedger.findMany({
    where: {
      timestamp: f.avant === undefined ? { gte: f.depuis } : { gte: f.depuis, lt: f.avant },
      role: { not: null },
    },
    select: { jobId: true, role: true, costUsd: true },
    ...(f.limite === undefined ? {} : { take: f.limite }),
  });
  return lignes.map((r) => ({ jobId: r.jobId, role: r.role, costUsd: Number(r.costUsd) }));
}

/** Dépenses d'un job de génération, par rôle (panneau de la chaîne). */
export async function lireDepensesParRoleDuJob(
  db: LecteurDepenses,
  jobId: string,
): Promise<Array<{ role: string; usd: number }>> {
  const lignes = await db.costLedger.groupBy({
    by: ["role"],
    where: { jobId, role: { not: null } },
    _sum: { costUsd: true },
  });
  return lignes.map((l) => ({ role: l.role ?? "(sans rôle)", usd: Number(l._sum.costUsd ?? 0) }));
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
  /** Ce mois-ci : quels fournisseurs et modèles ont des appels sans prix (rien n'est estimé). */
  readonly modelesSansPrix?: ReadonlyArray<ModeleSansPrix>;
}

export interface ModeleSansPrix {
  readonly provider: string;
  readonly model: string;
  readonly appels: number;
}

/** Ligne brute rendue par la requête : un poste × un fournisseur. */
export interface LigneBruteDepenses {
  readonly poste: string;
  readonly provider: string;
  readonly sept: string | number | bigint | null;
  readonly semaine: string | number | bigint | null;
  readonly mois: string | number | bigint | null;
  readonly sansPrix: string | number | bigint | null;
  readonly model?: string | null;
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
  const sansPrix = new Map<string, ModeleSansPrix>();
  for (const l of lignes) {
    const appels = entier(l.sansPrix);
    if (appels > 0) {
      const model = l.model || "modèle non noté";
      const k = `${l.provider}\u0000${model}`;
      sansPrix.set(k, {
        provider: l.provider,
        model,
        appels: (sansPrix.get(k)?.appels ?? 0) + appels,
      });
    }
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
    modelesSansPrix: [...sansPrix.values()].sort(
      (x, y) => y.appels - x.appels || x.model.localeCompare(y.model),
    ),
  };
}

export type LecteurDepensesBrut = Pick<PrismaClient, "$queryRaw">;

/**
 * UNE requête groupée (poste × fournisseur × modèle), trois périodes en `FILTER`. Le poste se déduit de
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
      cl."model" AS model,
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
    GROUP BY 1, 2, 3
  `);
  return assemblerDepensesJournal(lignes, p);
}

// ───────────────────────── Équipe d'agents : lue dans la table, rapports en information ──────

export interface SemaineEquipe {
  readonly semaine: string;
  /** `null` = au moins un rapport de la semaine ne donne pas son coût : incomplet, pas zéro. */
  readonly unites: Unites | null;
  readonly nbRapports: number;
}

/** Ce que disent les RAPPORTS de l'équipe : information seulement, jamais la source des plafonds. */
export interface RapportsEquipe {
  readonly semaines: ReadonlyArray<SemaineEquipe>;
  /** Σ des rapports reçus depuis le 1er du mois (Paris) ; `null` si l'un d'eux n'a pas de coût. */
  readonly moisUnites: Unites | null;
}

export function assemblerRapportsEquipe(
  rapports: ReadonlyArray<{ semaine: string; recuLe: string; coutUsd: number | null }>,
  debutMois: Date,
): RapportsEquipe {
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
  };
}

/** Ligne de `seo_equipe_depenses` telle que la requête la rend (montants en dix-millièmes). */
export interface LigneEquipeBrute {
  readonly id: string;
  readonly compte: string;
  readonly mode: string;
  readonly etat: string;
  readonly reserve: string | number | bigint | null;
  readonly cout: string | number | bigint | null;
  readonly coutDeclare: string | number | bigint | null;
  readonly coutRecalcule: string | number | bigint | null;
  readonly depassement: boolean | null;
  readonly alerte: string | null;
  readonly runId: string | null;
  readonly reserveLe: Date | string;
  readonly soldeLe: Date | string | null;
}

export interface LigneNonSoldee {
  readonly id: string;
  readonly compte: string;
  readonly runId: string | null;
  /** Comptée AU MAXIMUM (la réservation) tant qu'elle n'est pas soldée. */
  readonly reserveUnites: Unites;
  /** `null` = date de réservation illisible : l'âge n'est jamais inventé. */
  readonly ageHeures: number | null;
  /** Réservée ce mois-ci (ou date illisible) : seules celles-là coupent l'alerte « rapport et journal diffèrent ». */
  readonly dansMois: boolean;
}

export interface LigneDepassement {
  readonly compte: string;
  readonly runId: string | null;
  readonly unites: Unites;
  readonly depassUnites: Unites;
}

export interface CompteEquipe {
  readonly compte: string;
  readonly moisUnites: Unites;
  readonly passages: number;
}

export interface JournalEquipe {
  readonly jourUnites: Unites;
  readonly semaineUnites: Unites;
  readonly moisUnites: Unites;
  /** Plafond − consommé, jamais négatif. `null` = plafond non renseigné (rien n'en est déduit). */
  readonly restantJourUnites: Unites | null;
  readonly restantSemaineUnites: Unites | null;
  readonly restantMoisUnites: Unites | null;
  readonly dernierPassage: { readonly unites: Unites; readonly compte: string } | null;
  readonly nonSoldees: ReadonlyArray<LigneNonSoldee>;
  readonly depassements: ReadonlyArray<LigneDepassement>;
  /** Lignes du mois dont le coût déclaré et le coût recalculé diffèrent de plus de 5 %. */
  readonly aVerifier: number;
  readonly parCompte: ReadonlyArray<CompteEquipe>;
  /** Aucune ligne payante ce mois-ci (lecture réussie) : « aucun passage payé », pas « 0 $ ». */
  readonly aucunPassagePaye: boolean;
}

export interface DepensesEquipe {
  /** Plafonds lus dans l'environnement serveur ; `null` = non renseigné. */
  readonly plafondPassageUsd: number | null;
  readonly plafondJourUsd: number | null;
  readonly plafondSemaineUsd: number | null;
  readonly plafondMensuelUsd: number | null;
  /** `null` = table absente ou illisible : « indisponible », jamais 0 $. */
  readonly journal: JournalEquipe | null;
  /** `null` = rapports illisibles. */
  readonly rapports: RapportsEquipe | null;
  /** « rapport et journal diffèrent » : écart > 0,01 $ entre les deux totaux du mois. */
  readonly rapportDiffere: boolean;
}

const SEUIL_ECART_RELATIF = 0.05;
const ECART_RAPPORT_UNITES = 100; // 0,01 $

const horodatage = (v: Date | string): number => (v instanceof Date ? v.getTime() : Date.parse(v));

/** Pure : assemble les lignes de la table. Montant compté = coût réel s'il est connu, sinon réservation. */
export function assemblerJournalEquipe(
  lignes: ReadonlyArray<LigneEquipeBrute>,
  p: PeriodesDepenses,
  maintenant: Date,
  plafonds: PlafondsEquipeUsd = lirePlafondsEquipe(),
): JournalEquipe {
  let jour = 0;
  let semaine = 0;
  let mois = 0;
  let lignesMois = 0;
  let aVerifier = 0;
  const nonSoldees: LigneNonSoldee[] = [];
  const depassements: LigneDepassement[] = [];
  const comptes = new Map<string, { moisUnites: number; passages: number }>();
  let dernier: { t: number; unites: number; compte: string } | null = null;

  for (const l of lignes) {
    if (l.compte === "forfait") continue; // le forfait ne compte dans aucun plafond
    const reserve = entier(l.reserve);
    const connu = l.cout !== null && l.cout !== undefined;
    const compte_ = connu ? entier(l.cout) : reserve;
    const quand = horodatage(l.reserveLe);
    if (!Number.isFinite(quand)) {
      // Date illisible : une réservation non soldée ne disparaît jamais. Signalée ET comptée au
      // maximum dans le mois (le plus prudent) ; une ligne soldée sans date reste ignorée.
      if (l.etat === "reservee") {
        mois += compte_;
        lignesMois += 1;
        const c = comptes.get(l.compte) ?? { moisUnites: 0, passages: 0 };
        c.moisUnites += compte_;
        c.passages += 1;
        comptes.set(l.compte, c);
        nonSoldees.push({
          id: l.id,
          compte: l.compte,
          runId: l.runId,
          reserveUnites: reserve,
          ageHeures: null,
          dansMois: true,
        });
      }
      continue;
    }
    if (quand >= p.debutJour.getTime()) jour += compte_;
    if (quand >= p.debutSemaine.getTime()) semaine += compte_;
    if (quand >= p.debutMois.getTime()) {
      mois += compte_;
      lignesMois += 1;
      const c = comptes.get(l.compte) ?? { moisUnites: 0, passages: 0 };
      c.moisUnites += compte_;
      c.passages += 1;
      comptes.set(l.compte, c);
      const d = l.coutDeclare === null ? null : entier(l.coutDeclare);
      const r = l.coutRecalcule === null ? null : entier(l.coutRecalcule);
      if (d !== null && r !== null && Math.max(d, r) > 0) {
        if (Math.abs(d - r) / Math.max(d, r) > SEUIL_ECART_RELATIF) aVerifier += 1;
      }
    }
    if (l.etat === "reservee") {
      nonSoldees.push({
        id: l.id,
        compte: l.compte,
        runId: l.runId,
        reserveUnites: reserve,
        ageHeures: Math.max(0, Math.floor((maintenant.getTime() - quand) / 3_600_000)),
        dansMois: quand >= p.debutMois.getTime(),
      });
    } else if (l.soldeLe !== null && connu) {
      const t = horodatage(l.soldeLe);
      if (Number.isFinite(t) && (dernier === null || t > dernier.t)) {
        dernier = { t, unites: compte_, compte: l.compte };
      }
    }
    if (l.depassement === true && connu && compte_ > reserve) {
      depassements.push({
        compte: l.compte,
        runId: l.runId,
        unites: compte_,
        depassUnites: compte_ - reserve,
      });
    }
  }
  const restant = (plafondUsd: number | null, consomme: number) =>
    plafondUsd === null ? null : Math.max(0, Math.round(plafondUsd * 10000) - consomme);
  return {
    jourUnites: jour,
    semaineUnites: semaine,
    moisUnites: mois,
    restantJourUnites: restant(plafonds.jour, jour),
    restantSemaineUnites: restant(plafonds.semaine, semaine),
    restantMoisUnites: restant(plafonds.mensuel, mois),
    dernierPassage: dernier === null ? null : { unites: dernier.unites, compte: dernier.compte },
    nonSoldees,
    depassements,
    aVerifier,
    parCompte: [...comptes]
      .map(([compte, c]) => ({ compte, ...c }))
      .sort((a, b) => a.compte.localeCompare(b.compte)),
    aucunPassagePaye: lignesMois === 0,
  };
}

/**
 * Lecture de la table `seo_equipe_depenses` (posée par la migration de L6). Table absente
 * (déploiement en cours, migration pas passée) ou toute autre panne : `null` = « indisponible »,
 * jamais 0 $. Les lignes sont lues sur la plus ancienne des trois bornes (jour, semaine, mois), plus toute réservation non soldée, quel que soit son âge.
 */
/** Au-delà, la lecture est refusée (jamais de total tronqué). */
const LIMITE_LIGNES_EQUIPE = 2000;

export async function lireJournalEquipe(
  db: LecteurDepensesBrut,
  maintenant: Date = new Date(),
): Promise<JournalEquipe | null> {
  try {
    const p = periodesDepenses(maintenant);
    const bas = new Date(
      Math.min(p.debutJour.getTime(), p.debutSemaine.getTime(), p.debutMois.getTime()),
    );
    const lignes = await db.$queryRaw<LigneEquipeBrute[]>(Prisma.sql`
      SELECT
        id,
        compte,
        mode,
        etat,
        ROUND(reserve_usd * 10000)::bigint::text AS reserve,
        ROUND(cout_usd * 10000)::bigint::text AS cout,
        ROUND(cout_declare_usd * 10000)::bigint::text AS "coutDeclare",
        ROUND(cout_recalcule_usd * 10000)::bigint::text AS "coutRecalcule",
        depassement,
        alerte,
        run_id AS "runId",
        reserve_le AS "reserveLe",
        solde_le AS "soldeLe"
      FROM seo_equipe_depenses
      WHERE reserve_le >= ${bas} OR etat = 'reservee'
      ORDER BY reserve_le DESC
      LIMIT ${LIMITE_LIGNES_EQUIPE + 1}`);
    // Lecture coupée : les totaux seraient TROP BAS en silence → « indisponible », jamais un faux total.
    if (lignes.length > LIMITE_LIGNES_EQUIPE) {
      console.warn(
        "[depenses-equipe] plus de %d lignes dans la fenêtre : lecture refusée",
        LIMITE_LIGNES_EQUIPE,
      );
      return null;
    }
    return assemblerJournalEquipe(lignes, p, maintenant);
  } catch (e) {
    // Aucun montant au journal ; le nom de l'erreur suffit à distinguer table absente et faute de SQL.
    console.warn(
      "[depenses-equipe] lecture impossible :",
      e instanceof Error ? e.name : "inconnue",
    );
    return null;
  }
}

export function assemblerDepensesEquipe(
  journal: JournalEquipe | null,
  rapports: RapportsEquipe | null,
  plafonds: PlafondsEquipeUsd = lirePlafondsEquipe(),
): DepensesEquipe {
  const rapportDiffere =
    journal !== null &&
    rapports !== null &&
    rapports.moisUnites !== null &&
    !journal.nonSoldees.some((n) => n.dansMois) &&
    Math.abs(rapports.moisUnites - journal.moisUnites) > ECART_RAPPORT_UNITES;
  return {
    plafondPassageUsd: plafonds.passage,
    plafondJourUsd: plafonds.jour,
    plafondSemaineUsd: plafonds.semaine,
    plafondMensuelUsd: plafonds.mensuel,
    journal,
    rapports,
    rapportDiffere,
  };
}

export interface DepensesLues {
  /** `null` = journal illisible : « indisponible », jamais 0 $. */
  readonly journal: DepensesJournal | null;
  readonly equipe: DepensesEquipe;
}

/** Lecture d'affichage complète. Chaque bloc échoue seul : une panne n'est jamais « 0 $ ». */
export async function lireDepenses(
  db: LecteurDepensesBrut & Pick<PrismaClient, "contentGenConfig">,
  maintenant: Date = new Date(),
): Promise<DepensesLues> {
  const periodes = periodesDepenses(maintenant);
  const [journal, journalEquipe, rapports] = await Promise.all([
    lireDepensesJournal(db, maintenant).catch(() => null),
    lireJournalEquipe(db, maintenant),
    lireEquipe(db)
      .then((e) => (e ? assemblerRapportsEquipe(e.rapports, periodes.debutMois) : null))
      .catch(() => null),
  ]);
  return { journal, equipe: assemblerDepensesEquipe(journalEquipe, rapports) };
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
