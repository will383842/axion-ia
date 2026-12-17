/**
 * Calcul des heures de la règle des demandes (régime « garde », plan § 4, lot L1).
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
export const RAPPEL_AVANT_MIN = 60;

/** Marge annoncée au client après l'heure limite. */
const PROMESSE_APRES_LIMITE_MIN = 60;
/** Une demi-journée fermée commence à midi. */
const MIDI = 12;
const FIN_SECOND_ESSAI_MATIN = 12;
const FIN_SECOND_ESSAI_APRES_MIDI = 18;
const NB_JOURS_CRENEAUX = 2;
/** Garde contre une erreur de calendrier : jamais plus de 15 jours civils parcourus. */
const JOURS_MAX = 15;

export const CRENEAU_PEU_IMPORTE = "peu_importe";

export type CreneauClient = {
  /** Code fermé : `AAAA-MM-JJ_matin`, `AAAA-MM-JJ_apres_midi` ou `peu_importe`. */
  code: string;
  jour: string | null;
  moment: "matin" | "apres_midi" | null;
};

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
 * - Sinon → 11:00 du premier jour ouvré dont l'ouverture (09:00) est postérieure à la réception
 *   (une demande reçue un jour ouvré avant 9 h a donc jusqu'à 11 h le jour même).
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
    return parisA(p.jour, LIMITE_LENDEMAIN);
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

/** Matin et après-midi des 2 jours ouvrés qui suivent le clic, plus « peu importe ». */
export function creneauxClient(clicAt: Date): CreneauClient[] {
  let jour = partiesParis(clicAt).jour;
  const liste: CreneauClient[] = [];
  for (let i = 0; i < NB_JOURS_CRENEAUX; i += 1) {
    jour = jourOuvreApres(jour);
    liste.push({ code: `${jour}_matin`, jour, moment: "matin" });
    liste.push({ code: `${jour}_apres_midi`, jour, moment: "apres_midi" });
  }
  liste.push({ code: CRENEAU_PEU_IMPORTE, jour: null, moment: null });
  return liste;
}

/**
 * Fin du second essai : fin du créneau choisi par le client (matin 12:00, après-midi 18:00) ;
 * sinon (« peu importe », absent, ou code qui n'est pas proposé pour ce clic) 18:00 du jour
 * ouvré suivant le clic.
 */
export function finSecondEssai(clicAt: Date, creneau: string | null | undefined): Date {
  const choisi = creneau ? creneauxClient(clicAt).find((c) => c.code === creneau) : undefined;
  if (choisi?.jour && choisi.moment) {
    return parisA(
      choisi.jour,
      choisi.moment === "matin" ? FIN_SECOND_ESSAI_MATIN : FIN_SECOND_ESSAI_APRES_MIDI,
    );
  }
  return parisA(jourOuvreApres(partiesParis(clicAt).jour), FIN_SECOND_ESSAI_APRES_MIDI);
}
