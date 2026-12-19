/**
 * Calcul des heures de l'offre de priorité des demandes (régime « garde », plan § 4, lot L1 ; offre depuis le 17/12/2026).
 * L'heure limite est la durée de l'offre : 11 h le jour même si la demande arrive un jour ouvré avant 9 h, 18 h le jour même
 * de 9 h à 16 h, sinon 11 h le jour ouvré suivant (heure de Paris).
 *
 * Module pur : ni base, ni horloge (`maintenant` est toujours un paramètre), ni `server-only`.
 * Fuseau Europe/Paris, calendrier métropolitain (fériés d'Alsace-Moselle et d'outre-mer
 * non comptés). Les heures sont construites en heure murale de Paris puis converties en
 * instant UTC par `fromParisLocalInput`, donc justes au passage à l'heure d'été et d'hiver.
 */
import { fromParisLocalInput } from "@/lib/calendar-grid";
import { estJourOuvre } from "@/lib/jours-ouvres";

/** Constantes de la règle : les changer est une décision de Will (figées par un test). */
export const DEBUT_FENETRE = 9;
export const FIN_FENETRE = 16;
export const LIMITE_MEME_JOUR = 18;
export const LIMITE_LENDEMAIN = 11;
/** Limite du jour même pour une demande reçue un jour ouvré avant 9 h (valeur identique à LIMITE_LENDEMAIN, mais règle distincte). */
export const LIMITE_AVANT_FENETRE = 11;
export const RAPPEL_AVANT_MIN = 60;

/** Marge annoncée au client après l'heure limite. */
const PROMESSE_APRES_LIMITE_MIN = 60;
/** Une demi-journée fermée commence à midi. */
const MIDI = 12;
/** Garde contre une erreur de calendrier : jamais plus de 15 jours civils parcourus. */
const JOURS_MAX = 15;

const FORMAT_PARIS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

type PartiesParis = { jour: string; heure: number; minute: number; seconde: number; ms: number };

function partiesParis(d: Date): PartiesParis {
  const p = Object.fromEntries(FORMAT_PARIS.formatToParts(d).map((x) => [x.type, x.value]));
  return {
    jour: `${p.year}-${p.month}-${p.day}`,
    heure: Number(p.hour),
    minute: Number(p.minute),
    seconde: Number(p.second),
    ms: ((d.getTime() % 1000) + 1000) % 1000,
  };
}

function jourSuivant(jour: string): string {
  return new Date(Date.parse(`${jour}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

/** Premier jour ouvré strictement après `jour`. */
function jourOuvreApres(jour: string): string {
  let x = jour;
  for (let i = 0; i < JOURS_MAX; i += 1) {
    x = jourSuivant(x);
    if (estJourOuvre(x)) return x;
  }
  throw new Error(`aucun jour ouvré après ${jour}`);
}

function parisA(jour: string, heure: number): Date {
  const d = fromParisLocalInput(`${jour}T${String(heure).padStart(2, "0")}:00`);
  if (!d) throw new Error(`heure invalide : ${jour} ${heure}h`);
  return d;
}

/** Ajoute des minutes en heure murale de Paris (pas en durée écoulée). */
function ajouterMinutesMurales(d: Date, minutes: number): Date {
  const p = partiesParis(d);
  const naif = Date.parse(`${p.jour}T00:00:00Z`) + (p.heure * 60 + p.minute + minutes) * 60_000;
  const local = new Date(naif).toISOString().slice(0, 16);
  const r = fromParisLocalInput(local);
  if (!r) throw new Error(`heure invalide : ${local}`);
  return r;
}

/**
 * Heure limite de la garde.
 * - Jour ouvré de Paris, 09:00:00.000 ≤ heure < 16:00:00.000 (16 h pile exclu) → même jour 18:00.
 * - Jour ouvré de Paris, avant 09:00:00.000 → même jour 11:00 (parole de Will, 18/12/2026).
 * - Sinon (16 h et après, soir, week-end, férié) → 11:00 du premier jour ouvré STRICTEMENT suivant.
 */
export function heureLimiteGarde(recueAt: Date): Date {
  if (Number.isNaN(recueAt.getTime())) throw new Error("date de réception invalide");
  const p = partiesParis(recueAt);
  const msDuJour = ((p.heure * 60 + p.minute) * 60 + p.seconde) * 1000 + p.ms;
  const ouvert = estJourOuvre(p.jour);
  if (ouvert && msDuJour >= DEBUT_FENETRE * 3_600_000 && msDuJour < FIN_FENETRE * 3_600_000) {
    return parisA(p.jour, LIMITE_MEME_JOUR);
  }
  if (ouvert && msDuJour < DEBUT_FENETRE * 3_600_000) {
    return parisA(p.jour, LIMITE_AVANT_FENETRE);
  }
  return parisA(jourOuvreApres(p.jour), LIMITE_LENDEMAIN);
}

/** Rappel à l'apporteur : 60 min avant la limite (heure murale). */
export function heureRappelAvant(limite: Date): Date {
  return ajouterMinutesMurales(limite, -RAPPEL_AVANT_MIN);
}

/**
 * Heure annoncée au client : limite + 60 min. Si la limite tombe dans une demi-journée
 * fermée (à partir de 12:00 un jour listé dans `demiJourneesFermees`), 12:00 du jour ouvré suivant.
 */
export function promesseClient(limite: Date, demiJourneesFermees: readonly string[] = []): Date {
  const p = partiesParis(limite);
  const apresMidi = p.heure >= MIDI;
  if (apresMidi && demiJourneesFermees.includes(p.jour)) {
    return parisA(jourOuvreApres(p.jour), MIDI);
  }
  return ajouterMinutesMurales(limite, PROMESSE_APRES_LIMITE_MIN);
}
