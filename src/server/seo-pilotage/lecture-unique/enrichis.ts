/**
 * Série des résultats enrichis lus à l'inspection (P-mesure-3). LECTURE SEULE.
 *
 * La rotation n'inspecte qu'une partie des pages chaque jour : une somme par jour ne se compare pas.
 * La valeur d'un jour D est le DERNIER ÉTAT CONNU de chaque chemin à la date D, avec le nombre de
 * chemins couverts. Table absente = série vide ; autre panne = `null` (jamais un faux zéro).
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import { ajouterJours, enDate, enJour } from "../ingestion/dates";
import { TYPE_AUCUN } from "../inspection/enrichis";
import { estTableAbsente } from "../interrupteur";

export const JOURS_LUS_ENRICHIS = 60;
/** Borne dure de lecture : au-delà, les jours les plus anciens sont laissés de côté. */
export const LIGNES_LUES_MAX = 200_000;

export interface LigneEnrichieLue {
  readonly chemin: string;
  readonly jour: string;
  readonly type: string;
  readonly elements: number;
  readonly valides: number;
  readonly erreurs: number;
  readonly avertissements: number;
}

export interface TotalEnrichi {
  pages: number;
  elements: number;
  valides: number;
  erreurs: number;
  avertissements: number;
}

export interface JourEnrichi {
  readonly jour: string;
  /** Pages dont l'état est connu à cette date (y compris sans aucun résultat enrichi). */
  readonly chemins: number;
  readonly types: Readonly<Record<string, TotalEnrichi>>;
}

export interface SerieEnrichis {
  readonly jours: ReadonlyArray<JourEnrichi>;
  /** Vrai quand la borne de lecture a été atteinte : couverture partielle au début. */
  readonly tronque: boolean;
}

export function construireSerieEnrichis(lignes: ReadonlyArray<LigneEnrichieLue>): JourEnrichi[] {
  const parJour = new Map<string, Map<string, LigneEnrichieLue[]>>();
  for (const l of lignes) {
    const jour = parJour.get(l.jour) ?? new Map<string, LigneEnrichieLue[]>();
    parJour.set(l.jour, jour);
    const chemin = jour.get(l.chemin);
    if (chemin) chemin.push(l);
    else jour.set(l.chemin, [l]);
  }
  const etat = new Map<string, LigneEnrichieLue[]>();
  const totaux = new Map<string, TotalEnrichi>();
  const compter = (l: LigneEnrichieLue, sens: 1 | -1): void => {
    if (l.type === TYPE_AUCUN) return;
    const t = totaux.get(l.type) ?? {
      pages: 0,
      elements: 0,
      valides: 0,
      erreurs: 0,
      avertissements: 0,
    };
    t.pages += sens;
    t.elements += sens * l.elements;
    t.valides += sens * l.valides;
    t.erreurs += sens * l.erreurs;
    t.avertissements += sens * l.avertissements;
    if (t.pages === 0) totaux.delete(l.type);
    else totaux.set(l.type, t);
  };
  return [...parJour.keys()].sort().map((jour): JourEnrichi => {
    for (const [chemin, nouvelles] of parJour.get(jour)!) {
      for (const l of etat.get(chemin) ?? []) compter(l, -1);
      for (const l of nouvelles) compter(l, 1);
      etat.set(chemin, nouvelles);
    }
    return {
      jour,
      chemins: etat.size,
      types: Object.fromEntries([...totaux].map(([type, t]) => [type, { ...t }])),
    };
  });
}

export async function serieEnrichisParType(
  prisma: Partial<Pick<PrismaClient, "gscInspectionEnrichi">>,
  maintenant: Date,
): Promise<SerieEnrichis | null> {
  if (!prisma.gscInspectionEnrichi) return null;
  try {
    const lues = await prisma.gscInspectionEnrichi.findMany({
      where: { jour: { gte: enDate(ajouterJours(enJour(maintenant), -JOURS_LUS_ENRICHIS)) } },
      select: {
        chemin: true,
        jour: true,
        type: true,
        elements: true,
        valides: true,
        erreurs: true,
        avertissements: true,
      },
      orderBy: { jour: "desc" },
      take: LIGNES_LUES_MAX,
    });
    const tronque = lues.length === LIGNES_LUES_MAX;
    // Borne atteinte : le plus ancien jour lu est incomplet, on l'écarte.
    const coupe = tronque ? lues.at(-1)!.jour.getTime() : -Infinity;
    const lignes = lues
      .filter((l) => l.jour.getTime() > coupe)
      .map((l) => ({ ...l, jour: enJour(l.jour) }));
    return { jours: construireSerieEnrichis(lignes), tronque };
  } catch (err) {
    if (estTableAbsente(err)) return { jours: [], tronque: false };
    console.warn(
      `[inspection] résultats enrichis illisibles : ${err instanceof Error ? err.name : "erreur"}`,
    );
    return null;
  }
}
