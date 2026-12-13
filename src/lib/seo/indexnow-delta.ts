// IndexNow : ne signaler QUE ce qui a réellement changé (constat Bing Webmaster du 07/12/2026).
//
// Constat : le site soumettait ~6 000-7 000 URL/jour (606 500 depuis septembre) alors que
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
    };
  } catch {
    return null;
  }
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
 *   26 h partent ; les autres sont simplement enregistrées (Bing les connaît déjà : 606 500
 *   soumissions depuis septembre), pour ne pas rejouer tout le sitemap ;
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
