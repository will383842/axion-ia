/**
 * Parcours de rendez-vous v2027 : textes et adresses (source : maquette 18-parcours-rdv, décisions de Williams du 16/12/2026).
 * Aucun prix, aucune durée de l'échange (« PREMIER_CONTACT » : jamais de minutes). Les adresses de renvoi sont celles
 * qui existent déjà ; « apporteur d'affaires » n'est jamais écrit (registre) : « Déjà partenaire ? ».
 */

export type Porte = "rendez-vous" | "demande-diagnostic";

export const CHEMIN_APPEL = "/appel";
export const CHEMIN_PORTE_DIAGNOSTIC = "/appel/demande-diagnostic";
export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";

export const MENTION_RESERVE =
  "Pour les entreprises, associations et collectivités qui souhaitent travailler avec\u00a0nous.";

/** Ligne d'aiguillage : les adresses existent déjà (vérifiées par le test des liens). */
export const AIGUILLAGE = [
  {
    question: "Vous cherchez un emploi ou une mission ?",
    court: "Emploi ?",
    lien: "Nous rejoindre",
    href: "/fr/carrieres",
    picto: "i-emploi",
  },
  {
    question: "Journaliste ?",
    court: "Presse ?",
    lien: "Contact presse",
    href: "/fr/presse",
    picto: "i-presse",
  },
  {
    question: "Déjà partenaire ?",
    court: "Déjà partenaire ?",
    lien: "Votre espace",
    href: "/apporteur/dossier/retrouver",
    picto: "i-lien",
  },
  {
    question: "Autre demande ?",
    court: "Autre ?",
    lien: "Nous écrire",
    href: "/fr/contact",
    picto: "i-stylo",
  },
] as const;

export const PORTES = {
  "rendez-vous": {
    h1: { avant: "Réserver ", accent: "un appel", apres: "" },
    h1Texte: "Réserver un appel",
    appui:
      "Un échange, en visio ou par téléphone, gratuit et sans engagement, pour voir où votre entreprise peut gagner du temps et de la marge.",
    carte: "Réserver un appel",
    carteTexte: "En visio ou par téléphone, pour parler de votre projet.",
    carteCourt: "En visio ou par téléphone",
    carteMicro: "Gratuit et sans engagement",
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
    carte: "Décrire d’abord mon besoin",
    carteTexte: "Dites-nous d’abord ce qui vous occupe : nous préparons l’échange à partir de là.",
    carteCourt: "Dites-nous d’abord",
    carteMicro: "Puis un échange gratuit et sans engagement",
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
/** Aucun créneau et formulaire « On vous rappelle » : ni e-mail ni rappels de rendez-vous ne partent, on ne les promet pas. */
export const ETAPES_RAPPEL = [
  {
    titre: "Vous laissez votre numéro",
    court: "Votre numéro",
    texte: "Choisissez le moment qui vous convient.",
    picto: "il-lire",
  },
  {
    titre: "Nous vous rappelons",
    court: "Nous vous rappelons",
    texte: "Au numéro que vous avez laissé.",
    picto: "il-cloche",
  },
  {
    titre: "Vous échangez avec l’équipe",
    court: "Votre échange",
    texte: "Au téléphone, vous parlez de votre projet.",
    picto: PICTO_ETAPE_3,
  },
] as const;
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
/** Sans créneau affiché, l'introduction s'arrête là : aucun créneau à choisir. */
export const EN_BREF_SANS_CRENEAU =
  "Un échange, en visio ou par téléphone, gratuit et sans engagement, pour voir où votre entreprise peut gagner du temps et de la marge.";
export const EN_BREF = `${EN_BREF_SANS_CRENEAU} Vous choisissez votre créneau en ligne.`;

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
  choisir: "Choisissez",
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
    q: "Réserver un appel ou décrire d’abord mon besoin : lequel choisir ?",
    r: "Réserver un appel, c’est un échange simple pour parler de votre projet. Décrire d’abord votre besoin prépare l’échange : vous nous dites ce qui vous occupe. Dans les deux cas, l’échange est gratuit et sans engagement.",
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
  {
    q: "À quoi sert mon numéro de téléphone ?",
    r: "Il sert à vous appeler à l’heure de l’échange, ou à vous joindre si la visio ne démarre pas.",
  },
] as const;

export const PIED_FAQ = [
  { href: "/fr/journee-ia", libelle: "Voir la Journée IA" },
  { href: "/fr/equipe", libelle: "rencontrer l’équipe" },
  { href: "/fr/contact", libelle: "écrire à Axion-IA.com" },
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
  envoi: "Réserver ce créneau",
  information: "Vos coordonnées servent à organiser cet échange et à vous recontacter.",
  confidentialite: {
    libelle: "Politique de confidentialité",
    href: "/fr/politique-confidentialite",
  },
  reperes: ["Échange gratuit", "Sans engagement", "Visio ou téléphone"],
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
