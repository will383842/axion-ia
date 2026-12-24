// IndexNow : ne signaler QUE ce qui a réellement changé (constat Bing Webmaster du 07/12/2026).
//
// Constat : le site soumettait chaque jour bien plus d'URL qu'il n'en changeait, alors que
// peu de pages changent. Deux causes cumulées :
//   1. le cron quotidien re-soumettait chaque jour TOUTES les URLs dont le `lastmod` du
//      sitemap était < 7 jours : une page modifiée une fois partait 7 jours de suite ;
//      et le `lastmod` étant celui de la FAMILLE (git), une retouche des villes faisait
//      repartir les ~1 800 villes d'un coup ;
//   2. le ping post-déploiement renvoyait à chaque mise en ligne les villes et la galerie.
//
// Règle d'or : une URL n'est soumise que si son EMPREINTE (son `lastmod` réel) diffère de
// celle de la dernière soumission acceptée. L'état est un petit fichier JSON (cache du
// runner, voir le workflow) : aucun stockage nouveau, aucune table.
//
// Ce module est PUR (pas de réseau, pas de disque) : les scripts l'appellent, les tests
// le vérifient sans rien simuler.

/** Plafond d'URLs soumises par jour. Le reste attend le lendemain (jamais perdu si l'état existe). */
export const PLAFOND_QUOTIDIEN = 1000;

/** Fenêtre « récent » SANS état (premier passage, cache perdu) : un peu plus d'un cron (24 h). */
export const FENETRE_SANS_ETAT_MS = 26 * 60 * 60 * 1000;

/** Fenêtre « récent » AVEC état : l'état empêche les doublons, la fenêtre sert de borne haute. */
export const FENETRE_AVEC_ETAT_MS = 14 * 24 * 60 * 60 * 1000;

/** Nombre d'entrées conservées dans le journal (les plus récentes). */
export const JOURNAL_MAX = 60;

export interface UrlSitemap {
  readonly loc: string;
  readonly lastmod?: string | undefined;
}

export interface JournalEnvoi {
  /** Jour UTC « AAAA-MM-JJ ». */
  readonly jour: string;
  readonly decouvertes: number;
  readonly envoyees: number;
  readonly dejaSignalees: number;
  readonly tropAnciennes: number;
  readonly plafonnees: number;
  readonly accepteePar: string | null;
}

export interface EtatEnvois {
  readonly version: 1;
  /** URL → `lastmod` (ISO) au moment de la dernière soumission acceptée. */
  readonly empreintes: Record<string, string>;
  /** Jours UTC → nombre d'URLs soumises ce jour-là (garde-fou du plafond). */
  readonly quota: Record<string, number>;
  readonly journal: ReadonlyArray<JournalEnvoi>;
  /**
   * Plan du site d'hier (liste des adresses), pour repérer les retirées. Absent = pas de
   * référence : aucune retirée n'est signalée (cache évincé ou premier passage).
   */
  readonly planPrecedent?: ReadonlyArray<string> | undefined;
  /**
   * Retirées vues mais pas encore signalées (lot refusé, plafond, vérification en échec) :
   * champ SÉPARÉ du plan, pour ne jamais fausser la mesure de chute du lendemain.
   */
  readonly retireesEnAttente?: ReadonlyArray<string> | undefined;
  /** Adresse retirée → jour UTC de son signalement (une seule fois par adresse). */
  readonly retireesEnvoyees?: Record<string, string> | undefined;
  /**
   * Chute du plan en cours : jour UTC où elle a été vue pour la première fois et taille du
   * plan ce jour-là. Après `JOURS_CHUTE_STABLE` jours à taille stable, le nouveau plan est accepté.
   */
  readonly chuteDepuis?: { readonly jour: string; readonly taille: number } | undefined;
  /**
   * API Bing directe : adresse → `lastmod` accepté par Bing (ou connu au premier passage). File à part,
   * sans lien avec `empreintes` (IndexNow). Absent = premier passage pas encore fait.
   */
  readonly empreintesBing?: Readonly<Record<string, string>> | undefined;
}

export function etatVide(): EtatEnvois {
  return { version: 1, empreintes: {}, quota: {}, journal: [] };
}

/** Relit un état sérialisé ; toute forme inattendue rend `null` (= pas d'état, jamais d'exception). */
export function lireEtat(brut: string | null | undefined): EtatEnvois | null {
  if (!brut) return null;
  try {
    const o = JSON.parse(brut) as Partial<EtatEnvois> | null;
    if (!o || o.version !== 1 || typeof o.empreintes !== "object" || o.empreintes === null) {
      return null;
    }
    return {
      version: 1,
      empreintes: o.empreintes as Record<string, string>,
      quota: typeof o.quota === "object" && o.quota !== null ? o.quota : {},
      journal: Array.isArray(o.journal) ? o.journal : [],
      planPrecedent: Array.isArray(o.planPrecedent)
        ? o.planPrecedent.filter((u): u is string => typeof u === "string")
        : undefined,
      retireesEnAttente: Array.isArray(o.retireesEnAttente)
        ? o.retireesEnAttente.filter((u): u is string => typeof u === "string")
        : undefined,
      retireesEnvoyees:
        typeof o.retireesEnvoyees === "object" && o.retireesEnvoyees !== null
          ? o.retireesEnvoyees
          : undefined,
      chuteDepuis: lireChute(o.chuteDepuis),
      empreintesBing: lireEmpreintesBing(o.empreintesBing),
    };
  } catch {
    return null;
  }
}

function lireEmpreintesBing(v: unknown): EtatEnvois["empreintesBing"] {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return undefined;
  return Object.fromEntries(
    Object.entries(v).filter((e): e is [string, string] => typeof e[1] === "string"),
  );
}

function lireChute(v: unknown): EtatEnvois["chuteDepuis"] {
  if (typeof v !== "object" || v === null) return undefined;
  const { jour, taille } = v as { jour?: unknown; taille?: unknown };
  return typeof jour === "string" && typeof taille === "number" ? { jour, taille } : undefined;
}

export function jourUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export interface ChoixEnvoi {
  /** URLs à soumettre aujourd'hui (les plus récemment modifiées d'abord). */
  readonly aEnvoyer: ReadonlyArray<UrlSitemap>;
  readonly dejaSignalees: number;
  readonly tropAnciennes: number;
  readonly sansDate: number;
  /** Éligibles mais au-delà du plafond du jour : reportées. */
  readonly plafonnees: number;
  /** Vrai quand l'état est absent : on enregistre sans envoyer (voir `amorcer`). */
  readonly amorcage: boolean;
}

/**
 * Décide, parmi les URLs du sitemap, lesquelles méritent d'être soumises.
 *
 * - sans `lastmod` valide → jamais soumise (pas de signal de changement) ;
 * - `lastmod` dans le futur → ignorée (date fausse, jamais un signal) ;
 * - déjà soumise avec ce même `lastmod` → ignorée ;
 * - plus ancienne que la fenêtre → ignorée ;
 * - état absent (premier passage) : AMORÇAGE — seules les URLs modifiées dans les dernières
 *   26 h partent ; les autres sont simplement enregistrées (Bing les connaît déjà), pour ne pas rejouer tout le sitemap ;
 * - plafond du jour : le déjà soumis aujourd'hui est déduit, l'excédent est reporté.
 */
export function choisirUrlsAEnvoyer(
  candidates: ReadonlyArray<UrlSitemap>,
  etat: EtatEnvois | null,
  maintenant: Date,
  plafond: number = PLAFOND_QUOTIDIEN,
): ChoixEnvoi {
  const amorcage = etat === null;
  const fenetre = amorcage ? FENETRE_SANS_ETAT_MS : FENETRE_AVEC_ETAT_MS;
  const t0 = maintenant.getTime() - fenetre;
  const deja = etat?.empreintes ?? {};
  const restant = Math.max(0, plafond - (etat?.quota[jourUtc(maintenant)] ?? 0));

  let dejaSignalees = 0;
  let tropAnciennes = 0;
  let sansDate = 0;
  const eligibles: Array<{ u: UrlSitemap; t: number }> = [];
  const vues = new Set<string>();
  for (const u of candidates) {
    if (vues.has(u.loc)) continue;
    vues.add(u.loc);
    const t = u.lastmod ? new Date(u.lastmod).getTime() : Number.NaN;
    if (Number.isNaN(t) || t > maintenant.getTime() + 60_000) {
      sansDate += 1;
      continue;
    }
    if (u.lastmod !== undefined && deja[u.loc] === u.lastmod) {
      dejaSignalees += 1;
      continue;
    }
    if (t < t0) {
      tropAnciennes += 1;
      continue;
    }
    eligibles.push({ u, t });
  }
  eligibles.sort((a, b) => b.t - a.t || a.u.loc.localeCompare(b.u.loc));
  const aEnvoyer = eligibles.slice(0, restant).map((e) => e.u);
  return {
    aEnvoyer,
    dejaSignalees,
    tropAnciennes,
    sansDate,
    plafonnees: Math.max(0, eligibles.length - aEnvoyer.length),
    amorcage,
  };
}

/**
 * Nouvel état après un passage. `acceptee` : un endpoint a accepté le lot (sinon rien n'est
 * enregistré pour les URLs envoyées, elles seront redonnées demain). En amorçage, TOUTES les
 * URLs datées du sitemap sont enregistrées (sauf, si le lot a été refusé, celles qui devaient partir).
 */
export function appliquerEnvoi(
  etat: EtatEnvois | null,
  candidates: ReadonlyArray<UrlSitemap>,
  choix: ChoixEnvoi,
  acceptee: string | null,
  maintenant: Date,
): EtatEnvois {
  const base = etat ?? etatVide();
  const empreintes: Record<string, string> = { ...base.empreintes };
  const aEnvoyer = new Set(choix.aEnvoyer.map((u) => u.loc));
  if (choix.amorcage) {
    for (const u of candidates) {
      if (u.lastmod && !aEnvoyer.has(u.loc)) empreintes[u.loc] = u.lastmod;
    }
  }
  if (acceptee) {
    for (const u of choix.aEnvoyer) if (u.lastmod) empreintes[u.loc] = u.lastmod;
  }
  const jour = jourUtc(maintenant);
  const envoyees = acceptee ? choix.aEnvoyer.length : 0;
  const quota: Record<string, number> = { ...base.quota };
  quota[jour] = (quota[jour] ?? 0) + envoyees;
  // On ne garde que les 30 derniers jours de compteur.
  const jours = Object.keys(quota).sort().slice(-30);
  const quotaRecent = Object.fromEntries(jours.map((j) => [j, quota[j] as number]));
  const entree: JournalEnvoi = {
    jour,
    decouvertes: candidates.length,
    envoyees,
    dejaSignalees: choix.dejaSignalees,
    tropAnciennes: choix.tropAnciennes,
    plafonnees: choix.plafonnees,
    accepteePar: acceptee,
  };
  return {
    version: 1,
    empreintes,
    quota: quotaRecent,
    journal: [...base.journal, entree].slice(-JOURNAL_MAX),
    empreintesBing: base.empreintesBing,
    // Conserve la mémoire des retirées : `appliquerRetirees` la met à jour.
    planPrecedent: base.planPrecedent,
    retireesEnAttente: base.retireesEnAttente,
    retireesEnvoyees: base.retireesEnvoyees,
    chuteDepuis: base.chuteDepuis,
  };
}

/** Ligne de journal lisible (stdout du run et résumé GitHub). */
export function ligneJournal(j: JournalEnvoi): string {
  return (
    `${j.jour} · découvertes ${j.decouvertes} · envoyées ${j.envoyees} · déjà signalées ${j.dejaSignalees}` +
    ` · trop anciennes ${j.tropAnciennes} · reportées (plafond) ${j.plafonnees}` +
    ` · ${j.accepteePar ? `acceptées par ${j.accepteePar}` : "aucune acceptation"}`
  );
}

// ─── Adresses retirées du plan du site (P-bing-4) ────────────────────────────────────────
// Bing doit apprendre qu'une page a disparu (404, 410) ou déménagé (301). On compare le plan
// d'hier à celui d'aujourd'hui, on vérifie le code HTTP ACTUEL de chaque retirée, et on
// n'envoie que 404, 410, 301 ou 308 (redirection permanente de Next), une seule fois par adresse.

/** Plafond de retirées signalées par jour (elles partent avant les pages modifiées). */
export const PLAFOND_RETIREES = 300;

/** Chute du plan au-delà de laquelle on n'envoie rien (plan tronqué = panne, pas retrait). */
export const SEUIL_CHUTE_PLAN = 0.2;

/** Codes HTTP qui justifient de signaler une retirée. */
export const CODES_RETIREE: ReadonlyArray<number> = [404, 410, 301, 308];

/** Codes passagers (limite de débit, refus, délai) : l'adresse reste en attente, pas abandonnée. */
export const CODES_EN_ATTENTE: ReadonlyArray<number> = [429, 403, 408];

/** Jours de chute stable après lesquels le nouveau plan devient la référence. */
export const JOURS_CHUTE_STABLE = 3;

/** Écart de taille toléré entre deux jours pour dire que la chute est « stable ». */
export const TOLERANCE_CHUTE_STABLE = 0.05;

function tailleStable(reference: number, courant: number): boolean {
  return reference > 0 && Math.abs(courant - reference) / reference <= TOLERANCE_CHUTE_STABLE;
}

function joursEntre(depuis: string, jour: string): number {
  return Math.round((Date.parse(jour) - Date.parse(depuis)) / 86_400_000);
}

/** Adresses présentes dans `precedent` et absentes de `courant` (triées, sans doublon). */
export function adressesRetirees(
  precedent: ReadonlyArray<string>,
  courant: ReadonlyArray<string>,
): string[] {
  const present = new Set(courant);
  return [...new Set(precedent)].filter((u) => !present.has(u)).sort();
}

/** Vrai si le plan a perdu plus de 20 % de ses adresses (ou si hier était vide : rien à juger). */
export function chuteDuPlan(precedent: number, courant: number): boolean {
  if (precedent <= 0) return false;
  return (precedent - courant) / precedent > SEUIL_CHUTE_PLAN;
}

export interface ChoixRetirees {
  /** Retirées à signaler aujourd'hui, au plus `plafond`. */
  readonly aSignaler: ReadonlyArray<string>;
  /** Plan en chute de plus de 20 % : rien n'est envoyé, il faut alerter. */
  readonly chute: boolean;
  /** Pas d'état d'hier (cache évincé) : aucune retirée envoyée. */
  readonly sansReference: boolean;
  /** Chute restée stable assez longtemps : le nouveau plan est accepté, les retirées partent. */
  readonly chuteAcceptee: boolean;
  /** Retirées candidates (hors déjà signalées), avant vérification HTTP. */
  readonly candidates: ReadonlyArray<string>;
}

/** Retirées encore à vérifier : exclut celles déjà signalées ; vide si chute ou sans référence. */
export function choisirRetirees(
  etat: EtatEnvois | null,
  courant: ReadonlyArray<string>,
  maintenant: Date = new Date(),
): ChoixRetirees {
  const precedent = etat?.planPrecedent;
  if (!precedent) {
    return {
      aSignaler: [],
      chute: false,
      sansReference: true,
      chuteAcceptee: false,
      candidates: [],
    };
  }
  const uniques = new Set(courant).size;
  let chuteAcceptee = false;
  if (chuteDuPlan(new Set(precedent).size, uniques)) {
    const ref = etat?.chuteDepuis;
    chuteAcceptee =
      ref !== undefined &&
      tailleStable(ref.taille, uniques) &&
      joursEntre(ref.jour, jourUtc(maintenant)) >= JOURS_CHUTE_STABLE;
    if (!chuteAcceptee) {
      return {
        aSignaler: [],
        chute: true,
        sansReference: false,
        chuteAcceptee: false,
        candidates: [],
      };
    }
  }
  const deja = etat?.retireesEnvoyees ?? {};
  // Candidates = diff du plan + attente des jours précédents (hors adresses revenues au plan).
  const present = new Set(courant);
  const candidates = [
    ...new Set([
      ...adressesRetirees(precedent, courant),
      ...(etat?.retireesEnAttente ?? []).filter((u) => !present.has(u)),
    ]),
  ]
    .filter((u) => !(u in deja))
    .sort();
  return { aSignaler: [], chute: false, sansReference: false, chuteAcceptee, candidates };
}

/**
 * Parmi les candidates, garde celles dont le code HTTP actuel est 404, 410 ou 301 (une
 * adresse revenue en 200, ou en erreur serveur, n'est PAS signalée), bornées à `plafond`.
 */
export function retenirParCodeHttp(
  candidates: ReadonlyArray<string>,
  codes: ReadonlyMap<string, number>,
  plafond: number = PLAFOND_RETIREES,
): string[] {
  return candidates
    .filter((u) => CODES_RETIREE.includes(codes.get(u) ?? -1))
    .slice(0, Math.max(0, plafond));
}

/**
 * Retirées à garder en attente (champ `retireesEnAttente`) : celles qui n'ont pas été signalées
 * pour une raison passagère (lot refusé, au-delà du plafond, pas vérifiées, HEAD en erreur,
 * 429, 403, 408 ou sans réponse). Une adresse revenue en 200 ou à un autre code définitif est abandonnée.
 */
export function retireesEnAttente(
  candidates: ReadonlyArray<string>,
  codes: ReadonlyMap<string, number>,
  signalees: ReadonlyArray<string>,
  acceptee: boolean,
): string[] {
  const parties = acceptee ? new Set(signalees) : new Set<string>();
  return candidates.filter((u) => {
    if (parties.has(u)) return false;
    const c = codes.get(u);
    return (
      c === undefined ||
      c < 0 ||
      c >= 500 ||
      CODES_EN_ATTENTE.includes(c) ||
      CODES_RETIREE.includes(c)
    );
  });
}

/**
 * Mémoire et plan après un passage : le plan d'aujourd'hui devient celui de référence (sauf en
 * cas de chute : on garde l'ancien, le plan tronqué n'est pas une base fiable) ; les retirées
 * signalées (lot accepté) sont mémorisées ; toute adresse revenue au plan est oubliée ; le
 * quota du jour compte les retirées.
 */
export function appliquerRetirees(
  etat: EtatEnvois,
  courant: ReadonlyArray<string>,
  signalees: ReadonlyArray<string>,
  acceptee: boolean,
  chute: boolean,
  maintenant: Date,
  enAttente: ReadonlyArray<string> = [],
): EtatEnvois {
  const jour = jourUtc(maintenant);
  const present = new Set(courant);
  const memoire: Record<string, string> = {};
  for (const [u, j] of Object.entries(etat.retireesEnvoyees ?? {})) {
    if (!present.has(u)) memoire[u] = j;
  }
  if (acceptee) for (const u of signalees) memoire[u] = jour;
  const quota = { ...etat.quota };
  if (acceptee) quota[jour] = (quota[jour] ?? 0) + signalees.length;
  const taille = new Set(courant).size;
  const ref = etat.chuteDepuis;
  const chuteDepuis = chute
    ? ref && tailleStable(ref.taille, taille)
      ? ref
      : { jour, taille }
    : undefined;
  return {
    ...etat,
    quota,
    // Le plan de référence reste le plan seul ; l'attente a son propre champ.
    planPrecedent: chute ? etat.planPrecedent : [...new Set(courant)].sort(),
    retireesEnAttente: chute
      ? etat.retireesEnAttente
      : [...new Set(enAttente.filter((u) => !present.has(u)))].sort(),
    retireesEnvoyees: memoire,
    chuteDepuis,
  };
}

// ─── File propre à l'API Bing directe (24/12/2026) ───────────────────────────────────────
// Microsoft refuse IndexNow (403) : Bing n'apprend les pages neuves et modifiées que par son API, dont
// le quota du jour est petit. La file n'est pas stockée : c'est l'écart entre le plan du site en ligne
// et `empreintesBing`. Une page non envoyée y reste donc, sans date limite.

/** Laissées chaque jour aux publications du site et du worker, qui puisent dans le même quota. */
export const RESERVE_BING_PUBLICATIONS = 30;

/** Premier passage : une page plus ancienne est tenue pour connue de Bing, sans être envoyée. */
export const JOURS_CONNUES_BING = 14;

/** Une page modifiée passe après ce nombre de pages neuves : les neuves d'abord, sans famine. */
export const NEUVES_PAR_MODIFIEE = 3;

export interface FileBing {
  /** Pages à donner à Bing, dans l'ordre d'envoi. */
  readonly file: ReadonlyArray<UrlSitemap>;
  readonly empreintes: Readonly<Record<string, string>>;
  readonly premierPassage: boolean;
  /** Pages de la file jamais acceptées par Bing. */
  readonly neuves: number;
}

interface PageDatee {
  readonly loc: string;
  readonly lastmod: string;
  readonly t: number;
}

/** Famille d'une page : premier segment après la langue (`/fr/cas-concrets/x` → `cas-concrets`). */
function familleBing(loc: string): string {
  return loc.match(/^https?:\/\/[^/]+\/[a-z]{2}\/([^/?#]+)/)?.[1] ?? "";
}

/** Une page par famille à chaque tour, la plus récente d'abord ; ordre stable. */
function tourDeRole(pages: ReadonlyArray<PageDatee>): PageDatee[] {
  const familles = new Map<string, PageDatee[]>();
  for (const p of [...pages].sort((a, b) => b.t - a.t || a.loc.localeCompare(b.loc))) {
    const f = familleBing(p.loc);
    const liste = familles.get(f);
    if (liste) liste.push(p);
    else familles.set(f, [p]);
  }
  const listes = [...familles.values()];
  const tours = Math.max(0, ...listes.map((l) => l.length));
  return Array.from({ length: tours }, (_, i) => listes.flatMap((l) => l[i] ?? [])).flat();
}

function melanger(
  neuves: ReadonlyArray<PageDatee>,
  modifiees: ReadonlyArray<PageDatee>,
): PageDatee[] {
  const sortie: PageDatee[] = [];
  for (let n = 0, m = 0; n < neuves.length || m < modifiees.length; m += 1) {
    sortie.push(...neuves.slice(n, n + NEUVES_PAR_MODIFIEE), ...modifiees.slice(m, m + 1));
    n += NEUVES_PAR_MODIFIEE;
  }
  return sortie;
}

/**
 * File du jour : `lastmod` valide, non futur, différent de l'empreinte Bing. Pages stratégiques d'abord
 * (dans l'ordre donné), puis trois neuves pour une modifiée, à tour de rôle entre familles.
 */
export function preparerBing(
  etat: EtatEnvois | null,
  urls: ReadonlyArray<UrlSitemap>,
  maintenant: Date,
  strategiques: ReadonlyArray<string>,
): FileBing {
  const premierPassage = etat?.empreintesBing === undefined;
  const empreintes: Record<string, string> = { ...etat?.empreintesBing };
  const seuil = maintenant.getTime() - JOURS_CONNUES_BING * 86_400_000;
  const vues = new Set<string>();
  const eligibles: PageDatee[] = [];
  for (const { loc, lastmod } of urls) {
    const t = lastmod === undefined ? Number.NaN : Date.parse(lastmod);
    if (lastmod === undefined || Number.isNaN(t) || t > maintenant.getTime() + 60_000) continue;
    if (vues.has(loc)) continue;
    vues.add(loc);
    if (premierPassage && t < seuil) {
      empreintes[loc] = lastmod;
      continue;
    }
    // Comparaison des instants : la même date écrite autrement n'est pas un changement.
    const connue = empreintes[loc];
    if (connue !== undefined && (connue === lastmod || Date.parse(connue) === t)) continue;
    eligibles.push({ loc, lastmod, t });
  }
  const rang = new Map(strategiques.map((loc, i) => [loc, i]));
  const tete = eligibles
    .filter((p) => rang.has(p.loc))
    .sort((a, b) => (rang.get(a.loc) ?? 0) - (rang.get(b.loc) ?? 0));
  const reste = eligibles.filter((p) => !rang.has(p.loc));
  const estNeuve = (p: PageDatee): boolean => empreintes[p.loc] === undefined;
  const file = [
    ...tete,
    ...melanger(tourDeRole(reste.filter(estNeuve)), tourDeRole(reste.filter((p) => !estNeuve(p)))),
  ];
  return {
    file: file.map(({ loc, lastmod }) => ({ loc, lastmod })),
    empreintes,
    premierPassage,
    neuves: file.filter(estNeuve).length,
  };
}

/**
 * Nombre de pages à donner à Bing : restant du jour moins la réserve, jamais plus que le restant du
 * mois. `null` : quota illisible (jour ou mois), rien ne doit partir.
 */
export function nombrePourBing(quota: {
  readonly dailyQuota: number | null;
  readonly monthlyQuota: number | null;
}): number | null {
  if (quota.dailyQuota === null || quota.monthlyQuota === null) return null;
  const libre = Math.min(quota.dailyQuota - RESERVE_BING_PUBLICATIONS, quota.monthlyQuota);
  return Math.max(0, Math.floor(libre));
}

/** État après le passage Bing ; `acceptees` : vide dès qu'un lot du passage a été refusé. */
export function appliquerBing(
  etat: EtatEnvois,
  empreintes: Readonly<Record<string, string>>,
  acceptees: ReadonlyArray<UrlSitemap>,
): EtatEnvois {
  const nouvelles = acceptees.flatMap((u) => (u.lastmod ? [[u.loc, u.lastmod] as const] : []));
  return { ...etat, empreintesBing: { ...empreintes, ...Object.fromEntries(nouvelles) } };
}
