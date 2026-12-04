/**
 * Dossier de passage de l'équipe SEO (lot 12) : agrégats des sources SEO/GEO déjà en base.
 * LECTURE SEULE, aucune donnée personnelle (les requêtes passent par le filtre existant, et un
 * dernier contrôle retire tout ce qui ressemble à un e-mail ou un téléphone). Une source en
 * panne ou absente vaut « indisponible », jamais zéro. Borné : < TAILLE_MAX_DOSSIER octets.
 * Contient des requêtes de recherche : ne jamais l'écrire dans le dépôt public.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { filtrerDonneesPersonnelles } from "../donnees/personnel";
import { ajouterJours, enDate, enJour } from "../ingestion/dates";
import { buildStub } from "../interrupteur";

export const TAILLE_MAX_DOSSIER = 1_500_000;
const FENETRE_JOURS = 28;
const NB_REQUETES_MAX = 200;
const NB_PAGES_MAX = 100;

type Deps = Pick<
  PrismaClient,
  | "gscImportRun"
  | "gscPageJour"
  | "gscRequete"
  | "gscPageRequeteJour"
  | "gscInspection"
  | "seoOpportunite"
  | "seoModification"
  | "contentGenConfig"
>;

type Indisponible = "indisponible";
export interface Dossier {
  semaine: string;
  genereLe: string;
  fenetre: { debut: string; fin: string } | null;
  sources: Record<string, "ok" | Indisponible>;
  collecte: unknown;
  pages: unknown;
  requetes: unknown;
  inspections: unknown;
  opportunites: unknown;
  modifications: unknown;
  /** Lot 31 : visites par page venues des moteurs et des IA (instantané `seo:sources-site`). */
  visitesIa: unknown;
  tronque: boolean;
}

const RE_E = /@/;
const RE_T = /(?<![0-9])(?:\+|00)?[0-9][0-9 .-]{8,}[0-9](?![0-9])/;

async function lire<T>(f: () => Promise<T>): Promise<T | Indisponible> {
  try {
    return await f();
  } catch {
    return "indisponible";
  }
}

export async function construireDossier(
  prisma: Deps,
  semaine: string,
  maintenant: Date = new Date(),
): Promise<Dossier> {
  const fin = enJour(maintenant);
  const debut = ajouterJours(fin, -(FENETRE_JOURS - 1));
  const base: Dossier = {
    semaine,
    genereLe: maintenant.toISOString(),
    fenetre: { debut, fin },
    sources: {},
    collecte: "indisponible",
    pages: "indisponible",
    requetes: "indisponible",
    inspections: "indisponible",
    opportunites: "indisponible",
    modifications: "indisponible",
    visitesIa: "indisponible",
    tronque: false,
  };
  if (buildStub()) return { ...base, fenetre: null };

  const dates = { gte: enDate(debut), lte: enDate(fin) };

  const [collecte, pages, requetes, inspections, opportunites, modifications, visitesIa] =
    await Promise.all([
      lire(async () => {
        const l = await prisma.gscImportRun.groupBy({
          by: ["statut"],
          where: { jour: dates },
          _count: { _all: true },
        });
        return l.map((x) => ({ statut: x.statut, jours: x._count._all }));
      }),
      lire(async () => {
        const l = await prisma.gscPageJour.groupBy({
          by: ["chemin"],
          where: { typeRecherche: "web", date: dates },
          _sum: { clics: true, impressions: true, positionSum: true },
        });
        const triees = l
          .map((x) => ({
            chemin: x.chemin,
            clics: x._sum.clics ?? 0,
            impressions: x._sum.impressions ?? 0,
            position:
              (x._sum.impressions ?? 0) > 0
                ? Math.round(((x._sum.positionSum ?? 0) / (x._sum.impressions ?? 1)) * 10) / 10
                : null,
          }))
          .filter((x) => !RE_E.test(x.chemin))
          .sort((a, b) => b.impressions - a.impressions);
        return {
          total: {
            pages: l.length,
            clics: triees.reduce((s, x) => s + x.clics, 0),
            impressions: triees.reduce((s, x) => s + x.impressions, 0),
          },
          principales: triees.slice(0, NB_PAGES_MAX),
        };
      }),
      lire(async () => {
        const g = await prisma.gscPageRequeteJour.groupBy({
          by: ["requeteId"],
          where: { typeRecherche: "web", date: dates },
          _sum: { clics: true, impressions: true, positionSum: true },
          orderBy: { _sum: { impressions: "desc" } },
          take: NB_REQUETES_MAX * 3,
        });
        const ids = g.map((x) => x.requeteId);
        const textes = ids.length
          ? await prisma.gscRequete.findMany({
              where: { id: { in: ids } },
              select: { id: true, texte: true },
            })
          : [];
        const parId = new Map(textes.map((t) => [t.id, t.texte]));
        const lignes = g.flatMap((x) => {
          const requete = parId.get(x.requeteId);
          if (!requete) return [];
          return [
            {
              requete,
              impressions: x._sum.impressions ?? 0,
              clics: x._sum.clics ?? 0,
              positionSum: x._sum.positionSum ?? 0,
            },
          ];
        });
        const { conservees, retirees } = filtrerDonneesPersonnelles(lignes, { noms: [] });
        const sures = conservees.filter((l) => !RE_E.test(l.requete) && !RE_T.test(l.requete));
        return {
          retirees: { lignes: retirees.lignes + (conservees.length - sures.length) },
          principales: sures.slice(0, NB_REQUETES_MAX).map((l) => ({
            requete: l.requete.slice(0, 200),
            impressions: l.impressions,
            clics: l.clics,
            position:
              l.impressions > 0 ? Math.round((l.positionSum / l.impressions) * 10) / 10 : null,
          })),
        };
      }),
      lire(async () => {
        const l = await prisma.gscInspection.groupBy({ by: ["verdict"], _count: { _all: true } });
        return l.map((x) => ({ verdict: x.verdict ?? "inconnu", pages: x._count._all }));
      }),
      lire(async () => {
        const l = await prisma.seoOpportunite.groupBy({
          by: ["detecteur", "etat"],
          _count: { _all: true },
          _avg: { priorite: true },
        });
        return l.map((x) => ({
          detecteur: x.detecteur,
          etat: x.etat,
          nombre: x._count._all,
          prioriteMoyenne: Math.round((x._avg.priorite ?? 0) * 100) / 100,
        }));
      }),
      lire(async () => {
        const l = await prisma.seoModification.groupBy({
          by: ["champ", "etat"],
          _count: { _all: true },
        });
        return l.map((x) => ({ champ: x.champ, etat: x.etat, nombre: x._count._all }));
      }),
      lire(async () => {
        const ligne = await prisma.contentGenConfig.findUnique({
          where: { key: "seo:sources-site" },
        });
        const v = ligne?.value as { plausible?: { statut?: string; pages?: unknown } } | null;
        // Source absente ou indisponible : « indisponible », jamais zéro.
        if (v?.plausible?.statut !== "ok" || !Array.isArray(v.plausible.pages))
          throw new Error("indisponible");
        return v.plausible.pages.slice(0, NB_PAGES_MAX);
      }),
    ]);

  const d: Dossier = {
    ...base,
    collecte,
    pages,
    requetes,
    inspections,
    opportunites,
    modifications,
    visitesIa,
  };
  d.sources = Object.fromEntries(
    (
      [
        "collecte",
        "pages",
        "requetes",
        "inspections",
        "opportunites",
        "modifications",
        "visitesIa",
      ] as const
    ).map((k) => [k, d[k] === "indisponible" ? "indisponible" : "ok"]),
  );
  // Garde de taille : on réduit les listes les plus longues jusqu'à passer sous le plafond.
  const taille = () => Buffer.byteLength(JSON.stringify(d));
  const reduire = (o: unknown): boolean => {
    if (typeof o !== "object" || o === null) return false;
    const liste = (o as { principales?: unknown[] }).principales;
    if (!Array.isArray(liste) || liste.length === 0) return false;
    liste.length = Math.floor(liste.length / 2);
    return true;
  };
  while (taille() > TAILLE_MAX_DOSSIER && (reduire(d.requetes) || reduire(d.pages)))
    d.tronque = true;
  return d;
}
