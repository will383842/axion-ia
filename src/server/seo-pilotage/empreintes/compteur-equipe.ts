/**
 * R22 : compteur hebdomadaire des pages publiques « équipe » et « apporteurs ». Lecture seule.
 *
 * Compte : pages publiées, présence de la photo, empreinte (système K7 : `seoPageEmpreinte`), doublons
 * d'empreinte (tolérés, mais comptés) et couverture par le plan `images-equipe.xml`.
 * Les plans sont LUS (jamais écrits) ; la table d'empreintes est lue sans jamais être modifiée.
 * Le plan `equipe.xml` n'émet que des `/fr/equipe/<slug>` : le groupe « apporteurs » est ventilé
 * selon la catégorie de la fiche en base (lue par le worker, qui injecte `lireFiches`).
 * Liste des fiches illisible : rien n'est écrit (le relevé précédent reste), l'erreur remonte.
 *
 * Aucune donnée personnelle : seuls des COMPTEURS sont stockés (`ContentGenConfig`, clé
 * `seo:empreintes-equipe:<semaine>`, aucune migration). Ni chemin, ni nom, ni empreinte n'est gardé.
 * Un plan illisible donne `null` (jamais un zéro). Sous `SEO_EMPREINTES_ENABLED`.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { cleUrl, extrairePagesDePlan, extraireCouples } from "../images/plans-images";
import { HOTE_SITE } from "../citabilite/score";
import { estTableAbsente } from "../interrupteur";
import { empreintesActif } from "./suivi";

export const CLE_PREFIXE_COMPTEUR = "seo:empreintes-equipe:";
export const PLAN_EQUIPE = `https://${HOTE_SITE}/sitemaps/equipe.xml`;
export const PLAN_IMAGES_EQUIPE = `https://${HOTE_SITE}/sitemaps/images-equipe.xml`;
export const PREFIXE_EQUIPE = "/fr/equipe";
/** Catégorie de fiche (côté base) qui range une page du plan équipe dans le groupe « apporteurs ». */
export const CATEGORIE_APPORTEUR = "apporteur";
const SEMAINES_GARDEES = 12;
const RE_SEMAINE_COMPTEUR = /^\d{4}-S(0[1-9]|[1-4]\d|5[0-3])$/;

export interface CompteurGroupe {
  readonly pages: number;
  /** Pages dont la photo figure au plan images-equipe. `null` = plan d'images illisible. */
  readonly avecPhoto: number | null;
  /** Pages ayant une empreinte K7 en base. `null` = table illisible. */
  readonly avecEmpreinte: number | null;
  /** Pages dont l'empreinte est partagée avec au moins une autre page. */
  readonly pagesEnDoublon: number | null;
  /** Nombre de groupes d'empreintes identiques (≥ 2 pages). */
  readonly groupesDoublons: number | null;
}
export interface CompteurEquipe {
  readonly semaine: string;
  readonly calculeLe: string;
  readonly equipe: CompteurGroupe;
  readonly apporteurs: CompteurGroupe;
  /** Part des pages équipe couvertes par le plan images-equipe, en % (0-100). `null` = inconnue. */
  readonly couvertureImagesPct: number | null;
}

const estSous = (chemin: string, prefixe: string): boolean =>
  chemin === prefixe || chemin.startsWith(`${prefixe}/`);

/** PUR. `photos` = pages (chemins) du plan d'images ; `empreintes` = chemin → empreinte ; `null` = non lu. */
export function compterGroupe(o: {
  readonly pages: ReadonlyArray<string>;
  readonly photos: ReadonlySet<string> | null;
  readonly empreintes: ReadonlyMap<string, string> | null;
}): CompteurGroupe {
  const pages = [...new Set(o.pages)];
  const avecPhoto = o.photos ? pages.filter((p) => o.photos!.has(p)).length : null;
  if (!o.empreintes) {
    return {
      pages: pages.length,
      avecPhoto,
      avecEmpreinte: null,
      pagesEnDoublon: null,
      groupesDoublons: null,
    };
  }
  const parEmpreinte = new Map<string, number>();
  let avecEmpreinte = 0;
  for (const p of pages) {
    const e = o.empreintes.get(p);
    if (!e) continue;
    avecEmpreinte += 1;
    parEmpreinte.set(e, (parEmpreinte.get(e) ?? 0) + 1);
  }
  let pagesEnDoublon = 0;
  let groupesDoublons = 0;
  for (const n of parEmpreinte.values())
    if (n >= 2) {
      pagesEnDoublon += n;
      groupesDoublons += 1;
    }
  return { pages: pages.length, avecPhoto, avecEmpreinte, pagesEnDoublon, groupesDoublons };
}

/** Semaine ISO, forme `AAAA-SNN` (celle de l'équipe SEO). */
export function semaineDe(d: Date): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const an = t.getUTCFullYear();
  const n = Math.ceil(((t.getTime() - Date.UTC(an, 0, 1)) / 86_400_000 + 1) / 7);
  return `${an}-S${String(n).padStart(2, "0")}`;
}

export interface DepsCompteurEquipe {
  readonly prisma: Pick<PrismaClient, "contentGenConfig" | "seoPageEmpreinte">;
  /** Fiches publiées indexables (slug + catégorie de la base). Lève si la base est illisible. */
  readonly lireFiches: () => Promise<ReadonlyArray<{ slug: string; category: string }>>;
  readonly lireTexte?: (url: string) => Promise<string | null>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

async function lireTextePublic(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
      headers: { "user-agent": "AxionIA-CompteurEquipe/1.0" },
    });
    return r.status === 200 ? await r.text() : null;
  } catch {
    return null;
  }
}

const chemins = (urls: ReadonlyArray<string>): string[] =>
  urls.map(cleUrl).filter((c): c is string => c !== null);

export type IssueCompteurEquipe =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "illisible"; readonly motif: "fiches_illisibles" }
  | { readonly issue: "fait"; readonly compteur: CompteurEquipe };

export async function tacheCompteurEquipe(deps: DepsCompteurEquipe): Promise<IssueCompteurEquipe> {
  if (!empreintesActif(deps.env)) return { issue: "saute", motif: "desactive" };
  if ((deps.env ?? process.env)["DATABASE_URL"]?.includes("stub.invalid"))
    return { issue: "saute", motif: "build_stub" };
  const lire = deps.lireTexte ?? lireTextePublic;
  const maintenant = (deps.maintenant ?? (() => new Date()))();

  const [xmlPlan, xmlImages] = await Promise.all([lire(PLAN_EQUIPE), lire(PLAN_IMAGES_EQUIPE)]);
  // Plan des pages illisible : on ne sait pas compter, on ne publie pas un zéro.
  if (xmlPlan === null) return { issue: "saute", motif: "plan_illisible" };
  const pagesPlan = chemins(extrairePagesDePlan(xmlPlan));
  const photos: Set<string> | null =
    xmlImages === null ? null : new Set(chemins(extraireCouples(xmlImages).map((c) => c.page)));

  // Base des fiches illisible : le plan ne montre alors que la fiche du fondateur. On ne compte pas,
  // on n'écrit rien (le relevé précédent reste) et le worker rend l'échec visible.
  let apporteursSlugs: Set<string>;
  try {
    const fiches = await deps.lireFiches();
    apporteursSlugs = new Set(
      fiches.filter((f) => f.category === CATEGORIE_APPORTEUR).map((f) => f.slug),
    );
  } catch {
    return { issue: "illisible", motif: "fiches_illisibles" };
  }

  let empreintes: Map<string, string> | null = null;
  try {
    const rows = await deps.prisma.seoPageEmpreinte.findMany({
      where: { chemin: { startsWith: PREFIXE_EQUIPE } },
      select: { chemin: true, empreinte: true },
    });
    empreintes = new Map(rows.map((r) => [r.chemin, r.empreinte]));
  } catch (e) {
    if (!estTableAbsente(e)) throw e;
  }

  const fiches = pagesPlan.filter((p) => estSous(p, PREFIXE_EQUIPE) && p !== PREFIXE_EQUIPE);
  const estApporteur = (p: string): boolean =>
    apporteursSlugs.has(p.slice(PREFIXE_EQUIPE.length + 1));
  const pagesEquipe = fiches.filter((p) => !estApporteur(p));
  const pagesApporteurs = fiches.filter(estApporteur);
  const equipe = compterGroupe({ pages: pagesEquipe, photos, empreintes });
  const apporteurs = compterGroupe({ pages: pagesApporteurs, photos, empreintes });
  const compteur: CompteurEquipe = {
    semaine: semaineDe(maintenant),
    calculeLe: maintenant.toISOString(),
    equipe,
    apporteurs,
    couvertureImagesPct:
      equipe.avecPhoto === null || equipe.pages === 0
        ? null
        : Math.round((equipe.avecPhoto / equipe.pages) * 100),
  };
  const cle = `${CLE_PREFIXE_COMPTEUR}${compteur.semaine}`;
  const value = JSON.parse(JSON.stringify(compteur)) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: cle },
    create: {
      key: cle,
      value,
      description: "R22 : compteurs équipe/apporteurs (nombres seulement)",
    },
    update: { value },
  });
  return { issue: "fait", compteur };
}

const nb = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;
function groupeDe(v: unknown): CompteurGroupe | null {
  if (typeof v !== "object" || v === null) return null;
  const g = v as Record<string, unknown>;
  const pages = nb(g["pages"]);
  if (pages === null) return null;
  return {
    pages,
    avecPhoto: nb(g["avecPhoto"]),
    avecEmpreinte: nb(g["avecEmpreinte"]),
    pagesEnDoublon: nb(g["pagesEnDoublon"]),
    groupesDoublons: nb(g["groupesDoublons"]),
  };
}

/** Écran : les dernières semaines, la plus récente d'abord. `null` = illisible (jamais un zéro). */
export async function lireCompteursEquipe(
  prisma: Pick<PrismaClient, "contentGenConfig">,
): Promise<CompteurEquipe[] | null> {
  try {
    const rows = await prisma.contentGenConfig.findMany({
      where: { key: { startsWith: CLE_PREFIXE_COMPTEUR } },
      select: { key: true, value: true },
    });
    const out: CompteurEquipe[] = [];
    for (const r of rows) {
      const semaine = r.key.slice(CLE_PREFIXE_COMPTEUR.length);
      const v = r.value as Record<string, unknown> | null;
      if (!RE_SEMAINE_COMPTEUR.test(semaine) || typeof v !== "object" || v === null) continue;
      const equipe = groupeDe(v["equipe"]);
      const apporteurs = groupeDe(v["apporteurs"]);
      if (!equipe || !apporteurs) continue;
      out.push({
        semaine,
        calculeLe: typeof v["calculeLe"] === "string" ? v["calculeLe"] : "",
        equipe,
        apporteurs,
        couvertureImagesPct: nb(v["couvertureImagesPct"]),
      });
    }
    return out.sort((a, b) => b.semaine.localeCompare(a.semaine)).slice(0, SEMAINES_GARDEES);
  } catch {
    return null;
  }
}
