import { MINIMUMS_MA_PAGE_V2 } from "@/lib/equipe/donnees/questionnaires";

/** Textes de l'écran « Ma page web » v2 (questions, brouillon, messages d'erreur). Français simple. */
const JOUR_PARIS = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export const TEXTES_MA_PAGE_V2 = {
  retiree: "Votre page web est retirée.",
  retrait: {
    titre: "Retirer ma page web ?",
    texte:
      "Votre page sera retirée du site tout de suite, et votre photo publiée effacée. Vous pourrez en demander une nouvelle plus tard. Ce retrait n'a aucun effet sur votre contrat ni sur vos commissions. Les demandes déjà reçues par votre page restent dans votre espace.",
    /** Page PROVISOIRE : ni photo publiée, ni demandes reçues dans l'espace. */
    texteProvisoire:
      "Votre page sera retirée du site tout de suite. Ce retrait n'a aucun effet sur votre contrat ni sur vos commissions.",
    /** Page provisoire en ligne ET demande de vraie page en cours : le même geste annule les deux. */
    demandeAnnulee: "Votre demande de page en cours sera aussi annulée.",
    oui: "Oui, retirer ma page web",
    non: "Non, garder ma page web",
    oui_demande: "Oui, retirer ma demande",
  },
  enLigne: {
    titre: "Votre page web est en ligne.",
    qrAlt: "QR code de votre page",
    copier: "Copier l'adresse",
    copiee: "Adresse copiée",
    partager: "Partager",
    qrSvg: "Télécharger le QR code (SVG)",
    qrPng: "Télécharger le QR code (image PNG)",
    qrLigne: "Ce QR code mène directement à votre page. Il ne compte rien et ne suit personne.",
    corriger: "Signaler une correction",
    retirer: "Retirer ma page web",
  },
  intro: "Une page à votre prénom sur le site d'Axion-IA.com. Reprenez quand vous voulez.",
  introPictos: ["Gratuit", "Facultatif", "Vérifiée avant publication"],
  pourquoiPage: "Pourquoi une page ?",
  reprise: (date: Date) =>
    `Vous aviez commencé le ${JOUR_PARIS.format(date)} : vos réponses sont gardées.`,
  autoEnregistre: "Enregistré à {heure}",
  autoEchec: "Pas encore enregistré, nouvel essai…",
  modificationsEnAttente: "Vous avez des modifications enregistrées, pas encore envoyées.",
  reprendreModifications: "Reprendre mes modifications",
  brouillonOk: "Vos réponses sont enregistrées. Vous pouvez revenir quand vous voulez.",
  necessaire: "nécessaire pour publier",
  necessaireLigne: "* nécessaire pour publier",
  facultatif: "facultatif",
  necessaireSiAutre: "nécessaire si vous cochez « Autre »",
  etapeSur: "Étape {n} sur {total}",
  precedent: "Précédent",
  suivant: "Suivant",
  etapeFaite: "(remplie)",
  ajouterEtape: "+ Ajouter une étape",
  secteursCompteur: "{n} sur 5 choisis (de 2 à 5)",
  secteurSansNom: "Autre secteur",
  aideParcours: "Du plus ancien au plus récent. Une étape suffit pour publier.",
  aideSecteurs: "Cochez de 2 à 5 secteurs : chaque secteur coché ouvre une question.",
  /** Consignes photo : texte court, et `ok` faux pour ce qu'il faut éviter. */
  criteresCourts: {
    visage_seul: { court: "Seul(e)", ok: true },
    de_face: { court: "De face", ok: true },
    nette: { court: "Nette", ok: true },
    fond_neutre: { court: "Fond simple", ok: true },
    tenue: { court: "Tenue pro", ok: true },
    sans_lunettes_de_soleil: { court: "Lunettes de soleil", ok: false },
    sans_logo_ni_texte: { court: "Logo ou texte", ok: false },
    recente: { court: "Récente", ok: true },
  } as Record<string, { court: string; ok: boolean }>,
  accordResume: [
    { picto: "page", texte: "Ma page web" },
    { picto: "photo", texte: "Ma photo, avec un petit logo" },
    { picto: "reseaux", texte: "Présentée sur les réseaux sociaux" },
    { picto: "relire", texte: "Vérifiée par Axion-IA.com avant publication" },
    { picto: "retirer", texte: "Je la retire quand je veux" },
  ],
  lireAccord: "Lire l'accord complet",
  voirPageExemple: "Voir un exemple de page",
  voirExemple: "Voir un exemple",
  exemple: "Exemple :",
  aEviter: "À éviter :",
  voirAEviter: "Voir ce qu'il vaut mieux éviter",
  exemplesPhoto: "Trois exemples de bonne photo",
  photoTitre: "Votre photo",
  photoEnregistree: "Votre photo est enregistrée. Vous pouvez la changer.",
  photoChoisir: "Choisir ou prendre une photo",
  photoChanger: "Changer de photo",
  photoPreparation: "Préparation de la photo…",
  photoAlt: "Aperçu de votre photo",
  avertissementFloue:
    "Votre photo semble un peu floue. Vous pouvez en choisir une plus nette, ou la garder : Axion-IA.com la regarde avant toute mise en ligne.",
  avertissementPetite:
    "Votre photo est un peu petite : elle risque d'être floue sur un grand écran. Vous pouvez la garder, ou en choisir une plus grande.",
  boutonBrouillon: "Enregistrer et continuer plus tard",
  /** Message de l'espace privé de l'apporteur (pas une mention publique) : en haut du questionnaire et près du bouton d'envoi. */
  messageIA:
    "Nos agents IA améliorent votre page pour qu'elle soit la meilleure possible : écrivez simplement, nous nous occupons de la mise en forme et du style. Axion-IA.com la vérifie avant de la publier.",
  reprendreExemple: "Reprendre cet exemple",
  exempleRepris: "Exemple repris : à adapter",
  aideParDefaut: {
    etape_texte: "Votre poste et le lieu, en quelques mots.",
    langues: "Seulement les langues que vous parlez vraiment.",
    secteur_autre: "Le nom du secteur, en quelques mots.",
    terrain_temps_perdu: "Ce que vous voyez dans les entreprises que vous rencontrez.",
    terrain_comprendre: "Une seule phrase, simple.",
  } as Record<string, string>,
  periode: {
    debut: "Début",
    fin: "Fin",
    mois: "Mois (facultatif)",
    annee: "Année",
    sansMois: "Sans le mois",
    sansAnnee: "Choisir l'année",
    enCours: "C'est en cours (pas de fin)",
    exemple: "Exemple : mars 2009 – juin 2024. Le mois est facultatif : l'année suffit.",
    votrePeriode: "Votre période :",
    secours: "Votre période, telle que vous l'aviez écrite",
    secoursAide:
      "Nous la gardons telle quelle. Choisissez dans les listes ci-dessous pour la remplacer.",
    finAvantDebut: "La fin ne peut pas être avant le début. Vérifiez les dates.",
  },
  boutonPreparer: "Préparer ma page web",
  sousBouton:
    "Nous mettons vos réponses en forme, puis vous voyez votre page avant de l'envoyer à Axion-IA.com.",
  manque: "Il manque quelque chose avant de préparer votre page",
  pastilles: {
    photo: "Photo",
    vous: "Vous",
    presentation: "Présentation",
    parcours: "Parcours",
    secteurs: "Secteurs",
    ia: "IA",
    region: "Région",
    terrain: "Terrain",
    pour_finir: "Pour finir",
    accord: "Accord",
  },
  collaboratrice: "Une femme",
  collaborateur: "Un homme",
  motivationPage:
    "Une page à votre prénom vous rend plus visible auprès des dirigeants de votre région, et une meilleure visibilité peut vous apporter plus de demandes, donc plus de commissions. Elle ne coûte rien et ne vous engage à rien.",
  refuserLien: "Je ne souhaite pas de page",
  photoOptimiserTitre: "Optimiser ma photo",
  photoOptimiserTexte:
    "Votre photo n'est pas tout à fait comme vous le voulez ? Copiez ce texte, puis collez-le dans ChatGPT avec votre photo : il en prépare une version professionnelle, à votre image.",
  photoOptimiserPrompt:
    "Améliore cette photo de profil professionnelle : garde mon visage et mes traits STRICTEMENT identiques, ne change ni mes traits ni mon âge ; tenue professionnelle indispensable (veste ou chemise), fond neutre et lumineux, cadrage buste, lumière douce, rendu naturel.",
  photoOptimiserCopier: "Copier le texte",
  photoOptimiserCopie: "Texte copié",
  refusConfirmation:
    "Vous ne souhaitez pas de page ? C'est votre choix, et il n'a aucune conséquence. Nous ne vous enverrons plus de message à ce sujet. Vous pourrez changer d'avis à tout moment.",
  refusBouton: "Je ne souhaite pas de page",
  refusRevenir: "Revenir",
  refusEtat: (date: Date) =>
    `Vous avez indiqué ne pas souhaiter de page le ${JOUR_PARIS.format(date)}. Nous ne vous en reparlerons pas.`,
  accordTitre: "Votre page attend un nouvel accord",
  accordTexte:
    "Nous avons fait évoluer les pages et leur accord de publication. Vos réponses sont gardées. Quelques questions nouvelles complètent la page ; vous la voyez ensuite telle qu'elle sera publiée, avant de l'envoyer.",
  refusAnnuler: "Finalement, je souhaite créer ma page web",
  erreurRetrait:
    "Votre page n'a pas été retirée : un souci de notre côté. Réessayez dans quelques minutes.",
  erreurChoix:
    "Cela n'a pas été enregistré : un souci de notre côté. Réessayez dans quelques minutes.",
  erreurs: {
    prenom: "Indiquez votre prénom seulement, sans votre nom de famille.",
    presenteeComme: "Répondez « Une femme » ou « Un homme ».",
    lieu: "Indiquez votre ville ou votre département, sans adresse.",
    intitule: "Pour publier la page, écrivez une phrase pour vous présenter.",
    presentation: `Pour publier la page, « Présentez-vous en quelques lignes » doit faire au moins ${MINIMUMS_MA_PAGE_V2.presentation} caractères.`,
    etape: "Pour publier la page, indiquez au moins une étape de votre parcours, avec sa période.",
    etape_courte: `Pour publier la page, « Ce que vous faisiez, et où » doit faire au moins ${MINIMUMS_MA_PAGE_V2.parcours} caractères : décrivez un peu plus votre première étape.`,
    langues: "Écrivez chaque langue en quelques lettres, séparées par des virgules (huit au plus).",
    secteur_autre: "Précisez votre secteur.",
    secteurs_nombre: "Cochez de 2 à 5 secteurs.",
    secteur: "Pour publier la page, cochez de 2 à 5 secteurs et écrivez une phrase sur le premier.",
    chemin_ia: `Pour publier la page, « Ce qui vous a amené(e) à vous intéresser à l'IA » doit faire au moins ${MINIMUMS_MA_PAGE_V2.chemin_ia} caractères.`,
    pourquoi_axion: `Pour publier la page, « Pourquoi avez-vous choisi de travailler avec Axion-IA.com ? » doit faire au moins ${MINIMUMS_MA_PAGE_V2.pourquoi_axion} caractères.`,
    photo_manque: "Ajoutez votre photo : elle est nécessaire pour publier votre page.",
    photo_format: "Cette photo n'a pas pu être lue. Choisissez une photo JPEG, PNG ou WebP.",
    photo_petite:
      "Cette photo est trop petite (moins de 400 pixels de côté). Choisissez-en une plus grande.",
    photo_lourde:
      "Cette photo dépasse 5 Mo. Choisissez-en une plus légère, ou prenez-la depuis votre téléphone : elle sera réduite toute seule.",
    photo_espace: "Votre photo d'espace ne convient pas pour la page : choisissez-en une autre.",
    accord: "Pour publier votre page, cochez la case de l'accord de publication.",
    limite: "Trop de tentatives. Réessayez dans une heure : vos réponses sont gardées.",
    erreur:
      "Votre page n'a pas pu être enregistrée de notre côté. Réessayez dans quelques minutes : vos réponses sont gardées.",
    emprunt: "Cette action doit être faite par l'apporteur lui-même.",
    indisponible:
      "Cette demande n'est pas disponible pour le moment. Si vous pensez qu'il s'agit d'une erreur, écrivez-nous depuis votre espace.",
  } as Record<string, string>,
  /** Sous chaque grand champ, sur petit écran seulement. */
  dicter: "Sur téléphone, vous pouvez dicter avec le micro de votre clavier.",
  /** Le nom court d'un champ à longueur minimale, pour le dire dans son message (recette lot 5, D-11). */
  nomsChamps: {
    presentation: "Présentez-vous en quelques lignes",
    chemin_ia: "Ce qui vous a amené(e) à vous intéresser à l'IA",
    pourquoi_axion: "Pourquoi avez-vous choisi de travailler avec Axion-IA.com ?",
  } as Record<string, string>,
  /** Sous un champ trop court : le champ, la longueur attendue et ce qu'il manque. */
  encore: (nom: string, min: number, n: number) =>
    `${nom} : au moins ${min} caractères, il en manque ${n}.`,
  preparationTitre: "Nous préparons votre page web",
  preparationTexte:
    "Nous mettons vos réponses en forme, sans en changer le sens. Cela prend en général moins d'une minute. Cette page se met à jour toute seule.",
  actualiser: "Actualiser",
  apercuPret:
    "Votre page est prête. Vous pouvez la regarder, la corriger si vous le souhaitez, puis l'envoyer à Axion-IA.com.",
  apercuRepli:
    "La mise en forme automatique n'a pas abouti. Votre page est montrée avec vos mots, tels que vous les avez écrits. Vous pouvez redemander une mise en forme, ou l'envoyer telle quelle.",
  voirApercu: "Voir l'aperçu de ma page web",
  envoyer: "C'est bon pour moi, envoyer à Axion-IA.com",
  corriger: "Corriger un texte",
  redemander: "Redemander une mise en forme",
  /** Retour de « Redemander une mise en forme » (`?amelioration=`) : jamais le mot « erreur », jamais de compteur. */
  retourRedemande: {
    lancee: "C'est demandé. Cette page se met à jour toute seule.",
    attente: "Une demande vient d'être faite. Réessayez dans quelques minutes.",
    eteinte: "La mise en forme automatique n'est pas disponible pour le moment.",
    indisponible: "La mise en forme automatique n'est pas disponible pour le moment.",
  } as Record<string, string>,
  modifier: "Modifier mes réponses",
  enRelecture:
    "Merci. Axion-IA.com relit votre page et vous prévient par e-mail dès qu'elle est en ligne.",
  /** Titre de l'état « envoyée » (relecture par l'équipe). */
  envoyeeTitre: "Envoyée à Axion-IA.com",
  /** Lot 6 : 48 h après la demande, la page n'est pas encore en ligne. */
  dernierRegard: "Votre page web demande un dernier regard de l'équipe d'Axion-IA.com.",
  revoirApercu: "Revoir l'aperçu",
  bandeauApercu: "Aperçu : votre page n'est pas encore en ligne.",
  vueChoix: "Voir l'aperçu sur",
  /** Les 4 étapes visibles de Ma page web (décision de Will, 11/12/2026). */
  etapes: ["Votre photo", "Votre prénom et quelques lignes", "L'aperçu", "Envoyer"],
  etats: {
    "a-faire": "À faire",
    preparation: "En préparation",
    apercu: "Aperçu prêt",
    relecture: "En relecture",
    "en-ligne": "En ligne",
  },
  vueOrdinateur: "Ordinateur",
  vueMobile: "Mobile",
  revenir: "← Revenir à Ma page web",
  precisionsTitre: "Axion-IA.com vous propose quelques précisions :",
  precisionsMot: "Un mot de Williams : ",
  nonRetenue: "Votre page n'a pas été retenue en l'état.",
  nonRetenueMot: "Le mot d'Axion-IA.com : ",
  nonRetenueSuite: "Vous pouvez la modifier et la renvoyer.",
  corrigerAide: "Corrigez ce que vous voulez. Votre texte d'origine est gardé.",
  corrigerEnregistrer: "Enregistrer mes corrections",
  corrigerRevenir: "← Revenir à l'aperçu",
  corrigerLimite:
    "Trop d'enregistrements à la suite : ces corrections n'ont pas été enregistrées. Réessayez dans une heure.",
  corrigerTropLong:
    "Un texte était trop long : il n'a pas été enregistré. Raccourcissez-le, puis réessayez.",
} as const;

/** Question (ou groupe) vers laquelle un code d'erreur renvoie : `#q-<id>` ou `#groupe-<groupe>`. */
export const ANCRE_ERREUR_V2: Record<string, string> = {
  prenom: "#q-prenom",
  presenteeComme: "#q-presenteeComme",
  lieu: "#q-lieu",
  intitule: "#q-intitule",
  presentation: "#q-presentation",
  etape: "#q-etape_1_periode",
  etape_courte: "#q-etape_1_texte",
  secteur: "#q-secteurs_choix",
  secteurs_nombre: "#q-secteurs_choix",
  secteur_autre: "#q-secteur_autre",
  chemin_ia: "#q-chemin_ia",
  pourquoi_axion: "#q-pourquoi_axion",
  photo_manque: "#groupe-photo",
  photo_format: "#groupe-photo",
  photo_petite: "#groupe-photo",
  photo_lourde: "#groupe-photo",
  photo_espace: "#groupe-photo",
  accord: "#groupe-accord",
};
