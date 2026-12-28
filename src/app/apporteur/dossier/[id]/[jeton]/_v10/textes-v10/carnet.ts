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
    "Elle sortira de votre carnet. Les personnes notées dessous seront effacées, sans retour possible.",
  confirmerRetrait: "Retirer de mon carnet",

  modifierPersonne: "Modifier la fiche",
  effacerPersonne: "Effacer la fiche",
  avertissementPersonne: "Cette fiche sera effacée, sans retour possible.",
  confirmerPersonne: "Effacer cette fiche",

  donnees: "Mes données : exporter ou tout effacer",
  exporter: "Exporter mon carnet (fichier pour tableur)",
  fichier: "mon-carnet.csv",
  avertissementTout: "Tout votre carnet sera effacé, sans retour possible.",
  caseTout: "Je veux tout effacer",
  confirmerTout: "Effacer tout mon carnet",

  reponses: {
    ajoutee: "Ajouté à votre carnet.",
    enregistree: "Fiche enregistrée.",
    effacee: "Fiche effacée.",
    retiree: "Entreprise retirée de votre carnet.",
    toutEfface: "Votre carnet est effacé.",
    champ: "Rien n'est enregistré : cette saisie n'a pas pu être lue.",
    nom: "Indiquez le nom.",
    numero: "Ce numéro SIREN ou SIRET n'est pas reconnu. Vous pouvez le laisser vide.",
    email: "Rien n'est enregistré : cette adresse e-mail n'est pas reconnue.",
    telephone: "Rien n'est enregistré : ce numéro de téléphone n'est pas reconnu.",
    deja: "Cette entreprise est déjà dans votre carnet. Ajoutez la personne depuis sa fiche.",
    modifNom: "Rien n'est enregistré : indiquez le nom.",
    modifNumero:
      "Rien n'est enregistré : ce numéro SIREN ou SIRET n'est pas reconnu. Vous pouvez le laisser vide.",
    modifDeja: "Rien n'est enregistré : une autre entreprise de votre carnet porte déjà ce numéro.",
    personneNom:
      "L'entreprise est ajoutée, pas la personne : indiquez son nom depuis « Ajouter une personne ».",
    personneEmail:
      "L'entreprise est ajoutée, pas la personne : son adresse e-mail n'est pas reconnue.",
    personneTelephone:
      "L'entreprise est ajoutée, pas la personne : son numéro de téléphone n'est pas reconnu.",
    personneAutre:
      "L'entreprise est ajoutée, pas la personne. Réessayez depuis « Ajouter une personne ».",
    indisponible: "Impossible pour le moment. Actualisez la page, ou réessayez demain.",
  },
} as const;

export type ReponseCarnet = keyof typeof TEXTES_CARNET.reponses;
