/**
 * Calendrier propre aux demandes reçues. Calcul pur : ni base, ni horloge, ni fuseau du serveur
 * (les jours sont des clés « AAAA-MM-JJ » de Paris).
 *
 * Écarts avec `src/lib/jours-ouvres.ts` (qui NE CHANGE PAS : il sert aussi aux virements et à un
 * délai contractuel) :
 * - le lundi de Pentecôte est TRAVAILLÉ ;
 * - les après-midi (dès 12 h, heure de Paris) du 24 et du 31 décembre sont FERMÉS.
 * Le reste est identique : lundi à vendredi, hors les autres fériés de `joursFeriesFrance`.
 */
import { joursFeriesFrance } from "@/lib/jours-ouvres";

/** Heure (Paris) à partir de laquelle les 24/12 et 31/12 sont fermés. */
export const HEURE_FERMETURE_VEILLES = 12;
/** Garde contre une erreur de calendrier : jamais plus de 15 jours civils parcourus. */
const JOURS_MAX = 15;
const JOUR_MS = 86_400_000;
/** Garde de l'ajout de jours ouvrés : au plus ce nombre de jours civils parcourus (un ajout réel en demande moins de 30). */
const JOURS_MAX_AJOUT = 400;

function ajouter(jour: string, n: number): string {
  const t = Date.parse(`${jour}T00:00:00Z`);
  if (Number.isNaN(t)) throw new Error(`jour civil invalide : ${jour}`);
  return new Date(t + n * JOUR_MS).toISOString().slice(0, 10);
}

/** Clé du lundi de Pentecôte de l'année : lundi de Pâques (le seul férié du 23/03 au 26/04) + 49 jours. */
export function lundiDePentecote(annee: number): string {
  const paques = joursFeriesFrance(annee).find(
    (j) => j >= `${annee}-03-22` && j <= `${annee}-04-26`,
  );
  if (!paques) throw new Error(`lundi de Pâques introuvable pour ${annee}`);
  return ajouter(paques, 49);
}

/** Fériés qui comptent ici : ceux de la métropole, sauf le lundi de Pentecôte. */
export function joursFeriesDemandes(annee: number): string[] {
  const pentecote = lundiDePentecote(annee);
  return joursFeriesFrance(annee).filter((j) => j !== pentecote);
}

/** Lundi à vendredi, hors fériés de `joursFeriesDemandes`. */
export function estJourOuvreDemandes(jour: string): boolean {
  const d = new Date(`${jour}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error(`jour civil invalide : ${jour}`);
  const sem = d.getUTCDay();
  if (sem === 0 || sem === 6) return false;
  return !joursFeriesDemandes(d.getUTCFullYear()).includes(jour);
}

/** Vrai pour le 24/12 et le 31/12 (jours à demi-journée fermée l'après-midi). */
export function estVeilleFermeeAMidi(jour: string): boolean {
  return /^\d{4}-12-(24|31)$/.test(jour);
}

/**
 * Le moment (jour de Paris + heure murale en minutes depuis minuit) est-il fermé ?
 * Fermé : jour non ouvré, ou 24/12 et 31/12 dès 12 h.
 */
export function estMomentFermeDemandes(jour: string, minutesDuJour: number): boolean {
  if (!estJourOuvreDemandes(jour)) return true;
  return estVeilleFermeeAMidi(jour) && minutesDuJour >= HEURE_FERMETURE_VEILLES * 60;
}

/** Premier jour ouvré strictement après `jour`. */
export function jourOuvreApresDemandes(jour: string): string {
  let x = jour;
  for (let i = 0; i < JOURS_MAX; i += 1) {
    x = ajouter(x, 1);
    if (estJourOuvreDemandes(x)) return x;
  }
  throw new Error(`aucun jour ouvré après ${jour}`);
}

/**
 * Premier jour STRICTEMENT après `jour` où l'heure murale donnée (en minutes depuis minuit) n'est
 * pas dans un moment fermé. Sert à la prolongation d'une offre, à l'heure murale constante.
 */
export function jourSuivantOuHeureOuverte(jour: string, minutesDuJour: number): string {
  let x = jour;
  for (let i = 0; i < JOURS_MAX; i += 1) {
    x = ajouter(x, 1);
    if (!estMomentFermeDemandes(x, minutesDuJour)) return x;
  }
  throw new Error(`aucun jour ouvert après ${jour}`);
}

/**
 * Forme acceptée par l'option `calendrier` de `heures-ouvrees` : jour ouvré, et heure de fermeture
 * du jour (12 le 24/12 et le 31/12, sinon la fermeture par défaut du module).
 */
export const calendrierDemandes = {
  estJourOuvre: estJourOuvreDemandes,
  heureFermeture: (jour: string): number | undefined =>
    estVeilleFermeeAMidi(jour) ? HEURE_FERMETURE_VEILLES : undefined,
} as const;

const FORMAT_JOUR_PARIS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Clé « AAAA-MM-JJ » du jour de Paris d'un instant. */
function jourDeParis(d: Date): string {
  const p = Object.fromEntries(FORMAT_JOUR_PARIS.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p["year"]}-${p["month"]}-${p["day"]}`;
}

/**
 * Ajoute `jours` jours ouvrés (calendrier des demandes : lundi de Pentecôte travaillé).
 *
 * Même règle que `ajouterJoursOuvres` de `@/lib/jours-ouvres`, dont elle prend la place pour les demandes :
 *  - un INSTANT : on avance par pas de 24 h, on compte un pas quand le jour de Paris atteint est ouvré. L'heure est
 *    celle de départ, au décalage d'heure d'été près, exactement comme avant (aucune heure n'est « remise » à une
 *    ouverture : la fermeture des 24/12 et 31/12 dès midi relève des calculs en heures ouvrées, pas de celui-ci) ;
 *  - un JOUR « AAAA-MM-JJ » : le n-ième jour ouvré APRÈS `depuis`.
 * Un nombre de jours nul ou négatif rend le départ inchangé.
 */
export function ajouterJoursOuvresDemandes(depuis: Date, jours: number): Date;
export function ajouterJoursOuvresDemandes(depuis: string, jours: number): string;
export function ajouterJoursOuvresDemandes(depuis: Date | string, jours: number): Date | string {
  if (typeof depuis === "string") {
    let x = depuis;
    let restant = jours;
    for (let garde = 0; restant > 0; garde += 1) {
      if (garde > JOURS_MAX_AJOUT) throw new Error("ajout de jours ouvrés : trop de jours");
      x = ajouter(x, 1);
      if (estJourOuvreDemandes(x)) restant -= 1;
    }
    return x;
  }
  const d = new Date(depuis.getTime());
  let restant = jours;
  for (let garde = 0; restant > 0; garde += 1) {
    if (garde > JOURS_MAX_AJOUT) throw new Error("ajout de jours ouvrés : trop de jours");
    d.setTime(d.getTime() + JOUR_MS);
    if (estJourOuvreDemandes(jourDeParis(d))) restant -= 1;
  }
  return d;
}
