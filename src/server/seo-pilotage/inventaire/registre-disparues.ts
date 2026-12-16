/**
 * Registre quotidien des URL SORTIES du plan du site (P-technique-2).
 *
 * Sous l'interrupteur de l'inventaire (`SEO_INVENTAIRE_ENABLED`) : appelé par `tacheInventaireUrls`, après
 * la lecture du plan. SANS migration : l'inventaire d'hier est la colonne `vuPlanLe` de `SeoUrlConnue`
 * (une URL déjà vue au plan et absente du plan d'aujourd'hui est « disparue »), et le registre est une
 * valeur JSON de `ContentGenConfig` (clé `seo_registre_urls_disparues`). Aucune suppression : seule la
 * ligne de registre d'une URL REVENUE au plan est retirée du JSON ; l'inventaire n'est jamais touché.
 *
 * Gardes (ne jamais déclarer « tout disparu » sur une lecture en échec ou tronquée) :
 *  - plan illisible (`null`, déjà tout-ou-rien dans `lirePlan`) → saute ;
 *  - plan vide → saute ;
 *  - plan qui perd plus de la moitié du dernier plan sain → saute (« tronqué »), sauf si le lendemain
 *    rend à ±2 % la même taille (baisse réelle et stable) : alors elle est acceptée.
 * Idempotent : la date de disparition est celle du PREMIER constat ; un second passage le même jour ne
 * change rien. Des adresses du site seulement, aucun chiffre de trafic.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { normaliserAdresse } from "./adresse";

export const CLE_REGISTRE_DISPARUES = "seo_registre_urls_disparues";
export const SEUIL_CHUTE = 0.5;
export const TOLERANCE_STABLE = 0.02;
export const REGISTRE_MAX = 20_000;

export interface EntreeDisparue {
  /** Jour (Paris) du premier constat d'absence, `YYYY-MM-DD`. */
  readonly le: string;
  /** Dernier jour où l'URL était au plan, `YYYY-MM-DD`, ou null si inconnu. */
  readonly vuLe: string | null;
}

export interface RegistreDisparues {
  readonly version: 1;
  readonly dernierTotal: number;
  readonly dernierJour: string;
  readonly enAttente: { readonly total: number; readonly jour: string } | null;
  readonly disparues: Readonly<Record<string, EntreeDisparue>>;
}

export type IssueRegistre =
  | {
      readonly issue: "saute";
      readonly motif: "plan_illisible" | "plan_vide" | "plan_tronque";
    }
  | {
      readonly issue: "fait";
      readonly nouvelles: number;
      readonly revenues: number;
      readonly total: number;
    };

export interface PrismaRegistre {
  readonly seoUrlConnue: Pick<PrismaClient["seoUrlConnue"], "findMany">;
  readonly contentGenConfig: Pick<PrismaClient["contentGenConfig"], "findUnique" | "upsert">;
}

const iso = (d: Date): string => d.toISOString().slice(0, 10);

function lire(valeur: unknown): RegistreDisparues {
  const vide: RegistreDisparues = {
    version: 1,
    dernierTotal: 0,
    dernierJour: "",
    enAttente: null,
    disparues: {},
  };
  if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur)) return vide;
  const v = valeur as Record<string, unknown>;
  const disparues =
    typeof v["disparues"] === "object" && v["disparues"] !== null && !Array.isArray(v["disparues"])
      ? (v["disparues"] as Record<string, EntreeDisparue>)
      : {};
  const att = v["enAttente"] as { total?: unknown; jour?: unknown } | null | undefined;
  return {
    version: 1,
    dernierTotal: typeof v["dernierTotal"] === "number" ? v["dernierTotal"] : 0,
    dernierJour: typeof v["dernierJour"] === "string" ? v["dernierJour"] : "",
    enAttente:
      att && typeof att.total === "number" && typeof att.jour === "string"
        ? { total: att.total, jour: att.jour }
        : null,
    disparues,
  };
}

export async function majRegistreDisparues(
  prisma: PrismaRegistre,
  entree: { readonly adressesPlan: ReadonlyArray<string> | null; readonly jour: Date },
): Promise<IssueRegistre> {
  if (entree.adressesPlan === null) return { issue: "saute", motif: "plan_illisible" };
  const auPlan = new Set<string>();
  for (const brut of entree.adressesPlan) {
    const n = normaliserAdresse(brut);
    if (n) auPlan.add(n.adresse);
  }
  if (auPlan.size === 0) return { issue: "saute", motif: "plan_vide" };

  const jour = iso(entree.jour);
  const ligne = await prisma.contentGenConfig.findUnique({
    where: { key: CLE_REGISTRE_DISPARUES },
  });
  const registre = lire(ligne?.value);
  const ecrire = (r: RegistreDisparues) =>
    prisma.contentGenConfig.upsert({
      where: { key: CLE_REGISTRE_DISPARUES },
      create: {
        key: CLE_REGISTRE_DISPARUES,
        value: r as never,
        description: "P-technique-2 : URL sorties du plan du site, avec leur date",
      },
      update: { value: r as never },
    });

  const chute = registre.dernierTotal > 0 && auPlan.size < registre.dernierTotal * SEUIL_CHUTE;
  if (chute) {
    const att = registre.enAttente;
    const stable =
      att !== null &&
      att.jour !== jour &&
      Math.abs(auPlan.size - att.total) <= att.total * TOLERANCE_STABLE;
    if (!stable) {
      // Mémorise la taille vue (pour confirmer demain) ; ne touche ni la liste ni le dernier total sain.
      if (att?.jour !== jour)
        await ecrire({ ...registre, enAttente: { total: auPlan.size, jour } });
      return { issue: "saute", motif: "plan_tronque" };
    }
  }

  // L'inventaire d'hier : toute adresse déjà vue au plan un jour passé.
  const vues = await prisma.seoUrlConnue.findMany({
    where: { vuPlanLe: { not: null } },
    select: { adresse: true, vuPlanLe: true },
  });
  const disparues: Record<string, EntreeDisparue> = { ...registre.disparues };
  let nouvelles = 0;
  let revenues = 0;
  for (const adresse of Object.keys(disparues)) {
    if (auPlan.has(adresse)) {
      delete disparues[adresse];
      revenues += 1;
    }
  }
  for (const v of vues) {
    if (auPlan.has(v.adresse) || disparues[v.adresse]) continue;
    if (Object.keys(disparues).length >= REGISTRE_MAX) break;
    disparues[v.adresse] = { le: jour, vuLe: v.vuPlanLe ? iso(v.vuPlanLe) : null };
    nouvelles += 1;
  }

  await ecrire({
    version: 1,
    dernierTotal: auPlan.size,
    dernierJour: jour,
    enAttente: null,
    disparues,
  });
  return { issue: "fait", nouvelles, revenues, total: Object.keys(disparues).length };
}
