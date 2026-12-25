/**
 * Tâche `coherence-plan` (V2-1) : contrôle quotidien de 100 % des URL du plan du site, dans le WORKER
 * (les crons GitHub partent avec des heures de retard).
 *
 * ÉTEINTE PAR DÉFAUT : sans `SEO_COHERENCE_PLAN_ENABLED="true"` EXACT, elle saute avant toute lecture.
 * Aucune migration : état dans `ContentGenConfig`, clé `seo:coherence-plan`.
 *
 * Débit BORNÉ : 2 requêtes en parallèle, 150 ms de pause entre deux requêtes d'une même voie,
 * 10 s de délai, et un budget de temps par passage (le contrôle reprend au curseur au passage suivant :
 * le plan compte ~1 700 URL, la file du worker n'a qu'une voie). Le planificateur appelle la tâche
 * plusieurs fois entre 02 h et 06 h ; une fois le jour terminé, les passages suivants sautent.
 * Si le worker s'arrête (mise en ligne), le passage écrit son avance et rend la main : rien n'est refait.
 *
 * Alerte Telegram (technique, `MONITORING_ALERT`) à la fin du contrôle seulement : « nouvelle incohérence »
 * = écart absent du dernier contrôle terminé. Des motifs fixes et des chemins du site : aucune donnée perso.
 */
import { enregistrerPoint, resumerCoherence } from "../series/ecrire";
import { createHash } from "node:crypto";
import type { PrismaClient } from "../../../../prisma/generated/client";
import { SITE_URL } from "../adaptateur/axion-lib-seo";
import { analyserRobots, estAutorise, type GroupeRobots } from "../hote/robots-txt";
import { ecartPlanActif } from "../inventaire/ecart-plan";
import { appliquerReleves, empreinteTexte, empreintesActif, type Releve } from "../empreintes";
import {
  ECARTS_MAX,
  classer,
  cleEcart,
  extraireCanonique,
  extraireLiensInternes,
  extraireLocsDates,
  extraireSousPlans,
  nouveauxEcarts,
  normaliserUrl,
  type Ecart,
  type Motif,
} from "./analyser";

export const CLE_CONFIG_COHERENCE = "seo:coherence-plan";
export const CONCURRENCE = 2;
export const PAUSE_ENTRE_REQUETES_MS = 150;
export const DELAI_REQUETE_MS = 10_000;
export const BUDGET_PASSAGE_MS = 20 * 60_000;
/** Part du budget d'un passage réservée aux URL du plan ; le reste est GARANTI aux liens internes. */
export const PART_BUDGET_URLS = 0.8;
export const LIENS_MAX_PAR_PAGE = 100;
export const LIENS_CIBLES_MAX_PAR_PASSAGE = 3_000;
const HISTORIQUE_JOURS = 14;
const SOUS_PLANS_MAX = 200;
const OCTETS_MAX = 2_000_000;
const AGENT = "Mozilla/5.0 (compatible; AxionIA-SEO-Coherence/1.0; +https://axion-ia.com)";

export function coherencePlanActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_COHERENCE_PLAN_ENABLED"] === "true";
}

export interface ResumeJour {
  readonly leJour: string;
  readonly total: number;
  readonly ok: number;
  readonly ecarts: number;
  /** Vrai si le contrôle du jour n'a pas atteint la fin du plan (curseur < total). */
  readonly incomplet?: boolean;
  /** P-sitemap-2 : sous-plans de l'index illisibles ce jour-là (comptés, jamais sautés en silence). */
  readonly illisibles?: number;
}

export interface EtatCoherence {
  readonly leJour: string;
  readonly termine: boolean;
  /** Index de la prochaine URL à contrôler dans la liste du plan. */
  readonly curseur: number;
  readonly total: number;
  /** Empreinte du plan lu au premier passage du jour : un changement en cours de jour décale le curseur. */
  readonly empreinte?: string;
  readonly ok: number;
  readonly parMotif: Readonly<Record<string, number>>;
  readonly parSousPlan: Readonly<Record<string, { total: number; ecarts: number }>>;
  /** Au plus 500, les premiers rencontrés (au-delà : liste tronquée, signalée dans l'alerte). */
  readonly ecarts: ReadonlyArray<Ecart>;
  readonly liens: {
    readonly verifies: number;
    readonly casses: number;
    readonly rediriges: number;
  };
  /** Clés des écarts du dernier contrôle TERMINÉ (base de « nouvelle incohérence »). */
  readonly dernieresCles: ReadonlyArray<string>;
  readonly historique: ReadonlyArray<ResumeJour>;
  /** Défaut 537 : liens internes (cible, page source) d'un passage coupé, à contrôler au suivant. */
  readonly liensEnAttente?: ReadonlyArray<readonly [string, string]>;
  /** P-sitemap-2 : nombre de sous-plans de l'index illisibles au dernier passage du jour. */
  readonly illisibles?: number;
}

export type IssueCoherence =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly controlees: number;
      readonly termine: boolean;
      readonly nouveaux: number;
      /** Vrai si l'arrêt du worker a coupé le passage avant la fin : une suite reste à faire. */
      readonly interrompu?: true;
    };

export interface DepsCoherence {
  /** `seoPageEmpreinte` n'est lu que si `SEO_EMPREINTES_ENABLED="true"` (V2-6). */
  readonly prisma: Pick<PrismaClient, "contentGenConfig"> &
    Partial<Pick<PrismaClient, "seoPageEmpreinte">>;
  /** Envoie l'alerte ; true si un canal a confirmé. Absent : aucune alerte. */
  readonly alerter?: (a: { titre: string; detail: string; cle: string }) => Promise<boolean>;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetchImpl?: typeof fetch;
  readonly maintenant?: () => Date;
  readonly pause?: (ms: number) => Promise<void>;
  readonly base?: string;
  readonly budgetMs?: number;
  readonly concurrence?: number;
  /** Vrai dès que le worker s'arrête : lu avant chaque URL et chaque lien. */
  readonly arretDemande?: (() => boolean) | undefined;
}

export function jourParis(d: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(d);
}

function etatVide(leJour: string, precedent: EtatCoherence | null): EtatCoherence {
  return {
    leJour,
    termine: false,
    curseur: 0,
    total: 0,
    ok: 0,
    parMotif: {},
    parSousPlan: {},
    ecarts: [],
    liens: { verifies: 0, casses: 0, rediriges: 0 },
    dernieresCles: precedent?.dernieresCles ?? [],
    historique: precedent?.historique ?? [],
  };
}

function lireEtat(valeur: unknown): EtatCoherence | null {
  if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur)) return null;
  const v = valeur as Partial<EtatCoherence>;
  if (typeof v.leJour !== "string" || typeof v.curseur !== "number") return null;
  return {
    ...etatVide(v.leJour, null),
    ...v,
    ecarts: Array.isArray(v.ecarts) ? v.ecarts : [],
    dernieresCles: Array.isArray(v.dernieresCles) ? v.dernieresCles : [],
    historique: Array.isArray(v.historique) ? v.historique : [],
  } as EtatCoherence;
}

interface Obtenu {
  readonly statut: number | null;
  readonly location: string | null;
  readonly xRobotsTag: string | null;
  readonly typeContenu: string | null;
  readonly html: string;
}

export async function obtenir(
  f: typeof fetch,
  url: string,
  methode: "GET" | "HEAD",
): Promise<Obtenu> {
  try {
    const r = await f(url, {
      method: methode,
      redirect: "manual",
      headers: { "user-agent": AGENT, accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(DELAI_REQUETE_MS),
    });
    let html = "";
    if (methode === "GET" && r.status === 200) {
      try {
        html = (await r.text()).slice(0, OCTETS_MAX);
      } catch {
        html = "";
      }
    }
    return {
      statut: r.status,
      location: r.headers.get("location"),
      xRobotsTag: r.headers.get("x-robots-tag"),
      typeContenu: r.headers.get("content-type"),
      html,
    };
  } catch {
    return { statut: null, location: null, xRobotsTag: null, typeContenu: null, html: "" };
  }
}

async function lireTexte(f: typeof fetch, url: string): Promise<string | null> {
  try {
    const r = await f(url, {
      headers: { "user-agent": AGENT },
      signal: AbortSignal.timeout(30_000),
    });
    return r.status === 200 ? (await r.text()).slice(0, 20_000_000) : null;
  } catch {
    return null;
  }
}

/** Liste ordonnée des URL du plan (index → sous-plans → URL), avec le sous-plan d'origine. */
async function listerPlan(
  f: typeof fetch,
  base: string,
): Promise<{
  readonly urls: ReadonlyArray<{ url: string; sousPlan: string; lastmod: string | null }>;
  /** Sous-plans listés par l'index mais illisibles (compté, jamais sauté en silence : P-sitemap-2). */
  readonly illisibles: number;
} | null> {
  const index = await lireTexte(f, `${base}/sitemap-index.xml`);
  if (index === null) return null;
  const sousPlans = extraireSousPlans(index).slice(0, SOUS_PLANS_MAX);
  const out: Array<{ url: string; sousPlan: string; lastmod: string | null }> = [];
  const vus = new Set<string>();
  let illisibles = 0;
  for (const sp of sousPlans) {
    const xml = await lireTexte(f, sp);
    if (xml === null) {
      illisibles += 1;
      continue;
    }
    let nom = sp;
    try {
      nom = new URL(sp).pathname;
    } catch {
      /* garde l'adresse brute */
    }
    for (const { loc: u, lastmod } of extraireLocsDates(xml)) {
      const n = normaliserUrl(u);
      if (!n || vus.has(n)) continue;
      vus.add(n);
      out.push({ url: u, sousPlan: nom, lastmod });
    }
  }
  return { urls: out, illisibles };
}

export async function tacheCoherencePlan(deps: DepsCoherence): Promise<IssueCoherence> {
  const env = deps.env ?? process.env;
  if (!coherencePlanActif(env)) return { issue: "saute", motif: "eteint" };
  const f = deps.fetchImpl ?? fetch;
  const maintenant = deps.maintenant ?? (() => new Date());
  const pause = deps.pause ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const base = (deps.base ?? SITE_URL).replace(/\/$/, "");
  const budgetMs = deps.budgetMs ?? BUDGET_PASSAGE_MS;
  const debut = maintenant().getTime();
  const jour = jourParis(maintenant());

  const ligne = await deps.prisma.contentGenConfig.findUnique({
    where: { key: CLE_CONFIG_COHERENCE },
  });
  const precedent = lireEtat(ligne?.value);
  if (precedent?.leJour === jour && precedent.termine) {
    return { issue: "saute", motif: "deja_fait" };
  }
  let etat: EtatCoherence = precedent?.leJour === jour ? precedent : etatVide(jour, precedent);

  // Un contrôle de la veille jamais terminé ne doit pas disparaître en silence : trace dans
  // l'historique (`incomplet`) et alerte une seule fois (le jour de départ est remis à zéro ensuite).
  if (precedent && precedent.leJour !== jour && !precedent.termine && precedent.total > 0) {
    etat = {
      ...etat,
      historique: [
        ...etat.historique.filter((h) => h.leJour !== precedent.leJour),
        {
          leJour: precedent.leJour,
          total: precedent.total,
          ok: precedent.ok,
          ecarts: precedent.ecarts.length,
          incomplet: true,
        },
      ].slice(-HISTORIQUE_JOURS),
    };
    if (deps.alerter) {
      await deps.alerter({
        titre: `Plan du site ↔ pages : contrôle du ${precedent.leJour} incomplet`,
        detail: `Le contrôle n'a couvert que ${precedent.curseur} URL sur ${precedent.total} avant la fin des passages de la nuit. Les écarts de ce jour ne sont pas comparés. Voir le débit (2 voies) ou le budget par passage.`,
        cle: `seo-coherence-plan-incomplet:${precedent.leJour}`,
      });
    }
  }

  const listage = await listerPlan(f, base);
  if (listage === null || listage.urls.length === 0) {
    return { issue: "saute", motif: "plan_illisible" };
  }
  const plan = listage.urls;
  const illisibles = listage.illisibles;
  const empreinte = createHash("sha1")
    .update(plan.map((p) => p.url).join("\n"))
    .digest("hex");
  if (etat.empreinte && etat.empreinte !== empreinte && etat.curseur > 0) {
    // Plan modifié entre deux passages du même jour : le curseur peut décaler de quelques URL.
    console.warn(
      `[seo-pilotage] coherence-plan : le plan a changé en cours de jour (curseur ${etat.curseur}), quelques URL peuvent être sautées ou refaites`,
    );
  }

  const robotsTxt = await lireTexte(f, `${base}/robots.txt`);
  const groupes: ReadonlyArray<GroupeRobots> = robotsTxt ? analyserRobots(robotsTxt).groupes : [];
  const autorisee = (url: string): boolean => {
    try {
      const u = new URL(url);
      return estAutorise(groupes, "Googlebot", `${u.pathname}${u.search}`);
    } catch {
      return true;
    }
  };

  const ecarts: Ecart[] = [...etat.ecarts];
  const parMotif: Record<string, number> = { ...etat.parMotif };
  const parSousPlan: Record<string, { total: number; ecarts: number }> = {};
  for (const [k, v] of Object.entries(etat.parSousPlan)) parSousPlan[k] = { ...v };
  let ok = etat.ok;
  let curseur = etat.curseur;
  let liensVerifies = etat.liens.verifies;
  let liensCasses = etat.liens.casses;
  let liensRediriges = etat.liens.rediriges;
  const cibles = new Map<string, { statut: number | null; location: string | null }>();
  // cible → page source ; d'abord les liens laissés par un passage coupé du même jour.
  const ciblesAFaire = new Map<string, string>(etat.liensEnAttente ?? []);
  const arrete = (): boolean => deps.arretDemande?.() === true;
  let controlees = 0;
  const nombre = (m: string): void => {
    parMotif[m] = (parMotif[m] ?? 0) + 1;
  };

  // V2-6 : empreintes du texte principal, relevées sur les pages DÉJÀ lues (aucune requête de plus).
  const suivreEmpreintes = empreintesActif(env) && deps.prisma.seoPageEmpreinte !== undefined;
  const releves: Releve[] = [];
  const verifierUne = async (item: {
    url: string;
    sousPlan: string;
    lastmod: string | null;
  }): Promise<void> => {
    let o = await obtenir(f, item.url, "GET");
    let motif = classer(item.url, o, autorisee(item.url));
    if (motif !== "ok") {
      // Deuxième essai avant de retenir un écart (une coupure réseau n'est pas une incohérence).
      await pause(1_000);
      o = await obtenir(f, item.url, "GET");
      motif = classer(item.url, o, autorisee(item.url));
    }
    const sp = (parSousPlan[item.sousPlan] ??= { total: 0, ecarts: 0 });
    sp.total += 1;
    const cle = normaliserUrl(item.url);
    if (cle) cibles.set(cle, { statut: o.statut, location: o.location });
    if (motif === "ok") {
      ok += 1;
      if (suivreEmpreintes && o.html) {
        try {
          const u = new URL(item.url);
          releves.push({
            chemin: `${u.pathname}${u.search}`.slice(0, 1000),
            sousPlan: item.sousPlan.slice(0, 200),
            empreinte: empreinteTexte(o.html),
            lastmodAnnonce: item.lastmod,
          });
        } catch {
          /* adresse illisible : pas d'empreinte */
        }
      }
      if (o.html) {
        const sources = extraireLiensInternes(o.html, item.url, LIENS_MAX_PAR_PAGE);
        for (const c of sources) if (!ciblesAFaire.has(c)) ciblesAFaire.set(c, item.url);
      }
      return;
    }
    // P-sitemap-6 (éteint par défaut) : la canonique « ailleurs » mène-t-elle à une page qui répond 200 ?
    let cibleCanonique: { cible: string; statut: number } | null = null;
    if (motif === "canonique_differente" && ecartPlanActif(env)) {
      const canon = extraireCanonique(o.html, item.url);
      // Hôte du site seulement : on n'interroge jamais une adresse tierce.
      if (canon !== null && canon.startsWith(`${base}/`)) {
        let c = await obtenir(f, canon, "HEAD");
        if (c.statut !== 200) {
          // Deuxième essai, comme pour les URL du plan : une panne passagère n'est pas un écart.
          await pause(1_000);
          c = await obtenir(f, canon, "HEAD");
        }
        // 429 = quota : on ne sait rien de la cible.
        if (c.statut !== null && c.statut !== 200 && c.statut !== 429) {
          cibleCanonique = { cible: canon, statut: c.statut };
          motif = "canonique_vers_erreur";
        }
        await pause(PAUSE_ENTRE_REQUETES_MS);
      }
    }
    nombre(motif);
    sp.ecarts += 1;
    if (ecarts.length < ECARTS_MAX) {
      ecarts.push({
        url: item.url,
        motif,
        sousPlan: item.sousPlan,
        ...(cibleCanonique
          ? { cible: cibleCanonique.cible, detail: String(cibleCanonique.statut) }
          : o.statut !== null
            ? { detail: String(o.statut) }
            : {}),
      });
    }
  };

  // Voies parallèles bornées : 2 requêtes à la fois, une pause après chacune.
  const voies = Math.max(1, deps.concurrence ?? CONCURRENCE);
  let prochain = curseur;
  const fin = plan.length;
  const termineDansBudget = (): boolean => maintenant().getTime() - debut >= budgetMs;
  // Les URL du plan s'arrêtent avant la fin du budget : le reste est réservé aux liens internes.
  const budgetUrlsEpuise = (): boolean =>
    maintenant().getTime() - debut >= budgetMs * PART_BUDGET_URLS;
  const voie = async (): Promise<void> => {
    while (prochain < fin && !budgetUrlsEpuise() && !arrete()) {
      const i = prochain++;
      await verifierUne(plan[i]!);
      controlees += 1;
      await pause(PAUSE_ENTRE_REQUETES_MS);
    }
  };
  await Promise.all(Array.from({ length: voies }, () => voie()));
  // Les voies finissent leurs URL en cours : toutes celles prises avant `prochain` sont faites.
  curseur = Math.min(prochain, fin);

  // Liens internes : chaque cible une fois par passage, HEAD, hors budget des URL déjà vues du plan.
  const etaitSurLePlan = new Set(plan.map((p) => normaliserUrl(p.url)));
  let aVerifier = 0;
  let liensEnAttente: Array<readonly [string, string]> = [];
  const clesVues = new Set(ecarts.map(cleEcart));
  for (const [cible, source] of ciblesAFaire) {
    if (arrete()) {
      // La cible en cours et les suivantes sont gardées ; celles du plan sont jugées ailleurs.
      const restantes = [...ciblesAFaire];
      liensEnAttente = restantes
        .slice(restantes.findIndex(([c]) => c === cible))
        .filter(([c]) => !etaitSurLePlan.has(c))
        .slice(0, LIENS_CIBLES_MAX_PAR_PASSAGE);
      break;
    }
    if (aVerifier >= LIENS_CIBLES_MAX_PAR_PASSAGE || termineDansBudget()) break;
    // Une cible du plan est déjà jugée par le contrôle des URL du plan : pas de double compte.
    if (etaitSurLePlan.has(cible)) continue;
    let r = cibles.get(cible);
    if (!r) {
      const o = await obtenir(f, cible, "HEAD");
      r = { statut: o.statut, location: o.location };
      cibles.set(cible, r);
      aVerifier += 1;
      await pause(PAUSE_ENTRE_REQUETES_MS);
    }
    liensVerifies += 1;
    if (r.statut === null) continue; // illisible : pas de conclusion
    const casse = r.statut >= 400;
    const redirige = [301, 302, 303, 307, 308].includes(r.statut);
    if (!casse && !redirige) continue;
    const motif: Motif = casse ? "lien_casse" : "lien_redirige";
    const ecart: Ecart = { url: source, motif, cible, detail: String(r.statut) };
    // Le même lien (nav, pied de page) revient d'un passage à l'autre : un seul écart, un seul compte.
    if (clesVues.has(cleEcart(ecart))) continue;
    clesVues.add(cleEcart(ecart));
    if (casse) liensCasses += 1;
    else liensRediriges += 1;
    nombre(motif);
    if (ecarts.length < ECARTS_MAX) ecarts.push(ecart);
  }

  // V2-6 : application des empreintes relevées pendant ce passage. Une panne ici ne fait pas échouer le contrôle.
  if (suivreEmpreintes && releves.length > 0) {
    try {
      const b = await appliquerReleves(
        {
          seoPageEmpreinte: deps.prisma.seoPageEmpreinte!,
          contentGenConfig: deps.prisma.contentGenConfig,
        },
        releves,
        {
          jour: new Date(`${jour}T00:00:00.000Z`),
          maintenant: maintenant(),
        },
      );
      if (b.issue === "fait" && b.gabarit && deps.alerter) {
        await deps.alerter({
          titre: `Dates des pages : changement de gabarit ignoré (${b.gabarit.pages} pages)`,
          detail: `${b.gabarit.pages} page(s) ont changé de texte principal le même jour (sous-plans : ${b.gabarit.sousPlans.join(", ")}). Leurs empreintes sont remplacées SANS changer leur date de modification : un changement de gabarit n'est pas une modification de contenu.`,
          cle: `seo-empreintes-gabarit:${jour}`,
        });
      }
    } catch (e) {
      console.error(
        `[seo-pilotage] empreintes en échec : ${e instanceof Error ? e.name : "erreur"}`,
      );
    }
  }

  // Des liens en attente : le contrôle du jour n'est pas fini, même si toutes les URL sont lues.
  const termine = curseur >= fin && liensEnAttente.length === 0;
  let nouveaux = 0;
  let historique = etat.historique;
  let dernieresCles = etat.dernieresCles;
  if (termine) {
    const nouvelles = nouveauxEcarts(ecarts, etat.dernieresCles);
    nouveaux = nouvelles.length;
    dernieresCles = ecarts.map(cleEcart);
    historique = [
      ...etat.historique.filter((h) => h.leJour !== jour),
      { leJour: jour, total: fin, ok, ecarts: ecarts.length, incomplet: false, illisibles },
    ].slice(-HISTORIQUE_JOURS);
    if (nouveaux > 0 && deps.alerter) {
      const exemples = nouvelles
        .slice(0, 5)
        .map((e) => `${e.motif} ${shortPath(e.url)}${e.cible ? ` → ${shortPath(e.cible)}` : ""}`)
        .join(" ; ");
      await deps.alerter({
        titre: `Plan du site ↔ pages : ${nouveaux} nouvelle(s) incohérence(s)`,
        detail:
          `${nouveaux} écart(s) absent(s) du contrôle précédent sur ${fin} URL du plan. Exemples : ${exemples}. Détail : console, onglet Indexation.` +
          (ecarts.length >= ECARTS_MAX
            ? ` Liste tronquée à ${ECARTS_MAX} écarts : les « nouveaux » dépendent de l'ordre de rencontre et peuvent osciller.`
            : ""),
        cle: `seo-coherence-plan:${jour}`,
      });
    }
  }

  const suivant: EtatCoherence = {
    leJour: jour,
    termine,
    curseur,
    total: fin,
    empreinte,
    ok,
    parMotif,
    parSousPlan,
    ecarts,
    liens: { verifies: liensVerifies, casses: liensCasses, rediriges: liensRediriges },
    dernieresCles,
    historique,
    illisibles,
    ...(liensEnAttente.length > 0 ? { liensEnAttente } : {}),
  };
  const json = JSON.parse(JSON.stringify(suivant)) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_CONFIG_COHERENCE },
    update: { value: json },
    create: {
      key: CLE_CONFIG_COHERENCE,
      value: json,
      description: "Contrôle quotidien du plan du site : écarts et historique 14 jours (V2-1)",
    },
  });
  await enregistrerPoint(
    deps.prisma,
    "coherence-plan",
    resumerCoherence(suivant),
    maintenant(),
    env,
  );
  return {
    issue: "fait",
    controlees,
    termine,
    nouveaux,
    ...(!termine && arrete() ? { interrompu: true as const } : {}),
  };
}

function shortPath(u: string): string {
  try {
    const x = new URL(u);
    return `${x.pathname}${x.search}`.slice(0, 120);
  } catch {
    return u.slice(0, 120);
  }
}
