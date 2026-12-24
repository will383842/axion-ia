/**
 * P-bing-6, médecin Bing : page inconnue de Bing → détecteur → recette « adresse inconnue » →
 * `FetchUrl` à J+1 ; `SubmitFeed` pour un sous-plan absent de `GetFeeds`.
 *
 * ÉTEINT par défaut (`BING_MEDECIN_ENABLED="true"` exact), étape du relevé quotidien. Aucune
 * migration : l'état vit dans `ContentGenConfig` (`seo:bing-medecin`). Chaque demande est marquée
 * AVANT l'appel (jamais de double envoi). Recette : la page doit répondre 200 sans noindex ; elle
 * vient du plan du site. Quota illisible ou épuisé : rien ne part. Aucune adresse dans un journal.
 * Témoin (cf. `temoin.ts`) : une part stable des pages inconnues est mise de côté
 * `RESERVE_TEMOIN_JOURS` jours, les jours où une demande part, puis demandée normalement.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import {
  plafondDeclare,
  planifierEnvoiBing,
  type QuotaDebut,
} from "../adaptateur/axion-lib-seo-bing-wmt-quota";
import { requeteBornee, texteBorne, type Fetcher } from "../sondes/http";
import { tirerGroupe } from "../actions/mesure";
import { SOURCE_RELEVE_JOUR } from "./releve";
import { RESERVE_TEMOIN_JOURS, suivreDemandesBing, type DepsTemoin } from "./temoin";

export const CLE_MEDECIN_BING = "seo:bing-medecin";
export const PAGES_CONTROLEES_PAR_JOUR = 20;
export const EXPLORATIONS_PAR_JOUR = 10;
export const PLANS_PAR_JOUR = 3;
export const SUIVIES_MAX = 200;
/** Une adresse déjà demandée (ou un plan soumis) n'est pas reprise avant ce délai. */
export const DELAI_REPRISE_JOURS = 30;
const ECHECS_MAX = 3;

export type IssueAppel = "ok" | "refus" | "inconnu";

export function bingMedecinActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["BING_MEDECIN_ENABLED"] === "true";
}

const META_NOINDEX =
  /<meta(?=[^>]*\bname=["']robots["'])(?=[^>]*\bcontent=["'][^"']*noindex)[^>]*>/i;

/** Contrôle avant `FetchUrl` : 200 DIRECT (une redirection n'est pas suivie) et aucun noindex. */
export async function pageSaineHttp(fetcher: Fetcher, url: string): Promise<boolean> {
  const r = await requeteBornee(fetcher, url, { redirect: "manual" });
  if (!r.ok || r.res.status !== 200) return false;
  if (/noindex/i.test(r.res.headers.get("x-robots-tag") ?? "")) return false;
  return !META_NOINDEX.test(await texteBorne(r.res));
}

interface Etat {
  curseur: number;
  pages: Record<string, { vueLe: string; demandeLe?: string; temoinLe?: string; libere?: boolean }>;
  plans: Record<string, string>;
}

export interface DepsMedecin {
  readonly prisma: Pick<PrismaClient, "seoMotifJour"> & DepsTemoin["prisma"];
  readonly plansDuSite: () => Promise<
    ReadonlyArray<{ readonly plan: string; readonly urls: ReadonlyArray<string> }>
  >;
  readonly plansBing: () => Promise<ReadonlyArray<{ readonly url: string }> | null>;
  readonly infoUrl: (url: string) => Promise<{ readonly explored: boolean } | null>;
  /** Première étape de la recette : 200 et ni noindex. */
  readonly pageSaine: (url: string) => Promise<boolean>;
  readonly quota: () => Promise<{
    readonly dailyQuota: number | null;
    readonly monthlyQuota: number | null;
  } | null>;
  readonly debutQuota: (q: {
    readonly dailyQuota: number | null;
    readonly monthlyQuota: number | null;
  }) => Promise<QuotaDebut | null>;
  readonly fetchUrl: (url: string) => Promise<IssueAppel>;
  readonly soumettrePlan: (url: string) => Promise<IssueAppel>;
  readonly maintenant?: Date;
  readonly site?: string;
  /** Tirage stable du témoin (par défaut : une adresse sur cinq). */
  readonly estTemoin?: (url: string) => boolean;
}

const sansBarre = (u: string) => u.replace(/\/+$/, "").toLowerCase();

/** Demandes déjà faites ce jour : les plafonds tiennent même si le relevé est rejoué. */
const faitsLe = (jour: string, dates: ReadonlyArray<string | undefined>) =>
  dates.filter((d) => d === jour).length;

function lireEtat(brut: unknown): Etat {
  const v = (brut ?? {}) as Partial<Etat>;
  return { curseur: v.curseur ?? 0, pages: v.pages ?? {}, plans: v.plans ?? {} };
}

export async function tacheBingMedecin(deps: DepsMedecin): Promise<void> {
  if (!bingMedecinActif()) return;
  const t = deps.maintenant ?? new Date();
  const jour = t.toISOString().slice(0, 10);
  const perime = new Date(t.getTime() - DELAI_REPRISE_JOURS * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const finReserve = new Date(t.getTime() - RESERVE_TEMOIN_JOURS * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const estTemoin = deps.estTemoin ?? ((u: string) => tirerGroupe(u) === "temoin");
  const site = (deps.site ?? process.env["NEXT_PUBLIC_SITE_URL"] ?? "https://axion-ia.com").replace(
    /\/+$/,
    "",
  );

  const ligne = await deps.prisma.contentGenConfig.findUnique({
    where: { key: CLE_MEDECIN_BING },
  });
  const etat = lireEtat(ligne?.value);
  for (const [u, p] of Object.entries(etat.pages)) {
    if (p.demandeLe && p.demandeLe < perime) delete etat.pages[u];
  }
  const sauver = async () => {
    const value = JSON.parse(JSON.stringify(etat)) as never;
    await deps.prisma.contentGenConfig.upsert({
      where: { key: CLE_MEDECIN_BING },
      update: { value },
      create: {
        key: CLE_MEDECIN_BING,
        value,
        description: "Médecin Bing : pages inconnues suivies et demandes déjà faites (P-bing-6)",
      },
    });
  };

  const plans = await deps.plansDuSite();

  // Sous-plans absents chez Bing. Liste Bing illisible : on ne sait pas, on ne soumet rien.
  let soumis = 0;
  const connus = await deps.plansBing();
  if (connus) {
    const chezBing = new Set(connus.map((p) => sansBarre(p.url)));
    const manquants = plans
      .filter((p) => p.plan !== "/sitemap.xml")
      .map((p) => `${site}${p.plan}`)
      .filter((u) => !chezBing.has(sansBarre(u)) && !((etat.plans[u] ?? "") >= perime))
      .slice(0, Math.max(0, PLANS_PAR_JOUR - faitsLe(jour, Object.values(etat.plans))));
    for (const u of manquants) {
      etat.plans[u] = jour;
      await sauver();
      const r = await deps.soumettrePlan(u);
      if (r === "refus") delete etat.plans[u];
      if (r === "ok") soumis++;
    }
  }

  // J+1 et après : les pages vues inconnues un jour précédent.
  const resteDuJour =
    EXPLORATIONS_PAR_JOUR -
    faitsLe(
      jour,
      Object.values(etat.pages).map((p) => p.demandeLe),
    );
  const aDemander: string[] = [];
  let echecs = 0;
  for (const [u, p] of Object.entries(etat.pages)) {
    if (p.demandeLe || p.vueLe >= jour) continue;
    if (p.temoinLe) {
      if (p.temoinLe >= finReserve) continue;
      delete p.temoinLe;
      p.libere = true;
    }
    if (aDemander.length >= resteDuJour || echecs >= ECHECS_MAX) break;
    const info = await deps.infoUrl(u);
    if (info === null) {
      echecs++;
      continue;
    }
    echecs = 0;
    if (info.explored || !(await deps.pageSaine(u))) delete etat.pages[u];
    else aDemander.push(u);
  }

  // Connue depuis plus longtemps que la réserve sans jour de demande : elle n'attend pas davantage.
  const reservables = aDemander.filter((u) => {
    const p = etat.pages[u]!;
    return !p.libere && p.vueLe >= finReserve && estTemoin(u);
  });
  const aEnvoyer = aDemander.filter((u) => !reservables.includes(u));
  const parties: string[] = [];
  if (aEnvoyer.length > 0) {
    const q = await deps.quota();
    // Quota du jour non lu (réponse de forme inattendue) : rien ne part.
    if (q && q.dailyQuota !== null) {
      const plan = planifierEnvoiBing(
        aEnvoyer.length,
        q,
        plafondDeclare(),
        await deps.debutQuota(q),
      );
      for (const u of aEnvoyer.slice(0, plan.envoyer)) {
        const p = etat.pages[u]!;
        p.demandeLe = jour;
        await sauver();
        const r = await deps.fetchUrl(u);
        if (r === "refus") delete p.demandeLe;
        if (r === "ok") parties.push(u);
      }
    }
  }

  const demandees = parties.length;
  // Sans demande partie ce jour, pas de témoin : il n'y aurait rien à comparer.
  const temoins = demandees > 0 ? reservables : [];
  for (const u of temoins) etat.pages[u]!.temoinLe = jour;

  // Détection du jour : une tranche tournante des adresses du plan.
  const urls = [...new Set(plans.flatMap((p) => p.urls))].sort();
  let inconnues = 0;
  let lues = 0;
  echecs = 0;
  const debut = urls.length > 0 ? etat.curseur % urls.length : 0;
  for (let i = 0; i < Math.min(urls.length, PAGES_CONTROLEES_PAR_JOUR); i++) {
    // Un seul tour de détection par jour, même si le relevé est rejoué.
    if (ligne && (ligne.value as { jour?: string }).jour === jour) break;
    if (Object.keys(etat.pages).length >= SUIVIES_MAX || echecs >= ECHECS_MAX) break;
    const u = urls[(debut + i) % urls.length]!;
    etat.curseur = debut + i + 1;
    if (etat.pages[u]) continue;
    const info = await deps.infoUrl(u);
    if (info === null) {
      echecs++;
      continue;
    }
    echecs = 0;
    lues++;
    if (!info.explored) {
      etat.pages[u] = { vueLe: jour };
      inconnues++;
    }
  }
  Object.assign(etat, { jour });
  await sauver();
  await suivreDemandesBing(deps, jour, [
    ...parties.map((url) => ({ url, groupe: "demandee" as const })),
    ...temoins.map((url) => ({ url, groupe: "temoin" as const })),
  ]);

  const date = new Date(`${jour}T00:00:00Z`);
  const compteurs: Array<[string, number, boolean]> = [
    ["medecin_pages_inconnues", inconnues, lues > 0],
    ["medecin_explorations_demandees", demandees, demandees > 0],
    ["medecin_plans_soumis", soumis, soumis > 0],
  ];
  for (const [motif, nombre, mesure] of compteurs) {
    if (!mesure) continue;
    const cle = { date, source: SOURCE_RELEVE_JOUR, motif, famille: "" };
    await deps.prisma.seoMotifJour.upsert({
      where: { date_source_motif_famille: cle },
      create: { ...cle, nombre },
      update: { nombre },
    });
  }
}
