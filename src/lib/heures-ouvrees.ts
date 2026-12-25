/**
 * Heures ouvrées de Paris : du lundi au vendredi, de 9 h 00 à 19 h 00, jours fériés de
 * métropole exclus. 9 h 00 pile est ouvert, 19 h 00 pile est fermé.
 *
 * Module pur (ni base, ni horloge, ni `server-only`) : le worker et les écrans l'importent.
 * On travaille jour civil de Paris par jour civil de Paris, pour rester juste au passage
 * à l'heure d'été et d'hiver (une journée ouvrée dure toujours 600 minutes).
 */
import { fromParisLocalInput } from "@/lib/calendar-grid";
import { estJourCivilOuvre } from "@/lib/jours-ouvres";

export const PLAGE_OUVREE = { debutHeure: 9, finHeure: 19 } as const;

/**
 * Calendrier facultatif. Sans lui, le comportement est celui de tout temps (lundi à vendredi hors
 * fériés de métropole, 9 h à 19 h). Avec lui : `estJourOuvre` remplace le test de jour, et
 * `heureFermeture(jour)` peut avancer la fermeture d'un jour (undefined = 19 h).
 */
export type CalendrierHeuresOuvrees = {
  readonly estJourOuvre: (jour: string) => boolean;
  readonly heureFermeture?: (jour: string) => number | undefined;
};

const MINUTE_MS = 60_000;
/** Garde contre une erreur de calendrier : jamais plus de 30 jours civils parcourus à l'ajout. */
const JOURS_MAX_AJOUT = 30;
/** Garde de la mesure : au-delà, la durée est « plafonnée » plutôt que de lever une exception. */
const JOURS_MAX_MESURE = 400;

const FORMAT_JOUR_PARIS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Clé « AAAA-MM-JJ » du jour civil de Paris où tombe l'instant. */
function clePourParis(d: Date): string {
  const p = Object.fromEntries(FORMAT_JOUR_PARIS.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

function jourSuivant(cle: string): string {
  return new Date(Date.parse(`${cle}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

function heureLocale(h: number): string {
  return `${String(h).padStart(2, "0")}:00`;
}

/** Ouverture et fermeture d'un jour civil de Paris, ou null si le jour est chômé. */
function plageDuJour(
  cle: string,
  calendrier?: CalendrierHeuresOuvrees,
): { ouverture: number; fermeture: number } | null {
  if (!(calendrier ? calendrier.estJourOuvre(cle) : estJourCivilOuvre(cle))) return null;
  const heureFin = calendrier?.heureFermeture?.(cle) ?? PLAGE_OUVREE.finHeure;
  const ouverture = fromParisLocalInput(`${cle}T${heureLocale(PLAGE_OUVREE.debutHeure)}`);
  const fermeture = fromParisLocalInput(`${cle}T${heureLocale(heureFin)}`);
  if (!ouverture || !fermeture) throw new Error(`jour civil invalide : ${cle}`);
  return { ouverture: ouverture.getTime(), fermeture: fermeture.getTime() };
}

/**
 * Ajoute `minutes` minutes ouvrées à `depuis`. Résultat : un instant UTC.
 * Hors plage, le compteur attend la prochaine ouverture. Lève une exception si le calendrier
 * ne donne pas assez de minutes ouvrées en 30 jours : l'appelant ne pose alors aucune fenêtre.
 */
export function ajouterMinutesOuvrees(
  depuis: Date,
  minutes: number,
  calendrier?: CalendrierHeuresOuvrees,
): Date {
  if (!Number.isFinite(minutes) || minutes <= 0) return new Date(depuis.getTime());
  let reste = minutes;
  let curseur = depuis.getTime();
  let cle = clePourParis(depuis);
  for (let i = 0; i < JOURS_MAX_AJOUT; i += 1) {
    const plage = plageDuJour(cle, calendrier);
    if (plage) {
      const debut = Math.max(curseur, plage.ouverture);
      const dispo = Math.max(0, (plage.fermeture - debut) / MINUTE_MS);
      if (dispo > 0) {
        if (reste <= dispo) return new Date(debut + reste * MINUTE_MS);
        reste -= dispo;
      }
    }
    cle = jourSuivant(cle);
    curseur = 0; // les jours suivants se consomment depuis leur ouverture
  }
  throw new Error(`heures ouvrées : plus de ${JOURS_MAX_AJOUT} jours pour ${minutes} minutes`);
}

/** Minutes ouvrées entre a et b (0 si b ≤ a). */
export function minutesOuvreesEntre(
  a: Date,
  b: Date,
  calendrier?: CalendrierHeuresOuvrees,
): number {
  const debutMs = a.getTime();
  const finMs = b.getTime();
  if (!(finMs > debutMs)) return 0;
  const cleFin = clePourParis(b);
  let cle = clePourParis(a);
  let total = 0;
  for (let i = 0; i < JOURS_MAX_MESURE; i += 1) {
    const plage = plageDuJour(cle, calendrier);
    if (plage) {
      const de = Math.max(debutMs, plage.ouverture);
      const jusqua = Math.min(finMs, plage.fermeture);
      if (jusqua > de) total += (jusqua - de) / MINUTE_MS;
    }
    if (cle >= cleFin) break;
    cle = jourSuivant(cle);
  }
  return Math.round(total);
}
