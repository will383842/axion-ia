/**
 * « Qui appelle ? » : une phrase pour dire qui doit rappeler la personne qui a fait une demande.
 * Module PUR : ni base, ni envoi, ni horloge (`maintenant` est toujours un argument). Heure de Paris.
 * Calendrier : `src/lib/equipe/jours-ouvres-demandes.ts` (lundi de Pentecôte travaillé, 24/12 et 31/12 fermés dès midi).
 *
 * Règle de prudence : dans le doute (issue inconnue, échec, date illisible, heure limite déjà passée, prénom vide),
 * la phrase renvoie à la fiche et n'écrit JAMAIS « ne pas appeler ».
 *
 * Format : texte BRUT, comme les alertes Telegram des demandes (envoyées sans `parse_mode`, cf. `alerte-telegram.ts`
 * et `texte-brut.ts`) : aucun caractère ne peut casser l'envoi. Un nom est donc nettoyé (caractères de contrôle,
 * invisibles, retours à la ligne, liens) et plafonné, jamais « échappé » en MarkdownV2.
 */
import { fromParisLocalInput } from "@/lib/calendar-grid";
import {
  estJourOuvreDemandes,
  estMomentFermeDemandes,
  jourOuvreApresDemandes,
} from "@/lib/equipe/jours-ouvres-demandes";

const FUSEAU = "Europe/Paris";
const OUVERTURE = 9;
const FERMETURE = 19;
const LONGUEUR_NOM_MAX = 40;
const JOUR_MS = 86_400_000;

export const ENTREPRISE = "Axion-IA.com";
export const A_VERIFIER = "👤 Qui appelle : à vérifier dans la fiche.";

/** Issue de la prise en charge d'une demande, telle que la lit le futur appelant. Tout autre cas → à vérifier. */
export type IssueQuiAppelle =
  /** Régime éteint : aucune phrase. */
  | { cas: "eteint" }
  /** Le collaborateur a la main jusqu'à `limite`. */
  | { cas: "collaborateur"; prenom: string; limite: Date }
  /** Le collaborateur a ses offres en pause : Axion-IA.com appelle. */
  | { cas: "axion_pause"; prenom?: string | null }
  /** L'entreprise est déjà suivie par un autre collaborateur : Axion-IA.com appelle. Jamais le nom de l'autre. */
  | { cas: "axion_deja_suivie" }
  /** Le calcul a échoué. */
  | { cas: "echec" };

const FORMAT_PARIS = new Intl.DateTimeFormat("en-CA", {
  timeZone: FUSEAU,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export interface PartiesParis {
  jour: string;
  heure: number;
  minute: number;
}

export function partiesParis(d: Date): PartiesParis {
  const p = Object.fromEntries(FORMAT_PARIS.formatToParts(d).map((x) => [x.type, x.value]));
  return {
    jour: `${p.year}-${p.month}-${p.day}`,
    heure: Number(p.hour),
    minute: Number(p.minute),
  };
}

export function ajouterJours(jour: string, n: number): string {
  return new Date(Date.parse(`${jour}T00:00:00Z`) + n * JOUR_MS).toISOString().slice(0, 10);
}

function dateValide(d: unknown): d is Date {
  return d instanceof Date && !Number.isNaN(d.getTime());
}

/**
 * Nom prêt à être écrit dans un texte brut : sans caractère de contrôle ni invisible (retours à la ligne, espaces de
 * largeur nulle, marques de sens d'écriture), sans lien, espaces réduits, plafonné à `max` caractères (« … » au bout).
 * Chaîne vide si rien d'exploitable.
 */
export function nomPourTexte(nom: unknown, max = LONGUEUR_NOM_MAX): string {
  if (typeof nom !== "string") return "";
  const net = nom
    .normalize("NFC")
    .replace(/https?:\/\/\S*/gi, " ")
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  const signes = Array.from(net);
  return signes.length > max ? `${signes.slice(0, max - 1).join("")}…` : net;
}

/** « 18 h », « 11 h 30 ». */
export function heureCourte(d: Date): string {
  const p = partiesParis(d);
  return p.minute === 0 ? `${p.heure} h` : `${p.heure} h ${String(p.minute).padStart(2, "0")}`;
}

export function jourSemaine(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: FUSEAU, weekday: "long" }).format(d);
}

/** « 18/12 » pour une clé « AAAA-MM-JJ ». */
function jjmm(jour: string): string {
  return `${jour.slice(8, 10)}/${jour.slice(5, 7)}`;
}

/** Instant (midi UTC du jour : même jour civil à Paris toute l'année) servant à nommer un jour de Paris. */
function midiDuJour(jour: string): Date {
  return new Date(`${jour}T12:00:00Z`);
}

/** « vendredi 18/12 » pour une clé « AAAA-MM-JJ ». */
export function libelleJourDate(jour: string): string {
  return `${jourSemaine(midiDuJour(jour))} ${jjmm(jour)}`;
}

/** « aujourd'hui », « demain (vendredi) », sinon « lundi 21/12 », pour le jour de Paris `jour` vu depuis `ref`. */
export function libelleJourRelatif(jour: string, ref: string): string {
  if (jour === ref) return "aujourd'hui";
  if (jour === ajouterJours(ref, 1)) return `demain (${jourSemaine(midiDuJour(jour))})`;
  return libelleJourDate(jour);
}

function sentence(corps: string): string {
  return `👤 Qui appelle : ${corps}`;
}

function ligneCollaborateur(prenomBrut: unknown, limite: unknown, maintenant: Date): string | null {
  const prenom = nomPourTexte(prenomBrut);
  if (prenom === "" || !dateValide(limite)) return null;
  // Heure limite déjà passée ou atteinte : l'offre n'est plus un motif de ne pas appeler.
  if (limite.getTime() <= maintenant.getTime()) return null;
  const jour = partiesParis(limite).jour;
  const aujourdhui = partiesParis(maintenant).jour;
  const heure = heureCourte(limite);
  const quand =
    jour === aujourdhui
      ? `${heure} aujourd'hui`
      : jour === ajouterJours(aujourdhui, 1)
        ? `demain (${jourSemaine(limite)}) ${heure}`
        : `${libelleJourDate(jour)} ${heure}`;
  return sentence(`${prenom}, jusqu'à ${quand}. Ne pas appeler avant.`);
}

/** Le moment est-il dans les heures où Axion-IA.com appelle : jour ouvré, de 9 h inclus à 19 h exclu, jour fermé exclu ? */
function ouvertAxion(p: PartiesParis): boolean {
  const minutes = p.heure * 60 + p.minute;
  return (
    minutes >= OUVERTURE * 60 &&
    minutes < FERMETURE * 60 &&
    !estMomentFermeDemandes(p.jour, minutes)
  );
}

function ligneAxionPause(prenomBrut: unknown, maintenant: Date): string {
  const prenom = nomPourTexte(prenomBrut);
  const motif = prenom === "" ? "offres en pause" : `${prenom} : offres en pause`;
  const p = partiesParis(maintenant);
  if (ouvertAxion(p)) return sentence(`${ENTREPRISE}, tout de suite (${motif}).`);
  // Prochaine ouverture : aujourd'hui 9 h si le jour est ouvré et qu'il n'est pas encore 9 h, sinon le jour ouvré suivant.
  const avantOuverture = estJourOuvreDemandes(p.jour) && p.heure < OUVERTURE;
  const jour = avantOuverture ? p.jour : jourOuvreApresDemandes(p.jour);
  const quand =
    jour === p.jour ? `${OUVERTURE} h` : `${libelleJourRelatif(jour, p.jour)} ${OUVERTURE} h`;
  return sentence(`${ENTREPRISE}, à partir de ${quand} (${motif}).`);
}

/**
 * La phrase « 👤 Qui appelle : … » d'une demande, ou `null` quand le régime est éteint.
 * Ne lève jamais : toute erreur (date illisible, calendrier) donne « à vérifier dans la fiche ».
 */
export function ligneQuiAppelle(
  issue: IssueQuiAppelle | null | undefined,
  maintenant: Date,
): string | null {
  try {
    if (issue === null || issue === undefined || typeof issue !== "object") return A_VERIFIER;
    if (issue.cas === "eteint") return null;
    if (!dateValide(maintenant)) return A_VERIFIER;
    switch (issue.cas) {
      case "collaborateur":
        return ligneCollaborateur(issue.prenom, issue.limite, maintenant) ?? A_VERIFIER;
      case "axion_pause":
        return ligneAxionPause(issue.prenom, maintenant);
      case "axion_deja_suivie":
        return sentence(`${ENTREPRISE} (l'entreprise est déjà suivie par un autre collaborateur).`);
      default:
        return A_VERIFIER;
    }
  } catch {
    return A_VERIFIER;
  }
}

/** Instant « minuit de Paris » d'un jour, ou `null`. Sert au résumé. */
export function minuitParis(jour: string): Date | null {
  return fromParisLocalInput(`${jour}T00:00`);
}
