/**
 * SOURCE UNIQUE des objectifs chiffrés et de leur tendance (fiche G14, 2026-12-08).
 *
 * Aucun chiffre n'est recalculé ici : les clics, affichages et positions viennent de
 * `clics-google.ts`, les prospects de `prospects.ts`, l'indexation du relevé hebdomadaire des
 * tendances d'indexation, la présence dans les IA du panel GEO. Lecture seule.
 *
 * Règle d'or : une source illisible ou vide rend `null` (« indisponible »), jamais 0. Un nombre de
 * prospects sous `SEUIL_CASE_MINIMUM` est masqué (`null` + drapeau), jamais montré.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { ajouterJours, enDate, enJour } from "../ingestion/dates";
import { CLE_TENDANCES_INDEXATION } from "../ecran/tendances-indexation";
import { lireSommeClicsGoogle, type LecteurClicsGoogle } from "./clics-google";
import { compterProspectsRecherche, premierRendezVousLe } from "./prospects";
import {
  OBJECTIFS,
  SEUIL_CASE_MINIMUM,
  type CleObjectif,
  type DefinitionObjectif,
} from "../objectifs/cibles";
import {
  evaluerObjectif,
  phraseTendance,
  valeurAttendue,
  type EvaluationObjectif,
} from "../objectifs/evaluation";

export type LecteurObjectifs = LecteurClicsGoogle &
  Pick<PrismaClient, "rendezVousArrivee" | "geoPanelReponse" | "contentGenConfig">;

/** Fenêtre de lecture : 28 jours, comme partout dans l'écran. */
export const FENETRE_JOURS = 28;
/** Search Console publie avec ~3 jours de retard : la fenêtre se termine 3 jours avant aujourd'hui. */
export const RETARD_DONNEES_JOURS = 3;
/** Décalages (jours avant la fin de fenêtre) des points de la courbe ; 28 et 90 sont ceux affichés. */
export const DECALAGES_COURBE: ReadonlyArray<number> = [90, 56, 28, 0];
/** Un relevé d'indexation à plus de 10 jours de la date visée ne la représente plus. */
const TOLERANCE_RELEVE_JOURS = 10;

export interface CauseProbable {
  readonly texte: string;
  readonly onglet: string;
}

export interface LigneObjectif {
  readonly cle: CleObjectif;
  readonly titre: string;
  readonly explication: string;
  readonly unite: DefinitionObjectif["unite"];
  readonly meilleur: DefinitionObjectif["meilleur"];
  readonly actuelle: number | null;
  readonly il28: number | null;
  readonly il90: number | null;
  readonly depart: number | null;
  readonly cible: number | null;
  readonly attendu: number | null;
  readonly echeanceLe: string;
  readonly feu: EvaluationObjectif["feu"];
  readonly tendance: EvaluationObjectif["tendance"];
  readonly phrase: string;
  /** Renseignée seulement quand ça stagne ou recule. */
  readonly cause: CauseProbable | null;
  /** Vrai quand une valeur existe mais est sous le seuil d'agrégat (jamais montrée). */
  readonly masquee: boolean;
  readonly onglet: string;
  /** Courbe : un point par décalage de `DECALAGES_COURBE`. */
  readonly courbe: {
    readonly jours: ReadonlyArray<string>;
    readonly valeurs: ReadonlyArray<number | null>;
    readonly trajectoire: ReadonlyArray<number | null>;
  };
}

export interface VueObjectifs {
  readonly genereLe: string;
  /** Dernier jour des fenêtres lues (AAAA-MM-JJ). */
  readonly finFenetre: string;
  readonly lignes: ReadonlyArray<LigneObjectif>;
}

type Valeurs = ReadonlyArray<number | null>;
type SerieMasquee = { readonly valeurs: Valeurs; readonly masquees: ReadonlyArray<boolean> };

async function parFenetre<T>(
  fins: ReadonlyArray<string>,
  lire: (fin: string) => Promise<T>,
): Promise<ReadonlyArray<T | null>> {
  return Promise.all(
    fins.map(async (f) => {
      try {
        return await lire(f);
      } catch {
        return null;
      }
    }),
  );
}

/** Début (inclus) d'une fenêtre de 28 jours qui se termine à `fin` (inclus). */
const debutDe = (fin: string): string => ajouterJours(fin, -(FENETRE_JOURS - 1));

interface PointsGoogle {
  readonly clics: Valeurs;
  readonly affichages: Valeurs;
  readonly position: Valeurs;
}

async function lireGoogle(
  db: LecteurClicsGoogle,
  fins: ReadonlyArray<string>,
): Promise<PointsGoogle> {
  const sommes = await parFenetre(fins, (fin) =>
    lireSommeClicsGoogle(db, { debut: enDate(debutDe(fin)), fin: enDate(fin) }),
  );
  // Aucun affichage sur la fenêtre = pas de relevé (le site n'a jamais zéro affichage) : « indisponible ».
  const ok = sommes.map((s) => (s !== null && s.impressions > 0 ? s : null));
  return {
    clics: ok.map((s) => (s ? s.clics : null)),
    affichages: ok.map((s) => (s ? s.impressions : null)),
    position: ok.map((s) => (s ? s.positionSum / s.impressions : null)),
  };
}

/** Part des réponses du panel GEO où Axion-IA.com est cité (en %). */
async function lireCitations(
  db: Pick<PrismaClient, "geoPanelReponse">,
  fins: ReadonlyArray<string>,
): Promise<Valeurs> {
  const l = await parFenetre(fins, async (fin) => {
    const date = { gte: enDate(debutDe(fin)), lte: enDate(fin) };
    const [total, presentes] = await Promise.all([
      db.geoPanelReponse.count({ where: { date } }),
      db.geoPanelReponse.count({ where: { date, presente: true } }),
    ]);
    return total > 0 ? (presentes / total) * 100 : null;
  });
  return l.map((v) => v ?? null);
}

async function lireProspects(
  db: Pick<PrismaClient, "rendezVousArrivee">,
  fins: ReadonlyArray<string>,
): Promise<SerieMasquee> {
  let premier: Date | null = null;
  try {
    premier = await premierRendezVousLe(db);
  } catch {
    premier = null;
  }
  const l = await parFenetre(fins, async (fin) => {
    const debut = enDate(debutDe(fin));
    // Avant le début du relevé, « 0 rendez-vous » serait un faux zéro : indisponible.
    if (premier === null || premier.getTime() > debut.getTime()) return null;
    return compterProspectsRecherche(db, debut, enDate(ajouterJours(fin, 1)));
  });
  return {
    valeurs: l.map((n) => (n === null || n < SEUIL_CASE_MINIMUM ? null : n)),
    masquees: l.map((n) => n !== null && n < SEUIL_CASE_MINIMUM),
  };
}

interface PointIndexation {
  readonly jour?: unknown;
  readonly motifs?: unknown;
}

interface AlerteMotifLue {
  readonly motif: string;
  readonly avant: number;
  readonly apres: number;
}

interface LectureIndexation {
  readonly valeurs: Valeurs;
  readonly alertes: ReadonlyArray<AlerteMotifLue>;
}

/**
 * % de pages INDEXABLES (tout sauf les exclusions voulues : noindex, doublon, canonique ailleurs)
 * qui sont indexées, d'après le dernier relevé hebdomadaire des motifs d'exclusion visé.
 */
export function partIndexee(motifs: unknown): number | null {
  if (typeof motifs !== "object" || motifs === null) return null;
  const m = motifs as Record<string, unknown>;
  const n = (k: string): number => (typeof m[k] === "number" ? (m[k] as number) : 0);
  const total = Object.values(m).reduce<number>((s, v) => s + (typeof v === "number" ? v : 0), 0);
  const indexables = total - n("exclu");
  return indexables > 0 ? (n("indexe") / indexables) * 100 : null;
}

async function lireIndexation(
  db: Pick<PrismaClient, "contentGenConfig">,
  fins: ReadonlyArray<string>,
): Promise<LectureIndexation> {
  const ligne = await db.contentGenConfig.findUnique({ where: { key: CLE_TENDANCES_INDEXATION } });
  const v = ligne?.value as { points?: unknown; alertes?: unknown } | null | undefined;
  const points = Array.isArray(v?.points) ? (v.points as PointIndexation[]) : [];
  const alertes = Array.isArray(v?.alertes) ? (v.alertes as AlerteMotifLue[]) : [];
  const valeurs = fins.map((fin) => {
    const borne = Date.parse(`${fin}T23:59:59.999Z`);
    const plancher = borne - (TOLERANCE_RELEVE_JOURS + 1) * 86_400_000;
    let meilleur: PointIndexation | null = null;
    for (const p of points) {
      if (typeof p.jour !== "string") continue;
      const t = Date.parse(`${p.jour}T00:00:00.000Z`);
      if (!Number.isFinite(t) || t > borne || t < plancher) continue;
      if (meilleur === null || p.jour > (meilleur.jour as string)) meilleur = p;
    }
    return meilleur === null ? null : partIndexation(meilleur);
  });
  return { valeurs, alertes };
}

const partIndexation = (p: PointIndexation): number | null => partIndexee(p.motifs);

const sansMasque = (valeurs: Valeurs): SerieMasquee => ({
  valeurs,
  masquees: valeurs.map(() => false),
});

const jolie = (n: number): string => Math.round(n).toLocaleString("fr-FR");

/** Cause probable : seulement quand ça stagne ou recule ; renvoie vers l'onglet qui l'explique. */
function causeProbable(
  def: DefinitionObjectif,
  tendance: EvaluationObjectif["tendance"],
  alertes: ReadonlyArray<AlerteMotifLue>,
): CauseProbable | null {
  if (tendance !== "stagne" && tendance !== "recule") return null;
  if (def.cle === "indexation" || def.cle === "clics" || def.cle === "affichages") {
    const a = alertes[0];
    if (a !== undefined && typeof a.motif === "string") {
      return {
        texte: `Cause probable : le motif d'exclusion « ${a.motif} » a grossi de ${jolie(a.avant)} à ${jolie(a.apres)} pages.`,
        onglet: "google",
      };
    }
  }
  const texte: Readonly<Record<CleObjectif, string>> = {
    indexation: "Cause à chercher dans les motifs d'exclusion et les pages absentes de Google.",
    clics: "Cause à chercher dans les pages dont les clics ont baissé.",
    position: "Cause à chercher dans les pages dont la position s'est dégradée.",
    affichages: "Cause à chercher dans les pages dont les affichages ont baissé.",
    "citations-ia": "Cause à chercher dans les réponses du panel où Axion-IA.com n'est plus cité.",
    prospects: "Cause à chercher dans les pages d'arrivée des rendez-vous.",
  };
  return { texte: texte[def.cle], onglet: def.onglet };
}

/**
 * Lit les six objectifs. Une source en panne n'emporte pas les autres : ses lignes passent en
 * « indisponible ».
 */
export async function lireObjectifs(
  db: LecteurObjectifs,
  maintenant: Date,
  defs: ReadonlyArray<DefinitionObjectif> = OBJECTIFS,
): Promise<VueObjectifs> {
  const fin = ajouterJours(enJour(maintenant), -RETARD_DONNEES_JOURS);
  const jours = DECALAGES_COURBE.map((d) => ajouterJours(fin, -d));
  // Un seul départ commun aux défs : on lit aussi la fenêtre qui précède `departLe`.
  const departs = [...new Set(defs.map((d) => d.departLe))];
  const finsDepart = departs.map((d) => ajouterJours(d, -RETARD_DONNEES_JOURS));
  const fins = [...jours, ...finsDepart];
  const nbCourbe = jours.length;

  const vide = (): SerieMasquee => sansMasque(fins.map(() => null));
  const [google, citations, prospects, indexation] = await Promise.all([
    lireGoogle(db, fins).catch((): PointsGoogle => ({
      clics: fins.map(() => null),
      affichages: fins.map(() => null),
      position: fins.map(() => null),
    })),
    lireCitations(db, fins).then(sansMasque, vide),
    lireProspects(db, fins).catch(vide),
    lireIndexation(db, fins).catch((): LectureIndexation => ({
      valeurs: fins.map(() => null),
      alertes: [],
    })),
  ]);

  const parCle: Record<CleObjectif, SerieMasquee> = {
    clics: sansMasque(google.clics),
    affichages: sansMasque(google.affichages),
    position: sansMasque(google.position),
    "citations-ia": citations,
    prospects,
    indexation: sansMasque(indexation.valeurs),
  };

  const lignes = defs.map<LigneObjectif>((def) => {
    const s = parCle[def.cle];
    const courbe = s.valeurs.slice(0, nbCourbe);
    const actuelle = courbe[nbCourbe - 1] ?? null;
    const il28 = courbe[DECALAGES_COURBE.indexOf(28)] ?? null;
    const il90 = courbe[DECALAGES_COURBE.indexOf(90)] ?? null;
    const depart = s.valeurs[nbCourbe + departs.indexOf(def.departLe)] ?? null;
    const ev = evaluerObjectif(def, { actuelle, il28, depart }, enJour(maintenant));
    const attenduA = (j: string): number | null => valeurAttendue(def, depart, ev.cible, j);
    return {
      cle: def.cle,
      titre: def.titre,
      explication: def.explication,
      unite: def.unite,
      meilleur: def.meilleur,
      actuelle,
      il28,
      il90,
      depart,
      cible: ev.cible,
      attendu: ev.attendu,
      echeanceLe: def.echeanceLe,
      feu: ev.feu,
      tendance: ev.tendance,
      phrase: phraseTendance(def, ev.tendance, actuelle, il28),
      cause: causeProbable(def, ev.tendance, indexation.alertes),
      masquee: s.masquees[nbCourbe - 1] === true,
      onglet: def.onglet,
      courbe: { jours, valeurs: courbe, trajectoire: jours.map(attenduA) },
    };
  });

  return { genereLe: maintenant.toISOString(), finFenetre: fin, lignes };
}
