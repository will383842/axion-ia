/**
 * Textes visibles de « Mes réseaux » dans le nouveau design (V10), écran E-14. Un seul endroit.
 * Les textes de fond du kit (parcours, descriptifs, avertissements) restent ceux de
 * `supports/kit-reseaux-textes.ts` et du moteur de la session 0e, réemployés tels quels : on n'écrit
 * ici que ce que le nouveau dessin ajoute. Aucun décompte, aucun point d'exclamation.
 */
export const TEXTES_RESEAUX = {
  titre: "Mes réseaux",
  intro:
    "Une page par réseau : vos images prêtes, vos textes à copier et le lien officiel pour ouvrir le réseau. Prenez ce qui vous sert.",
  choisir: "Choisissez un réseau",
  ouvrirPage: (nom: string) => `Ouvrir la page ${nom}`,
  retourListe: "Tous mes réseaux",
  retourSupports: "Retour à Mes supports",

  /** Le lien officiel de chaque réseau : l'adresse où l'on se connecte ou crée son compte. */
  lienOfficiel: (nom: string) => `Ouvrir ${nom}`,
  lienOfficielAide: "Le réseau s'ouvre dans un nouvel onglet.",
  adressesOfficielles: {
    facebook: "https://www.facebook.com/",
    instagram: "https://www.instagram.com/",
    linkedin: "https://www.linkedin.com/",
    tiktok: "https://www.tiktok.com/",
    "google-business": "https://business.google.com/",
  },

  /** Les deux chemins d'une page de réseau : créer le compte, ou changer seulement ses images. */
  pasDeCompte: "Je crée mon compte",
  jaiDeja: "J'en ai déjà un",
  changerImages: "Changer seulement mes images",
  etapesTitre: "Pas à pas",

  imagesTitre: "Mes images prêtes",
  imagesAide: "Chaque image est au format demandé par le réseau. Il suffit de la télécharger.",
  toutTelecharger: "Tout télécharger",
  toutTelechargerAide: "Toutes les images de ce réseau dans un seul fichier.",
  telecharger: "Télécharger l'image",
  nomFichier: (nom: string) => `Nom du fichier : ${nom}`,
  apercu: (libelle: string) => `Aperçu : ${libelle}`,
  sansImage: "Les images de ce réseau arrivent bientôt.",
  photoRequise: "Cette image s'affiche dès que votre photo est validée sur Ma page web.",

  textesTitre: "Mon texte à copier",
  textesAide: "Copiez chaque texte tel quel dans le champ indiqué.",
  champ: (nom: string, max: number) => `Champ « ${nom} » (${max} caractères au plus)`,
  lienPage: "Le lien de ma page",
  lienAccueil: "Le lien d'Axion-IA.com",

  signatureTitre: "Ma signature d'e-mail",
  signatureAide: "Copiez ces lignes dans les réglages de signature de votre messagerie.",
  signatureEtiquette: "Signature à copier",

  invitation: "Avec votre page web, vos images portent votre photo et un lien à votre nom.",
  invitationAction: "Préparer ma page web",

  /** Kit éteint : l'écran existe, il dit simplement que les images ne sont pas encore ouvertes. */
  eteintTitre: "Images prêtes",
  eteintPhrase: "Vos images prêtes ne sont pas encore ouvertes.",
  eteintRepli: "En attendant, vos outils de communication restent disponibles.",
  eteintAction: "Ouvrir mes outils de communication",
} as const;
