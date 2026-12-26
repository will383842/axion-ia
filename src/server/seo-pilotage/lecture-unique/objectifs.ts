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
import { CLE_APPARENCES, type ValeurApparences } from "../ingestion/apparences";
import { misesAJourGoogleDans } from "./calendrier-google";
import {
  echantillonDepuisPoints,
  etalonner,
  libelleIndexation,
  lireImportPages,
  partIndexee,
  type EchantillonIndexation,
  type EtalonnageIndexation,
  type ImportPages,
} from "./etalonnage-indexation";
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
  formaterValeur,
  phraseTendance,
  valeurAttendue,
  type EvaluationObjectif,
} from "../objectifs/evaluation";

export type LecteurObjectifs = LecteurClicsGoogle &
  Pick<PrismaClient, "rendezVousArrivee" | "geoPanelReponse" | "contentGenConfig"> &
  Partial<Pick<PrismaClient, "seoMotifJour" | "bingPageSemaine">>;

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
  /** Section précise, quand la cause est connue ; absente : la section de l'objectif. */
  readonly ancre?: string;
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
  /** Vrai quand la valeur ACTUELLE existe mais est sous le seuil d'agrégat (jamais montrée). */
  readonly masquee: boolean;
  /** Idem pour la valeur d'il y a 28 jours (un drapeau par valeur, jamais un seul pour trois). */
  readonly masqueIl28: boolean;
  /** Idem pour la valeur d'il y a 90 jours. */
  readonly masqueIl90: boolean;
  readonly onglet: string;
  /** Indexation seulement : l'échantillon mesuré (taille, intervalle de Wilson) et son libellé. */
  readonly echantillon: EchantillonIndexation | null;
  /** Indexation seulement : export « Pages » de moins de 35 jours, montré EN PREMIER. */
  readonly importPages: ImportPages | null;
  /** Indexation seulement : « Export Pages … · échantillon de N pages … ». */
  readonly libelleMesure: string | null;
  /** Indexation seulement : l'écart import / échantillon dépasse le seuil. */
  readonly etalonnage: EtalonnageIndexation | null;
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

interface LectureProspects extends SerieMasquee {
  /** Fin de la fenêtre de départ réellement lue (la première fenêtre complète si le relevé est récent). */
  readonly finsDepart: ReadonlyArray<string>;
}

/**
 * `nbCourbe` : les `nbCourbe` premières fins sont celles de la courbe ; les suivantes sont celles des
 * départs. Si le relevé des rendez-vous a commencé APRÈS la fenêtre de départ prévue, le départ est
 * lu à la première fenêtre complète (28 jours après le premier rendez-vous), au lieu de rester
 * « indisponible » pour toujours.
 */
async function lireProspects(
  db: Pick<PrismaClient, "rendezVousArrivee">,
  fins: ReadonlyArray<string>,
  nbCourbe: number,
): Promise<LectureProspects> {
  let premierJour: string | null = null;
  try {
    const premier = await premierRendezVousLe(db);
    premierJour = premier === null ? null : enJour(premier);
  } catch {
    premierJour = null;
  }
  const premiereFenetreComplete =
    premierJour === null ? null : ajouterJours(premierJour, FENETRE_JOURS - 1);
  const finsLues = fins.map((f, i) =>
    i >= nbCourbe && premiereFenetreComplete !== null && f < premiereFenetreComplete
      ? premiereFenetreComplete
      : f,
  );
  const l = await parFenetre(finsLues, async (fin) => {
    const debut = debutDe(fin);
    // Un départ repoussé à la première fenêtre complète ne peut pas dépasser la dernière fenêtre lue.
    if (fin > fins[nbCourbe - 1]!) return null;
    // Avant le début du relevé, « 0 rendez-vous » serait un faux zéro : indisponible.
    if (premierJour === null || premierJour > debut) return null;
    return compterProspectsRecherche(db, enDate(debut), enDate(ajouterJours(fin, 1)));
  });
  return {
    valeurs: l.map((n) => (n === null || n < SEUIL_CASE_MINIMUM ? null : n)),
    masquees: l.map((n) => n !== null && n < SEUIL_CASE_MINIMUM),
    finsDepart: finsLues.slice(nbCourbe),
  };
}

interface PointIndexation {
  readonly jour?: unknown;
  readonly motifs?: unknown;
}

export interface AlerteMotifLue {
  readonly motif: string;
  readonly avant: number;
  readonly apres: number;
}

interface LectureIndexation {
  readonly valeurs: Valeurs;
  readonly echantillon: EchantillonIndexation | null;
  readonly importPages: ImportPages | null;
  readonly alertes: ReadonlyArray<AlerteMotifLue>;
}

export { partIndexee };

async function lireIndexation(
  db: Pick<PrismaClient, "contentGenConfig"> & Partial<Pick<PrismaClient, "seoMotifJour">>,
  fins: ReadonlyArray<string>,
  maintenant: Date,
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
  return {
    valeurs,
    alertes,
    echantillon: echantillonDepuisPoints(points),
    importPages: await lireImportPages(db, maintenant),
  };
}

/** Lundis (AAAA-MM-JJ) des semaines ENTIÈREMENT comprises dans [debut, fin]. */
function lundisComplets(debut: string, fin: string): string[] {
  let j = debut;
  while (new Date(`${j}T00:00:00Z`).getUTCDay() !== 1) j = ajouterJours(j, 1);
  const lundis: string[] = [];
  while (ajouterJours(j, 6) <= fin) {
    lundis.push(j);
    j = ajouterJours(j, 7);
  }
  return lundis;
}

/**
 * Clics Bing sur la fenêtre de 28 jours, ramenés à 4 semaines. Seules les semaines ENTIÈRES de la
 * fenêtre comptent, et il faut TOUTES : une semaine manquante (relevé qui ne remonte pas assez
 * loin, passage raté) ou coupée par la fin de fenêtre rendrait une somme plus petite, donc un faux
 * « ça recule ». Une semaine absente = `null`, jamais une somme partielle.
 *
 * La plus ancienne semaine du relevé peut être PARTIELLE (l'historique de l'API commence en cours
 * de semaine) : sans marqueur de complétude en base, elle ne compte pas comme complète. Une
 * fenêtre qui l'inclut est indisponible.
 */
async function lireBingClics(
  db: Partial<Pick<PrismaClient, "bingPageSemaine">>,
  fins: ReadonlyArray<string>,
): Promise<Valeurs> {
  const bing = db.bingPageSemaine;
  if (!bing) return fins.map(() => null);
  const BORNE = 20_000;
  const plusAncienne = await bing.findMany({
    orderBy: { semaine: "asc" },
    take: 1,
    select: { semaine: true },
  });
  const premiere = plusAncienne[0]?.semaine;
  if (!premiere) return fins.map(() => null);
  const premiereJour = enJour(premiere);
  const l = await parFenetre(fins, async (fin) => {
    const lundis = lundisComplets(debutDe(fin), fin);
    if (lundis.length < 3) return null;
    if (lundis.some((j) => j <= premiereJour)) return null;
    const lignes = await bing.findMany({
      where: { semaine: { in: lundis.map((j) => enDate(j)) } },
      select: { semaine: true, clics: true },
      take: BORNE,
    });
    // Borne atteinte : des lignes ont pu être coupées, la somme serait partielle.
    if (lignes.length === 0 || lignes.length >= BORNE) return null;
    const presentes = new Set(lignes.map((x) => enJour(x.semaine)));
    if (lundis.some((j) => !presentes.has(j))) return null;
    const somme = lignes.reduce((t, x) => t + x.clics, 0);
    return (somme * (FENETRE_JOURS / 7)) / lundis.length;
  });
  return l.map((v) => v ?? null);
}

/** Baisse minimale (en part) d'un type de résultat enrichi, et plancher de clics avant. */
const SEUIL_BAISSE_ENRICHI = 0.2;
const PLANCHER_CLICS_ENRICHI = 20;
/** Retard maximal du relevé des apparences (hebdomadaire le mardi, quotidien avec l'archive) sur la fin de fenêtre. */
const RETARD_RELEVE_APPARENCES_MAX_JOURS = 7;

/**
 * Nombre de types de résultats enrichis (type « web », par apparence) dont les clics ont baissé de
 * plus de 20 % entre les 28 jours qui précèdent `fin` et les 28 d'avant, SANS mise à jour de Google
 * dans la fenêtre. Le relevé couvre 90 jours : une fenêtre hors relevé donne `null`, jamais 0.
 */
async function lireResultatsEnrichis(
  db: Pick<PrismaClient, "contentGenConfig">,
  fins: ReadonlyArray<string>,
  finCourante: string,
): Promise<Valeurs> {
  const ligne = await db.contentGenConfig.findUnique({ where: { key: CLE_APPARENCES } });
  const web = (ligne?.value as ValeurApparences | null | undefined)?.types?.["web"];
  const lignes = web && web.etat === "ok" && web.parDate ? web.lignes : null;
  const valeur = ligne?.value as ValeurApparences | null | undefined;
  let debutReleve = valeur?.debut;
  const finReleve = valeur?.fin;
  if (!lignes || typeof debutReleve !== "string" || typeof finReleve !== "string") {
    return fins.map(() => null);
  }
  // Relevé tronqué : seuls les jours récents restent ; le plus ancien jour gardé peut être coupé,
  // la couverture complète commence le lendemain.
  if (web?.tronque === true) {
    const plusAncien = lignes.reduce<string | null>(
      (m, x) => (x.date !== null && (m === null || x.date < m) ? x.date : m),
      null,
    );
    if (plusAncien === null) return fins.map(() => null);
    const apres = ajouterJours(plusAncien, 1);
    if (apres > debutReleve) debutReleve = apres;
  }
  // Le relevé n'est repris que le mardi : la fenêtre se cale sur SA fin (décalage appliqué à toutes
  // les fenêtres, pour garder 28 jours d'écart entre elles), tant qu'il a moins de 7 jours de
  // retard. Plus vieux : indisponible. (Sinon l'objectif ne se lisait que le jour du relevé.)
  const retard = Math.round(
    (Date.parse(`${finCourante}T00:00:00Z`) - Date.parse(`${finReleve}T00:00:00Z`)) / 86_400_000,
  );
  if (retard > RETARD_RELEVE_APPARENCES_MAX_JOURS) return fins.map(() => null);
  const decalage = Math.max(0, retard);
  return fins.map((finDemandee) => {
    const fin = ajouterJours(finDemandee, -decalage);
    const debut = debutDe(fin);
    const debutAvant = debutDe(ajouterJours(debut, -1));
    if (debutAvant < debutReleve || fin > finReleve) return null;
    const somme = new Map<string, { avant: number; apres: number }>();
    for (const x of lignes) {
      if (x.date === null) continue;
      const cas = somme.get(x.apparence) ?? { avant: 0, apres: 0 };
      if (x.date >= debut && x.date <= fin) cas.apres += x.clics;
      else if (x.date >= debutAvant && x.date < debut) cas.avant += x.clics;
      somme.set(x.apparence, cas);
    }
    const expliquee = misesAJourGoogleDans(debutAvant, fin).length > 0;
    let n = 0;
    for (const c of somme.values()) {
      if (c.avant < PLANCHER_CLICS_ENRICHI) continue;
      if ((c.avant - c.apres) / c.avant > SEUIL_BAISSE_ENRICHI && !expliquee) n += 1;
    }
    return n;
  });
}

const partIndexation = (p: PointIndexation): number | null => partIndexee(p.motifs);

const sansMasque = (valeurs: Valeurs): SerieMasquee => ({
  valeurs,
  masquees: valeurs.map(() => false),
});

const jolie = (n: number): string => Math.round(n).toLocaleString("fr-FR");

/** Cause probable : seulement quand ça stagne ou recule ; renvoie vers l'onglet qui l'explique. */
export function causeProbable(
  def: DefinitionObjectif,
  tendance: EvaluationObjectif["tendance"],
  alertes: ReadonlyArray<AlerteMotifLue>,
  cibleAtteinte = false,
): CauseProbable | null {
  // Cible atteinte : il n'y a rien à expliquer, aucune « cause » n'est affichée.
  if (cibleAtteinte) return null;
  if (tendance !== "stagne" && tendance !== "recule") return null;
  if (def.cle === "indexation" || def.cle === "clics" || def.cle === "affichages") {
    const a = alertes[0];
    if (a !== undefined && typeof a.motif === "string") {
      return {
        texte: `Cause probable : le motif d'exclusion « ${a.motif} » a grossi de ${jolie(a.avant)} à ${jolie(a.apres)} pages.`,
        onglet: "google",
        ancre: "idx-motifs",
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
    "resultats-enrichis":
      "Cause à chercher dans les types de résultats enrichis qui ont perdu des clics.",
    "bing-clics": "Cause à chercher dans les pages dont les clics Bing ont baissé.",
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
  const finsDepartDe = (cle: CleObjectif, i: number): string =>
    cle === "prospects" ? (prospectsDepart[i] ?? finsDepart[i]!) : finsDepart[i]!;
  let prospectsDepart: ReadonlyArray<string> = finsDepart;
  const nbCourbe = jours.length;

  const vide = (): SerieMasquee => sansMasque(fins.map(() => null));
  const [google, citations, prospects, indexation, enrichis, bingClics] = await Promise.all([
    lireGoogle(db, fins).catch((): PointsGoogle => ({
      clics: fins.map(() => null),
      affichages: fins.map(() => null),
      position: fins.map(() => null),
    })),
    lireCitations(db, fins).then(sansMasque, vide),
    lireProspects(db, fins, nbCourbe).catch((): LectureProspects => ({ ...vide(), finsDepart })),
    lireIndexation(db, fins, maintenant).catch((): LectureIndexation => ({
      valeurs: fins.map(() => null),
      alertes: [],
      echantillon: null,
      importPages: null,
    })),
    lireResultatsEnrichis(db, fins, jours[jours.length - 1]!).catch(
      () => fins.map(() => null) as Valeurs,
    ),
    lireBingClics(db, fins).catch(() => fins.map(() => null) as Valeurs),
  ]);

  prospectsDepart = prospects.finsDepart;
  const parCle: Record<CleObjectif, SerieMasquee> = {
    clics: sansMasque(google.clics),
    affichages: sansMasque(google.affichages),
    position: sansMasque(google.position),
    "citations-ia": citations,
    prospects,
    indexation: sansMasque(indexation.valeurs),
    "resultats-enrichis": sansMasque(enrichis),
    "bing-clics": sansMasque(bingClics),
  };

  const lignes = defs.map<LigneObjectif>((def) => {
    const s = parCle[def.cle];
    const courbe = s.valeurs.slice(0, nbCourbe);
    const actuelle = courbe[nbCourbe - 1] ?? null;
    const il28 = courbe[DECALAGES_COURBE.indexOf(28)] ?? null;
    const il90 = courbe[DECALAGES_COURBE.indexOf(90)] ?? null;
    const depart = s.valeurs[nbCourbe + departs.indexOf(def.departLe)] ?? null;
    const iDepart = departs.indexOf(def.departLe);
    // La trajectoire part du JOUR où la valeur de départ a été mesurée (fin de sa fenêtre), et
    // « aujourd'hui » pour le feu est la fin de la fenêtre lue, pas le jour de la lecture.
    const defTrajet: DefinitionObjectif = { ...def, departLe: finsDepartDe(def.cle, iDepart) };
    const iAct = nbCourbe - 1;
    const i28 = DECALAGES_COURBE.indexOf(28);
    const mAct = s.masquees[iAct] === true;
    const mIl28 = s.masquees[i28] === true;
    const mIl90 = s.masquees[DECALAGES_COURBE.indexOf(90)] === true;
    // Sous le seuil, la valeur n'est jamais montrée, mais le SENS du mouvement l'est : de 12 à
    // « moins de 3 » recule (rouge), de « moins de 3 » à 12 progresse. Aucune valeur n'est exposée.
    const effondre = mAct && il28 !== null;
    const emerge = !mAct && actuelle !== null && mIl28;
    const ev = evaluerObjectif(defTrajet, { actuelle, il28: emerge ? 0 : il28, depart }, fin);
    const attenduA = (j: string): number | null => valeurAttendue(defTrajet, depart, ev.cible, j);
    const feu = effondre ? "alerte" : ev.feu;
    const tendance = effondre ? "recule" : ev.tendance;
    const phrase = effondre
      ? `Ça recule : de ${formaterValeur(def, il28)} à moins de ${SEUIL_CASE_MINIMUM} en 28 jours.`
      : emerge
        ? `Ça progresse : de moins de ${SEUIL_CASE_MINIMUM} à ${formaterValeur(def, actuelle)} en 28 jours.`
        : phraseTendance(def, ev.tendance, actuelle, il28);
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
      feu,
      tendance,
      phrase,
      cause: causeProbable(
        def,
        tendance,
        indexation.alertes,
        ev.cible !== null &&
          actuelle !== null &&
          (actuelle - ev.cible) * (def.meilleur === "haut" ? 1 : -1) >= 0,
      ),
      masquee: mAct,
      masqueIl28: mIl28,
      masqueIl90: mIl90,
      onglet: def.onglet,
      echantillon: def.cle === "indexation" ? indexation.echantillon : null,
      importPages: def.cle === "indexation" ? indexation.importPages : null,
      libelleMesure:
        def.cle === "indexation" && indexation.echantillon !== null
          ? libelleIndexation(indexation.echantillon, indexation.importPages)
          : null,
      etalonnage:
        def.cle === "indexation"
          ? etalonner(indexation.echantillon, indexation.importPages, maintenant)
          : null,
      courbe: { jours, valeurs: courbe, trajectoire: jours.map(attenduA) },
    };
  });

  return { genereLe: maintenant.toISOString(), finFenetre: fin, lignes };
}
