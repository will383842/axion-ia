/**
 * Robots d'IA : classement par famille et agrégat (P10). Module PUR.
 *
 * Trois familles, qui n'ont pas le même sens :
 * - `recherche` : indexe pour un moteur de réponses (peut mener à une citation) ;
 * - `entrainement` : collecte pour entraîner un modèle (aucune citation attendue) ;
 * - `utilisateur` : une personne a demandé la page à un assistant, à l'instant même.
 *
 * Le user-agent brut ne quitte jamais ce module : on n'en garde que l'identifiant de la liste
 * fermée ci-dessous. Un passage de robot n'est PAS une citation.
 */
import { typePageDepuisChemin } from "../donnees/types-page";

export const FAMILLES_ROBOT = ["recherche", "entrainement", "utilisateur"] as const;
export type FamilleRobot = (typeof FAMILLES_ROBOT)[number];

export interface RobotIa {
  /** Fragment du user-agent (insensible à la casse) ; sert aussi d'identifiant. */
  readonly jeton: string;
  readonly famille: FamilleRobot;
}

export const ROBOTS_IA: readonly RobotIa[] = [
  { jeton: "GPTBot", famille: "entrainement" },
  { jeton: "OAI-SearchBot", famille: "recherche" },
  { jeton: "ChatGPT-User", famille: "utilisateur" },
  { jeton: "ClaudeBot", famille: "entrainement" },
  { jeton: "Claude-SearchBot", famille: "recherche" },
  { jeton: "Claude-User", famille: "utilisateur" },
  { jeton: "anthropic-ai", famille: "entrainement" },
  { jeton: "PerplexityBot", famille: "recherche" },
  { jeton: "Perplexity-User", famille: "utilisateur" },
  { jeton: "MistralAI-User", famille: "utilisateur" },
  { jeton: "CCBot", famille: "entrainement" },
  { jeton: "Bytespider", famille: "entrainement" },
  { jeton: "Amazonbot", famille: "entrainement" },
  { jeton: "meta-externalagent", famille: "entrainement" },
  { jeton: "meta-externalfetcher", famille: "utilisateur" },
  { jeton: "cohere-ai", famille: "entrainement" },
  { jeton: "DuckAssistBot", famille: "utilisateur" },
  // P-obs-7. Applebot : explorateur de la recherche Apple (Siri, Spotlight) ; « Applebot-Extended »
  // n'est qu'un jeton de robots.txt, mais son user-agent contient « Applebot ». GoogleOther :
  // explorateur générique de Google (recherche et développement). Google-CloudVertexBot : passe à
  // la demande d'un propriétaire de site. OAI-AdsBot : valide les pages d'annonces soumises.
  // Google-Extended n'est PAS listé : jeton de robots.txt, jamais un user-agent de requête.
  { jeton: "Applebot", famille: "recherche" },
  { jeton: "GoogleOther", famille: "entrainement" },
  { jeton: "Google-CloudVertexBot", famille: "utilisateur" },
  { jeton: "OAI-AdsBot", famille: "utilisateur" },
];

const PAR_LONGUEUR = [...ROBOTS_IA].sort((a, b) => b.jeton.length - a.jeton.length);

export interface RobotClasse {
  readonly robot: string;
  readonly famille: FamilleRobot;
}

/** Le jeton le plus long gagne (« Claude-User » avant « ClaudeBot »). `null` : pas un robot d'IA. */
export function classerUserAgent(userAgent: string): RobotClasse | null {
  if (typeof userAgent !== "string" || userAgent === "") return null;
  const ua = userAgent.toLowerCase();
  for (const r of PAR_LONGUEUR) {
    const j = r.jeton.toLowerCase();
    if (ua.includes(j)) return { robot: j, famille: r.famille };
  }
  return null;
}

/** Fichiers écrits pour les IA : comptés à part des fichiers techniques (P-ia-11). */
export const FAMILLE_FICHIERS_IA = "fichiers-ia";
const FICHIERS_IA = /^\/(llms(-full)?\.txt|api\/markdown(\/.*)?)$/i;

const FICHIERS_TECHNIQUES = /^\/(robots\.txt|sitemap[^/]*\.xml|sitemaps\/.*)$/i;

/** Famille de page visée : « fichiers-ia », « technique », ou le type de page du pilotage. */
export function familleDeChemin(chemin: string): string {
  if (typeof chemin !== "string" || chemin === "") return "autre";
  const propre = chemin.split(/[?#]/)[0] ?? "";
  if (FICHIERS_IA.test(propre)) return FAMILLE_FICHIERS_IA;
  if (FICHIERS_TECHNIQUES.test(propre)) return "technique";
  return typePageDepuisChemin(propre);
}

export interface LigneRobotBrute {
  readonly date: string;
  readonly userAgent: string;
  readonly chemin: string;
  readonly nombre: number;
  /** Code HTTP de la réponse, si la source le donne (absent : ligne comptée sans code). */
  readonly statut?: number;
}

export interface RobotJour {
  readonly date: string;
  readonly robot: string;
  readonly famille: FamilleRobot;
  readonly familleChemin: string;
  readonly nombre: number;
}

/** Lignes brutes → `{jour, robot, famille, famille de chemins, nombre}`. Ni IP ni user-agent. */
export function agregerRobots(lignes: readonly LigneRobotBrute[]): RobotJour[] {
  const m = new Map<string, RobotJour>();
  if (!Array.isArray(lignes)) return [];
  for (const l of lignes) {
    if (!l || typeof l.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(l.date)) continue;
    if (!Number.isInteger(l.nombre) || l.nombre <= 0) continue;
    const c = classerUserAgent(l.userAgent);
    if (!c) continue;
    const familleChemin = familleDeChemin(l.chemin);
    const cle = `${l.date}|${c.robot}|${familleChemin}`;
    const ex = m.get(cle);
    m.set(cle, {
      date: l.date,
      robot: c.robot,
      famille: c.famille,
      familleChemin,
      nombre: (ex?.nombre ?? 0) + l.nombre,
    });
  }
  return [...m.values()].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.robot.localeCompare(b.robot) ||
      a.familleChemin.localeCompare(b.familleChemin),
  );
}

/** Part de refus (403/429) au-delà de laquelle un robot de recherche déclenche une alerte. */
export const SEUIL_PART_REFUS = 0.05;
/** Sous ce nombre de requêtes sur 24 h, une part n'est que du bruit. */
export const PLANCHER_REQUETES_REFUS = 20;

export interface RefusRobot {
  readonly robot: string;
  readonly requetes: number;
  readonly refus: number;
}

/** Par robot de FAMILLE « recherche » : requêtes et refus (403/429) d'un jour. Rien d'autre n'en sort. */
export function agregerRefusRecherche(lignes: readonly LigneRobotBrute[]): RefusRobot[] {
  const m = new Map<string, { requetes: number; refus: number }>();
  if (!Array.isArray(lignes)) return [];
  for (const l of lignes) {
    if (!l || !Number.isInteger(l.nombre) || l.nombre <= 0) continue;
    const c = classerUserAgent(l.userAgent);
    if (!c || c.famille !== "recherche") continue;
    const e = m.get(c.robot) ?? { requetes: 0, refus: 0 };
    e.requetes += l.nombre;
    if (l.statut === 403 || l.statut === 429) e.refus += l.nombre;
    m.set(c.robot, e);
  }
  return [...m.entries()]
    .map(([robot, e]) => ({ robot, ...e }))
    .sort((a, b) => a.robot.localeCompare(b.robot));
}
