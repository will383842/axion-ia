/**
 * Réseau d'apporteurs — le mois et les dates du versement mensuel. Calcul PUR : aucune base,
 * aucune horloge (toute date est reçue en paramètre), rien n'est encore branché.
 *
 * Tout ce qu'un client a fini de payer pendant un mois civil de Paris est versé entre le 1er et
 * le 8 du mois suivant (jours ouvrés), et au plus tard le 10.
 */
import { ajouterJours, dernierJourOuvreAuPlusTard, estJourCivilOuvre } from "@/lib/jours-ouvres";

/** Un mois civil, « AAAA-MM ». */
export type MoisCivil = string;
/** Un jour civil, « AAAA-MM-JJ ». */
export type JourCivil = string;

const MOTIF_MOIS = /^\d{4}-(0[1-9]|1[0-2])$/;

const PARIS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function jourDeParis(instant: Date): JourCivil {
  const p = Object.fromEntries(PARIS.formatToParts(instant).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

/** Le mois, à l'heure de Paris, où le client a fini de payer. */
export function moisDuPaiement(paiementIntegral: Date): MoisCivil {
  return jourDeParis(paiementIntegral).slice(0, 7);
}

export function moisSuivant(mois: MoisCivil): MoisCivil {
  if (!MOTIF_MOIS.test(mois)) throw new Error(`mois invalide : ${mois}`);
  const [a, m] = mois.split("-").map(Number);
  return new Date(Date.UTC(a!, m!, 1)).toISOString().slice(0, 7);
}

/** Premier et dernier jour ouvré, du 1er au 8 du mois qui suit le mois payé. */
export function fenetreDeVersement(mois: MoisCivil): { premier: JourCivil; dernier: JourCivil } {
  const suivant = moisSuivant(mois);
  let premier = `${suivant}-01`;
  while (!estJourCivilOuvre(premier)) premier = ajouterJours(premier, 1);
  return { premier, dernier: dernierJourOuvreAuPlusTard(`${suivant}-08`) };
}

/** La date promise (le 10 du mois suivant) et le dernier jour ouvré au plus tard à cette date. */
export function dateLimite(mois: MoisCivil): { jour: JourCivil; dernierJourOuvre: JourCivil } {
  const jour = `${moisSuivant(mois)}-10`;
  return { jour, dernierJourOuvre: dernierJourOuvreAuPlusTard(jour) };
}

export interface SommeAVerser {
  /** Paiement complet du client (`paiement-integral.ts`). */
  paiementIntegral: Date;
}

export type ClasseSomme = "a_virer" | "mois_en_cours" | "a_regler_a_part";

/**
 * Où va une somme PAS ENCORE VIRÉE, regardée à `maintenant` : le mois précédent est à virer, un
 * mois plus ancien se règle à part, le mois en cours (ou une date en avance) attend. Ne dit pas si
 * la liste du mois a déjà été virée : l'appelant le sait.
 */
export function classer(somme: SommeAVerser, maintenant: Date): ClasseSomme {
  const paye = moisDuPaiement(somme.paiementIntegral);
  const courant = moisDuPaiement(maintenant);
  if (paye >= courant) return "mois_en_cours";
  return moisSuivant(paye) === courant ? "a_virer" : "a_regler_a_part";
}

/**
 * « toujours » : l'échéance précède le premier jour de versement. « selon_le_jour » : elle tombe
 * dans la période, avant son dernier jour. « aucun » : elle est respectée quel que soit le jour.
 */
export type SignalEcheance = "aucun" | "selon_le_jour" | "toujours";

/**
 * Signale une échéance (contrats signés à 30 jours) qui tombe avant le versement du mois. Ne
 * décide rien : ni le classement ni l'échéance ne changent.
 */
export function signalerEcheance(somme: SommeAVerser, echeance: Date): SignalEcheance {
  const { premier, dernier } = fenetreDeVersement(moisDuPaiement(somme.paiementIntegral));
  const du = jourDeParis(echeance);
  if (du < premier) return "toujours";
  return du < dernier ? "selon_le_jour" : "aucun";
}
