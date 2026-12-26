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
 *  - plan illisible (`null`, déjà tout-ou-rien dans `lirePlan`) ou incomplet → saute ;
 *  - plan vide → saute ;
 *  - PREMIER passage (aucun total de référence) : rien n'est inscrit comme disparu ; le total du plan
 *    n'est retenu comme référence que si le plan est complet ;
 *  - plan qui perd plus de 20 % du total de référence → saute (« tronqué »), SANS exception : un plan
 *    refusé ne devient jamais la référence et rien n'est conclu de lui (la taille refusée n'est qu'une
 *    information, `enAttente`).
 * Idempotent : la date de disparition est celle du PREMIER constat ; un second passage le même jour ne
 * change rien. Des adresses du site seulement, aucun chiffre de trafic.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { codeDepartementNormal } from "../adaptateur/axion-lib-equipe-departements-limitrophes";
import { normaliserAdresse } from "./adresse";

export const CLE_REGISTRE_DISPARUES = "seo_registre_urls_disparues";
/** Part de chute du plan, par rapport à la référence, au-delà de laquelle on ne conclut rien. */
export const SEUIL_CHUTE = 0.2;
export const REGISTRE_MAX = 20_000;

export interface EntreeDisparue {
  /** Jour (Paris) du premier constat d'absence, `YYYY-MM-DD`. */
  readonly le: string;
  /** Dernier jour où l'URL était au plan, `YYYY-MM-DD`, ou null si inconnu. */
  readonly vuLe: string | null;
  /** Cause PRÉSUMÉE de la sortie (jamais une certitude). Absente des entrées d'avant ce champ. */
  readonly cause?: CauseSortie;
}

export type CauseSortie =
  "retrait_base" | "interrupteur" | "noindex" | "departement_sans_contenu" | "inconnue";

export interface DernierPassage {
  readonly jour: string;
  readonly issue: "fait" | "plan_illisible" | "plan_vide" | "plan_tronque" | "plan_incomplet";
}

export interface RegistreDisparues {
  readonly version: 1;
  readonly dernierTotal: number;
  readonly dernierJour: string;
  /** Dernière taille de plan REFUSÉE (information seulement : jamais une référence). */
  readonly enAttente: { readonly total: number; readonly jour: string } | null;
  readonly dernierPassage?: DernierPassage | null;
  /** Sorties du dernier jour NON inscrites parce que le registre était plein (comptées dans le nombre du jour). */
  readonly ignoreesDuJour?: number;
  readonly disparues: Readonly<Record<string, EntreeDisparue>>;
}

export type IssueRegistre =
  | {
      readonly issue: "saute";
      readonly motif: "plan_illisible" | "plan_vide" | "plan_tronque" | "plan_incomplet";
    }
  | {
      readonly issue: "fait";
      readonly nouvelles: number;
      readonly revenues: number;
      readonly total: number;
      /** Sorties constatées mais non inscrites (registre plein) : à signaler, jamais perdues du décompte. */
      readonly ignorees?: number;
      /** Vrai quand aucune référence n'existait : rien n'a été inscrit comme disparu. */
      readonly premierPassage?: boolean;
    };

export interface PrismaRegistre {
  readonly seoUrlConnue: Pick<PrismaClient["seoUrlConnue"], "findMany">;
  /** Absent = cause « inconnue » partout. */
  readonly siteRoute?: Pick<PrismaClient["siteRoute"], "findMany">;
  readonly contentGenConfig: Pick<PrismaClient["contentGenConfig"], "findUnique" | "upsert">;
}

const iso = (d: Date): string => d.toISOString().slice(0, 10);

function lirePassage(v: unknown): DernierPassage | null {
  if (typeof v !== "object" || v === null) return null;
  const p = v as Record<string, unknown>;
  return typeof p["jour"] === "string" && typeof p["issue"] === "string"
    ? (p as unknown as DernierPassage)
    : null;
}

export function lireRegistre(valeur: unknown): RegistreDisparues {
  const vide: RegistreDisparues = {
    version: 1,
    dernierTotal: 0,
    dernierJour: "",
    enAttente: null,
    dernierPassage: null,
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
    dernierPassage: lirePassage(v["dernierPassage"]),
    ...(typeof v["ignoreesDuJour"] === "number" && v["ignoreesDuJour"] > 0
      ? { ignoreesDuJour: v["ignoreesDuJour"] }
      : {}),
    enAttente:
      att && typeof att.total === "number" && typeof att.jour === "string"
        ? { total: att.total, jour: att.jour }
        : null,
    disparues,
  };
}

const LOT = 500;

/** Cause présumée d'une sortie, d'après la page du site rattachée et la famille de l'adresse. */
async function causes(
  prisma: PrismaRegistre,
  sorties: ReadonlyArray<{ adresse: string; famille: string; siteRouteId: string | null }>,
  env: Readonly<Record<string, string | undefined>>,
  departementsSansContenu?: () => Promise<ReadonlySet<string>>,
): Promise<Map<string, CauseSortie>> {
  // Lu seulement si une page de département est sortie.
  const codeDe = (adresse: string): string | null =>
    codeDepartementNormal(
      /\/fr\/implantations\/[^/]+\/departement\/([^/?#]+)$/.exec(adresse)?.[1] ?? null,
    );
  const sansContenu =
    departementsSansContenu && sorties.some((s) => codeDe(s.adresse) !== null)
      ? await departementsSansContenu()
      : null;
  const out = new Map<string, CauseSortie>();
  const ids = [...new Set(sorties.map((s) => s.siteRouteId).filter((i): i is string => !!i))];
  const routes = new Map<
    string,
    { removedAt: Date | null; status: string; isIndexable: boolean | null }
  >();
  if (prisma.siteRoute) {
    for (let i = 0; i < ids.length; i += LOT) {
      const lot = await prisma.siteRoute.findMany({
        where: { id: { in: ids.slice(i, i + LOT) } },
        select: { id: true, removedAt: true, status: true, isIndexable: true },
      });
      for (const r of lot) routes.set(r.id, r);
    }
  }
  for (const s of sorties) {
    const r = s.siteRouteId ? routes.get(s.siteRouteId) : undefined;
    let cause: CauseSortie = "inconnue";
    if (r && (r.removedAt !== null || r.status !== "live")) cause = "retrait_base";
    else if (s.famille === "en" && env["EN_LOCALE_ENABLED"] !== "true") cause = "interrupteur";
    else if (sansContenu?.has(codeDe(s.adresse) ?? "")) cause = "departement_sans_contenu";
    else if (r && r.isIndexable === false) cause = "noindex";
    out.set(s.adresse, cause);
  }
  return out;
}

export async function majRegistreDisparues(
  prisma: PrismaRegistre,
  entree: {
    readonly adressesPlan: ReadonlyArray<string> | null;
    readonly jour: Date;
    /** Le plan a été lu en entier (index + tous les sous-plans). Par défaut : oui si lisible. */
    readonly planComplet?: boolean;
    readonly env?: Readonly<Record<string, string | undefined>>;
    /** L10 : départements sans contenu, pour reconnaître une sortie voulue. Absent : aucune n'est excusée. */
    readonly departementsSansContenu?: () => Promise<ReadonlySet<string>>;
  },
): Promise<IssueRegistre> {
  const jour = iso(entree.jour);
  const ligne = await prisma.contentGenConfig.findUnique({
    where: { key: CLE_REGISTRE_DISPARUES },
  });
  const registre = lireRegistre(ligne?.value);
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
  // Un passage sauté ne touche ni la référence ni la liste : il note seulement son issue (alerte).
  const sauter = async (
    motif: Extract<IssueRegistre, { issue: "saute" }>["motif"],
    enAttente = registre.enAttente,
  ): Promise<IssueRegistre> => {
    await ecrire({ ...registre, enAttente, dernierPassage: { jour, issue: motif } });
    return { issue: "saute", motif };
  };

  if (entree.adressesPlan === null) return sauter("plan_illisible");
  const auPlan = new Set<string>();
  for (const brut of entree.adressesPlan) {
    const n = normaliserAdresse(brut);
    if (n) auPlan.add(n.adresse);
  }
  if (auPlan.size === 0) return sauter("plan_vide");
  if (entree.planComplet === false) return sauter("plan_incomplet");

  // Premier passage : aucune référence, donc rien à comparer. On pose la référence (plan complet) et on s'arrête.
  if (registre.dernierTotal <= 0) {
    await ecrire({
      version: 1,
      dernierTotal: auPlan.size,
      dernierJour: jour,
      enAttente: null,
      dernierPassage: { jour, issue: "fait" },
      ...(registre.dernierJour === jour && registre.ignoreesDuJour
        ? { ignoreesDuJour: registre.ignoreesDuJour }
        : {}),
      disparues: registre.disparues,
    });
    return {
      issue: "fait",
      nouvelles: 0,
      revenues: 0,
      total: Object.keys(registre.disparues).length,
      premierPassage: true,
    };
  }

  // Au-delà de 20 % de chute : rien n'est conclu, et ce plan ne devient jamais la référence.
  if (auPlan.size < registre.dernierTotal * (1 - SEUIL_CHUTE)) {
    return sauter("plan_tronque", { total: auPlan.size, jour });
  }

  // L'inventaire d'hier : toute adresse vue au plan depuis le dernier relevé sain (00:00Z). Une sortie plus
  // ancienne était déjà absente à ce relevé : la dater d'aujourd'hui serait faux.
  const depuis = registre.dernierJour ? new Date(`${registre.dernierJour}T00:00:00.000Z`) : null;
  const vues = await prisma.seoUrlConnue.findMany({
    where: {
      vuPlanLe:
        depuis && !Number.isNaN(depuis.getTime()) ? { not: null, gte: depuis } : { not: null },
    },
    select: { adresse: true, vuPlanLe: true, famille: true, siteRouteId: true },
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
  const sorties: typeof vues = [];
  let ignorees = 0;
  let taille = Object.keys(disparues).length;
  for (const v of vues) {
    if (auPlan.has(v.adresse) || disparues[v.adresse]) continue;
    if (taille >= REGISTRE_MAX) {
      ignorees += 1;
      continue;
    }
    sorties.push(v);
    taille += 1;
  }
  const cause = await causes(
    prisma,
    sorties,
    entree.env ?? process.env,
    entree.departementsSansContenu,
  );
  for (const v of sorties) {
    disparues[v.adresse] = {
      le: jour,
      vuLe: v.vuPlanLe ? iso(v.vuPlanLe) : null,
      cause: cause.get(v.adresse) ?? "inconnue",
    };
    nouvelles += 1;
  }

  // Second passage du même jour : les sorties ignorées au premier ne sont plus relues (vues avant le relevé),
  // le compte du jour est donc gardé. Le maximum, pour ne jamais compter deux fois la même.
  const ignoreesDuJour = Math.max(
    ignorees,
    registre.dernierJour === jour ? (registre.ignoreesDuJour ?? 0) : 0,
  );

  await ecrire({
    version: 1,
    dernierTotal: auPlan.size,
    dernierJour: jour,
    enAttente: null,
    dernierPassage: { jour, issue: "fait" },
    ...(ignoreesDuJour > 0 ? { ignoreesDuJour } : {}),
    disparues,
  });
  return {
    issue: "fait",
    nouvelles,
    revenues,
    total: Object.keys(disparues).length,
    ...(ignorees > 0 ? { ignorees } : {}),
  };
}

/**
 * Réamorçage EXPLICITE de la référence : `dernierTotal` repart à 0 et la taille refusée est oubliée. La liste
 * des disparues est gardée. Le prochain plan complet et non vide devient la nouvelle référence (premier
 * passage : rien n'est inscrit comme disparu). À n'utiliser que si la chute du plan est voulue et constatée.
 */
export async function reamorcerRegistreDisparues(
  prisma: Pick<PrismaRegistre, "contentGenConfig">,
): Promise<void> {
  const ligne = await prisma.contentGenConfig.findUnique({
    where: { key: CLE_REGISTRE_DISPARUES },
  });
  const r = lireRegistre(ligne?.value);
  const neuf: RegistreDisparues = { ...r, dernierTotal: 0, enAttente: null };
  await prisma.contentGenConfig.upsert({
    where: { key: CLE_REGISTRE_DISPARUES },
    create: {
      key: CLE_REGISTRE_DISPARUES,
      value: neuf as never,
      description: "P-technique-2 : URL sorties du plan du site, avec leur date",
    },
    update: { value: neuf as never },
  });
}
