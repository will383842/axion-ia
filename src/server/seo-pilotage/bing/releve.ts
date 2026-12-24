/**
 * Relevé hebdomadaire Bing Webmaster Tools (P17) : impressions, clics et position par page et par
 * semaine, dans `BingPageSemaine`.
 *
 * ÉTEINT PAR DÉFAUT : sans `BING_RELEVE_ENABLED="true"` exact, la tâche saute AVANT toute lecture
 * de la clé et tout appel réseau. Clé absente (`BING_WMT_API_KEY`, lue seulement dans
 * `process.env`) : la tâche saute avec le motif « clé Bing absente du worker ».
 * La clé n'apparaît jamais dans un journal, un motif ou une erreur : seuls des nombres et des
 * motifs fixes sortent d'ici.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

export interface LignePageBing {
  readonly page: string;
  readonly date: Date;
  readonly clics: number;
  readonly impressions: number;
  readonly position: number;
}

export interface SemainePageBing {
  readonly semaine: string; // AAAA-MM-JJ (lundi)
  readonly page: string; // chemin, sans domaine
  readonly clics: number;
  readonly impressions: number;
  readonly positionSum: number;
}

export type IssueBingReleve =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly pages: number; readonly semaines: number };

export const MOTIF_CLE_ABSENTE = "clé Bing absente du worker";
/** Semaines relues à chaque passage (les plus récentes) : borne le nombre d'écritures. */
const SEMAINES_RELUES = 12;
const PAGES_MAX = 5000;

export function bingReleveActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["BING_RELEVE_ENABLED"] === "true";
}

/** Les dates de l'API Bing sont de la forme `/Date(1764288000000)/` (parfois avec un fuseau). */
export function analyserDateBing(v: unknown): Date | null {
  if (typeof v !== "string") return null;
  const m = /^\/Date\((-?\d{1,15})(?:[+-]\d{4})?\)\/$/.exec(v);
  if (!m?.[1]) return null;
  const d = new Date(Number(m[1]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function lundiDe(d: Date): string {
  const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const decalage = (new Date(t).getUTCDay() + 6) % 7;
  return new Date(t - decalage * 86_400_000).toISOString().slice(0, 10);
}

function cheminDe(page: string): string {
  try {
    const u = new URL(page);
    return (u.pathname || "/").slice(0, 500);
  } catch {
    return page.slice(0, 500);
  }
}

export function agregerParSemaine(lignes: ReadonlyArray<LignePageBing>): SemainePageBing[] {
  const cumul = new Map<string, { s: string; p: string; c: number; i: number; pos: number }>();
  for (const l of lignes) {
    const s = lundiDe(l.date);
    const p = cheminDe(l.page);
    const k = `${s}|${p}`;
    const a = cumul.get(k) ?? { s, p, c: 0, i: 0, pos: 0 };
    a.c += l.clics;
    a.i += l.impressions;
    a.pos += l.position * l.impressions;
    cumul.set(k, a);
  }
  return [...cumul.values()].map((a) => ({
    semaine: a.s,
    page: a.p,
    clics: a.c,
    impressions: a.i,
    positionSum: a.pos,
  }));
}

export interface DepsBingReleve {
  readonly prisma: Pick<PrismaClient, "bingPageSemaine" | "$transaction">;
  /** Lecture injectée : `bingWmtGetPageStats` en production. `null` = indisponible. */
  readonly lirePages: () => Promise<ReadonlyArray<LignePageBing> | null>;
}

export async function tacheBingReleve(deps: DepsBingReleve): Promise<IssueBingReleve> {
  if (!bingReleveActif()) return { issue: "saute", motif: "bing_releve_eteint" };
  if (!process.env["BING_WMT_API_KEY"]) return { issue: "saute", motif: MOTIF_CLE_ABSENTE };

  const lignes = await deps.lirePages();
  if (lignes === null) return { issue: "saute", motif: "lecture Bing indisponible" };

  const toutes = agregerParSemaine(lignes);
  const semaines = [...new Set(toutes.map((x) => x.semaine))].sort().slice(-SEMAINES_RELUES);
  const gardees = toutes
    .filter((x) => semaines.includes(x.semaine))
    // Les semaines les plus récentes d'abord, puis les pages les plus vues : la borne coupe le bas.
    .sort((x, y) =>
      x.semaine < y.semaine ? 1 : x.semaine > y.semaine ? -1 : y.impressions - x.impressions,
    )
    .slice(0, PAGES_MAX);

  await deps.prisma.$transaction(
    gardees.map((x) =>
      deps.prisma.bingPageSemaine.upsert({
        where: { semaine_page: { semaine: new Date(`${x.semaine}T00:00:00Z`), page: x.page } },
        create: {
          semaine: new Date(`${x.semaine}T00:00:00Z`),
          page: x.page,
          clics: x.clics,
          impressions: x.impressions,
          positionSum: x.positionSum,
        },
        update: { clics: x.clics, impressions: x.impressions, positionSum: x.positionSum },
      }),
    ),
  );
  return {
    issue: "fait",
    pages: new Set(gardees.map((x) => x.page)).size,
    semaines: semaines.length,
  };
}

// ─── P-bing-5 : relevé QUOTIDIEN (`bing-releve-jour`, 08 h 41 Paris) ─────────────────────────────
// Quota de soumission, statistiques et erreurs d'exploration, plans de site, trafic du site, et
// GetUrlInfo sur un échantillon de 50 pages au plus. Stockage EXISTANT : des compteurs dans
// `SeoMotifJour` (source `bing_releve`, une ligne par jour et par motif, `famille` vide). Aucune URL,
// aucune requête, aucun chiffre de trafic n'entre dans le code ou un journal : seuls des nombres
// sont écrits en base. Même interrupteur que l'hebdomadaire : `BING_RELEVE_ENABLED`, lu AVANT la clé.
// Chaque lecture indisponible (`null`) est simplement non écrite : jamais un zéro inventé.

/**
 * `Issues` de `GetCrawlIssues` est un DRAPEAU BINAIRE (énumération `CrawlIssues` de l'API Bing
 * Webmaster) : 1 = 301, 2 = 302, 4 = 4xx, 8 = 5xx, 16 = bloquée par robots.txt, 32 = logiciel
 * malveillant, 64 = URL importante bloquée par robots.txt. Une page peut cumuler plusieurs drapeaux ;
 * on compte donc des PAGES par drapeau, jamais une somme de valeurs. (Valeurs non relues à la source
 * ici : à confirmer au premier relevé réel.)
 */
export const DRAPEAUX_EXPLORATION: ReadonlyArray<{ readonly bit: number; readonly motif: string }> =
  [
    { bit: 1, motif: "pages_issue_301" },
    { bit: 2, motif: "pages_issue_302" },
    { bit: 4, motif: "pages_issue_4xx" },
    { bit: 8, motif: "pages_issue_5xx" },
    { bit: 16, motif: "pages_issue_robots" },
    { bit: 32, motif: "pages_issue_malware" },
    { bit: 64, motif: "pages_issue_robots_importante" },
  ];
/** Échecs de GetUrlInfo consécutifs au bout desquels l'échantillon s'arrête. */
export const ECHECS_CONSECUTIFS_MAX = 3;

export const SOURCE_RELEVE_JOUR = "bing_releve";
export const ECHANTILLON_MAX = 50;

export interface LecturesBingJour {
  readonly quota: () => Promise<{
    readonly dailyQuota: number | null;
    readonly monthlyQuota: number | null;
  } | null>;
  readonly statsExploration: () => Promise<ReadonlyArray<{
    readonly date: Date;
    readonly pagesCrawled: number | null;
    readonly crawlErrors: number | null;
    readonly inIndex: number | null;
  }> | null>;
  readonly erreursExploration: () => Promise<ReadonlyArray<{ readonly problemes: number }> | null>;
  readonly plans: () => Promise<ReadonlyArray<{ readonly statut: string }> | null>;
  readonly trafic: () => Promise<ReadonlyArray<{
    readonly date: Date;
    readonly clics: number;
    readonly impressions: number;
  }> | null>;
  /** Une URL absolue. `null` = lecture indisponible. */
  readonly infoUrl: (url: string) => Promise<{ readonly explored: boolean } | null>;
  /** P-bing-5 : relevé élargi, éteint par `BING_RELEVE_ELARGI_ENABLED`. */
  readonly elargi?: (pages: ReadonlyArray<string>) => Promise<void>;
  /** P-bing-6 : médecin Bing, éteint par `BING_MEDECIN_ENABLED`. */
  readonly medecin?: () => Promise<void>;
}

export interface DepsBingReleveJour {
  readonly prisma: {
    readonly seoMotifJour: { upsert(a: never): unknown };
    readonly bingPageSemaine: { findMany(a: never): Promise<ReadonlyArray<{ page: string }>> };
    readonly $transaction: (ops: never) => Promise<unknown>;
  };
  readonly lire: LecturesBingJour;
  readonly maintenant?: Date;
  /** Origine des adresses de l'échantillon (chemins relevés → URL absolues). */
  readonly siteUrl?: string;
}

export type IssueBingReleveJour =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly compteurs: number; readonly echantillon: number };

export async function tacheBingReleveJour(deps: DepsBingReleveJour): Promise<IssueBingReleveJour> {
  if (!bingReleveActif()) return { issue: "saute", motif: "bing_releve_eteint" };
  if (!process.env["BING_WMT_API_KEY"]) return { issue: "saute", motif: MOTIF_CLE_ABSENTE };

  const l = deps.lire;
  const compteurs: Array<{ motif: string; nombre: number }> = [];
  const poser = (motif: string, nombre: number | null) => {
    if (nombre !== null && Number.isFinite(nombre)) {
      compteurs.push({ motif, nombre: Math.round(nombre) });
    }
  };

  const quota = await l.quota();
  if (quota) {
    poser("quota_soumission_jour", quota.dailyQuota);
    poser("quota_soumission_mois", quota.monthlyQuota);
  }
  const stats = await l.statsExploration();
  if (stats && stats.length > 0) {
    const dernier = [...stats].sort((a, b) => b.date.getTime() - a.date.getTime())[0]!;
    poser("exploration_pages", dernier.pagesCrawled);
    poser("exploration_erreurs", dernier.crawlErrors);
    poser("pages_en_index", dernier.inIndex);
  }
  const erreurs = await l.erreursExploration();
  if (erreurs) {
    poser("pages_en_erreur", erreurs.length);
    for (const { bit, motif } of DRAPEAUX_EXPLORATION) {
      poser(motif, erreurs.filter((e) => (Math.trunc(e.problemes) & bit) !== 0).length);
    }
  }
  const plans = await l.plans();
  if (plans) {
    poser("plans_total", plans.length);
    poser("plans_en_erreur", plans.filter((p) => /error|erreur|fail/i.test(p.statut)).length);
  }
  const trafic = await l.trafic();
  if (trafic && trafic.length > 0) {
    const fin = Math.max(...trafic.map((t) => t.date.getTime()));
    const recent = trafic.filter((t) => t.date.getTime() > fin - 7 * 86_400_000);
    poser(
      "trafic_clics_7j",
      recent.reduce((s, t) => s + t.clics, 0),
    );
    poser(
      "trafic_impressions_7j",
      recent.reduce((s, t) => s + t.impressions, 0),
    );
  }

  // Échantillon : les pages les plus vues du dernier relevé hebdomadaire, 50 au plus.
  const site = (
    deps.siteUrl ??
    process.env["NEXT_PUBLIC_SITE_URL"] ??
    "https://axion-ia.com"
  ).replace(/\/+$/, "");
  const lignes = await deps.prisma.bingPageSemaine.findMany({
    orderBy: [{ semaine: "desc" }, { impressions: "desc" }],
    take: ECHANTILLON_MAX,
    select: { page: true },
  } as never);
  const pages = [...new Set(lignes.map((x) => x.page))]
    .filter((p) => p.startsWith("/"))
    .slice(0, ECHANTILLON_MAX);
  // Avant le retour anticipé : une clé refusée doit être notée même si plus rien ne se lit.
  // Une erreur ici ne fait pas perdre le relevé du jour ; motif fixe, jamais l'erreur brute.
  try {
    await l.elargi?.(pages.map((p) => `${site}${p}`));
  } catch {
    console.error("[bing-releve-jour] relevé élargi en échec");
  }
  try {
    await l.medecin?.();
  } catch {
    console.error("[bing-releve-jour] médecin Bing en échec");
  }
  let lues = 0;
  let explorees = 0;
  let echecs = 0;
  for (const p of pages) {
    const info = await l.infoUrl(`${site}${p}`);
    if (info === null) {
      // API en panne ou quota épuisé : inutile d'insister sur les pages suivantes.
      if (++echecs >= ECHECS_CONSECUTIFS_MAX) break;
      continue;
    }
    echecs = 0;
    lues++;
    if (info.explored) explorees++;
  }
  if (pages.length > 0 && lues > 0) {
    poser("echantillon_lues", lues);
    poser("echantillon_explorees", explorees);
  }

  if (compteurs.length === 0) return { issue: "saute", motif: "lecture Bing indisponible" };

  const t = deps.maintenant ?? new Date();
  const jour = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()));
  await deps.prisma.$transaction(
    compteurs.map((c) =>
      deps.prisma.seoMotifJour.upsert({
        where: {
          date_source_motif_famille: {
            date: jour,
            source: SOURCE_RELEVE_JOUR,
            motif: c.motif,
            famille: "",
          },
        },
        create: {
          date: jour,
          source: SOURCE_RELEVE_JOUR,
          motif: c.motif,
          famille: "",
          nombre: c.nombre,
        },
        update: { nombre: c.nombre },
      } as never),
    ) as never,
  );
  return { issue: "fait", compteurs: compteurs.length, echantillon: lues };
}
