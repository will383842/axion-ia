/**
 * P-dc-7 · Échantillonnage stratifié « Explorée, actuellement non indexée » par famille d'URL.
 *
 * Aucune API ne liste ce motif : la seule mesure possible est un échantillon. Chaque semaine, 30
 * adresses par famille (kb-fact, blog, villes, glossaire, actualités, service × ville, FAQ) sont
 * tirées au sort, puis inspectées sous le quota PARTAGÉ (usage `familles`, 50 par jour, cédés par la
 * rotation). Le tirage est reproductible : même semaine et mêmes adresses, même échantillon (tri par
 * empreinte), donc un passage interrompu reprend où il s'était arrêté.
 *
 * ÉTEINTE PAR DÉFAUT : sans `INSPECTION_FAMILLES_ENABLED="true"` EXACT (et `CONTENT_PILOTAGE_SEO`), la
 * tâche saute AVANT toute lecture. Sans migration : l'état de la semaine et un historique de 8 semaines
 * vivent dans un seul JSON `ContentGenConfig` (clé {@link CLE_CONFIG_FAMILLES}) ; l'historique des
 * pages (`GscInspection`) n'est pas touché.
 *
 * Le taux est donné avec son intervalle de Wilson. Chaque relevé garde `lastCrawlTime` : une
 * inspection antérieure à la mise en ligne d'une correction ne doit pas servir à la juger.
 * Données : chemins publics et états de couverture ; jamais une requête de recherche ni une personne.
 */
import { createHash } from "node:crypto";

import type { PrismaClient } from "../../../../prisma/generated/client";
import { buildStub, estTableAbsente, pilotageSeoActif } from "../interrupteur";
import { INTERVALLE_MIN_MS, reserverInspections, type MagasinQuota } from "./quota";
import { ERREURS_DE_SUITE_MAX, type ArretRotation, type ResultatInspection } from "./rotation";

export const CLE_CONFIG_FAMILLES = "seo_inspection_familles";
/** Adresses tirées par famille et par semaine. */
export const TAILLE_ECHANTILLON = 30;
export const SEMAINES_GARDEES = 8;
const PROPRIETE = "https://axion-ia.com";

export interface FamilleUrl {
  readonly nom: string;
  /** Motif du chemin (sans requête ni ancre). */
  readonly motif: RegExp;
}

/** Familles définies par motif d'URL : des DONNÉES, à compléter sans toucher à la logique. */
export const FAMILLES_URL: ReadonlyArray<FamilleUrl> = [
  { nom: "kb_fact", motif: /^\/fr\/connaissances\/kb-fact-[^/]+$/ },
  { nom: "blog", motif: /^\/fr\/blog\/[^/]+$/ },
  { nom: "villes", motif: /^\/fr\/implantations\/[^/]+(?:\/[^/]+)?$/ },
  { nom: "glossaire", motif: /^\/fr\/glossaire\/[^/]+$/ },
  { nom: "actualites", motif: /^\/fr\/actualites\/[^/]+$/ },
  { nom: "service_ville", motif: /^\/fr\/[^/]+\/par-ville\/[^/]+$/ },
  { nom: "faq", motif: /^\/fr\/faq\/[^/]+$/ },
];

export function inspectionFamillesActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["INSPECTION_FAMILLES_ENABLED"] === "true" && pilotageSeoActif(env);
}

export function familleDe(chemin: string): string | null {
  for (const f of FAMILLES_URL) if (f.motif.test(chemin)) return f.nom;
  return null;
}

/** Lundi (UTC) de la semaine du jour donné, `AAAA-MM-JJ` : la graine du tirage. */
export function semaineDe(d: Date): string {
  const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const decalage = (new Date(t).getUTCDay() + 6) % 7;
  return new Date(t - decalage * 86_400_000).toISOString().slice(0, 10);
}

const empreinte = (graine: string, chemin: string): string =>
  createHash("sha256").update(`${graine}|${chemin}`).digest("hex");

/**
 * Tirage reproductible : tri des chemins par empreinte (graine = semaine + famille), puis les
 * `taille` premiers. Indépendant de l'ordre d'entrée ; sans doublon.
 */
export function tirerEchantillon(
  chemins: readonly string[],
  semaine: string,
  famille: string,
  taille: number = TAILLE_ECHANTILLON,
): string[] {
  const graine = `${semaine}|${famille}`;
  return [...new Set(chemins)]
    .map((c) => ({ c, h: empreinte(graine, c) }))
    .sort((a, b) => (a.h < b.h ? -1 : a.h > b.h ? 1 : 0))
    .slice(0, Math.max(0, Math.floor(taille)))
    .map((x) => x.c);
}

export type EtatPage = "indexee" | "exploree_non_indexee" | "autre_non_indexee" | "inconnu";

/** Classe une inspection : « Explorée, actuellement non indexée » est le motif visé. */
export function etatDePage(verdict: string | null, couverture: string | null): EtatPage {
  const c = (couverture ?? "").toLowerCase();
  // « non indexée » contient « indexée » : les états non indexés passent en premier.
  if (/crawled.*not indexed|explor.*non index/.test(c)) return "exploree_non_indexee";
  if (/not indexed|non index|excluded|exclue/.test(c)) return "autre_non_indexee";
  if (verdict === "PASS" || /indexed|indexée/.test(c)) return "indexee";
  if (verdict === null && c === "") return "inconnu";
  return "autre_non_indexee";
}

/** Intervalle de Wilson à 95 % d'une proportion ; `null` si n = 0. */
export function wilson(k: number, n: number): { bas: number; haut: number } | null {
  if (!(n > 0) || k < 0 || k > n) return null;
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / d;
  const marge = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return { bas: Math.max(0, centre - marge), haut: Math.min(1, centre + marge) };
}

export interface ReleveFamille {
  readonly chemin: string;
  readonly etat: EtatPage;
  readonly inspecteLe: string;
  /** `lastCrawlTime` de Google, ou `null`. */
  readonly dernierPassage: string | null;
}

export interface FamilleSemaine {
  readonly tires: readonly string[];
  readonly releves: readonly ReleveFamille[];
  /** Adresses déjà en échec cette semaine : retentées APRÈS les autres (elles bloqueraient la file). */
  readonly echouees?: readonly string[];
}

export interface TauxFamille {
  readonly n: number;
  readonly exploreeNonIndexee: number;
  /** Proportion « Explorée, non indexée » ; `null` sans inspection (jamais 0). */
  readonly taux: number | null;
  readonly bas: number | null;
  readonly haut: number | null;
}

export interface EtatFamilles {
  readonly semaine: string;
  readonly familles: Readonly<Record<string, FamilleSemaine>>;
  readonly historique: ReadonlyArray<{
    readonly semaine: string;
    readonly familles: Readonly<Record<string, TauxFamille>>;
  }>;
}

export function tauxDe(releves: readonly ReleveFamille[]): TauxFamille {
  const connus = releves.filter((r) => r.etat !== "inconnu");
  const n = connus.length;
  const k = connus.filter((r) => r.etat === "exploree_non_indexee").length;
  const w = wilson(k, n);
  const arrondi = (x: number) => Math.round(x * 1000) / 1000;
  return {
    n,
    exploreeNonIndexee: k,
    taux: n > 0 ? arrondi(k / n) : null,
    bas: w ? arrondi(w.bas) : null,
    haut: w ? arrondi(w.haut) : null,
  };
}

export function tauxParFamille(
  familles: Readonly<Record<string, FamilleSemaine>>,
): Record<string, TauxFamille> {
  return Object.fromEntries(Object.entries(familles).map(([nom, f]) => [nom, tauxDe(f.releves)]));
}

/** Lecture tolérante de l'état stocké : toute forme inattendue rend `null`. */
export function lireEtat(valeur: unknown): EtatFamilles | null {
  if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur)) return null;
  const o = valeur as Record<string, unknown>;
  if (typeof o["semaine"] !== "string") return null;
  if (typeof o["familles"] !== "object" || o["familles"] === null) return null;
  if (!Array.isArray(o["historique"])) return null;
  return valeur as EtatFamilles;
}

/** Bascule de semaine : la précédente rejoint l'historique (8 semaines), la nouvelle est vide. */
export function ouvrirSemaine(precedent: EtatFamilles | null, semaine: string): EtatFamilles {
  if (precedent && precedent.semaine === semaine) return precedent;
  const historique = precedent
    ? [
        ...precedent.historique,
        { semaine: precedent.semaine, familles: tauxParFamille(precedent.familles) },
      ].slice(-SEMAINES_GARDEES)
    : [];
  return { semaine, familles: {}, historique };
}

export interface DepsFamilles {
  readonly prisma: Pick<PrismaClient, "seoUrlConnue" | "contentGenConfig">;
  readonly magasinQuota: MagasinQuota;
  readonly inspecter: (url: string) => Promise<ResultatInspection>;
  readonly attendre: (ms: number) => Promise<void>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
  /** Vrai dès que le worker s'arrête : les relevés déjà faits sont alors écrits, au lieu d'être perdus. */
  readonly arretDemande?: (() => boolean) | undefined;
}

export type IssueFamilles =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly inspectees: number;
      readonly echecs: number;
      readonly restantes: number;
      readonly arret: ArretRotation;
    };

export async function tacheEchantillonFamilles(deps: DepsFamilles): Promise<IssueFamilles> {
  const env = deps.env ?? process.env;
  if (!inspectionFamillesActive(env)) return { issue: "saute", motif: "eteint" };
  if (buildStub(env)) return { issue: "saute", motif: "build_stub" };
  const maintenant = deps.maintenant ?? (() => new Date());
  const semaine = semaineDe(maintenant());

  try {
    const [lues, ligne] = await Promise.all([
      deps.prisma.seoUrlConnue.findMany({
        where: { chemin: { startsWith: "/fr/" }, NOT: { chemin: { contains: "?" } } },
        select: { chemin: true },
      }),
      deps.prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_FAMILLES } }),
    ]);
    const parFamille = new Map<string, string[]>();
    for (const { chemin } of lues) {
      const f = familleDe(chemin);
      if (f) parFamille.set(f, [...(parFamille.get(f) ?? []), chemin]);
    }

    const etat = ouvrirSemaine(lireEtat(ligne?.value), semaine);
    const familles: Record<string, FamilleSemaine> = { ...etat.familles };
    const aFaire: Array<{ famille: string; chemin: string }> = [];
    for (const [famille, chemins] of parFamille) {
      const tires = tirerEchantillon(chemins, semaine, famille);
      const dejaTires = familles[famille]?.tires ?? [];
      // Un échantillon déjà tiré cette semaine reste le même : seules les adresses non relevées restent.
      const base = dejaTires.length > 0 ? dejaTires : tires;
      const faits = new Set((familles[famille]?.releves ?? []).map((r) => r.chemin));
      familles[famille] = {
        ...familles[famille],
        tires: base,
        releves: familles[famille]?.releves ?? [],
      };
      for (const chemin of base) if (!faits.has(chemin)) aFaire.push({ famille, chemin });
    }
    const dejaEchouee = (x: { famille: string; chemin: string }): number =>
      familles[x.famille]?.echouees?.includes(x.chemin) ? 1 : 0;
    aFaire.sort((a, b) => dejaEchouee(a) - dejaEchouee(b));

    let inspectees = 0;
    let echecs = 0;
    let deSuite = 0;
    let premier = true;
    let arret: ArretRotation = "fini";
    let restantes = aFaire.length;
    for (const { famille, chemin } of aFaire) {
      if (deps.arretDemande?.()) {
        arret = "arret_worker";
        break;
      }
      if (
        (await reserverInspections(deps.magasinQuota, "familles", 1, maintenant(), {
          famillesActif: true,
        })) < 1
      ) {
        arret = "quota_jour";
        break;
      }
      if (!premier) await deps.attendre(INTERVALLE_MIN_MS);
      premier = false;
      const r = await deps.inspecter(`${PROPRIETE}${chemin}`);
      if (r.etat !== "ok") {
        if (r.etat === "quota") {
          arret = "quota_google";
          break;
        }
        if (r.etat === "identifiants_absents") {
          arret = "identifiants_absents";
          break;
        }
        echecs++;
        const e = familles[famille]!;
        familles[famille] = { ...e, echouees: [...new Set([...(e.echouees ?? []), chemin])] };
        if (++deSuite >= ERREURS_DE_SUITE_MAX) {
          arret = "erreurs_de_suite";
          break;
        }
        continue;
      }
      deSuite = 0;
      const f = familles[famille]!;
      familles[famille] = {
        ...f,
        releves: [
          ...f.releves,
          {
            chemin,
            etat: etatDePage(r.resultat.verdict ?? null, r.resultat.couverture ?? null),
            inspecteLe: maintenant().toISOString(),
            dernierPassage: r.resultat.dernierPassageRobot
              ? r.resultat.dernierPassageRobot.toISOString()
              : null,
          },
        ],
      };
      inspectees++;
      restantes--;
    }

    const valeur = JSON.parse(
      JSON.stringify({ semaine, familles, historique: etat.historique }),
    ) as object;
    await deps.prisma.contentGenConfig.upsert({
      where: { key: CLE_CONFIG_FAMILLES },
      update: { value: valeur },
      create: {
        key: CLE_CONFIG_FAMILLES,
        value: valeur,
        description: "Échantillon « Explorée, non indexée » par famille d'URL (P-dc-7)",
      },
    });
    return { issue: "fait", inspectees, echecs, restantes, arret };
  } catch (e) {
    if (estTableAbsente(e)) return { issue: "saute", motif: "table_absente" };
    throw e;
  }
}
