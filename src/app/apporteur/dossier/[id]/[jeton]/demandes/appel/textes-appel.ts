// Textes de la carte « appel réel ». Peu de mots, aucune formule de pression : « vous pouvez », jamais de sanction.
// « Axion-IA.com » écrit en entier. Lus par le propriétaire avant mise en ligne.

const TROP_TARD_COURT = "Trop tard : l'heure est passée.";

/** Textes de l'îlot client (`IlotAppel.tsx`) : séparés pour que seul ce petit objet entre dans le paquet client. */
export const TEXTES_ILOT = {
  dans: "dans ",
  tropTard: TROP_TARD_COURT,
  heurePassee:
    "L'heure est passée. Vous pouvez quand même envoyer ces informations à Axion-IA.com.",
  horsLigne: "Pas de connexion. Rien n'a été envoyé. Réessayez.",
} as const;

export const TEXTES_APPEL = {
  titre: (jour: string, heure: string) => `Demande reçue le ${jour} à ${heure}`,
  test: "Demande d'essai. Aucun client réel.",

  offre: "Une entreprise a fait une demande sur votre page.",
  faitsSource: "D'après les informations reçues. À vérifier avec le client.",
  besoinClient: (sujet: string) => `Sujet choisi par le client : ${sujet}`,
  faitsAbsents: "Les détails s'affichent quand vous prenez la demande.",
  delaiJusqua: (quand: string) => `Jusqu'à ${quand}`,
  delaiDans: (duree: string) => `dans ${duree}`,
  sansReponse: "Sans réponse de votre part, Axion-IA.com l'appelle.",
  jePrends: "Je prends",

  sonMessage: "Son message : ",
  prisLigne: "C'est à vous. Vous pouvez contacter le client.",
  jaiParle: "J'ai parlé au client",
  appeler: "Appeler",
  ecrire: "Écrire",
  sansTelephone: "Cette entreprise n'a pas demandé à être rappelée par téléphone.",
  jaiEssaye: "J'ai essayé, pas de réponse",

  essai1: (fin: string) => `Essai noté. Vous avez jusqu'à ${fin}.`,
  essai1Autre: (finInitiale: string) =>
    `Vous pourrez noter un autre essai à partir de ${finInitiale}.`,
  essai1Repli: "Vous pourrez noter un autre essai plus tard.",
  essai2: (fin: string) =>
    `Deuxième essai noté. Vous avez jusqu'à ${fin}. Ensuite, Axion-IA.com appelle le client.`,
  messageEnvoye: (date: string) => `Message envoyé le ${date}.`,
  rendezVous: (date: string) =>
    `Le client a pris rendez-vous avec Axion-IA.com le ${date}. Si vous lui avez parlé, notez-le ici.`,

  contactReservee: (faitLe: string, jusqua: string) =>
    `C'est noté. Vous avez parlé au client le ${faitLe}. Cette entreprise reste à vous jusqu'au ${jusqua}.`,
  contactFiche: "C'est noté. Axion-IA.com s'occupe de la suite. Vous n'avez rien à faire.",
  riendAFaire: "Vous n'avez rien à faire pour l'instant.",
  contactNeutre:
    "C'est noté. Axion-IA.com regarde cette demande. Vous n'avez rien à faire pour l'instant.",
  contactATrancher:
    "C'est noté. Axion-IA.com regarde cette demande et vous répond. Vous n'avez rien à faire pour l'instant.",
  uneErreurDebut: "Une erreur ?",
  ecrivezNous: "Écrivez-nous.",
  uneErreur: "Une erreur ? Écrivez-nous.",

  tropTard: "Trop tard : l'heure est passée. Axion-IA.com appelle le client.",
  tropTardAutres: "Cela ne change rien pour vos autres demandes.",
  tropTardPriseDebut: "Vous avez parlé au client ?",
  tropTardPrise: "Vous avez parlé au client ? Écrivez-nous.",
  repriseEquipe: "Axion-IA.com s'occupe de cette demande.",
  // Demande confiée à la personne par Axion-IA.com (état « attribuee ») : elle est à elle, la suite est dans son espace.
  attribuee: "Cette demande est à vous.",
  attribueeSuite: "Voir mon entreprise",
  dejaPrise: "Cette demande est déjà prise.",
  pause: "Une demande est arrivée. Axion-IA.com s'en occupe pendant votre pause.",
  nonPrenable: "Cette demande ne peut pas être prise ici. Axion-IA.com s'en occupe.",
  // Demande close par la déclaration d'un autre apporteur : ni nom, ni cause.
  plusDisponible: "Cette demande n'est plus disponible.",

  etatNom: {
    offre: "À prendre",
    pris: "À vous",
    essai: "Essai noté",
    contact: "Client appelé",
    trop_tard: "Délai passé",
    reprise_equipe: "Axion-IA.com s'en occupe",
    deja_prise: "Déjà prise",
    pause: "Pause",
    inconnu: "Axion-IA.com s'en occupe",
    non_prenable: "Axion-IA.com s'en occupe",
    plus_disponible: "Plus disponible",
    attribuee: "À vous",
  },

  fait: {
    pris: "C'est à vous. Voici les coordonnées du client.",
    essai: (fin: string) => `Essai noté. Vous avez jusqu'à ${fin}.`,
    contact: "C'est noté, merci.",
    message: "Message demandé au client.",
    deja: "Déjà enregistré.",
  },
  refus: {
    essaiTropTot: (finInitiale: string) =>
      `Vous pourrez noter un autre essai à partir de ${finInitiale}.`,
    essaisEpuises: (fin: string) =>
      `Vos deux essais sont notés. Axion-IA.com appelle le client après ${fin}.`,
    saisie:
      "Une réponse manque, ou la date choisie n'est pas possible (avant la prise de la demande, ou dans le futur). Vérifiez, puis envoyez.",
    emprunt: "Vous ne pouvez pas faire cela ici.",
    indisponible: "Cela n'a pas été enregistré. Réessayez dans un instant.",
    debit: "Beaucoup de clics en peu de temps. Réessayez dans quelques minutes.",
    conflit: "Axion-IA.com regarde cette demande et vous répond.",
    pageEnRetard: "Cette page n'était plus à jour. Vérifiez, puis recommencez si besoin.",
  },

  formulaires: {
    commun: {
      quand: "Quand ?",
      instant: "À l'instant",
      autreMoment: "À un autre moment",
      dateHeure: "Date et heure",
      detail: "Ajouter un détail",
      choisir: "Choisissez une réponse.",
      cocher: "Cochez la case pour continuer.",
      enCours: "Un instant…",
    },
    essai: {
      titre: "J'ai essayé, pas de réponse",
      comment: "Comment ?",
      moyens: [
        ["telephone", "Par téléphone"],
        ["sms", "Par SMS"],
        ["email", "Par e-mail"],
        ["numero_faux", "Mauvais numéro"],
      ],
      envoyer: "Noter mon essai",
    },
    contact: {
      // Le bouton d'ouverture garde « J'ai parlé au client » ; le contact peut aussi être un échange écrit.
      titre: "J'ai parlé au client",
      titreFeuille: "Contact avec le client",
      comment: "Comment ?",
      moyens: [
        ["telephone", "Au téléphone"],
        ["visio", "En visio"],
        ["presence", "En personne"],
        ["ecrit", "Il m'a répondu par écrit"],
      ],
      avecQui: "Avec qui ?",
      souhait: "Que souhaite le client ?",
      souhaits: [
        ["rdv", "Un rendez-vous avec Axion-IA.com"],
        ["rappel", "Être rappelé"],
        ["documentation", "Recevoir de la documentation"],
        ["ne_plus_contacter", "Ne plus être contacté"],
      ],
      rien: "Rien pour l'instant",
      pourquoi: "Pourquoi ?",
      riens: [
        ["budget", "Pas le budget"],
        ["moment", "Pas le moment"],
        ["equipe", "Déjà équipé"],
        ["interet", "Pas intéressé"],
        ["autre", "Autre raison"],
      ],
      datePrevue: "Date prévue",
      note: "Note",
      noteLimite: 500,
      certifie: "Je confirme que ce contact a bien eu lieu.",
      envoyer: "Enregistrer",
    },
    message: {
      titre: "Écrire au client",
      phrase:
        "Axion-IA.com lui envoie un court message pour dire que vous avez cherché à le joindre.",
      envoyer: "Envoyer le message",
    },
  },
} as const;
