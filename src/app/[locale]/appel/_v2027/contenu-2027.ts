/**
 * Parcours de rendez-vous v2027 : textes et adresses (source : maquette 18-parcours-rdv, décisions de Williams du 16/12/2026).
 * Aucun prix, aucune durée de l'échange (« PREMIER_CONTACT » : jamais de minutes). Les adresses de renvoi sont celles
 * qui existent déjà ; « apporteur d'affaires » n'est jamais écrit (registre) : « Déjà partenaire ? ».
 */

export type Porte = "rendez-vous" | "demande-diagnostic";

export const CHEMIN_APPEL = "/appel";
export const CHEMIN_PORTE_DIAGNOSTIC = "/appel/demande-diagnostic";
export const DATE_MAJ_ISO = "2026-12-31";
export const DATE_MAJ_LISIBLE = "31 décembre 2026";

/**
 * « Vous êtes… » : les cinq réponses, dans l'ordre affiché. `client` ouvre le calendrier ; `presse` mène
 * droit au formulaire presse ; les autres ouvrent un panneau. « partenaire », jamais « apporteur d'affaires ».
 */
export const PROFILS = [
  {
    profil: "client",
    ancre: "creneaux",
    libelle: "Une entreprise, une association ou une collectivité",
    picto: "i-entreprise",
    texte: "Vous voulez travailler avec nous, quelle que soit votre taille.",
    appel: "Voir les créneaux",
  },
  {
    profil: "presse",
    libelle: "Journaliste",
    picto: "i-presse",
    // Le choix mène droit au formulaire de demande presse, sans panneau. `liens` : refus à l'écran 2.
    href: "/fr/presse#presse-form",
    liens: [
      { libelle: "Espace presse", href: "/fr/presse" },
      { libelle: "Nous écrire", href: "/fr/contact?type=presse" },
    ],
  },
  {
    profil: "candidat",
    ancre: "candidat",
    libelle: "Candidat à un emploi ou une mission",
    picto: "i-emploi",
    texte: "Merci de votre intérêt. Nos offres et la candidature sont ici.",
    liens: [{ libelle: "Nous rejoindre", href: "/fr/carrieres" }],
  },
  {
    profil: "partenaire",
    ancre: "partenaire",
    libelle: "Partenaire ou futur partenaire",
    picto: "i-lien",
    texte: "Merci. Choisissez votre situation.",
    liens: [
      { libelle: "Déjà partenaire", href: "/apporteur/dossier/retrouver" },
      { libelle: "Futur partenaire", href: "/fr/devenir-commercial-ia" },
    ],
  },
  {
    profil: "autre",
    ancre: "autre",
    libelle: "Autre proposition",
    picto: "i-stylo",
    texte: "Présentez-nous votre proposition par écrit.",
    liens: [{ libelle: "Nous écrire", href: "/fr/contact?type=autre" }],
  },
] as const;

/** Les textes communs à la question et à ses réponses. */
export const AIGUILLE = {
  question: "Vous êtes…",
  reserve: "Ce calendrier est réservé aux organisations qui veulent travailler avec nous.",
  retour: "Revenir au calendrier",
  pourQui: "Pour les entreprises, associations et collectivités, quelle que soit leur taille.",
  pasEntreprise: "Votre demande est différente ?",
  heure: "Heure de Paris. Vous pourrez ajouter un mot à l’étape suivante.",
  indisponible: "Ce créneau n’est plus disponible. Choisissez-en un autre.",
  changer: "Vous pouvez changer votre réponse ci-dessous.",
} as const;

export const PORTES = {
  "rendez-vous": {
    h1: { avant: "Réserver ", accent: "un appel", apres: "" },
    h1Texte: "Réserver un appel",
    appui: "Un échange gratuit et sans engagement, en visio ou par téléphone.",
    surtitreCoordonnees: "Appel",
    h1Coordonnees: { avant: "Vos ", accent: "coordonnées", apres: "" },
    h1CoordonneesTexte: "Vos coordonnées",
    etape3: {
      titre: "Vous échangez avec l’équipe",
      court: "Votre échange",
      texte: "En visio ou par téléphone, vous parlez de votre projet.",
    },
  },
  "demande-diagnostic": {
    h1: { avant: "Décrivez d’abord ", accent: "votre besoin", apres: "" },
    h1Texte: "Décrivez d’abord votre besoin",
    appui:
      "Dites-nous d’abord ce qui vous occupe, puis un échange gratuit et sans engagement, en visio ou par téléphone.",
    surtitreCoordonnees: "Votre besoin",
    h1Coordonnees: { avant: "Votre ", accent: "besoin", apres: " et vos coordonnées" },
    h1CoordonneesTexte: "Votre besoin et vos coordonnées",
    etape3: {
      titre: "Vous échangez avec l’équipe",
      court: "Votre échange",
      texte: "En visio ou par téléphone, vous parlez de votre projet.",
    },
  },
} as const satisfies Record<Porte, Record<string, unknown>>;

/** `titre` = libellé complet (ordinateur), `court` = libellé du téléphone ; `picto` = illustration `il-*` de la maquette. */
export const ETAPES_AVANT = [
  {
    titre: "Vous recevez un e-mail de confirmation",
    court: "E-mail de confirmation",
    texte: "Le lien de la visio y figure, ou nous vous appelons.",
    picto: "il-mail",
  },
  {
    titre: "Deux rappels vous préviennent",
    court: "Deux rappels",
    texte: "Vous pouvez déplacer ou annuler d’un clic.",
    picto: "il-cloche",
  },
] as const;
export const PICTO_ETAPE_3 = "il-echange";
/** Pied du ticket « Votre créneau » (identique pour les deux portes). */
export const PIED_TICKET = "Un échange gratuit et sans engagement";

export const SIGNATURE_EQUIPE = "Un membre de l’équipe Axion-IA.com vous répond.";
export const SIGNATURE_EQUIPE_APPUI = "Vous parlez de votre projet, nous vous écoutons.";

/** Title servi : « Appel gratuit : par où commencer avec l’IA · Axion-IA.com » (57 caractères). Le H1 reste « Réserver un appel ». */
/** Nom de la page dans le fil d'Ariane : celui du H1, pas celui du title. */
export const NOM_FIL = "Réserver un appel";
export const TITRE_META = "Appel gratuit : par où commencer avec l’IA";
export const DESCRIPTION_META =
  "Réserver un appel avec Axion-IA.com : un échange gratuit et sans engagement, en visio ou par téléphone. Choisissez un créneau, c’est réservé.";
/** L'introduction visible sous le titre (reprise par la description structurée). */
export const EN_BREF = PORTES["rendez-vous"].appui;

export const INDISPONIBLE = {
  titre: "Les créneaux ne s’affichent pas pour le moment.",
  texte: "Une question ? Nous écrire : nous vous répondons par e-mail.",
  lien: "Nous écrire",
  href: "/fr/contact",
} as const;

/**
 * Rendez-vous PRIVÉS (lien direct) : seuls les mots communs à tous sont ici. Titre, promesse et étapes propres à chacun
 * viennent de `types-reservables.ts` ; la durée, de Calendly.
 */
export const PRIVE = {
  surtitre: "Votre rendez-vous",
  lieux: {
    visio: { texte: "En visio", picto: "i-visio" },
    telephone: { texte: "Par téléphone", picto: "i-tel" },
    sur_place: { texte: "Sur place", picto: "i-bat" },
  },
  etapeEmail: {
    titre: "Vous recevez un e-mail",
    court: "Un e-mail",
    picto: "il-mail",
  },
  etapeEchange: { titre: "Vous échangez avec l’équipe", court: "Votre échange" },
  etapeRencontre: { titre: "Vous rencontrez l’équipe", court: "Votre rencontre" },
  confirmation: "Confirmation immédiate",
  equipe: "Vous posez vos questions, nous vous écoutons.",
  question: "Une question avant de réserver ?",
  /** Écran 2 : les champs que seul le formulaire des rendez-vous privés porte. */
  telephoneAide: "Pour vous joindre en cas d’imprévu.",
  invites: "Inviter des collègues à ce rendez-vous",
  accord:
    "J’accepte qu’Axion-IA.com enregistre ces informations pour organiser ce rendez-vous et me recontacter à ce sujet.",
  secours: { question: "Un problème avec ce formulaire ?", lien: "Réserver sur Calendly" },
} as const;

export const FAQ = [
  {
    q: "L’échange est-il gratuit ?",
    r: "Oui. Le premier échange avec Axion-IA.com est gratuit et sans engagement. Vous parlez de votre projet avec un membre de l’équipe, en visio ou par téléphone, et vous décidez ensuite de la suite à donner.",
  },
  {
    q: "Faut-il choisir la visio ou le téléphone ?",
    r: "Vous choisissez au moment de réserver. En visio, vous recevez un lien de connexion dans l’e-mail de confirmation. Par téléphone, nous vous appelons au numéro que vous avez indiqué, à l’heure de l’échange.",
  },
  {
    q: "Que se passe-t-il pendant l’échange ?",
    r: "Vous nous décrivez ce qui vous occupe et vos tâches du quotidien. Nous vous disons ce que l’IA peut changer chez vous et comment la Journée IA se déroule. Quelques mots suffisent pour commencer.",
  },
  {
    q: "Puis-je déplacer ou annuler l’échange ?",
    r: "Oui, d’un clic. L’e-mail de confirmation contient un lien pour déplacer le rendez-vous et un lien pour l’annuler. Vous pouvez aussi nous écrire par le formulaire de contact.",
  },
] as const;

/** Écran 2 : formulaire. */
export const FORMULAIRE = {
  retour: "Changer de créneau",
  creneau: "Votre créneau",
  format: "Comment voulez-vous échanger ?",
  nom: "Prénom et nom",
  entreprise: "Entreprise ou organisation",
  email: "E-mail",
  telephone: "Téléphone",
  telephoneAide: "Ou au format international : +33\u00a06\u00a012\u00a034\u00a056\u00a078",
  unMot: "Un mot sur votre demande (facultatif)",
  unMotAide:
    "500 caractères au maximum. Pas d’informations sensibles (santé, opinions, données de vos clients ou de vos salariés).",
  unMotPlaceholder: "Ce qui vous occupe, en quelques mots",
  /** Le volet replié qui porte « un mot » (ouvert d'office s'il contient du texte ou une erreur). */
  unMotOuvrir: "Ajouter un mot sur votre demande",
  /** Petits titres des blocs du formulaire public. */
  blocCoordonnees: "Vos coordonnées",
  blocAppel: "Votre appel",
  blocEntreprise: "Votre entreprise",
  /** L'astérisque, expliqué une fois en tête du formulaire. */
  obligatoire: "obligatoire",
  /** Option vide des listes déroulantes. */
  choisir: "Choisir…",
  envoi: "Réserver ce créneau",
  information: "Vos coordonnées servent à organiser cet échange et à vous recontacter.",
  confidentialite: {
    libelle: "Politique de confidentialité",
    href: "/fr/politique-confidentialite",
  },
  titreEtapes: "Ce qui va se passer",
} as const;

/** « On vous rappelle » : le formulaire de la page de rendez-vous (textes de Williams, 29/12/2026). */
export const RAPPEL = {
  invite: "Aucun horaire ne vous convient ? On vous rappelle.",
  titre: "On vous rappelle",
  sansCreneau: "Les créneaux ne s’affichent pas pour le moment. Laissez-nous votre numéro.",
  nom: "Votre nom",
  entreprise: "Votre entreprise",
  telephone: "Votre téléphone",
  telephoneAide: "Hors de France, commencez par + et l’indicatif du pays.",
  moment: "Quand vous appeler ?",
  envoi: "Être rappelé",
  information: "Vos coordonnées servent uniquement à vous rappeler et à suivre votre demande.",
  aCorriger: "Votre demande n’est pas encore envoyée.",
  retour: "Voir les créneaux",
  h1: { avant: "On vous ", accent: "rappelle", apres: "" },
  h1Envoye: { avant: "C’est ", accent: "noté", apres: "" },
  envoye: "Votre demande est enregistrée. Nous vous rappelons au numéro que vous avez laissé.",
} as const;

export const CONFIRMATION = {
  h1: "Votre échange est réservé",
  creneau: "Votre créneau",
  email: "Un e-mail de confirmation arrive",
  rappels: "Deux rappels vous préviennent",
  gerer: "Pour déplacer ou annuler, utilisez les liens de l’e-mail de confirmation.",
  plusieurs: "Vous venez à plusieurs ? Transférez l’invitation reçue.",
} as const;

export const ETAPES_FIL = ["Créneau", "Vos infos", "Confirmé"] as const;
