// Les commandes que Williams tape dans Claude Code, et ce que chacune fait.
//
// 🔑 UN SEUL FICHIER À COMPLÉTER : la page « Commandes » de la console
// (`/fr/<préfixe>/commandes`) lit cette liste, rien d'autre. Pour ajouter une
// commande, copier un bloc ci-dessous, changer les textes, c'est tout.
//
// Règles d'écriture : français, vouvoiement, mots simples, nom « Axion-IA.com »,
// pas de point d'exclamation. `icone` est un nom d'icône déjà connu de la console
// (registre `NAV_ICONS` de `src/lib/admin-nav-icons.ts`).

export type CategorieCommande = "Écrire" | "Publier" | "Planifier" | "Vérifier";

export type EtatCommande = "disponible" | "bientôt";

export interface CommandeConsole {
  /** Ce qu'il faut taper, exactement (ex. `/marque-axion`). */
  readonly nom: string;
  /** Titre court, affiché au-dessus de la phrase. */
  readonly titre: string;
  /** UNE phrase : ce que la commande fait. */
  readonly cequeCaFait: string;
  /** Dans quel cas la lancer. */
  readonly quandLUtiliser: string;
  /** Ce qu'il faut donner à Claude Code (liste courte). */
  readonly cequIlFautDonner: ReadonlyArray<string>;
  /** Un exemple prêt à copier-coller. */
  readonly exemple: string;
  readonly categorie: CategorieCommande;
  readonly etat: EtatCommande;
  /** Nom d'icône du registre `NAV_ICONS`. */
  readonly icone: string;
}

export const CATEGORIES_COMMANDES: ReadonlyArray<CategorieCommande> = [
  "Écrire",
  "Publier",
  "Planifier",
  "Vérifier",
];

export const COMMANDES_CONSOLE: ReadonlyArray<CommandeConsole> = [
  {
    nom: "/marque-axion",
    titre: "Écrire dans la marque",
    cequeCaFait:
      "Rédige un texte avec la voix d'Axion-IA.com : le bon ton, la bonne offre, et aucun mot interdit.",
    quandLUtiliser:
      "Dès que vous voulez un texte public : article, page, e-mail, publication pour les réseaux.",
    cequIlFautDonner: ["Le sujet du texte", "La personne à qui il s'adresse", "Où il sera publié"],
    exemple: "/marque-axion Une publication LinkedIn sur l'audit IA, pour des dirigeants de PME.",
    categorie: "Écrire",
    etat: "disponible",
    icone: "PenLine",
  },
  {
    nom: "/article",
    titre: "Titres et articles",
    cequeCaFait: "Titres et articles de style journaliste pour vos inscriptions ; arrive bientôt.",
    quandLUtiliser: "Quand la commande sera ouverte, pour chaque nouvelle inscription à présenter.",
    cequIlFautDonner: ["Le nom de l'inscription", "Quelques faits à mettre en avant"],
    exemple: "/article Une inscription pour notre formation Journée IA.",
    categorie: "Écrire",
    etat: "bientôt",
    icone: "Newspaper",
  },
  {
    nom: "/ship",
    titre: "Mettre en ligne",
    cequeCaFait:
      "Enregistre le travail terminé, l'envoie sur GitHub et prépare la demande de mise en ligne.",
    quandLUtiliser: "Quand un changement est fini et que vous voulez qu'il parte vers le site.",
    cequIlFautDonner: [
      "Rien d'autre que votre feu vert",
      "Le nom de la branche, si on vous le demande",
    ],
    exemple: "/ship",
    categorie: "Publier",
    etat: "disponible",
    icone: "Rocket",
  },
  {
    nom: "/loop",
    titre: "Répéter une tâche",
    cequeCaFait: "Relance une tâche à intervalle régulier, sans que vous ayez à la redemander.",
    quandLUtiliser:
      "Pour surveiller quelque chose ou refaire le même contrôle toutes les X minutes.",
    cequIlFautDonner: ["La tâche à répéter", "Le rythme (par exemple toutes les 10 minutes)"],
    exemple: "/loop 10m Vérifier si la mise en ligne est terminée.",
    categorie: "Planifier",
    etat: "disponible",
    icone: "Repeat",
  },
  {
    nom: "/schedule",
    titre: "Tâche programmée",
    cequeCaFait:
      "Programme une tâche qui se lance toute seule à l'heure choisie, même ordinateur éteint.",
    quandLUtiliser:
      "Pour un travail récurrent : un point chaque lundi matin, un contrôle chaque soir.",
    cequIlFautDonner: ["Ce qu'il faut faire", "Le jour et l'heure"],
    exemple: "/schedule Chaque lundi à 8 h, me résumer les nouveaux messages reçus.",
    categorie: "Planifier",
    etat: "disponible",
    icone: "CalendarCheck",
  },
  {
    nom: "/code-review",
    titre: "Relire un changement",
    cequeCaFait: "Relit un changement et signale ce qui risque de ne pas fonctionner.",
    quandLUtiliser: "Avant de mettre en ligne, pour avoir un second regard.",
    cequIlFautDonner: ["Le changement à relire (ou rien : le dernier sera pris)"],
    exemple: "/code-review",
    categorie: "Vérifier",
    etat: "disponible",
    icone: "ScanSearch",
  },
  {
    nom: "/simplify",
    titre: "Nettoyer le travail fait",
    cequeCaFait:
      "Reprend le code qui vient d'être modifié pour le rendre plus simple et plus propre.",
    quandLUtiliser:
      "Après une modification, pour éviter que le site ne devienne lourd à entretenir.",
    cequIlFautDonner: ["Rien : la commande regarde les derniers changements"],
    exemple: "/simplify",
    categorie: "Vérifier",
    etat: "disponible",
    icone: "WandSparkles",
  },
];
