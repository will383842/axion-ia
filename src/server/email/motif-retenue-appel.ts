/**
 * Règle « appel réel » : le motif de retenue d'un e-mail d'après l'ÉTAT DE LA LIGNE de la demande.
 * Module PUR : ni base, ni horloge (`maintenant` est un argument), aucun import de Prisma.
 *
 * Partagé par deux lecteurs, qui ne doivent jamais diverger :
 *  - `relecture-au-depart.ts` (le worker d'e-mails, au moment d'envoyer) ;
 *  - le rattrapage des e-mails d'appel (avant une remise en file).
 *
 * Ne couvre que ce qui se lit dans la ligne. Restent chez l'appelant, car ils lisent la base : l'interrupteur, l'opposition,
 * l'apporteur actif, et (A6) l'attribution par Axion-IA.com.
 *
 * Une charge sans heure limite alors qu'une règle en exige une : échec franc (jamais un motif, qui clorait l'envoi en silence).
 */
import {
  NOM_APPEL_CLIENT_ESSAI,
  NOMS_APPEL_APPORTEUR,
} from "@/lib/email/templates/demande-appel-noms";

/** La ligne de la demande, plus ce que le job porte : l'apporteur visé et l'heure limite de la charge. */
export interface LigneRegleAppel {
  apporteurId: string | null;
  appelEtat: string | null;
  appelJusquAt: Date | null;
  appelContactId: string | null;
  appelPrisAt: Date | null;
  gardeJusquAt: Date | null;
  repriseAt: Date | null;
  affectation: string | null;
  /** L'apporteur visé par l'e-mail (`entityId` du job). */
  apporteurAttendu: string | null;
  /** `limiteAt` de la charge du job, si elle en porte une. */
  limiteCharge: Date | null;
}

type Regle = (d: LigneRegleAppel, maintenant: Date, gabarit: string) => string | null;

function chargeInconnue(gabarit: string, motif: string): never {
  throw new Error(`gabarit « ${gabarit} » : charge inconnue ou ancienne (${motif})`);
}

/** Limite effective : la colonne si elle est posée, sinon celle de la charge ; aucune des deux : échec franc. */
function limiteEffective(gabarit: string, colonne: Date | null, charge: Date | null): Date {
  const l = colonne ?? charge;
  if (l === null) chargeInconnue(gabarit, "heure limite absente");
  return l;
}

/** Les deux dates désignent-elles le même instant ? */
const memeInstant = (a: Date | null, b: Date | null): boolean =>
  a !== null && b !== null && a.getTime() === b.getTime();

export const MOTIF_ATTRIBUEE_PAR_AXION = "l'entreprise a été attribuée par Axion-IA.com";

const reglesOffre: Regle = (d, maintenant, gabarit) => {
  // A1, A2 : l'offre doit encore être pour CE apporteur ; arrêt si la demande est prise, reprise, ou l'heure limite passée.
  if (d.apporteurId !== d.apporteurAttendu) return "l'offre n'est plus pour cet apporteur";
  if (d.appelEtat !== null || d.appelPrisAt !== null) return "la demande a déjà été prise";
  if (d.repriseAt !== null) return "la demande a été reprise par Axion-IA.com";
  if (limiteEffective(gabarit, d.gardeJusquAt, d.limiteCharge).getTime() <= maintenant.getTime()) {
    return "l'heure limite de l'offre est passée";
  }
  return null;
};

const reglesCoordonnees: Regle = (d, maintenant, gabarit) => {
  // A3 : l'e-mail dit « vous avez pris la demande » : elle doit encore être à cet apporteur, prise, non reprise.
  if (d.apporteurId !== d.apporteurAttendu) return "l'apporteur n'est plus chargé de la demande";
  if (d.appelPrisAt === null) return "la demande n'est pas prise";
  if (d.repriseAt !== null) return "la demande a été reprise par Axion-IA.com";
  return limiteEffective(gabarit, d.appelJusquAt, d.limiteCharge).getTime() <= maintenant.getTime()
    ? "le délai est fini"
    : null;
};

const reglesRappeler: Regle = (d, maintenant, gabarit) => {
  if (d.appelContactId !== null) return "le contact est déclaré";
  if (d.repriseAt !== null) return "la demande a été reprise par Axion-IA.com";
  if (d.limiteCharge === null) chargeInconnue(gabarit, "heure limite absente");
  if (d.appelEtat !== "essai") return "l'essai n'est plus en cours";
  if (!memeInstant(d.appelJusquAt, d.limiteCharge)) return "l'heure limite a changé";
  if (d.limiteCharge.getTime() <= maintenant.getTime()) return "l'heure limite est passée";
  return null;
};

/** A6 — la partie qui se lit dans la ligne. L'attribution par Axion-IA.com (table à part) reste chez l'appelant. */
const reglesDelaiFini: Regle = (d) => {
  if (d.appelContactId !== null) return "le contact est déclaré";
  // La demande doit avoir été reprise par Axion-IA.com ET l'option être échue, sinon l'e-mail dirait faux.
  if (d.repriseAt === null) return "la demande n'a pas été reprise par Axion-IA.com";
  if (d.appelEtat !== "echue") return "l'option n'est pas échue";
  return null;
};

const reglesReservee: Regle = (d) =>
  d.apporteurId !== d.apporteurAttendu
    ? "l'apporteur n'est plus chargé de la demande"
    : d.appelContactId === null || d.affectation !== "gardee"
      ? "la réservation n'existe pas"
      : null;

const reglesReponse: Regle = (d) => {
  if (d.apporteurId !== d.apporteurAttendu || d.affectation === "perdue") {
    return "l'apporteur n'est plus chargé de la demande";
  }
  // « Lisez la réponse dans votre espace » : faux après une reprise, ou avant que l'apporteur ait pris la demande.
  if (d.repriseAt !== null) return "la demande a été reprise par Axion-IA.com";
  if (d.appelPrisAt === null) return "la demande n'est pas prise";
  return null;
};

/** C2 (client) : la partie qui se lit dans la ligne. L'apporteur actif reste chez l'appelant. */
const reglesClientEssai: Regle = (d, maintenant, gabarit) => {
  if (d.appelContactId !== null) return "le contact est déclaré";
  if (d.repriseAt !== null) return "la demande a été reprise par Axion-IA.com";
  if (d.appelEtat !== "essai") return "l'essai n'est plus en cours";
  if (limiteEffective(gabarit, d.appelJusquAt, d.limiteCharge).getTime() <= maintenant.getTime()) {
    return "le délai est fini";
  }
  if (d.apporteurId === null) return "aucun apporteur n'est chargé de la demande";
  return null;
};

const aucune: Regle = () => null;

const REGLES: ReadonlyMap<string, Regle> = new Map<string, Regle>([
  [NOMS_APPEL_APPORTEUR.offre, reglesOffre],
  [NOMS_APPEL_APPORTEUR.rappelOffre, reglesOffre],
  [NOMS_APPEL_APPORTEUR.coordonnees, reglesCoordonnees],
  [NOMS_APPEL_APPORTEUR.rappeler, reglesRappeler],
  [NOMS_APPEL_APPORTEUR.delaiFini, reglesDelaiFini],
  [NOMS_APPEL_APPORTEUR.reservee, reglesReservee],
  [NOMS_APPEL_APPORTEUR.reponse, reglesReponse],
  [NOMS_APPEL_APPORTEUR.attribuee, aucune],
  [NOM_APPEL_CLIENT_ESSAI, reglesClientEssai],
]);

/**
 * Le motif pour lequel l'e-mail `gabarit` ne doit plus partir d'après la ligne, ou `null`. Un gabarit inconnu de ce
 * registre : échec franc (jamais « rien à redire »).
 */
export function motifRetenueAppel(
  gabarit: string,
  ligne: LigneRegleAppel,
  maintenant: Date,
): string | null {
  const regle = REGLES.get(gabarit);
  if (!regle) throw new Error(`gabarit « ${gabarit} » : inconnu de la règle « appel réel »`);
  return regle(ligne, maintenant, gabarit);
}
