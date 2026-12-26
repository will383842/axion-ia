/**
 * Tâche `inventaire-urls` (V2-4 a) : l'inventaire de TOUTES les adresses que Google connaît, avec ce qu'on
 * attend de chacune. Quotidienne, dans le WORKER, sans appel à Google.
 *
 * ÉTEINTE PAR DÉFAUT : sans `SEO_INVENTAIRE_ENABLED="true"` EXACT (et `CONTENT_PILOTAGE_SEO="true"`), elle
 * saute AVANT toute lecture (aucun appel Prisma ni réseau). Table absente (fenêtre « deux conteneurs ») :
 * « saute : table absente ».
 *
 * Sources, toutes sans appel externe :
 *  1. `SiteRoute` publiques ; 2. chemins distincts de `GscPageJour` sur 16 mois (`groupBy` SQL, pages de 5 000 avec
 *  curseur, jamais tronqués) ; 3. le plan du site (index + sous-plans de PAGES, pas d'images) ;
 *  4. CSV « Pages » (colonne `vuCsvLe`, posée par l'import V2-5) ; 5. Googlebot (colonne posée plus tard, H8).
 *
 * Écriture idempotente : `createMany skipDuplicates` des nouvelles adresses, puis `updateMany` par lot qui
 * ne touche que les lignes dont la date « vu » n'est pas déjà celle du jour. Deux passages le même jour =
 * mêmes lignes. Aucune suppression : une adresse n'est jamais retirée de l'inventaire.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { SITE_URL } from "../adaptateur/axion-lib-seo";
import { RAISONS_HORS_INDEX } from "../adaptateur/axion-server-site-explorer-indexability";
import { extraireLocs, extraireSousPlans } from "../coherence-plan/analyser";
import { buildStub, estTableAbsente, pilotageSeoActif } from "../interrupteur";
import { normaliserAdresse, type AdresseNormalisee } from "./adresse";
import { lireCheminsGsc, PAGE_GSC, type PrismaGscChemins } from "./chemins-gsc";
import { ecartPlanActif, lireHub, majEcartPlan, type PrismaEcartPlan } from "./ecart-plan";
import { classerAdresse, type ContexteFamilles, type FamilleHorsIndex } from "./familles";
import { lireDepartementsSansContenu } from "../adaptateur/axion-lib-equipe-departements-sans-contenu";
import { majRegistreDisparues, type IssueRegistre } from "./registre-disparues";
import { lecteurDeRedirections } from "../redirections-declarees/declarations";

export const TAILLE_LOT = 500;
export { PAGE_GSC };
export const MISES_A_JOUR_MAX = 2_000;
export const MOIS_GSC = 16;
// Aligné sur le contrôle V2-1 (`coherence-plan/tache.ts`, SOUS_PLANS_MAX = 200).
const SOUS_PLANS_MAX = 200;
const DELAI_MS = 30_000;
const AGENT = "Mozilla/5.0 (compatible; AxionIA-SEO-Inventaire/1.0; +https://axion-ia.com)";

export function inventaireActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_INVENTAIRE_ENABLED"] === "true" && pilotageSeoActif(env);
}

export interface DepsInventaire {
  readonly prisma: Pick<PrismaClient, "siteRoute" | "seoUrlConnue"> & {
    readonly gscPageJour: PrismaGscChemins["gscPageJour"];
    /** P-technique-2 : registre des URL disparues du plan. Absent = registre non tenu. */
    readonly contentGenConfig?: Pick<PrismaClient["contentGenConfig"], "findUnique" | "upsert">;
  } & Partial<Pick<PrismaEcartPlan, "articleTranslation" | "knowledgeTranslation">>;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetchImpl?: typeof fetch;
  readonly maintenant?: () => Date;
  readonly base?: string;
}

export type IssueInventaire =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly total: number;
      readonly creees: number;
      readonly reclassees: number;
      readonly parSource: Readonly<Record<"siteRoute" | "plan" | "gscPerf", number>>;
      readonly registre?: IssueRegistre | { readonly issue: "saute"; readonly motif: "erreur" };
    };

/**
 * Raison écrite par la découverte des pages → famille, donc réponse attendue. Une raison absente d'ici
 * (ville hors liste, palier d'article…) garde les règles de `familles.ts`. `robots` n'y est pas : un
 * téléchargement est déjà reconnu à son adresse.
 */
const FAMILLE_PAR_RAISON: Readonly<Record<string, FamilleHorsIndex>> = {
  [RAISONS_HORS_INDEX.fermee]: "page_fermee",
  [RAISONS_HORS_INDEX.privee]: "page_privee",
  [RAISONS_HORS_INDEX.ficheNoindex]: "page_fermee",
  [RAISONS_HORS_INDEX.redirigee]: "page_redirigee",
  [RAISONS_HORS_INDEX.canoniqueAilleurs]: "page_canonique_ailleurs",
  [RAISONS_HORS_INDEX.eteinte]: "page_eteinte",
};

interface Candidat {
  readonly norm: AdresseNormalisee;
  siteRouteId: string | null;
  siteRoute: boolean;
  plan: boolean;
  gscPerf: boolean;
}

export const jourParis = (d: Date): string =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(d);

const lots = <T>(liste: ReadonlyArray<T>, n: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < liste.length; i += n) out.push(liste.slice(i, i + n));
  return out;
};

async function lireTexte(f: typeof fetch, url: string): Promise<string | null> {
  try {
    const r = await f(url, {
      headers: { "user-agent": AGENT },
      signal: AbortSignal.timeout(DELAI_MS),
    });
    return r.status === 200 ? (await r.text()).slice(0, 20_000_000) : null;
  } catch {
    return null;
  }
}

/**
 * Adresses des PAGES du plan (les sous-plans d'images n'ont pas de page à inventorier).
 * Tout-ou-rien : un sous-plan illisible, ou plus de sous-plans que le plafond, rend `null` (plan
 * incomplet) : lu à moitié, il ferait perdre « au plan » à des pages qui y sont et les reclasserait à tort.
 */
async function lirePlan(f: typeof fetch, base: string): Promise<string[] | null> {
  const index = await lireTexte(f, `${base}/sitemap-index.xml`);
  if (index === null) return null;
  const sousPlans = extraireSousPlans(index).filter((u) => !/image/i.test(u));
  if (sousPlans.length > SOUS_PLANS_MAX) return null;
  const out: string[] = [];
  for (const sp of sousPlans) {
    const xml = await lireTexte(f, sp);
    if (xml === null) return null;
    out.push(...extraireLocs(xml));
  }
  return out;
}

export async function tacheInventaireUrls(deps: DepsInventaire): Promise<IssueInventaire> {
  const env = deps.env ?? process.env;
  if (!inventaireActif(env)) return { issue: "saute", motif: "eteint" };
  if (buildStub(env)) return { issue: "saute", motif: "build_stub" };
  const f = deps.fetchImpl ?? fetch;
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const base = (deps.base ?? SITE_URL).replace(/\/$/, "");
  const jour = new Date(`${jourParis(maintenant)}T00:00:00.000Z`);
  const depuisGsc = new Date(maintenant);
  depuisGsc.setUTCMonth(depuisGsc.getUTCMonth() - MOIS_GSC);

  try {
    const [routes, cheminsGsc, adressesPlan] = await Promise.all([
      deps.prisma.siteRoute.findMany({
        where: {
          visibility: "public",
          status: "live",
          removedAt: null,
          pathRendered: { not: null },
          NOT: { pathRendered: { contains: "[" } },
        },
        orderBy: { pathRendered: "asc" },
        select: { id: true, pathRendered: true, isIndexable: true, noindexReason: true },
      }),
      lireCheminsGsc(deps.prisma, depuisGsc),
      lirePlan(f, base),
    ]);

    const candidats = new Map<string, Candidat>();
    const prendre = (brut: string, source: "siteRoute" | "plan" | "gscPerf", id?: string): void => {
      const norm = normaliserAdresse(brut);
      if (!norm) return;
      let c = candidats.get(norm.adresse);
      if (!c) {
        c = { norm, siteRouteId: null, siteRoute: false, plan: false, gscPerf: false };
        candidats.set(norm.adresse, c);
      }
      c[source] = true;
      if (id && !c.siteRouteId) c.siteRouteId = id;
    };
    const routesIndexables = new Set<string>();
    const fermees: Array<readonly [string, FamilleHorsIndex]> = [];
    for (const r of routes) {
      if (!r.pathRendered) continue;
      prendre(`${base}${r.pathRendered}`, "siteRoute", r.id);
      if (r.isIndexable) {
        const n = normaliserAdresse(`${base}${r.pathRendered}`);
        if (n) routesIndexables.add(n.chemin);
        continue;
      }
      const famille = r.noindexReason ? FAMILLE_PAR_RAISON[r.noindexReason] : undefined;
      const n = famille ? normaliserAdresse(`${base}${r.pathRendered}`) : null;
      if (famille && n) fermees.push([n.chemin, famille]);
    }
    // Deux lignes pour un même chemin : « à indexer » l'emporte, un écart ne se cache pas.
    const horsIndex = new Map(fermees.filter(([c]) => !routesIndexables.has(c)));
    const cheminsDuPlan = new Set<string>();
    for (const u of adressesPlan ?? []) {
      prendre(u, "plan");
      const n = normaliserAdresse(u);
      if (n) cheminsDuPlan.add(n.chemin);
    }
    for (const c of cheminsGsc) prendre(c, "gscPerf");

    // Plan illisible : sans lui, une page indexable serait classée « noindex voulu » à tort : on ne
    // reclasse rien ce soir-là (les nouvelles adresses restent « à classer »).
    const contexte: ContexteFamilles | null =
      adressesPlan === null
        ? null
        : { cheminsDuPlan, routesIndexables, horsIndex, estRedirigee: lecteurDeRedirections() };

    const existantes = await deps.prisma.seoUrlConnue.findMany({
      select: { adresse: true, famille: true, etatAttendu: true, siteRouteId: true },
    });
    const connues = new Map(existantes.map((e) => [e.adresse, e]));

    const classement = (c: Candidat) =>
      contexte
        ? classerAdresse(c.norm, contexte)
        : { famille: "a_classer", etatAttendu: "a_classer" as const };

    // 1. Créations.
    const neuves = [...candidats.values()].filter((c) => !connues.has(c.norm.adresse));
    for (const lot of lots(neuves, TAILLE_LOT)) {
      await deps.prisma.seoUrlConnue.createMany({
        data: lot.map((c) => {
          const k = classement(c);
          return {
            adresse: c.norm.adresse,
            chemin: c.norm.chemin,
            famille: k.famille,
            etatAttendu: k.etatAttendu,
            siteRouteId: c.siteRouteId,
          };
        }),
        skipDuplicates: true,
      });
    }

    // 2. Reclassement (règle changée, plan lu) et rattachement à une route : unitaire, borné.
    let reclassees = 0;
    if (contexte) {
      for (const c of candidats.values()) {
        if (reclassees >= MISES_A_JOUR_MAX) break;
        const e = connues.get(c.norm.adresse);
        if (!e) continue;
        const k = classement(c);
        const route = c.siteRouteId && !e.siteRouteId ? c.siteRouteId : null;
        if (k.famille === e.famille && k.etatAttendu === e.etatAttendu && !route) continue;
        await deps.prisma.seoUrlConnue.update({
          where: { adresse: c.norm.adresse },
          data: {
            famille: k.famille,
            etatAttendu: k.etatAttendu,
            ...(route ? { siteRouteId: route } : {}),
          },
        });
        reclassees += 1;
      }
    }

    // 3. Dates « vu » par source, par lot ; seules les lignes pas déjà à jour du jour sont écrites.
    const sources = [
      ["siteRoute", "vuSiteRouteLe"],
      ["plan", "vuPlanLe"],
      ["gscPerf", "vuGscPerfLe"],
    ] as const;
    const parSource = { siteRoute: 0, plan: 0, gscPerf: 0 };
    for (const [source, colonne] of sources) {
      const adresses = [...candidats.values()].filter((c) => c[source]).map((c) => c.norm.adresse);
      parSource[source] = adresses.length;
      if (source === "plan" && adressesPlan === null) continue;
      for (const lot of lots(adresses, TAILLE_LOT)) {
        await deps.prisma.seoUrlConnue.updateMany({
          where: {
            adresse: { in: lot },
            OR: [{ [colonne]: null }, { [colonne]: { lt: jour } }],
          },
          data: { [colonne]: jour },
        });
      }
    }

    // 4. Registre des URL disparues du plan (P-technique-2). Une panne ici ne fait pas échouer l'inventaire.
    let registre: NonNullable<Extract<IssueInventaire, { issue: "fait" }>["registre"]> | undefined;
    if (deps.prisma.contentGenConfig) {
      try {
        registre = await majRegistreDisparues(
          {
            seoUrlConnue: deps.prisma.seoUrlConnue,
            siteRoute: deps.prisma.siteRoute,
            contentGenConfig: deps.prisma.contentGenConfig,
          },
          {
            adressesPlan,
            jour,
            planComplet: adressesPlan !== null,
            env,
            departementsSansContenu: lireDepartementsSansContenu,
          },
        );
      } catch {
        registre = { issue: "saute", motif: "erreur" };
      }
    }

    // 5. P-sitemap-6 : écart plan ↔ base (éteint par défaut). Une panne ici ne fait pas échouer l'inventaire.
    const { contentGenConfig } = deps.prisma;
    if (ecartPlanActif(env) && contentGenConfig) {
      try {
        const routesVivantes = new Set<string>();
        for (const r of routes) {
          const n = r.pathRendered ? normaliserAdresse(`${base}${r.pathRendered}`) : null;
          if (n) routesVivantes.add(n.chemin);
        }
        await majEcartPlan(
          { ...deps.prisma, contentGenConfig },
          {
            adressesPlan,
            routesIndexables,
            routesVivantes,
            jour: jour.toISOString().slice(0, 10),
            env,
            base,
            lire: (url) => lireHub(f, url),
          },
        );
      } catch (e) {
        console.error(
          `[seo-pilotage] écart plan/base en échec : ${e instanceof Error ? e.name : "erreur"}`,
        );
      }
    }

    return {
      issue: "fait",
      total: candidats.size,
      creees: neuves.length,
      reclassees,
      parSource,
      ...(registre ? { registre } : {}),
    };
  } catch (e) {
    if (estTableAbsente(e)) return { issue: "saute", motif: "table_absente" };
    throw e;
  }
}
