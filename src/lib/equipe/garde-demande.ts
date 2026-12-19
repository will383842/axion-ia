/**
 * Calcul des heures de l'offre de priorité des demandes (régime « garde », plan § 4, lot L1 ; offre depuis le 17/12/2026).
 * L'heure limite est la durée de l'offre : 11 h le jour même si la demande arrive un jour ouvré avant 9 h, 18 h le jour même
 * de 9 h à 16 h, sinon 11 h le jour ouvré suivant (heure de Paris). Calendrier : `jours-ouvres-demandes.ts` (lundi de
 * Pentecôte travaillé ; 24/12 et 31/12 fermés dès 12 h, donc reçue ces jours-là dès 9 h : 11 h le jour ouvré suivant). Une offre peut ensuite être prolongée
 * (`prolongationApresEssai`).
 *
 * Module pur : ni base, ni horloge (`maintenant` est toujours un paramètre), ni `server-only`.
 * Fuseau Europe/Paris, calendrier métropolitain (fériés d'Alsace-Moselle et d'outre-mer
 * non comptés). Les heures sont construites en heure murale de Paris puis converties en
 * instant UTC par `fromParisLocalInput`, donc justes au passage à l'heure d'été et d'hiver.
 */
import { fromParisLocalInput } from "@/lib/calendar-grid";
import {
  estJourOuvreDemandes,
  estMomentFermeDemandes,
  estVeilleFermeeAMidi,
  jourOuvreApresDemandes,
  jourSuivantOuHeureOuverte,
} from "@/lib/equipe/jours-ouvres-demandes";

/** Constantes de la règle : les changer est une décision de Will (figées par un test). */
export const DEBUT_FENETRE = 9;
export const FIN_FENETRE = 16;
export const LIMITE_MEME_JOUR = 18;
/** Limite du matin : 11 h le jour ouvré suivant, et 11 h le jour même pour une demande reçue un jour ouvré avant 9 h. */
export const LIMITE_MATIN = 11;
export const RAPPEL_AVANT_MIN = 60;
/** Nombre maximum de prolongations accordées pour une même offre. */
export const PROLONGATIONS_MAX = 2;

/** Marge annoncée au client après l'heure limite. */
const PROMESSE_APRES_LIMITE_MIN = 60;
/** Une demi-journée fermée commence à midi. */
const MIDI = 12;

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

function parisA(jour: string, heure: number, minute = 0): Date {
  const hhmm = `${String(heure).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  const d = fromParisLocalInput(`${jour}T${hhmm}`);
  if (!d) throw new Error(`heure invalide : ${jour} ${hhmm}`);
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
 * - Jour ouvré de Paris, avant 09:00:00.000 → même jour 11:00.
 * - Sinon (16 h et après, soir, week-end, férié) → 11:00 du premier jour ouvré STRICTEMENT suivant.
 */
export function heureLimiteGarde(recueAt: Date): Date {
  if (Number.isNaN(recueAt.getTime())) throw new Error("date de réception invalide");
  const p = partiesParis(recueAt);
  const msDuJour = ((p.heure * 60 + p.minute) * 60 + p.seconde) * 1000 + p.ms;
  const ouvert = estJourOuvreDemandes(p.jour);
  if (ouvert && msDuJour < DEBUT_FENETRE * 3_600_000) {
    return parisA(p.jour, LIMITE_MATIN);
  }
  // 24/12 et 31/12 : l'après-midi est fermé, la fenêtre de 18 h ne s'applique pas.
  if (
    ouvert &&
    !estVeilleFermeeAMidi(p.jour) &&
    msDuJour >= DEBUT_FENETRE * 3_600_000 &&
    msDuJour < FIN_FENETRE * 3_600_000
  ) {
    return parisA(p.jour, LIMITE_MEME_JOUR);
  }
  return parisA(jourOuvreApresDemandes(p.jour), LIMITE_MATIN);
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
  const fermee = demiJourneesFermees.includes(p.jour) || estMomentFermeDemandes(p.jour, MIDI * 60);
  if (apresMidi && fermee) {
    return parisA(jourOuvreApresDemandes(p.jour), MIDI);
  }
  return ajouterMinutesMurales(limite, PROMESSE_APRES_LIMITE_MIN);
}

/** Résultat d'une demande de prolongation : accordée avec la nouvelle fin, ou refusée avec un motif. */
export type ProlongationResultat =
  { accordee: true; nouvelleFin: Date } | { accordee: false; motif: "trop_tard" | "maximum" };

/**
 * Prolongation d'une offre.
 * - La nouvelle fin est la MÊME heure murale de Paris, le premier jour ouvré STRICTEMENT suivant la fin ACTUELLE
 *   (déjà prolongée le cas échéant) où cette heure n'est pas dans une demi-journée fermée (24/12 et 31/12 dès 12 h) :
 *   jamais « + 24 h » en durée écoulée.
 * - Demande à `finActuelle − 1 ms` : acceptée ; à la fin pile ou après : refusée (`trop_tard`).
 * - Au-delà de `max` prolongations déjà accordées : refusée (`maximum`). Si les deux cas se cumulent, `trop_tard` l'emporte.
 * - Date invalide ou nombre de prolongations invalide : lève une erreur.
 */
export function prolongationApresEssai(
  finActuelle: Date,
  prolongationsDejaAccordees: number,
  maintenant: Date,
  max: number = PROLONGATIONS_MAX,
): ProlongationResultat {
  if (Number.isNaN(finActuelle.getTime())) throw new Error("fin de l'offre invalide");
  if (Number.isNaN(maintenant.getTime())) throw new Error("date de la demande invalide");
  if (!Number.isInteger(prolongationsDejaAccordees) || prolongationsDejaAccordees < 0) {
    throw new Error("nombre de prolongations invalide");
  }
  if (maintenant.getTime() >= finActuelle.getTime()) return { accordee: false, motif: "trop_tard" };
  if (prolongationsDejaAccordees >= max) return { accordee: false, motif: "maximum" };
  const p = partiesParis(finActuelle);
  const base = parisA(
    jourSuivantOuHeureOuverte(p.jour, p.heure * 60 + p.minute),
    p.heure,
    p.minute,
  );
  const nouvelleFin = new Date(base.getTime() + p.seconde * 1000 + p.ms);
  return { accordee: true, nouvelleFin };
}
