/**
 * Tâche `plans-du-site-index` (P-sitemap-2) : cohérence de l'index des plans, une fois par jour.
 *
 * ÉTEINTE PAR DÉFAUT, sous le même interrupteur que P-sitemap-1 (`SEO_PLANS_DU_SITE_ENABLED`). COÛT NUL :
 * lit nos propres plans et, si l'appelant la fournit, la liste des plans de la Search Console (lecture seule).
 * Aucune migration : état dans `ContentGenConfig`, clé `seo:plans-du-site-index`. Aucune action sur la Search
 * Console ni sur le site : elle rapporte, l'humain tranche.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { SITE_URL } from "../adaptateur/axion-lib-seo";
import { extraireLocs, extraireSousPlans } from "../coherence-plan/analyser";
import { buildStub } from "../interrupteur";
import { plansDuSiteActif } from "./tache";
import { abandonner, texteBorne } from "./lecture";
import {
  PLANS_CANDIDATS_ORPHELINS,
  cheminDePlan,
  connusDeGoogleAbsents,
  libelleMotif,
  orphelins,
  plansListesEnDefaut,
  plansPerdus,
  videsNormaux,
  type AnomalieIndex,
  type LecturePlan,
} from "./index-coherence";
import {
  MOTIFS_INFO,
  defautsDUnPlan,
  doublonsEntrePlans,
  estPlanDePages,
  libelleQualite,
  type DefautQualite,
} from "./qualite";
import {
  evaluerLastmod,
  lastmodsDeLIndex,
  libelleLastmod,
  mesurerLastmod,
  type MemoireLastmod,
} from "./lastmod";

export const CLE_CONFIG_PLANS_INDEX = "seo:plans-du-site-index";
const SOUS_PLANS_MAX = 200;
const DELAI_MS = 30_000;
const AGENT = "Mozilla/5.0 (compatible; AxionIA-SEO-Plans/1.0; +https://axion-ia.com)";

export interface EtatIndex {
  readonly leJour: string;
  /** Chemins des plans listés à l'index au dernier relevé. */
  readonly plans: ReadonlyArray<string>;
  /** P-sitemap-3 : mémoire des dates par plan (empreinte du contenu, date d'index, jours d'avance). */
  readonly lastmods?: Readonly<Record<string, MemoireLastmod>>;
  /** Constats du jour (cohérence, dates, qualité), montrés par le bloc « Plans du site ». */
  readonly constats?: ReadonlyArray<{ readonly chemin: string; readonly libelle: string }>;
  /** Clés des alertes parties et dont la cause dure : pas de répétition chaque jour, ré-armées à la correction. */
  readonly alertes?: ReadonlyArray<string>;
}

export type IssueIndex =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly plans: number;
      readonly anomalies: number;
      readonly alertes: number;
      readonly illisibles: number;
      /** P-sitemap-3 : constats de dates (hors « info »). */
      readonly constatsLastmod: number;
      /** P-sitemap-7 : défauts de contenu des plans (hors « info »). */
      readonly defautsQualite: number;
    };

export interface DepsIndex {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly alerter?: (a: { titre: string; detail: string; cle: string }) => Promise<boolean>;
  /** Plans connus de la Search Console (chemins ou adresses) ; `null` = illisible : ce détecteur se tait. */
  readonly plansGoogle?: () => Promise<ReadonlyArray<string> | null>;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetchImpl?: typeof fetch;
  readonly maintenant?: () => Date;
  readonly base?: string;
}

function lireEtat(valeur: unknown): EtatIndex | null {
  if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur)) return null;
  const v = valeur as Partial<EtatIndex>;
  if (typeof v.leJour !== "string" || !Array.isArray(v.plans)) return null;
  const lastmods: Record<string, MemoireLastmod> = {};
  for (const [k, m] of Object.entries(v.lastmods ?? {})) {
    if (typeof m?.empreinte === "string" && typeof m?.avances === "number") {
      lastmods[k] = {
        empreinte: m.empreinte,
        avances: m.avances,
        lastmodIndex: typeof m.lastmodIndex === "string" ? m.lastmodIndex : null,
      };
    }
  }
  return {
    leJour: v.leJour,
    plans: v.plans.filter((p): p is string => typeof p === "string"),
    lastmods,
    alertes: Array.isArray(v.alertes)
      ? v.alertes.filter((c): c is string => typeof c === "string")
      : [],
  };
}

async function lire(
  f: typeof fetch,
  url: string,
): Promise<{ statut: number | null; corps: string; sha: string | null }> {
  try {
    const r = await f(url, {
      headers: { "user-agent": AGENT },
      signal: AbortSignal.timeout(DELAI_MS),
    });
    const sha = r.headers.get("x-axion-build-sha");
    if (r.status !== 200) {
      await abandonner(r);
      return { statut: r.status, corps: "", sha };
    }
    return { statut: r.status, corps: await texteBorne(r), sha };
  } catch {
    return { statut: null, corps: "", sha: null };
  }
}

export async function tachePlansDuSiteIndex(deps: DepsIndex): Promise<IssueIndex> {
  const env = deps.env ?? process.env;
  if (!plansDuSiteActif(env)) return { issue: "saute", motif: "eteint" };
  if (buildStub(env)) return { issue: "saute", motif: "build_stub" };
  const f = deps.fetchImpl ?? fetch;
  const jour = (deps.maintenant ?? (() => new Date()))().toISOString().slice(0, 10);
  const base = (deps.base ?? SITE_URL).replace(/\/$/, "");

  const ligne = await deps.prisma.contentGenConfig.findUnique({
    where: { key: CLE_CONFIG_PLANS_INDEX },
  });
  const precedent = lireEtat(ligne?.value);
  if (precedent?.leJour === jour) return { issue: "saute", motif: "deja_fait" };

  const index = await lire(f, `${base}/sitemap-index.xml`);
  if (index.statut !== 200) return { issue: "saute", motif: "index_illisible" };
  const adresses = extraireSousPlans(index.corps).slice(0, SOUS_PLANS_MAX);
  if (adresses.length === 0) return { issue: "saute", motif: "index_vide" };
  const chemins = adresses.map(cheminDePlan);
  const dansIndex = new Set(chemins);

  const lectures: LecturePlan[] = [];
  const corpsPlans = new Map<string, string>();
  for (let i = 0; i < adresses.length; i += 1) {
    const r = await lire(f, adresses[i]!);
    if (r.statut === 200) corpsPlans.set(chemins[i]!, r.corps);
    lectures.push({
      chemin: chemins[i]!,
      statut: r.statut,
      urls: r.statut === 200 ? extraireLocs(r.corps).length : 0,
    });
  }
  const illisibles = lectures.filter((l) => l.statut === null || l.statut >= 400).length;

  const candidats: LecturePlan[] = [];
  for (const chemin of PLANS_CANDIDATS_ORPHELINS) {
    if (dansIndex.has(chemin)) continue;
    const r = await lire(f, `${base}${chemin}`);
    candidats.push({
      chemin,
      statut: r.statut,
      urls: r.statut === 200 ? extraireLocs(r.corps).length : 0,
    });
  }

  let google: ReadonlyArray<string> | null = null;
  if (deps.plansGoogle) {
    try {
      google = await deps.plansGoogle();
    } catch {
      google = null;
    }
  }

  const videsVoulus = videsNormaux(candidats);
  const anomalies: AnomalieIndex[] = [
    ...plansListesEnDefaut(lectures),
    ...orphelins(candidats, dansIndex).orphelins,
    ...(google ? connusDeGoogleAbsents(google, dansIndex) : []),
    ...plansPerdus(precedent?.plans ?? null, dansIndex),
  ].filter(
    (a) =>
      !(
        videsVoulus.has(a.chemin) &&
        (a.motif === "plan_perdu" || a.motif === "inconnu_de_l_index_google")
      ),
  );

  // P-sitemap-3 : dates honnêtes, plan par plan (un plan illisible n'a pas de constat : un doute se tait).
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const datesIndex = lastmodsDeLIndex(index.corps);
  // Un plan listé mais illisible aujourd'hui garde sa mémoire de la veille (sinon il repartirait de zéro et
  // un plan lu un jour sur deux ne serait jamais comparé).
  const lastmods: Record<string, MemoireLastmod> = {};
  for (const chemin of chemins) {
    const avant = precedent?.lastmods?.[chemin];
    if (avant && !corpsPlans.has(chemin)) lastmods[chemin] = avant;
  }
  const constatsDates: Array<{ chemin: string; motif: string; libelle: string }> = [];
  for (const [chemin, corps] of corpsPlans) {
    const e = evaluerLastmod({
      chemin,
      mesure: mesurerLastmod(corps),
      lastmodIndex: datesIndex.get(chemin) ?? null,
      avant: precedent?.lastmods?.[chemin] ?? null,
      maintenant,
    });
    lastmods[chemin] = e.memoire;
    for (const c of e.constats) {
      if (!c.info) {
        constatsDates.push({ chemin, motif: c.motif, libelle: libelleLastmod(c.motif) });
      }
    }
  }

  // P-sitemap-7 : qualité du contenu des plans (lecture seule ; une valeur en cause par motif et par plan).
  const defauts: DefautQualite[] = [];
  const plansDePages: Array<{ chemin: string; xml: string }> = [];
  for (const [chemin, corps] of corpsPlans) {
    defauts.push(...defautsDUnPlan(chemin, corps));
    if (estPlanDePages(chemin)) plansDePages.push({ chemin, xml: corps });
  }
  defauts.push(...doublonsEntrePlans(plansDePages));
  const defautsAlertes = defauts.filter((d) => !MOTIFS_INFO.has(d.motif));

  const aAlerter = [
    ...anomalies.map((a) => ({
      titre: `Plans du site : ${libelleMotif(a.motif)}`,
      detail: `${a.chemin} : ${libelleMotif(a.motif)}.${
        a.motif === "inconnu_de_l_index_google"
          ? " Proposition : le retirer dans la Search Console (geste de Will, jamais fait par l'équipe)."
          : a.motif === "plan_perdu"
            ? ` Mise en ligne servie ce jour : ${index.sha ?? "inconnue"}.`
            : ""
      }`,
      cle: `seo-plans-index:${a.motif}:${a.chemin}`,
    })),
    ...constatsDates.map((c) => ({
      titre: `Plans du site : ${c.libelle}`,
      detail: `${c.chemin} : ${c.libelle}. Aucune date n'est modifiée par l'outil ; à corriger dans le code du plan.`,
      cle: `seo-plans-lastmod:${c.motif}:${c.chemin}`,
    })),
    ...defautsAlertes.map((d) => ({
      titre: `Plans du site : ${libelleQualite(d.motif)}`,
      detail: `${d.chemin} : ${d.nombre} cas, par exemple ${d.exemple}. Aucune modification automatique.`,
      cle: `seo-plans-qualite:${d.motif}:${d.chemin}`,
    })),
  ];

  // Une alerte par cause : la notification ne dédoublonne que quelques minutes, l'état s'en charge.
  const dejaParties = new Set(precedent?.alertes ?? []);
  const actives = new Set(aAlerter.map((a) => a.cle));
  // Un doute ne ré-arme pas : plan illisible aujourd'hui, ou Search Console muette.
  const illisiblesDuJour = chemins.filter((c) => !corpsPlans.has(c));
  const memoire = new Set(
    [...dejaParties].filter(
      (cle) =>
        actives.has(cle) ||
        illisiblesDuJour.some((c) => cle.includes(c)) ||
        (google === null && cle.startsWith("seo-plans-index:inconnu_de_l_index_google:")),
    ),
  );
  let alertes = 0;
  if (deps.alerter) {
    for (const a of aAlerter) {
      if (dejaParties.has(a.cle)) continue;
      if (await deps.alerter(a)) {
        memoire.add(a.cle);
        alertes += 1;
      }
    }
  }

  // Copie JSON pure : les types `readonly` de l'état ne sont pas des `InputJsonValue` pour Prisma.
  const constats = [
    ...anomalies.map((a) => ({ chemin: a.chemin, libelle: libelleMotif(a.motif) })),
    ...constatsDates.map((c) => ({ chemin: c.chemin, libelle: c.libelle })),
    ...defautsAlertes.map((d) => ({ chemin: d.chemin, libelle: libelleQualite(d.motif) })),
  ];
  const etat: EtatIndex = {
    leJour: jour,
    plans: chemins,
    lastmods,
    constats,
    alertes: [...memoire],
  };
  const valeur = JSON.parse(JSON.stringify(etat)) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_CONFIG_PLANS_INDEX },
    create: { key: CLE_CONFIG_PLANS_INDEX, value: valeur },
    update: { value: valeur },
  });
  return {
    issue: "fait",
    plans: chemins.length,
    anomalies: anomalies.length,
    alertes,
    illisibles,
    constatsLastmod: constatsDates.length,
    defautsQualite: defautsAlertes.length,
  };
}
