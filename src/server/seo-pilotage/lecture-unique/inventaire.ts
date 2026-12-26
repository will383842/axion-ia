/**
 * SOURCE UNIQUE de l'état de l'inventaire des adresses connues de Google (K6, V2-4 c). Lecture seule.
 *
 * Tout est compté côté SQL (`groupBy`, `count`, `aggregate`) : jamais `findMany` + somme en JS, donc aucune
 * troncature quand l'inventaire dépasse quelques milliers de lignes. Deux comptes séparés (module
 * `inventaire/conformite.ts`) : « écart » = `estEcart`, Google contredit ce qu'on attend ; « attente » =
 * `estEnAttente`, Google n'a pas encore choisi ou lu l'adresse. Contrôlées = conformes + attente + écarts
 * (+ « à classer »).
 *
 * Règle d'or : donnée absente = `null` (« indisponible »), jamais 0. Inventaire vide, table absente ou
 * panne ⇒ `null` pour toute la vue. Les chiffres « hors liste » n'existent qu'une fois l'inspection hors
 * liste passée au moins une fois : sinon `null`.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { estEcart, estEnAttente } from "../inventaire/conformite";
import { lireEcartPlan, type EcartPlan } from "../inventaire/ecart-plan";

export interface LigneFamilleInventaire {
  readonly famille: string;
  readonly total: number;
  readonly parEtatAttendu: Readonly<Record<string, number>>;
  /** `null` = aucune adresse de la famille n'a encore été inspectée (écarts inconnus). */
  readonly ecarts: number | null;
  /** Adresses que Google n'a pas encore choisies ou lues ; `null` comme `ecarts`. */
  readonly attente: number | null;
}

export interface VueInventaire {
  /** Adresses que Google connaît (une ligne par adresse). */
  readonly total: number;
  /** Adresses que le robot suit (rattachées à une page du site, `siteRouteId` non nul). */
  readonly suivies: number;
  readonly parFamille: ReadonlyArray<LigneFamilleInventaire>;
  /** Adresses hors de nos pages déjà inspectées ; `null` tant que l'inspection hors liste n'a rien rendu. */
  readonly horsListeInspectees: number | null;
  readonly aClasser: number;
  /** Adresses dont on connaît la réponse de Google. */
  readonly controlees: number;
  /** Écarts sur les adresses « à indexer » ; `null` si aucune adresse À INDEXER n'a été inspectée. */
  readonly ecartsIndexables: number | null;
  /** Adresses « à indexer » en attente de Google ; `null` comme `ecartsIndexables`. */
  readonly attenteIndexables: number | null;
  /** Dernier passage de l'inventaire (jour, `AAAA-MM-JJ`) ; `null` = inconnu. */
  readonly majLe: string | null;
  /** P-sitemap-6 ; absent tant que rien n'a été relevé (interrupteur éteint par défaut). */
  readonly ecartPlan?: EcartPlan;
}

export type LecteurInventaire = Pick<PrismaClient, "seoUrlConnue"> &
  Partial<Pick<PrismaClient, "contentGenConfig">>;

export async function lireInventaire(prisma: LecteurInventaire): Promise<VueInventaire | null> {
  try {
    const [groupes, suivies, horsListe, vu] = await Promise.all([
      prisma.seoUrlConnue.groupBy({
        by: ["famille", "etatAttendu", "dernierCode"],
        _count: { _all: true },
      }),
      prisma.seoUrlConnue.count({ where: { siteRouteId: { not: null } } }),
      prisma.seoUrlConnue.count({ where: { siteRouteId: null, inspecteLe: { not: null } } }),
      prisma.seoUrlConnue.aggregate({
        _max: { vuPlanLe: true, vuSiteRouteLe: true, vuGscPerfLe: true },
      }),
    ]);
    let total = 0;
    let aClasser = 0;
    let controlees = 0;
    let indexablesControlees = 0;
    let ecartsIndexables = 0;
    let attenteIndexables = 0;
    const familles = new Map<
      string,
      {
        total: number;
        etats: Record<string, number>;
        controlees: number;
        ecarts: number;
        attente: number;
      }
    >();
    for (const gr of groupes) {
      const n = gr._count._all;
      total += n;
      if (gr.etatAttendu === "a_classer") aClasser += n;
      if (gr.dernierCode !== null) controlees += n;
      if (gr.dernierCode !== null && gr.etatAttendu === "indexable") indexablesControlees += n;
      const ecart = estEcart(gr.etatAttendu, gr.dernierCode, gr.famille);
      const attente = estEnAttente(gr.etatAttendu, gr.dernierCode, gr.famille);
      if (ecart && gr.etatAttendu === "indexable") ecartsIndexables += n;
      if (attente && gr.etatAttendu === "indexable") attenteIndexables += n;
      const f = familles.get(gr.famille) ?? {
        total: 0,
        etats: {},
        controlees: 0,
        ecarts: 0,
        attente: 0,
      };
      f.total += n;
      f.etats[gr.etatAttendu] = (f.etats[gr.etatAttendu] ?? 0) + n;
      if (gr.dernierCode !== null) f.controlees += n;
      if (ecart) f.ecarts += n;
      if (attente) f.attente += n;
      familles.set(gr.famille, f);
    }
    if (total === 0) return null;
    const dates = [vu._max.vuPlanLe, vu._max.vuSiteRouteLe, vu._max.vuGscPerfLe].filter(
      (d): d is Date => d instanceof Date,
    );
    const derniere =
      dates.length === 0 ? null : new Date(Math.max(...dates.map((d) => d.getTime())));
    const ecartPlan = prisma.contentGenConfig
      ? await lireEcartPlan({ contentGenConfig: prisma.contentGenConfig })
      : null;
    return {
      ...(ecartPlan ? { ecartPlan } : {}),
      total,
      suivies,
      parFamille: [...familles.entries()]
        .map(([famille, f]) => ({
          famille,
          total: f.total,
          parEtatAttendu: f.etats,
          ecarts: f.controlees === 0 ? null : f.ecarts,
          attente: f.controlees === 0 ? null : f.attente,
        }))
        .sort((a, b) => b.total - a.total || a.famille.localeCompare(b.famille)),
      horsListeInspectees: horsListe > 0 ? horsListe : null,
      aClasser,
      controlees,
      // Aucune adresse À INDEXER contrôlée ⇒ « indisponible », même si d'autres familles l'ont été.
      ecartsIndexables: indexablesControlees === 0 ? null : ecartsIndexables,
      attenteIndexables: indexablesControlees === 0 ? null : attenteIndexables,
      majLe: derniere === null ? null : derniere.toISOString().slice(0, 10),
    };
  } catch {
    // Table absente (fenêtre « deux conteneurs ») ou panne : « indisponible », jamais un zéro.
    return null;
  }
}
