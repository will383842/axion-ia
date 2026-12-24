/**
 * Tâche des retraits du plan (P-sitemap-8). ÉTEINTE PAR DÉFAUT : sans
 * `SEO_PLANS_CORRECTION_AUTO_ENABLED="true"` EXACT (et le pilotage), aucune lecture.
 *
 * Deux modes, rangés dans `ContentGenConfig` (`seo:plans-exclusions`, champ `mode`) :
 * - `proposition` (défaut, tant que la décision D-Q1 n'est pas « oui ») : une alerte par adresse, rien n'est retiré ;
 * - `auto` : retrait journalisé (`SeoModification`, cible « plan »), annulable en un clic.
 *
 * Elle ne lit que les plans servis par `app/sitemap.ts` et `sitemap-blog.xml` (les seuls qui appliquent la
 * liste d'exclusion). Aucune migration, aucune action sur la Search Console.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { exigerColonnesRegistre } from "../actions/registre";
import { SITE_URL } from "../adaptateur/axion-lib-seo";
import { CLE_CONFIG_RETRAITS } from "../adaptateur/axion-lib-seo-plans-exclusions";
import { extraireLocs, extraireSousPlans } from "../coherence-plan/analyser";
import { normaliserChemin } from "../donnees/chemins";
import { buildStub, pilotageSeoActif } from "../interrupteur";
import { lireClicsParCheminTousTypes } from "../lecture-unique/clics-google";
import { texteBorne, abandonner } from "./lecture";
import {
  appliquerReleves,
  defautDe,
  lireEtatRetraits,
  verdictRetrait,
  type EtatRetraits,
} from "./retraits";

export { CLE_CONFIG_RETRAITS };

/** Adresses vérifiées par passage (les suspectes et les retirées en plus), en rotation quotidienne. */
export const ADRESSES_PAR_JOUR = 150;
const DELAI_MS = 20_000;
const AGENT = "Mozilla/5.0 (compatible; AxionIA-SEO-Plans/1.0; +https://axion-ia.com)";
const PLAN_APPLIQUANT = /^\/(?:sitemap\/[a-z0-9-]+|sitemap-blog)\.xml$/;
const ORIGINE = "plans-du-site";

export function retraitsActifs(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_PLANS_CORRECTION_AUTO_ENABLED"] === "true" && pilotageSeoActif(env);
}

export interface DepsRetraits {
  readonly prisma: Pick<
    PrismaClient,
    "contentGenConfig" | "gscPageJour" | "gscInspection" | "seoModification"
  >;
  readonly alerter?: (a: { titre: string; detail: string; cle: string }) => Promise<boolean>;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetchImpl?: typeof fetch;
  readonly base?: string;
  readonly maintenant?: () => Date;
  /** Mise à jour Google en cours pendant la fenêtre de mesure (G2-1) ; absent = non. */
  readonly perturbe?: (depuis: Date, jusqua: Date) => Promise<boolean>;
}

export type IssueRetraits =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly verifiees: number;
      readonly retires: number;
      readonly propositions: number;
      readonly reintegres: number;
    };

async function corpsDe(f: typeof fetch, url: string): Promise<string | null> {
  try {
    const r = await f(url, {
      headers: { "user-agent": AGENT },
      signal: AbortSignal.timeout(DELAI_MS),
    });
    if (r.status === 200) return await texteBorne(r);
    await abandonner(r);
    return null;
  } catch {
    return null;
  }
}

async function relever(f: typeof fetch, url: string) {
  try {
    const r = await f(url, {
      headers: { "user-agent": AGENT },
      redirect: "manual",
      signal: AbortSignal.timeout(DELAI_MS),
    });
    const corps = r.status === 200 ? await texteBorne(r) : (await abandonner(r), "");
    return defautDe(url, {
      statut: r.status,
      corps: corps ?? "",
      enTeteRobots: r.headers.get("x-robots-tag"),
      location: r.headers.get("location"),
    });
  } catch {
    return "illisible" as const;
  }
}

async function adressesDuPlan(f: typeof fetch, base: string): Promise<string[]> {
  const index = await corpsDe(f, `${base}/sitemap-index.xml`);
  if (index === null) return [];
  const chemins = new Set<string>();
  for (const sp of extraireSousPlans(index)) {
    const u = new URL(sp, base);
    if (!PLAN_APPLIQUANT.test(u.pathname)) continue;
    const xml = await corpsDe(f, `${base}${u.pathname}`);
    for (const loc of xml === null ? [] : extraireLocs(xml)) {
      const l = new URL(loc, base);
      if (l.origin === new URL(base).origin) chemins.add(l.pathname);
    }
  }
  return [...chemins].sort();
}

/** J+14 puis J+28 après un retrait appliqué : un verdict par fenêtre, écrit dans `mesureApres`. */
async function mesurer(deps: DepsRetraits, etat: EtatRetraits, maintenant: Date): Promise<void> {
  const lignes = await deps.prisma.seoModification.findMany({
    where: { origine: ORIGINE, cibleType: "plan", etat: { in: ["appliquee", "annulee"] } },
    select: {
      id: true,
      cibleId: true,
      url: true,
      etat: true,
      appliqueeLe: true,
      mesureApres: true,
    },
    take: 200,
  });
  for (const l of lignes) {
    if (!l.appliqueeLe) continue;
    const age = (maintenant.getTime() - l.appliqueeLe.getTime()) / 86_400_000;
    const deja = (l.mesureApres ?? {}) as Record<string, string>;
    const fenetre = age >= 28 && !deja["j28"] ? "j28" : age >= 14 && !deja["j14"] ? "j14" : null;
    if (!fenetre) continue;
    // `cibleId` est tronqué à 120 caractères ; l'adresse entière est dans `url`.
    const chemin = l.url ?? l.cibleId;
    const insp = await deps.prisma.gscInspection.findFirst({
      where: { chemin: normaliserChemin(chemin) ?? chemin, inspecteLe: { gt: l.appliqueeLe } },
      orderBy: { inspecteLe: "desc" },
      select: { verdict: true },
    });
    const verdict = verdictRetrait({
      inspection: insp?.verdict ?? null,
      reintegree: l.etat === "annulee" || !etat.exclus[chemin],
      perturbe: (await deps.perturbe?.(l.appliqueeLe, maintenant)) ?? false,
    });
    await deps.prisma.seoModification.update({
      where: { id: l.id },
      data: {
        mesureApres: { ...deja, [fenetre]: verdict },
        // Le verdict de la ligne est celui de la dernière fenêtre (J+28).
        ...(fenetre === "j28" ? { verdict } : {}),
      },
    });
  }
}

export async function tacheRetraitsPlans(deps: DepsRetraits): Promise<IssueRetraits> {
  const env = deps.env ?? process.env;
  if (!retraitsActifs(env)) return { issue: "saute", motif: "eteint" };
  if (buildStub(env)) return { issue: "saute", motif: "build_stub" };
  await exigerColonnesRegistre(deps.prisma);
  const f = deps.fetchImpl ?? fetch;
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const base = (deps.base ?? SITE_URL).replace(/\/$/, "");

  const ligne = await deps.prisma.contentGenConfig.findUnique({
    where: { key: CLE_CONFIG_RETRAITS },
  });
  const etat = lireEtatRetraits(ligne?.value);
  const plan = await adressesDuPlan(f, base);
  if (plan.length === 0) return { issue: "saute", motif: "plan_illisible" };

  const jour = Math.floor(maintenant.getTime() / 86_400_000);
  const debut = (jour * ADRESSES_PAR_JOUR) % plan.length;
  const rotation = [...plan.slice(debut), ...plan.slice(0, debut)].slice(0, ADRESSES_PAR_JOUR);
  const aVerifier = [
    ...new Set([...Object.keys(etat.exclus), ...Object.keys(etat.suspects), ...rotation]),
  ];
  const releves = [];
  for (const chemin of aVerifier)
    releves.push({ chemin, motif: await relever(f, `${base}${chemin}`) });

  const fautifs = releves.filter((r) => r.motif !== null).map((r) => r.chemin);
  // La base range les chemins normalisés (décodés, en minuscules) ; le plan les donne encodés.
  const normalise = new Map(fautifs.map((c) => [c, normaliserChemin(c) ?? c]));
  const sommes = await lireClicsParCheminTousTypes(
    deps.prisma,
    [...new Set(normalise.values())],
    new Date(maintenant.getTime() - 28 * 86_400_000),
  );
  const clics = new Map(fautifs.map((c) => [c, sommes.get(normalise.get(c)!) ?? 0]));

  // Relu juste avant d'écrire : une annulation faite pendant les relevés ne doit pas être écrasée.
  const frais = lireEtatRetraits(
    (await deps.prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_RETRAITS } }))?.value,
  );
  const r = appliquerReleves({ etat: frais, releves, maintenant, clics, mode: frais.mode });

  // Copie JSON pure : les types `readonly` ne sont pas des `InputJsonValue` pour Prisma.
  const valeur = JSON.parse(JSON.stringify(r.etat)) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_CONFIG_RETRAITS },
    create: { key: CLE_CONFIG_RETRAITS, value: valeur },
    update: { value: valeur },
  });
  for (const x of r.retires) {
    await deps.prisma.seoModification.create({
      data: {
        cibleType: "plan",
        cibleId: x.chemin.slice(0, 120),
        url: x.chemin,
        champ: "exclusion_plan",
        etat: "appliquee",
        origine: ORIGINE,
        raison: `retrait du plan : ${x.motif}, deux relevés à 24 h`,
        recette: "retirer_du_plan",
        indicateur: "indexation",
        appliqueeLe: maintenant,
      },
    });
  }
  if (r.reintegres.length) {
    await deps.prisma.seoModification.updateMany({
      where: {
        origine: ORIGINE,
        cibleType: "plan",
        etat: "appliquee",
        url: { in: r.reintegres },
      },
      data: { etat: "annulee", annuleeLe: maintenant, annulePar: "reintegration" },
    });
  }
  await mesurer(deps, r.etat, maintenant);
  for (const p of r.propositions) {
    await deps.alerter?.({
      titre: "Adresse cassée dans le plan du site : retrait proposé",
      detail: `${p.chemin} : ${p.motif}, deux relevés à 24 h${p.clics > 0 ? `, ${p.clics} clic(s) sur 28 jours` : ""}. Rien n'a été retiré.`,
      cle: `seo-plans-retrait:${p.chemin}`,
    });
  }
  return {
    issue: "fait",
    verifiees: releves.length,
    retires: r.retires.length,
    propositions: r.propositions.length,
    reintegres: r.reintegres.length,
  };
}
