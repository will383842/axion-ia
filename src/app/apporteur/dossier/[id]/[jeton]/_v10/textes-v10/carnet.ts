/**
 * Textes visibles de « Mon carnet » (lot 10-D3), nouvel espace. Un seul endroit.
 * Aucun compteur, aucune date, aucune note libre. Rien ici ne déclare ni ne réserve une entreprise.
 */
export const TEXTES_CARNET = {
  titre: "Mon carnet",
  onglet: "Mon carnet",
  intro: "Vos contacts, au même endroit.",
  prive:
    "Votre carnet est privé : notre équipe ne le consulte pas depuis sa console. Rien ne part sans votre geste. Noter une entreprise ici ne la déclare pas.",
  vide: "Votre carnet est vide. Ajoutez un contact auquel vous pensez.",
  erreur: "Votre carnet ne s'affiche pas pour le moment. Réessayez dans quelques minutes.",

  ajouter: "Ajouter un contact",
  entreprise: "Nom de l'entreprise",
  ville: "Ville (facultatif)",
  numero: "SIREN ou SIRET (facultatif)",
  personne: "La personne (facultatif)",
  prenom: "Prénom (facultatif)",
  nom: "Nom",
  nomFacultatif: "Nom (nécessaire pour noter une personne)",
  fonction: "Fonction (facultatif)",
  email: "E-mail professionnel (facultatif)",
  telephone: "Téléphone professionnel (facultatif)",
  conseil: "Des coordonnées professionnelles seulement.",
  enregistrer: "Enregistrer",

  declarer: "Déclarer",
  modifierEntreprise: "Modifier l'entreprise",
  ajouterPersonne: "Ajouter une personne",
  retirer: "Retirer cette entreprise",
  avertissementRetrait:
    "Elle sort de votre carnet. Les personnes notées dessous sont effacées, sans retour possible.",
  confirmerRetrait: "Retirer de mon carnet",

  modifierPersonne: "Modifier la fiche",
  effacerPersonne: "Effacer la fiche",
  avertissementPersonne: "Cette fiche est effacée, sans retour possible.",
  confirmerPersonne: "Effacer cette fiche",

  donnees: "Mes données : exporter ou tout effacer",
  exporter: "Exporter mon carnet (fichier pour tableur)",
  fichier: "mon-carnet.csv",
  avertissementTout: "Tout votre carnet est effacé, sans retour possible.",
  caseTout: "Je veux tout effacer",
  confirmerTout: "Effacer tout mon carnet",

  transmettre: "Transmettre à Axion-IA.com",
  recapitulatif: "Voici exactement ce qui part :",
  pasDeclarer: "Transmettre n'est pas déclarer : aucune réservation ne naît de ce geste.",
  informee: "J'ai informé cette personne que je transmets ses coordonnées à Axion-IA.com.",
  confirmerTransmission: "Transmettre",
  sansMoyen: "Pour transmettre cette personne, ajoutez son e-mail ou son téléphone.",
  attente: "Envoi en attente, rien à refaire.",
  echec: "L'envoi n'a pas abouti. Notre équipe est prévenue.",
  transmisLe: "Transmis le",
  prisEnCompte: "Pris en compte",
  copieGardee:
    "Retirer ou effacer cette fiche ici ne retire pas ce que vous avez déjà transmis à Axion-IA.com.",

  reponses: {
    transmis: "C'est noté : ce contact va partir.",
    attestation: "Cochez la case avant de transmettre.",
    sansMoyen: "Ajoutez un e-mail ou un téléphone avant de transmettre.",
    bloque: "Ce contact ne peut plus être transmis.",
    dejaTransmis: "Ce contact est déjà transmis tel quel.",
    plafond: "Réessayez demain.",
    ajoutee: "Ajouté à votre carnet.",
    enregistree: "Fiche enregistrée.",
    effacee: "Fiche effacée.",
    retiree: "Entreprise retirée de votre carnet.",
    toutEfface: "Votre carnet est effacé.",
    champ: "Cette saisie n'a pas pu être lue. Réessayez.",
    nom: "Indiquez le nom.",
    numero: "Ce numéro SIREN ou SIRET n'est pas reconnu. Vous pouvez le laisser vide.",
    email: "Cette adresse e-mail n'est pas reconnue.",
    telephone: "Ce numéro de téléphone n'est pas reconnu.",
    deja: "Cette entreprise est déjà dans votre carnet. Ajoutez la personne depuis sa fiche.",
    personneNom:
      "L'entreprise est ajoutée, pas la personne : indiquez son nom depuis « Ajouter une personne ».",
    personneEmail:
      "L'entreprise est ajoutée, pas la personne : son adresse e-mail n'est pas reconnue.",
    personneTelephone:
      "L'entreprise est ajoutée, pas la personne : son numéro de téléphone n'est pas reconnu.",
    personneAutre:
      "L'entreprise est ajoutée, pas la personne. Réessayez depuis « Ajouter une personne ».",
    indisponible: "Impossible pour le moment. Réessayez dans quelques minutes.",
  },
} as const;

export type ReponseCarnet = keyof typeof TEXTES_CARNET.reponses;
