/**
 * SOURCE UNIQUE des requêtes Google par page (lot C9a du plan L, 2026-12).
 *
 * Avant : la chaîne éditoriale lisait `KeywordTracking`, une COPIE hebdomadaire de
 * `GscPageRequeteJour` (28 jours, top 10 par page) écrite par `recalculerKeywordTracking`. On lit
 * désormais la source elle-même : la copie est gelée (plus aucune lecture ici).
 *
 * Fenêtre homogène de `fenetreHistorique` (28 jours réussis consécutifs, dernier jour final de
 * moins de 5 jours). Si l'historique ne la couvre pas, la fonction rend `null` : l'appelant dit
 * « indisponible », jamais une liste vide présentée comme complète.
 *
 * Lecture seule. Les erreurs de base sont laissées à l'appelant.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import { positionMoyenne } from "../donnees";
import { enDate } from "../ingestion/dates";
import { fenetreHistorique, FENETRE_JOURS, MOTS_CLES_PAR_PAGE } from "../recalcul";
import { TYPE_RECHERCHE_DEFAUT } from "./clics-google";

export type LecteurRequetesGoogle = Pick<
  PrismaClient,
  "gscImportRun" | "gscPageRequeteJour" | "gscRequete"
>;

export interface RequetePage {
  readonly requete: string;
  readonly chemin: string;
  /** Position moyenne pondérée par les impressions (1 = meilleur). */
  readonly position: number;
  readonly impressions: number;
  readonly clics: number;
}

export interface OptionsRequetesGoogle {
  /** Fenêtre en jours (28 au minimum, comme `fenetreHistorique`). */
  readonly jours?: number;
  /**
   * Garde-fou mémoire : nombre maximal de couples (page, requête) lus. Atteint ⇒ la lecture rend `null`
   * (« incomplet »). JAMAIS une troncature silencieuse : couper le classement global AVANT le top 10 par
   * page ferait perdre toutes leurs requêtes aux pages à faible trafic, et une requête déjà possédée par
   * l'une d'elles passerait pour « libre ».
   */
  readonly limite?: number;
  readonly maintenant?: () => Date;
}

export const LIMITE_REQUETES_DEFAUT = 500_000;
const LOT_TEXTES = 1000;

/**
 * Top `MOTS_CLES_PAR_PAGE` requêtes de chaque page sur la fenêtre (clics, puis impressions, puis
 * identifiant), ou `null` si l'historique ne couvre pas la fenêtre OU si le plafond de lecture est atteint.
 *
 * PÉRIMÈTRE : TOUTES les pages du site qui reçoivent des requêtes (articles, services, villes, FAQ…).
 * L'ancienne copie `KeywordTracking` ne couvrait que les articles de niveau 1/2 publiés depuis 7 jours :
 * une requête possédée par une page service est désormais « couverte » pour la chaîne éditoriale.
 */
export async function lireRequetesParPage(
  db: LecteurRequetesGoogle,
  opts: OptionsRequetesGoogle = {},
): Promise<RequetePage[] | null> {
  const jours = opts.jours ?? FENETRE_JOURS;
  const f = await fenetreHistorique(db, jours, opts.maintenant);
  if (!f) return null;

  const limite = opts.limite ?? LIMITE_REQUETES_DEFAUT;
  const groupes = await db.gscPageRequeteJour.groupBy({
    by: ["chemin", "requeteId"],
    where: {
      typeRecherche: TYPE_RECHERCHE_DEFAUT,
      date: { gte: enDate(f.debut), lte: enDate(f.fin) },
    },
    _sum: { clics: true, impressions: true, positionSum: true },
    having: { impressions: { _sum: { gt: 0 } } },
    orderBy: [{ _sum: { clics: "desc" } }, { _sum: { impressions: "desc" } }],
    take: limite,
  });
  // Plafond atteint : le classement est coupé quelque part, donc forcément incomplet pour les pages
  // à faible trafic. On le dit (« indisponible »), on ne le présente pas comme complet.
  if (groupes.length >= limite) return null;

  type Cumul = { requeteId: number; clics: number; impressions: number; positionSum: number };
  const parPage = new Map<string, Cumul[]>();
  for (const g of groupes) {
    const ligne = {
      requeteId: g.requeteId,
      clics: g._sum.clics ?? 0,
      impressions: g._sum.impressions ?? 0,
      positionSum: g._sum.positionSum ?? 0,
    };
    if (ligne.impressions <= 0) continue;
    const l = parPage.get(g.chemin) ?? [];
    l.push(ligne);
    parPage.set(g.chemin, l);
  }

  const retenus: Array<[string, number, Cumul]> = [];
  const ids = new Set<number>();
  for (const [chemin, lignes] of parPage) {
    const top = lignes
      .sort(
        (a, b) => b.clics - a.clics || b.impressions - a.impressions || a.requeteId - b.requeteId,
      )
      .slice(0, MOTS_CLES_PAR_PAGE);
    for (const t of top) {
      retenus.push([chemin, t.requeteId, t]);
      ids.add(t.requeteId);
    }
  }

  const textes = new Map<number, string>();
  const liste = [...ids];
  for (let i = 0; i < liste.length; i += LOT_TEXTES) {
    const lignes = await db.gscRequete.findMany({
      where: { id: { in: liste.slice(i, i + LOT_TEXTES) } },
      select: { id: true, texte: true },
    });
    for (const l of lignes) textes.set(l.id, l.texte);
  }

  const sortie: RequetePage[] = [];
  for (const [chemin, requeteId, l] of retenus) {
    const requete = textes.get(requeteId);
    const position = positionMoyenne(l.positionSum, l.impressions);
    // Texte purgé (requête rare) : on ne reconstruit jamais une requête sans son texte.
    if (!requete || position === null) continue;
    sortie.push({ requete, chemin, position, impressions: l.impressions, clics: l.clics });
  }
  return sortie;
}

/** Cumul par requête d'UNE page sur [debut, finExclue[ (suivi mot-clé par mot-clé). */
export async function cumulRequetesDeLaPage(
  db: Pick<PrismaClient, "gscPageRequeteJour">,
  chemin: string,
  debut: Date,
  finExclue: Date,
) {
  const groupes = await db.gscPageRequeteJour.groupBy({
    by: ["requeteId"],
    where: { chemin, typeRecherche: "web", date: { gte: debut, lt: finExclue } },
    _sum: { clics: true, impressions: true, positionSum: true },
  });
  return groupes.map((g) => ({
    requeteId: g.requeteId,
    clics: g._sum?.clics ?? 0,
    impressions: g._sum?.impressions ?? 0,
    positionSum: g._sum?.positionSum ?? 0,
  }));
}
