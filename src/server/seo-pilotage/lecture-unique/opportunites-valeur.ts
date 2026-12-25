/**
 * SOURCE UNIQUE du classement des opportunités par VALEUR PROSPECTS (lot G5, plan G).
 *
 * Les pistes d'amélioration (`SeoOpportunite`, la seule liste de pistes de l'écran) étaient classées
 * par une priorité interne. Ici chaque page qui porte au moins une piste ouverte reçoit une valeur :
 *
 *   valeur = affichages des requêtes en position 5 à 20 (hors marque) × prospects estimés par affichage
 *
 * où « prospects estimés par affichage » vient de l'estimation G3 (toujours marquée « estimé »).
 * Quand G3 n'a pas de valeur pour une page (arrivée éteinte, moins de 3 demandes, estimation non
 * branchée), la page n'est PAS mélangée aux autres sur une même échelle : elle suit, classée par ses
 * seuls affichages en position 5 à 20 — des affichages ne sont pas des prospects. Les pages sans
 * affichage dans cette zone ferment la liste, dans l'ordre de la priorité existante.
 *
 * Lecture seule. Une source illisible rend une erreur à l'appelant (l'écran retire la ligne et le dit,
 * il ne montre jamais un classement par défaut comme s'il était valable).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { filtrerInterdits } from "../donnees/interdits";
import { PLANCHER_IMPRESSIONS_REQUETE } from "../ecran/requetes";
import { estRequeteMarque } from "../opportunites/intention";
import {
  comparerPistes,
  DETECTEURS_JAMAIS_AFFICHEE,
  lireJamaisAffichees,
} from "../opportunites/jamais-affichees";

export const POSITION_MIN = 5;
export const POSITION_MAX = 20;
export const JOURS_FENETRE_VALEUR = 28;
const LIMITE_OPPORTUNITES = 500;
const LIMITE_LIGNES = 20_000;
const MS_JOUR = 86_400_000;

/** Valeur estimée par le lot G3 pour UNE page : prospects estimés par affichage Google. */
export interface ValeurProspectPage {
  readonly prospectsParAffichage: number;
}

export interface OpportuniteOuverte {
  /** `chemin` ou `chemin#<requeteId>`. */
  readonly cible: string;
  readonly detecteur: string;
  readonly priorite: number;
}

export interface LigneRequetePosition {
  readonly requete: string;
  readonly chemin: string;
  readonly impressions: number;
  readonly positionSum: number;
}

export interface OpportunitePageValeur {
  readonly chemin: string;
  readonly nbPistes: number;
  /** Codes des détecteurs (sans doublon), pour le libellé. */
  readonly detecteurs: ReadonlyArray<string>;
  /** Affichages des requêtes en position 5 à 20 (hors marque), sur 28 jours. */
  readonly affichagesZone: number;
  /** Prospects estimés en jeu (G3), `null` quand G3 n'a pas de valeur pour cette page. */
  readonly prospectsEstimes: number | null;
  readonly estime: boolean;
  /** Plus forte priorité interne parmi les pistes de la page (départage). */
  readonly priorite: number;
}

export const cheminDeCible = (cible: string): string => {
  const sans = cible.split("#", 1)[0] ?? "";
  return sans.length > 1 ? sans.replace(/\/+$/, "") : sans;
};

/**
 * Affichages par page des requêtes dont la position moyenne tombe dans 5-20. Fonction PURE.
 * Écartées : requêtes de marque, mots interdits, requêtes rares (< 3 affichages).
 */
export function affichagesZoneParPage(
  lignes: ReadonlyArray<LigneRequetePosition>,
): Map<string, number> {
  const retenues = filtrerInterdits(
    lignes
      .filter((l) => l.impressions >= PLANCHER_IMPRESSIONS_REQUETE)
      .filter((l) => !estRequeteMarque(l.requete)),
  ).retenues;
  const sortie = new Map<string, number>();
  for (const l of retenues) {
    const position = l.positionSum / l.impressions;
    if (!(position >= POSITION_MIN && position <= POSITION_MAX)) continue;
    const c = cheminDeCible(l.chemin);
    sortie.set(c, (sortie.get(c) ?? 0) + l.impressions);
  }
  return sortie;
}

/**
 * Classe les pages à pistes : (1) valeur prospects estimée décroissante, (2) puis affichages en zone
 * décroissants, (3) puis priorité interne. Fonction PURE.
 */
export function classerOpportunitesParValeur(
  ouvertes: ReadonlyArray<OpportuniteOuverte>,
  affichages: ReadonlyMap<string, number>,
  valeurs: ReadonlyMap<string, ValeurProspectPage> | null,
): OpportunitePageValeur[] {
  const parPage = new Map<string, OpportuniteOuverte[]>();
  for (const o of ouvertes) {
    const c = cheminDeCible(o.cible);
    const liste = parPage.get(c);
    if (liste) liste.push(o);
    else parPage.set(c, [o]);
  }
  const lignes: OpportunitePageValeur[] = [];
  for (const [chemin, pistes] of parPage) {
    const zone = affichages.get(chemin) ?? 0;
    const v = valeurs?.get(chemin);
    const aValeur = v !== undefined && Number.isFinite(v.prospectsParAffichage) && zone > 0;
    lignes.push({
      chemin,
      nbPistes: pistes.length,
      detecteurs: [...new Set(pistes.map((p) => p.detecteur))].sort(),
      affichagesZone: zone,
      prospectsEstimes: aValeur ? zone * v!.prospectsParAffichage : null,
      estime: aValeur,
      priorite: Math.max(...pistes.map((p) => p.priorite)),
    });
  }
  const rang = (l: OpportunitePageValeur): number =>
    l.prospectsEstimes !== null ? 0 : l.affichagesZone > 0 ? 1 : 2;
  return lignes.sort(
    (a, b) =>
      rang(a) - rang(b) ||
      (b.prospectsEstimes ?? 0) - (a.prospectsEstimes ?? 0) ||
      b.affichagesZone - a.affichagesZone ||
      comparerPistes(
        { priorite: a.priorite, cible: a.chemin },
        { priorite: b.priorite, cible: b.chemin },
      ),
  );
}

export type LecteurOpportunitesValeur = Pick<
  PrismaClient,
  "seoOpportunite" | "gscPageRequeteJour" | "gscRequete" | "seoUrlConnue" | "siteRoute"
>;

export async function lireOpportunitesParValeur(
  db: LecteurOpportunitesValeur,
  maintenant: Date,
  options: { readonly valeurs?: ReadonlyMap<string, ValeurProspectPage> | null } = {},
): Promise<OpportunitePageValeur[]> {
  const autres = await db.seoOpportunite.findMany({
    // K10 : `m` = corrections d'indexation « À valider », pas une page à classer par valeur.
    where: {
      etat: "ouverte",
      detecteur: { not: "m" },
      NOT: { detecteur: { in: DETECTEURS_JAMAIS_AFFICHEE } },
    },
    orderBy: { priorite: "desc" },
    take: LIMITE_OPPORTUNITES,
    select: { cible: true, detecteur: true, priorite: true, details: true },
  });
  const lignesDb = [...autres, ...(await lireJamaisAffichees(db))];
  // Les signalements (« fusionner, retirer une page ») sont décidés par une personne : hors liste.
  const ouvertes = lignesDb
    .filter((l) => {
      const d = l.details;
      return !(d !== null && typeof d === "object" && !Array.isArray(d) && "kind" in d);
    })
    .map((l) => ({ cible: l.cible, detecteur: l.detecteur, priorite: l.priorite }));
  if (ouvertes.length === 0) return [];

  const depuis = new Date(maintenant.getTime() - JOURS_FENETRE_VALEUR * MS_JOUR);
  const lignes = await db.gscPageRequeteJour.groupBy({
    by: ["requeteId", "chemin"],
    where: { typeRecherche: "web", date: { gte: depuis } },
    _sum: { impressions: true, positionSum: true },
    orderBy: { _sum: { impressions: "desc" } },
    take: LIMITE_LIGNES,
  });
  const textes =
    lignes.length === 0
      ? []
      : await db.gscRequete.findMany({
          where: { id: { in: [...new Set(lignes.map((l) => l.requeteId))] } },
          select: { id: true, texte: true },
        });
  const parId = new Map(textes.map((t) => [t.id, t.texte]));
  const entree: LigneRequetePosition[] = [];
  for (const l of lignes) {
    const requete = parId.get(l.requeteId);
    if (requete === undefined) continue;
    entree.push({
      requete,
      chemin: l.chemin,
      impressions: l._sum.impressions ?? 0,
      positionSum: l._sum.positionSum ?? 0,
    });
  }
  return classerOpportunitesParValeur(
    ouvertes,
    affichagesZoneParPage(entree),
    options.valeurs ?? null,
  );
}
