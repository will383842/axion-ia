/**
 * Onglet « Équipe SEO » (lot 19) : lecture SEULE.
 * - Tableau des 15 onglets de la Search Console : ce qui est lu par une API, ce qui ne l'est pas,
 *   et la date de la dernière lecture à la main.
 * - Passages récents de l'équipe : jour, mode, nombre de chantiers, coût. Aucun texte libre du
 *   rapport privé n'est repris : seuls des champs bornés sortent.
 * `null` = non lu (jamais 0). Aucune donnée personnelle.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { RE_SEMAINE } from "../equipe/verrou";
import { etatLectureMensuelle, type EtatLectureMensuelle } from "./lecture-manuelle";
import { lireFiche, type RedisFiche } from "./lecture-manuelle-stockage";

export type ApiGsc = "couvert" | "partiel" | "indisponible";

export interface OngletGsc {
  readonly cle: string;
  readonly libelle: string;
  readonly api: ApiGsc;
  /** Ce que l'on fait à la place quand Google ne donne rien. */
  readonly moyen: string;
}
export interface OngletGscLu extends OngletGsc {
  /** Jour (AAAA-MM-JJ) de la dernière lecture à la main ; `null` = jamais notée. */
  readonly luLe: string | null;
}
export interface PassageEquipe {
  readonly semaine: string;
  readonly mode: string;
  readonly recuLe: string;
  readonly nbChantiers: number | null;
  /** `null` = coût non indiqué dans le rapport, pas zéro. */
  readonly coutUsd: number | null;
}
export interface EquipeEcran {
  readonly onglets: OngletGscLu[];
  readonly rapports: PassageEquipe[];
  /** Lecture mensuelle (lot 20). `null` = illisible (indisponible), jamais « rien à signaler ». */
  readonly lectureMensuelle: EtatLectureMensuelle | null;
}

export const ONGLETS_GSC: readonly OngletGsc[] = [
  {
    cle: "performances",
    libelle: "Performances",
    api: "couvert",
    moyen: "Lecture par Google (API)",
  },
  {
    cle: "inspection",
    libelle: "Inspection d'URL",
    api: "couvert",
    moyen: "Lecture par Google, page par page",
  },
  {
    cle: "pages",
    libelle: "Pages (indexation)",
    api: "partiel",
    moyen: "Reconstitué page par page",
  },
  {
    cle: "videos",
    libelle: "Vidéos",
    api: "indisponible",
    moyen: "Contrôle maison des pages vidéo",
  },
  { cle: "sitemaps", libelle: "Sitemaps", api: "couvert", moyen: "Lecture par Google (API)" },
  {
    cle: "suppressions",
    libelle: "Suppressions",
    api: "indisponible",
    moyen: "Lecture à la main, chaque mois",
  },
  {
    cle: "signaux_web",
    libelle: "Signaux Web essentiels",
    api: "indisponible",
    moyen: "Données de Chrome (CrUX) et mesure maison",
  },
  { cle: "https", libelle: "HTTPS", api: "indisponible", moyen: "Contrôle maison du certificat" },
  {
    cle: "ameliorations",
    libelle: "Améliorations",
    api: "partiel",
    moyen: "Résultats enrichis page par page",
  },
  {
    cle: "actions_manuelles",
    libelle: "Actions manuelles",
    api: "indisponible",
    moyen: "Lecture à la main, chaque mois",
  },
  {
    cle: "securite",
    libelle: "Problèmes de sécurité",
    api: "indisponible",
    moyen: "Sonde Safe Browsing et lecture à la main",
  },
  {
    cle: "liens",
    libelle: "Liens",
    api: "indisponible",
    moyen: "Export à la main et exploration maison",
  },
  {
    cle: "exploration",
    libelle: "Statistiques d'exploration",
    api: "indisponible",
    moyen: "Journaux Cloudflare et du serveur",
  },
  {
    cle: "parametres",
    libelle: "Paramètres",
    api: "indisponible",
    moyen: "Lecture à la main, chaque mois",
  },
  {
    cle: "mobile_amp",
    libelle: "Ergonomie mobile et AMP",
    api: "indisponible",
    moyen: "Rapports retirés par Google, pas d'AMP sur le site",
  },
];

const PREFIXE_RAPPORT = "seo_equipe_rapport:";
const PREFIXE_LECTURE = "seo_gsc_lecture_manuelle:";
const MAX_RAPPORTS = 12;
const RE_JOUR = /^\d{4}-\d{2}-\d{2}$/;

const objet = (v: unknown): Record<string, unknown> | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/** Ne garde du rapport privé que des champs bornés ; le reste n'est jamais lu. */
export function resumerRapport(l: { key: string; value: unknown }): PassageEquipe | null {
  const v = objet(l.value);
  if (!v) return null;
  const { semaine, mode, recuLe } = v;
  if (typeof semaine !== "string" || !RE_SEMAINE.test(semaine)) return null;
  if (typeof mode !== "string" || !/^[a-z_]{1,20}$/.test(mode)) return null;
  if (typeof recuLe !== "string" || Number.isNaN(Date.parse(recuLe))) return null;
  const r = objet(v.rapport);
  const cout = r?.cout_usd ?? r?.coutUsd ?? v.cout_usd ?? v.coutUsd;
  const chantiers = r?.chantiers;
  return {
    semaine,
    mode,
    recuLe,
    nbChantiers: Array.isArray(chantiers) ? chantiers.length : null,
    coutUsd: typeof cout === "number" && Number.isFinite(cout) && cout >= 0 ? cout : null,
  };
}

export async function lireEquipe(
  prisma: Pick<PrismaClient, "contentGenConfig">,
  lecture?: { readonly redis: Pick<RedisFiche, "get">; readonly aujourdhui: string },
): Promise<EquipeEcran | null> {
  let lectureMensuelle: EtatLectureMensuelle | null = null;
  if (lecture) {
    try {
      lectureMensuelle = etatLectureMensuelle(await lireFiche(lecture.redis), lecture.aujourdhui);
    } catch {
      lectureMensuelle = null;
    }
  }
  try {
    const [brutsRapports, brutsLectures] = await Promise.all([
      prisma.contentGenConfig.findMany({
        where: { key: { startsWith: PREFIXE_RAPPORT } },
        select: { key: true, value: true },
      }),
      prisma.contentGenConfig.findMany({
        where: { key: { startsWith: PREFIXE_LECTURE } },
        select: { key: true, value: true },
      }),
    ]);
    const lectures = new Map<string, string>();
    for (const l of brutsLectures as { key: string; value: unknown }[]) {
      const jour = objet(l.value)?.luLe;
      if (typeof jour === "string" && RE_JOUR.test(jour))
        lectures.set(l.key.slice(PREFIXE_LECTURE.length), jour);
    }
    const rapports = (brutsRapports as { key: string; value: unknown }[])
      .map(resumerRapport)
      .filter((r): r is PassageEquipe => r !== null)
      .sort((a, b) => b.recuLe.localeCompare(a.recuLe))
      .slice(0, MAX_RAPPORTS);
    return {
      onglets: ONGLETS_GSC.map((o) => ({ ...o, luLe: lectures.get(o.cle) ?? null })),
      rapports,
      lectureMensuelle,
    };
  } catch {
    return null;
  }
}
