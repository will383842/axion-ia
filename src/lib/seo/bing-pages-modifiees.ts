// API Bing directe : n'envoyer que les pages MODIFIÉES, dans ce que le quota du jour permet.
//
// Constat du 24/12/2026 : la mise en ligne renvoyait les mêmes pages stratégiques à chaque passage
// et vidait le quota ; le passage quotidien, lui, n'appelait pas cette API. Les pages modifiées
// n'atteignaient donc jamais Bing (IndexNow répond 403 côté Microsoft).
//
// Une page est « changée » si le `lastmod` de son plan du site est PLUS RÉCENT que son repère. Plus
// récent, et non « différent » : `/fr/blog` est pré-rendu au build avec une date, puis régénéré avec
// une autre ; un simple « différent » le renverrait à chaque mise en ligne.
//
// Un seul état, partagé par la mise en ligne et le passage quotidien (cache `bing-etat-*`, les deux
// jobs sont dans le même groupe `concurrency`). Module sans disque : les scripts lisent et écrivent.
import type { BingEchec, BingSubmitDetail } from "./bing-wmt-submit";
import type { QuotaRestant } from "./bing-wmt-quota";
import { jourUtc, type UrlSitemap } from "./indexnow-delta";

/** Une page inconnue de l'état et plus ancienne que cela sert de repère, sans être envoyée. */
export const JOURS_REPERE = 14;
/** Quota illisible : au plus ce nombre d'adresses par jour. */
export const PETIT_LOT_SANS_QUOTA = 5;
/** Laissées par le passage quotidien aux pages stratégiques qu'une mise en ligne changerait. */
export const RESERVE_MISE_EN_LIGNE = 10;
const JOURS_QUOTA_VU = 14;
const JOURNAL_MAX = 60;
const LOT_MIN = 10;
/** Un lot = un appel : au-delà, l'API refuse l'appel entier. */
const LOT_MAX = 500;

export interface PageEnAttente {
  readonly lastmod: string;
  /** Première fois où le changement a été vu : les plus anciennes partent d'abord. */
  readonly depuis: string;
  /** Refus propres au lot (adresse invalide…) : la page passe derrière les autres. */
  readonly essais: number;
}

export interface EtatBing {
  readonly version: 1;
  /** Adresse → `lastmod` accepté par Bing, ou date de référence d'une page ancienne à la première lecture. */
  readonly reperes: Readonly<Record<string, string>>;
  readonly enAttente: Readonly<Record<string, PageEnAttente>>;
  /** Jour UTC → plus haut quota restant lu ce jour-là. */
  readonly quotaVu: Readonly<Record<string, number>>;
  /** Jour UTC → adresses acceptées (borne le petit lot quand le quota est illisible). */
  readonly acceptees: Readonly<Record<string, number>>;
  /** Jour UTC d'un refus pour quota : plus aucun envoi ce jour-là. */
  readonly arretJour?: string;
  readonly journal: ReadonlyArray<string>;
}

export type Profil = "mise-en-ligne" | "quotidien";
export type StatutBing =
  "rien" | "envoye" | "quota-epuise" | "echec" | "cle-refusee" | "cle-absente";

export interface RapportBing {
  readonly statut: StatutBing;
  /** Changements découverts à ce passage. */
  readonly changees: number;
  readonly envoyees: number;
  readonly acceptees: number;
  readonly reportees: number;
  /** `null` : pas lu, ou illisible. */
  readonly quotaRestant: number | null;
}

export function etatBingVide(): EtatBing {
  return { version: 1, reperes: {}, enAttente: {}, quotaVu: {}, acceptees: {}, journal: [] };
}

const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function garder<T>(v: unknown, valide: (x: unknown) => x is T): Record<string, T> {
  if (!estObjet(v)) return {};
  return Object.fromEntries(Object.entries(v).filter((e): e is [string, T] => valide(e[1])));
}
const estTexte = (x: unknown): x is string => typeof x === "string";
const estNombre = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const estAttente = (x: unknown): x is PageEnAttente =>
  estObjet(x) && estTexte(x["lastmod"]) && estTexte(x["depuis"]) && estNombre(x["essais"]);

/** Relit l'état ; toute forme inattendue vaut « pas d'état » (`null`), jamais une exception. */
export function lireEtatBing(brut: string | null | undefined): EtatBing | null {
  if (!brut) return null;
  try {
    const o: unknown = JSON.parse(brut);
    if (!estObjet(o) || o["version"] !== 1 || !estObjet(o["reperes"])) return null;
    return {
      version: 1,
      reperes: garder(o["reperes"], estTexte),
      enAttente: garder(o["enAttente"], estAttente),
      quotaVu: garder(o["quotaVu"], estNombre),
      acceptees: garder(o["acceptees"], estNombre),
      ...(estTexte(o["arretJour"]) ? { arretJour: o["arretJour"] } : {}),
      journal: Array.isArray(o["journal"]) ? o["journal"].filter(estTexte) : [],
    };
  } catch {
    return null;
  }
}

const temps = (iso: string | undefined): number => (iso ? Date.parse(iso) : Number.NaN);

/**
 * Met l'attente à jour d'après le plan du site. `complet` : tous les plans ont été lus, une page
 * absente a donc vraiment disparu et quitte l'attente ; sinon on ne conclut rien d'une absence.
 */
export function recenser(
  etat: EtatBing | null,
  urls: ReadonlyArray<UrlSitemap>,
  maintenant: Date,
  complet: boolean,
): { readonly etat: EtatBing; readonly changees: number } {
  const base = etat ?? etatBingVide();
  const reperes = { ...base.reperes };
  const presentes = new Set(urls.map((u) => u.loc));
  const enAttente: Record<string, PageEnAttente> = Object.fromEntries(
    Object.entries(base.enAttente).filter(([loc]) => !complet || presentes.has(loc)),
  );
  const seuil = maintenant.getTime() - JOURS_REPERE * 86_400_000;
  let changees = 0;
  for (const { loc, lastmod } of urls) {
    const t = temps(lastmod);
    if (lastmod === undefined || Number.isNaN(t) || t > maintenant.getTime() + 60_000) continue;
    const attente = enAttente[loc];
    const connue = attente?.lastmod ?? reperes[loc];
    if (connue === undefined && t < seuil) {
      reperes[loc] = lastmod;
      continue;
    }
    if (connue !== undefined && !(t > temps(connue))) continue;
    changees += 1;
    enAttente[loc] = { lastmod, depuis: attente?.depuis ?? maintenant.toISOString(), essais: 0 };
  }
  return { etat: { ...base, reperes, enAttente }, changees };
}

/**
 * Part du quota jamais touchée ici : `content-indexnow-worker` y puise pour les articles publiés.
 * 30 % du quota (la garde `BING_QUOTA_GARDE_ENABLED` arrête le worker aux 10 derniers %), au moins
 * 30 adresses, sans dépasser la moitié d'un très petit quota.
 */
export function reserveArticles(quotaJour: number): number {
  return Math.max(Math.ceil(quotaJour * 0.3), Math.min(30, Math.ceil(quotaJour * 0.5)));
}

/** Nombre d'adresses que ce passage peut envoyer. Le quota lu chez Bing fait foi. */
export function budgetBing(
  quota: QuotaRestant | null,
  etat: EtatBing,
  maintenant: Date,
  profil: Profil,
): number {
  const jour = quota?.dailyQuota ?? null;
  if (jour === null) {
    return Math.max(0, PETIT_LOT_SANS_QUOTA - (etat.acceptees[jourUtc(maintenant)] ?? 0));
  }
  const restant = Math.min(jour, quota?.monthlyQuota ?? jour);
  const reserve =
    reserveArticles(Math.max(jour, ...Object.values(etat.quotaVu))) +
    (profil === "quotidien" ? RESERVE_MISE_EN_LIGNE : 0);
  return Math.max(0, restant - reserve);
}

/** Refus pour quota : 429, ou le message de Bing (« exceeded your daily url submission quota »). */
export function estRefusQuota(e: BingEchec): boolean {
  return e.statut === 429 || /quota/i.test(e.detail);
}

const estRefusCle = (e: BingEchec): boolean =>
  e.statut === 401 || e.statut === 403 || /InvalidApiKey/i.test(e.detail);

/** Articles : `content-indexnow-worker` les a déjà annoncés à la publication, ils passent en dernier. */
const ARTICLE = /\/fr\/(blog|actualites|guides)\/[^/]+$/;

function rang(loc: string, strategiques: ReadonlySet<string>, priorite: number): number {
  if (strategiques.has(loc)) return 0;
  return ARTICLE.test(loc) ? 3 : 2 - priorite;
}

function derniersJours(r: Readonly<Record<string, number>>): Record<string, number> {
  return Object.fromEntries(
    Object.entries(r)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-JOURS_QUOTA_VU),
  );
}

export interface PassageBing {
  readonly etat: EtatBing | null;
  readonly urls: ReadonlyArray<UrlSitemap>;
  readonly complet: boolean;
  readonly strategiques: ReadonlyArray<string>;
  readonly maintenant: Date;
  readonly profil: Profil;
  /** `null` : clé absente, rien ne peut partir. */
  readonly lireQuota: (() => Promise<QuotaRestant | "refusee" | null>) | null;
  readonly soumettre: ((urls: ReadonlyArray<string>) => Promise<BingSubmitDetail>) | null;
}

/** Recense, puis envoie ce que le quota permet. Une page n'est marquée qu'une fois ACCEPTÉE. */
export async function passerBing(
  o: PassageBing,
): Promise<{ readonly etat: EtatBing; readonly rapport: RapportBing }> {
  const jour = jourUtc(o.maintenant);
  const { etat, changees } = recenser(o.etat, o.urls, o.maintenant, o.complet);
  const strategiques = new Set(o.strategiques);
  const priorites = new Map(o.urls.map((u) => [u.loc, u.priority ?? 0.5]));

  // Seules les pages présentes dans le plan lu à ce passage peuvent partir.
  const file = Object.entries(etat.enAttente)
    .filter(([loc]) => priorites.has(loc))
    .map(([loc, a]) => ({ loc, a, r: rang(loc, strategiques, priorites.get(loc) ?? 0.5) }))
    .sort(
      (x, y) =>
        x.a.essais - y.a.essais ||
        x.r - y.r ||
        x.a.depuis.localeCompare(y.a.depuis) ||
        x.loc.localeCompare(y.loc),
    )
    .map((x) => x.loc);

  let quotaRestant: number | null = null;
  let quotaVu = etat.quotaVu;
  let arretJour = etat.arretJour;
  let envoyees = 0;
  const acceptees: string[] = [];
  const refusees = new Set<string>();

  const envoyer = async (): Promise<StatutBing> => {
    if (file.length === 0) return "rien";
    if (!o.lireQuota || !o.soumettre) return "cle-absente";
    if (arretJour === jour) return "quota-epuise";
    const quota = await o.lireQuota();
    if (quota === "refusee") return "cle-refusee";
    if (quota?.dailyQuota != null) {
      quotaRestant = quota.dailyQuota;
      quotaVu = derniersJours({
        ...quotaVu,
        [jour]: Math.max(quotaVu[jour] ?? 0, quota.dailyQuota),
      });
    }
    const aEnvoyer = file.slice(0, budgetBing(quota, { ...etat, quotaVu }, o.maintenant, o.profil));
    if (aEnvoyer.length === 0) return "quota-epuise";

    const taille = Math.min(LOT_MAX, Math.max(LOT_MIN, Math.ceil(aEnvoyer.length / 20)));
    for (let i = 0; i < aEnvoyer.length; i += taille) {
      const lot = aEnvoyer.slice(i, i + taille);
      const r = await o.soumettre(lot);
      envoyees += lot.length;
      // Un lot tient en un appel : si une partie seulement est prise, c'est le début du lot.
      const prises = lot.slice(0, r.submitted);
      acceptees.push(...prises);
      if (quotaRestant !== null) quotaRestant = Math.max(0, quotaRestant - prises.length);
      if (prises.length === lot.length) continue;
      if (r.echecs.some(estRefusQuota)) {
        arretJour = jour;
        return "quota-epuise";
      }
      if (r.echecs.some(estRefusCle)) return "cle-refusee";
      const statut = r.echecs[0]?.statut ?? null;
      // Panne réseau ou 5xx : inutile d'insister, tout sera redonné au prochain passage.
      if (statut === null || statut >= 500) return "echec";
      for (const loc of lot.slice(prises.length)) refusees.add(loc);
    }
    return acceptees.length > 0 ? "envoye" : "echec";
  };
  const statut = await envoyer();

  const prises = new Set(acceptees);
  const rapport: RapportBing = {
    statut,
    changees,
    envoyees,
    acceptees: acceptees.length,
    reportees: file.length - acceptees.length,
    quotaRestant,
  };
  const apres: EtatBing = {
    version: 1,
    reperes: {
      ...etat.reperes,
      ...Object.fromEntries(acceptees.map((loc) => [loc, etat.enAttente[loc]!.lastmod])),
    },
    enAttente: Object.fromEntries(
      Object.entries(etat.enAttente)
        .filter(([loc]) => !prises.has(loc))
        .map(([loc, a]) => [loc, refusees.has(loc) ? { ...a, essais: a.essais + 1 } : a]),
    ),
    quotaVu,
    acceptees: derniersJours({
      ...etat.acceptees,
      [jour]: (etat.acceptees[jour] ?? 0) + acceptees.length,
    }),
    ...(arretJour ? { arretJour } : {}),
    journal: [
      ...etat.journal,
      ...(statut === "rien" ? [] : [`${jour} · ${o.profil} · ${ligneRapportBing(rapport)}`]),
    ].slice(-JOURNAL_MAX),
  };
  return { etat: apres, rapport };
}

const LIBELLES: Readonly<Record<StatutBing, string>> = {
  rien: "rien à envoyer",
  envoye: "envoi fait",
  "quota-epuise": "quota du jour épuisé ou réservé aux articles",
  echec: "envoi en échec",
  "cle-refusee": "clé Bing refusée",
  "cle-absente": "clé Bing absente (BING_WMT_API_KEY)",
};

/** Des nombres et un motif : ni adresse, ni clé, ni corps de réponse. */
export function ligneRapportBing(r: RapportBing): string {
  return (
    `${LIBELLES[r.statut]} · changées ${r.changees} · envoyées ${r.envoyees}` +
    ` · acceptées ${r.acceptees} · reportées ${r.reportees}` +
    ` · quota restant ${r.quotaRestant ?? "non lu"}`
  );
}
