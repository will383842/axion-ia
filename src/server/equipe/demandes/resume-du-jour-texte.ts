/**
 * Texte du résumé du matin des demandes reçues (salon interne), et règles de son départ.
 * Module PUR : ni base, ni envoi, ni horloge (`maintenant` est toujours un argument). Heure de Paris.
 * Calendrier : `src/lib/equipe/jours-ouvres-demandes.ts`. Texte BRUT (voir `qui-appelle.ts`).
 *
 * Jamais de chiffre par collaborateur : seuls des totaux, et le nom d'un collaborateur n'apparaît que pour situer
 * une demande qui n'a pas été appelée (« page de … »). Le jour de la semaine est calculé, jamais écrit en dur.
 */
import { estJourOuvreDemandes } from "@/lib/equipe/jours-ouvres-demandes";

import {
  ajouterJours,
  heureCourte,
  libelleJourDate,
  libelleJourRelatif,
  minuitParis,
  nomPourTexte,
  partiesParis,
} from "./qui-appelle";

/** Le résumé part les jours ouvrés, de 9 h inclus à 12 h exclu (heure de Paris). */
const DEBUT_DEPART = 9;
const FIN_DEPART = 12;
const NOMS_MAX = 5;
const ENTREPRISE_MAX = 60;

export interface DemandeNonAppelee {
  entreprise: string;
  /** Prénom du collaborateur dont la page a reçu la demande ; absent = pas de « (page de …) ». */
  collaborateur?: string | null;
  /** Depuis quand elle attend. */
  depuis?: Date | null;
}

export interface DonneesResume {
  /** Demandes à appeler par Axion-IA.com. */
  aAppeler: number;
  /** Demandes chez un collaborateur (offre en cours). */
  chezCollaborateur: number;
  /** Fin de l'offre la plus proche parmi celles-ci. */
  finLaPlusProche?: Date | null;
  /** Compteurs de la période (voir `periodeResume`). */
  recues: number;
  appeleesParCollaborateur: number;
  essaisEnCours: number;
  passeesAAxion: number;
  /** Demandes toujours pas appelées. */
  nonAppelees: readonly DemandeNonAppelee[];
  /** Total des demandes non appelées quand `nonAppelees` n'en porte qu'une partie (lecture bornée). */
  nonAppeleesTotal?: number;
  lienAAppeler: string;
  lienTout: string;
}

function entier(n: unknown): number {
  return typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
}

/** Jours ouvrés (calendrier des demandes), de 9 h inclus à 12 h exclu, heure de Paris. */
export function doitPartirResume(maintenant: Date): boolean {
  if (!(maintenant instanceof Date) || Number.isNaN(maintenant.getTime())) return false;
  const p = partiesParis(maintenant);
  return estJourOuvreDemandes(p.jour) && p.heure >= DEBUT_DEPART && p.heure < FIN_DEPART;
}

/** Clé d'idempotence : un seul résumé par jour de Paris. */
export function cleResume(maintenant: Date): string {
  return `resume-demandes-${partiesParis(maintenant).jour}`;
}

/**
 * Période couverte : de minuit (Paris) du dernier jour ouvré AVANT aujourd'hui jusqu'à minuit (Paris) d'aujourd'hui,
 * fin exclue. Le lundi couvre donc vendredi, samedi et dimanche ; chaque heure n'est comptée qu'une fois d'un jour à l'autre.
 */
export function periodeResume(maintenant: Date): {
  debut: Date;
  fin: Date;
  jourDebut: string;
  jourFin: string;
} {
  if (!(maintenant instanceof Date) || Number.isNaN(maintenant.getTime())) {
    throw new Error("date invalide");
  }
  const aujourdhui = partiesParis(maintenant).jour;
  let jour = ajouterJours(aujourdhui, -1);
  for (let i = 0; i < 15 && !estJourOuvreDemandes(jour); i += 1) jour = ajouterJours(jour, -1);
  const debut = minuitParis(jour);
  const fin = minuitParis(aujourdhui);
  if (!debut || !fin) throw new Error("période illisible");
  return { debut, fin, jourDebut: jour, jourFin: aujourdhui };
}

function pluriel(n: number, singulier: string, plur: string): string {
  return `${n} ${n === 1 ? singulier : plur}`;
}

function depuisLibelle(depuis: Date | null | undefined, aujourdhui: string): string {
  if (!(depuis instanceof Date) || Number.isNaN(depuis.getTime())) return "";
  const p = partiesParis(depuis);
  const jour =
    p.jour === aujourdhui
      ? "aujourd'hui"
      : p.jour === ajouterJours(aujourdhui, -1)
        ? "hier"
        : libelleJourDate(p.jour);
  return `, depuis ${jour} ${heureCourte(depuis)}`;
}

function ligneNonAppelees(
  liste: readonly DemandeNonAppelee[],
  aujourdhui: string,
  total?: number,
): string | null {
  const valides = (Array.isArray(liste) ? liste : []).filter((x) => x && typeof x === "object");
  if (valides.length === 0) return null;
  // Les plus anciennes d'abord ; sans date, à la fin.
  const triees = [...valides].sort((a, b) => {
    const ta = a.depuis instanceof Date ? a.depuis.getTime() : NaN;
    const tb = b.depuis instanceof Date ? b.depuis.getTime() : NaN;
    if (Number.isNaN(ta) && Number.isNaN(tb)) return 0;
    if (Number.isNaN(ta)) return 1;
    if (Number.isNaN(tb)) return -1;
    return ta - tb;
  });
  const morceaux = triees.slice(0, NOMS_MAX).map((x) => {
    const nom = nomPourTexte(x.entreprise, ENTREPRISE_MAX) || "une entreprise";
    const collab = nomPourTexte(x.collaborateur);
    return `${nom}${collab ? ` (page de ${collab})` : ""}${depuisLibelle(x.depuis, aujourdhui)}`;
  });
  const nombre = Math.max(triees.length, entier(total));
  const reste = nombre - morceaux.length;
  if (reste > 0) morceaux.push(`et ${pluriel(reste, "autre", "autres")}`);
  const titre = nombre === 1 ? "Toujours pas appelée" : "Toujours pas appelées";
  return `• ${titre} : ${morceaux.join(" ; ")}`;
}

function lignePeriode(d: DonneesResume): string | null {
  const recues = entier(d.recues);
  const appelees = entier(d.appeleesParCollaborateur);
  const essais = entier(d.essaisEnCours);
  const passees = entier(d.passeesAAxion);
  const parties = [
    recues > 0 ? pluriel(recues, "reçue", "reçues") : null,
    appelees > 0 ? `${pluriel(appelees, "appelée", "appelées")} par le collaborateur` : null,
    essais > 0 ? pluriel(essais, "essai", "essais") + " en cours" : null,
    passees > 0 ? `${pluriel(passees, "passée", "passées")} à Axion-IA.com` : null,
  ].filter((x): x is string => x !== null);
  return parties.length === 0 ? null : `• Depuis le dernier jour ouvré : ${parties.join(" · ")}`;
}

/** Le texte du résumé du jour. Ne lève jamais pour des données incomplètes ; `maintenant` doit être une date valide. */
export function texteResumeDuJour(donnees: DonneesResume, maintenant: Date): string {
  const aujourdhui = partiesParis(maintenant).jour;
  const entete = `☀️ Demandes du ${libelleJourDate(aujourdhui)}`;
  const lienTout = (donnees.lienTout ?? "").trim();
  const lienAAppeler = (donnees.lienAAppeler ?? "").trim();
  const toutVoir = lienTout ? `Tout voir : ${lienTout}` : "";

  const aAppeler = entier(donnees.aAppeler);
  const chez = entier(donnees.chezCollaborateur);
  const nonAppelees = ligneNonAppelees(donnees.nonAppelees, aujourdhui, donnees.nonAppeleesTotal);
  const periode = lignePeriode(donnees);

  if (aAppeler === 0 && chez === 0 && nonAppelees === null && periode === null) {
    return `${entete} : rien à appeler.${toutVoir ? ` ${toutVoir}` : ""}`;
  }

  const lignes: string[] = [entete];
  if (aAppeler > 0) {
    lignes.push(
      `• À appeler par Axion-IA.com : ${aAppeler}${lienAAppeler ? ` → ${lienAAppeler}` : ""}`,
    );
  }
  if (chez > 0) {
    const fin = donnees.finLaPlusProche;
    let precision = "";
    if (fin instanceof Date && !Number.isNaN(fin.getTime())) {
      const jour = partiesParis(fin).jour;
      const quand =
        jour === aujourdhui
          ? heureCourte(fin)
          : `${libelleJourRelatif(jour, aujourdhui)} ${heureCourte(fin)}`;
      precision = ` (fin la plus proche : ${quand})`;
    }
    lignes.push(`• Chez un collaborateur : ${chez}${precision}`);
  }
  if (periode) lignes.push(periode);
  if (nonAppelees) lignes.push(nonAppelees);
  if (toutVoir) lignes.push(toutVoir);
  return lignes.join("\n");
}
