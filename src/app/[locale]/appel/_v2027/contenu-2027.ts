/**
 * Parcours de rendez-vous v2027 : textes et adresses (source : maquette 18-parcours-rdv, décisions de Williams du 16/12/2026).
 * Aucun prix, aucune durée de l'échange (« PREMIER_CONTACT » : jamais de minutes). Les adresses de renvoi sont celles
 * qui existent déjà ; « apporteur d'affaires » n'est jamais écrit (registre) : « Déjà partenaire ? ».
 */

export type Porte = "rendez-vous" | "demande-diagnostic";

export const CHEMIN_APPEL = "/appel";
export const CHEMIN_PORTE_DIAGNOSTIC = "/appel/demande-diagnostic";
export const DATE_MAJ_ISO = "2026-12-16";
export const DATE_MAJ_LISIBLE = "16 décembre 2026";

export const MENTION_RESERVE =
  "Réservé aux entreprises et organisations qui souhaitent travailler avec\u00a0nous.";

/** Ligne d'aiguillage : les adresses existent déjà (vérifiées par le test des liens). */
export const AIGUILLAGE = [
  {
    question: "Vous cherchez un emploi ou une mission ?",
    lien: "Nous rejoindre",
    href: "/fr/carrieres",
  },
  { question: "Journaliste ?", lien: "Contact presse", href: "/fr/presse" },
  { question: "Déjà partenaire ?", lien: "Votre espace", href: "/apporteur/dossier/retrouver" },
  { question: "Autre demande ?", lien: "Nous écrire", href: "/fr/contact" },
] as const;

export const PORTES = {
  "rendez-vous": {
    h1: "Prendre rendez-vous",
    appui:
      "Un échange gratuit et sans engagement avec l’équipe d’Axion-IA.com, en visio ou par téléphone, pour parler de votre projet.",
    carte: "Prendre rendez-vous",
    carteTexte: "Un échange simple, en visio ou par téléphone, pour parler de votre projet.",
    carteEtiquette: "Un échange simple et gratuit",
    carteMicro: "Un échange gratuit et sans engagement",
    surtitreCoordonnees: "Rendez-vous",
    h1Coordonnees: "Vos coordonnées",
    etape3: {
      titre: "Votre échange",
      texte: "En visio ou par téléphone, vous parlez de votre projet.",
    },
  },
  "demande-diagnostic": {
    h1: "Demander un diagnostic",
    appui:
      "Dites-nous d’abord ce qui vous occupe, puis un échange gratuit et sans engagement, en visio ou par téléphone.",
    carte: "Demander un diagnostic",
    carteTexte: "Dites-nous d’abord ce qui vous occupe : nous préparons l’échange à partir de là.",
    carteEtiquette: "Dites-nous d’abord",
    carteMicro: "Puis un échange gratuit et sans engagement",
    surtitreCoordonnees: "Diagnostic",
    h1Coordonnees: "Votre besoin et vos coordonnées",
    etape3: { titre: "Votre échange", texte: "Vous nous parlez de votre situation." },
  },
} as const satisfies Record<Porte, Record<string, unknown>>;

export const ETAPES_AVANT = [
  {
    titre: "E-mail de confirmation",
    texte: "Le lien de la visio y figure, ou nous vous appelons.",
  },
  { titre: "Deux rappels", texte: "Vous pouvez déplacer ou annuler d’un clic." },
] as const;

export const SIGNATURE_EQUIPE = "Un membre de l’équipe Axion-IA.com vous répond.";
export const SIGNATURE_EQUIPE_APPUI = "Vous parlez de votre projet, nous vous écoutons.";

export const TITRE_META = "Prendre rendez-vous";
export const DESCRIPTION_META =
  "Prendre rendez-vous avec Axion-IA.com : un échange gratuit et sans engagement, en visio ou par téléphone. Choisissez un créneau, c’est réservé.";
export const EN_BREF =
  "Un échange gratuit et sans engagement avec l’équipe d’Axion-IA.com, en visio ou par téléphone, pour parler de votre projet.";

export const INDISPONIBLE = {
  titre: "Aucun créneau à afficher pour le moment.",
  texte: "Écrivez-nous : nous vous répondons par e-mail.",
  lien: "Écrivez-nous",
  href: "/fr/contact",
} as const;

export const FAQ = [
  {
    q: "L’échange est-il gratuit ?",
    r: "Oui. Le premier échange avec Axion-IA.com est gratuit et sans engagement. Vous parlez de votre projet avec un membre de l’équipe, en visio ou par téléphone, et vous décidez ensuite de la suite à donner.",
  },
  {
    q: "Rendez-vous ou diagnostic : lequel choisir ?",
    r: "Le rendez-vous est un échange simple, pour parler de votre projet. Le diagnostic prépare l’échange : vous nous dites d’abord ce qui vous occupe. Dans les deux cas, l’échange est gratuit et sans engagement.",
  },
  {
    q: "Faut-il choisir la visio ou le téléphone ?",
    r: "Vous choisissez au moment de réserver. En visio, vous recevez un lien de connexion dans l’e-mail de confirmation. Par téléphone, nous vous appelons au numéro que vous avez indiqué, à l’heure du rendez-vous.",
  },
  {
    q: "Que se passe-t-il pendant l’échange ?",
    r: "Vous nous décrivez ce qui vous occupe et vos tâches du quotidien. Nous vous disons ce que l’IA peut changer chez vous et comment la Journée IA se déroule. Il n’y a rien à préparer : en diagnostic, quelques mots suffisent.",
  },
  {
    q: "Puis-je déplacer ou annuler le rendez-vous ?",
    r: "Oui, sans rien justifier. L’e-mail de confirmation contient un lien pour déplacer le rendez-vous et un lien pour l’annuler. Vous pouvez aussi nous écrire par le formulaire de contact.",
  },
  {
    q: "À quoi sert mon numéro de téléphone ?",
    r: "Il sert à vous appeler à l’heure du rendez-vous, ou à vous joindre si la visio ne démarre pas.",
  },
] as const;

export const PIED_FAQ = [
  { href: "/fr/journee-ia", libelle: "Découvrir la Journée IA" },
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
  information:
    "Vos coordonnées servent à organiser ce rendez-vous et à vous recontacter à ce sujet.",
  confidentialite: {
    libelle: "Politique de confidentialité",
    href: "/fr/politique-confidentialite",
  },
  reperes: ["Échange gratuit", "Sans engagement", "Visio ou téléphone"],
  titreEtapes: "Ce qui va se passer",
} as const;

export const CONFIRMATION = {
  h1: "Rendez-vous confirmé",
  creneau: "Votre créneau",
  email: "Un e-mail de confirmation arrive",
  rappels: "Deux rappels vous préviennent",
  gerer: "Pour déplacer ou annuler, utilisez les liens de l’e-mail de confirmation.",
  plusieurs: "Vous venez à plusieurs ? Transférez l’invitation reçue.",
} as const;

export const ETAPES_FIL = ["Créneau", "Vos infos", "Confirmé"] as const;
