/**
 * Les trois messages prêts à copier du bloc « Donnez-lui envie de réserver une visio » : e-mail, message court,
 * LinkedIn. Fonction PURE (aucune lecture, aucun envoi) : l'apporteur copie et envoie lui-même.
 * Ni point d'exclamation, ni promesse, ni prix ; « Axion-IA.com » toujours en entier.
 */
export interface DonneesMessages {
  /** Prénom de la personne rencontrée ; vide si inconnu (le message salue alors sans prénom). */
  prenom: string;
  entreprise: string;
  /** Le lien personnel `https://axion-ia.com/rdv/<code>`. */
  lien: string;
  prenomApporteur: string;
}

export interface MessagesLienReservation {
  emailObjet: string;
  emailTexte: string;
  court: string;
  linkedin: string;
}

export const OBJET_EMAIL_RESERVATION = "Le premier échange gratuit dont je vous ai parlé";

export function messagesLienReservation(d: DonneesMessages): MessagesLienReservation {
  const prenom = d.prenom.trim();
  const bonjour = prenom ? `Bonjour ${prenom}` : "Bonjour";
  const signature = d.prenomApporteur.trim();
  const chez = d.entreprise.trim() ? `chez ${d.entreprise.trim()}` : "chez vous";
  return {
    emailObjet: OBJET_EMAIL_RESERVATION,
    emailTexte:
      `${bonjour}, suite à notre échange, voici le lien pour réserver le premier échange gratuit d'Axion-IA.com : ` +
      `en visio ou par téléphone, gratuit et sans engagement. ` +
      `Vous y faites le point sur ce que l'IA peut apporter ${chez}, et vous repartez avec des pistes concrètes. ` +
      `Vous choisissez le créneau qui vous convient : ${d.lien}. Bien à vous, ${signature}`.trim(),
    court:
      `${bonjour}, comme promis, voici le lien pour réserver le premier échange gratuit d'Axion-IA.com : ` +
      `en visio, gratuit et sans engagement, au créneau qui vous arrange : ${d.lien}. ${signature}`.trim(),
    linkedin:
      `${bonjour}, merci pour notre échange. Comme évoqué, je vous partage le lien du premier échange gratuit d'Axion-IA.com : ` +
      `en visio pour faire le point sur l'IA ${chez}, gratuit et sans engagement. ` +
      `${d.lien} Au plaisir, ${signature}`.trim(),
  };
}
