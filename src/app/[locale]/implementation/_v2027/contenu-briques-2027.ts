/**
 * Contenu v2027 des neuf fiches « brique » de la mise en place de l'IA (`/implementation/<slug>`), des deux pages
 * d'index (`par-fonction`, `par-techno`) et de leurs métadonnées. Source : gabarit « brique » de la maquette
 * `22-mise-en-place` (échantillon chatbot) et `FICHE-SEO.md` § 2, § 6, § 12. Surcouche, comme `contenu-2027.ts` : le
 * catalogue partagé `src/content/implementation.ts` n'est ni modifié ni relu pour les textes.
 *
 * Aucun montant, aucun délai chiffré, aucun « abonnement » / « forfait » : « sur devis écrit », délai « précisé au
 * devis ». Prix, délai, propriété et données sont écrits une seule fois, sur le hub ; ici, seulement la brique.
 */
import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";

export interface EtapeBrique {
  titre: string;
  texte: string;
}

export interface FicheBrique {
  slug: string;
  /** Titre de l'onglet : ≤ 60 caractères avec le suffixe « · Axion-IA.com ». */
  title: string;
  /** Une phrase de bénéfice ; la méta y ajoute « sur devis écrit ». */
  meta: string;
  h1: { avant: string; accent: string; apres: string };
  appui: string;
  enBref: string;
  scene: ReadonlyArray<readonly [string, string]>;
  coches: ReadonlyArray<string>;
  /** Trois bénéfices (titre, phrase courte, à qui, pictogramme). */
  benefices: ReadonlyArray<{ titre: string; texte: string; public: string; icone: string }>;
  h2Installe: { avant: string; accent: string; apres: string };
  intro: string;
  exemple: { recu: string; detail: string; prepare: string; texte: string; etat: string };
  /** Quatre étapes (frise 2 × 2). */
  etapes: ReadonlyArray<EtapeBrique>;
  h2Faq: { avant: string; accent: string; apres: string };
  fin: { avant: string; accent: string; apres: string };
  faq: ReadonlyArray<QuestionFaq>;
}

export const FICHES_BRIQUES: ReadonlyArray<FicheBrique> = [
  {
    slug: "chatbot",
    title: "Chatbot IA d’entreprise : moins d’attente · Axion-IA.com",
    meta: "Les mêmes questions reviennent chaque jour ? Un chatbot IA y répond avec vos documents, sur votre site, Slack ou Teams. Sur devis écrit.",
    h1: { avant: "", accent: "Chatbot", apres: " IA d’entreprise : moins d’attente." },
    appui: "Il répond sur vos documents.",
    enBref:
      "Un chatbot IA répond à vos clients ou à vos équipes à partir de vos documents, sur votre site, Slack ou Teams, et passe la main à une personne quand l’information manque. Axion-IA.com l’installe pour les entreprises, associations et collectivités, sur devis écrit.",
    scene: [
      ["t-chat", "Une question arrive"],
      ["t-search", "Il cherche dans vos documents"],
      ["t-spark", "Il répond, ou passe la main"],
    ],
    coches: ["Questions", "Réponses", "Documents"],
    benefices: [
      {
        titre: "Support de nuit couvert",
        texte: "Les questions courantes trouvent réponse hors horaires.",
        public: "Clients",
        icone: "t-bell",
      },
      {
        titre: "Équipes déchargées",
        texte: "Vos agents traitent enfin les cas complexes.",
        public: "Support, SAV",
        icone: "t-headset",
      },
      {
        titre: "Mise à jour facile",
        texte: "Vous changez un document, l’assistant suit.",
        public: "Tous",
        icone: "t-doc",
      },
    ],
    h2Installe: { avant: "Ce que change un ", accent: "chatbot", apres: " IA" },
    intro: "Trois bénéfices d’un assistant qui répond à partir de vos documents.",
    exemple: {
      recu: "Un client demande",
      detail: "« Quels sont vos horaires le samedi ? »",
      prepare: "Réponse tirée de vos documents",
      texte: "Nous sommes ouverts le samedi de 9 h à 12 h. Source : fiche « Horaires et accès ».",
      etat: "Source citée dans la réponse",
    },
    etapes: [
      { titre: "Cadrage", texte: "Vos vraies questions, et quand passer la main." },
      { titre: "Moteur de réponses", texte: "Vos documents sont sa base." },
      { titre: "Branchement", texte: "Site, Slack, Teams, messagerie." },
      { titre: "Ajustements", texte: "La base s’enrichit des questions réelles." },
    ],
    h2Faq: { avant: "Vos ", accent: "questions", apres: " sur le chatbot" },
    fin: { avant: "Un chatbot qui répond sur vos ", accent: "documents", apres: "" },
    faq: [
      {
        q: "Comment éviter que le chatbot invente des réponses ?",
        r: "Le chatbot puise uniquement dans votre base de connaissances ; selon le réglage choisi avec vous, il cite le document d’où vient sa réponse. Quand l’information n’y figure pas, il le dit et propose un relais humain, plutôt que d’inventer.",
      },
      {
        q: "Que fait le chatbot quand il ne sait pas répondre ?",
        r: "Le chatbot passe la main selon les règles fixées avec vous au cadrage : passage à une personne, ouverture d’un ticket ou collecte du contact pour rappel. L’objectif est de traiter les demandes simples et d’orienter le reste vers la bonne personne, pour qu’un client ne reste pas sans réponse.",
      },
      {
        q: "Comment mettre à jour ce que le chatbot sait ?",
        r: "Ce que sait le chatbot vit dans vos documents, pas dans le code : vous mettez à jour une procédure ou une fiche produit et l’assistant en tient compte après réindexation. Aucune intervention technique n’est nécessaire pour corriger une information ou ajouter un nouveau document.",
      },
      {
        q: "Faut-il commencer par le service client ou par l’interne ?",
        r: "Cela dépend de l’endroit où les mêmes questions reviennent le plus. Le service client est un bon point de départ quand les demandes se répètent ; l’assistant interne convient quand vos équipes se posent les mêmes questions sur les procédures. Le cadrage tranche, selon vos documents.",
      },
    ],
  },
  {
    slug: "agents",
    title: "Assistants IA qui agissent dans vos outils · Axion-IA.com",
    meta: "Un assistant IA qui cherche, prépare et agit dans vos outils, avec votre accord et un journal de chaque action. Sur devis écrit.",
    h1: { avant: "", accent: "Assistants", apres: " IA qui agissent : vous gardez la main." },
    appui: "Il agit, vous validez.",
    enBref:
      "Un assistant IA qui agit va au bout d’une tâche dans vos outils : il cherche l’information, prépare l’action et attend votre accord. Axion-IA.com le met en place pour les entreprises, associations et collectivités, avec un journal de chaque décision, sur devis écrit.",
    scene: [
      ["t-search", "Il cherche l’information"],
      ["t-bolt", "Il prépare l’action"],
      ["t-shield", "Vous validez"],
    ],
    coches: ["Recherche", "Action", "Journal"],
    benefices: [
      {
        titre: "Une tâche menée jusqu’au bout",
        texte: "Pas une réponse isolée : l’étape suivante est préparée.",
        public: "Équipes",
        icone: "t-bolt",
      },
      {
        titre: "Chaque action notée",
        texte: "Vous relisez ce qu’il a décidé et fait.",
        public: "Dirigeants",
        icone: "t-shield",
      },
      {
        titre: "Un démarrage prudent",
        texte: "D’abord il suggère, l’autonomie vient ensuite.",
        public: "Tous",
        icone: "t-flag",
      },
    ],
    h2Installe: { avant: "Ce que change un assistant qui ", accent: "agit", apres: "" },
    intro: "Trois bénéfices d’un assistant qui va au bout de la tâche, sous votre contrôle.",
    exemple: {
      recu: "Un fournisseur écrit",
      detail: "« Pouvez-vous confirmer la commande 214 ? »",
      prepare: "Action préparée",
      texte:
        "Commande retrouvée dans votre logiciel, confirmation rédigée, en attente de votre accord.",
      etat: "Rien ne part sans votre accord",
    },
    etapes: [
      { titre: "Cadrage", texte: "Ses missions, et ce qu’il a le droit de toucher." },
      { titre: "Outils", texte: "Des accès limités à ce dont il a besoin." },
      { titre: "Mode suggestion", texte: "Il propose, vous validez chaque action." },
      { titre: "Autonomie choisie", texte: "Le périmètre s’élargit quand vous le décidez." },
    ],
    h2Faq: { avant: "Vos ", accent: "questions", apres: " sur les assistants qui agissent" },
    fin: { avant: "Des tâches menées, vous gardez le ", accent: "contrôle", apres: "" },
    faq: [
      {
        q: "Quelle différence entre un assistant qui agit et un chatbot ?",
        r: "Un chatbot répond à une question. Un assistant qui agit va plus loin : il cherche l’information dans vos outils, prépare l’étape suivante, par exemple un mail ou une mise à jour de fiche, puis attend votre accord. Il enchaîne plusieurs actions là où le chatbot s’arrête à la réponse.",
      },
      {
        q: "Comment l’empêcher de faire n’importe quoi dans nos outils ?",
        r: "Ses droits sont limités dès le cadrage : il n’accède qu’aux outils et aux actions prévus. En mode suggestion, chaque action attend votre validation. Les décisions sont notées dans un journal, ce qui permet de relire ce qui a été fait et de corriger les règles.",
      },
      {
        q: "Que se passe-t-il si l’assistant se trompe ?",
        r: "Tant qu’il fonctionne en suggestion, rien ne part sans votre accord : une erreur est corrigée avant d’avoir des effets. Le journal montre sur quoi il s’est appuyé, et l’on ajuste alors ses règles ou son périmètre. L’autonomie n’est élargie que sur des actions qui ont fait leurs preuves.",
      },
      {
        q: "À qui appartiennent ses règles et son fonctionnement ?",
        r: "Les règles de l’assistant, ses consignes et sa documentation sont remises avec l’installation et peuvent être relues et modifiées par vos équipes. Les conditions précises, élément par élément, sont écrites au devis avant toute signature.",
      },
    ],
  },
  {
    slug: "documents",
    title: "Devis et documents préparés par l’IA · Axion-IA.com",
    meta: "Devis, courriers, contrats : l’IA prépare vos documents à partir de vos modèles, vous relisez. Sur devis écrit.",
    h1: { avant: "", accent: "Devis", apres: " et documents : prêts à relire." },
    appui: "Fini la page blanche.",
    enBref:
      "L’IA prépare vos devis, courriers et documents à partir de vos modèles et de vos données, et lit les documents qui arrivent pour les classer. Axion-IA.com la met en place pour les entreprises, associations et collectivités, vous relisez avant tout envoi, sur devis écrit.",
    scene: [
      ["t-mail", "Une demande arrive"],
      ["t-doc", "Le document se prépare"],
      ["t-shield", "Vous relisez"],
    ],
    coches: ["Modèles", "Lecture", "Archives"],
    benefices: [
      {
        titre: "Documents prêts à relire",
        texte: "Vos modèles remplis avec vos données.",
        public: "Commercial, administratif",
        icone: "t-doc",
      },
      {
        titre: "Moins de tri manuel",
        texte: "Les documents reçus sont lus et classés au bon dossier.",
        public: "Administratif",
        icone: "t-folder-check",
      },
      {
        titre: "Des archives utiles",
        texte: "Le bon dossier retrouvé vite, source citée.",
        public: "Tous",
        icone: "t-search",
      },
    ],
    h2Installe: { avant: "Ce que change l’IA pour vos ", accent: "documents", apres: "" },
    intro: "Trois bénéfices quand l’IA prépare et range vos documents.",
    exemple: {
      recu: "Un client demande",
      detail: "« Pouvez-vous nous chiffrer l’entretien annuel ? »",
      prepare: "Document préparé",
      texte: "Modèle rempli avec la fiche du client et vos tarifs habituels, prêt à relire.",
      etat: "Prêt à envoyer après votre relecture",
    },
    etapes: [
      { titre: "Cadrage", texte: "Les types de documents, et vos modèles actuels." },
      { titre: "Préparation", texte: "Génération et lecture des documents." },
      { titre: "Archives", texte: "Vos dossiers indexés pour la recherche." },
      { titre: "Ajustements", texte: "Les sorties s’affinent avec vos corrections." },
    ],
    h2Faq: { avant: "Vos ", accent: "questions", apres: " sur les documents" },
    fin: { avant: "Des documents prêts, vous relisez en ", accent: "un coup d’œil", apres: "" },
    faq: [
      {
        q: "Peut-on partir de nos modèles de documents actuels ?",
        r: "Oui, c’est même le point de départ. L’IA remplit vos propres modèles avec les données de votre logiciel ou de vos échanges, dans votre présentation habituelle. Vous gardez la main sur le fond et sur la forme, et vous relisez chaque document avant qu’il ne parte.",
      },
      {
        q: "Quelle fiabilité pour la lecture des documents reçus ?",
        r: "La lecture dépend de la qualité des documents. Chaque information extraite est contrôlée, et les cas douteux sont mis de côté pour une relecture humaine plutôt que classés au hasard. La fiabilité attendue est discutée au cadrage, sur vos documents réels.",
      },
      {
        q: "Nos contrats et dossiers sensibles sont-ils réutilisés ailleurs ?",
        r: "Non : vos documents servent à votre installation, pas à celle d’un autre client. Les accès, les outils utilisés et l’endroit où les documents sont traités sont décidés avec vous avant toute installation, et écrits au devis.",
      },
      {
        q: "Faut-il un gros volume de documents pour que ce soit utile ?",
        r: "Non. L’intérêt tient moins au volume qu’à la répétition : si vous refaites souvent le même type de document, ou si vous cherchez souvent dans les mêmes archives, l’IA fait gagner du temps. Le cadrage vérifie quels types de documents valent la peine d’être confiés.",
      },
    ],
  },
  {
    slug: "structuration",
    title: "Factures et PDF en tableaux grâce à l’IA · Axion-IA.com",
    meta: "Factures, bons, PDF : l’IA lit vos fichiers et les range dans un tableau exploitable, les cas douteux passent en relecture. Sur devis écrit.",
    h1: { avant: "", accent: "Factures", apres: " et PDF : des données enfin utilisables." },
    appui: "Vos fichiers deviennent un tableau.",
    enBref:
      "L’IA lit vos factures, bons de commande et PDF, en extrait les informations utiles et les range dans un tableau ou votre logiciel, avec une relecture humaine pour les cas douteux. Axion-IA.com la met en place pour les entreprises, associations et collectivités, sur devis écrit.",
    scene: [
      ["t-doc", "Un PDF arrive"],
      ["t-search", "L’IA en lit les champs"],
      ["t-chart", "Le tableau se remplit"],
    ],
    coches: ["Lecture", "Contrôle", "Tableau"],
    benefices: [
      {
        titre: "Des données enfin propres",
        texte: "Vos fichiers en vrac deviennent une base claire.",
        public: "Administratif, finance",
        icone: "t-chart",
      },
      {
        titre: "Extraction contrôlée",
        texte: "Chaque information est vérifiée, les cas douteux passent en relecture.",
        public: "Comptabilité",
        icone: "t-shield",
      },
      {
        titre: "Un socle pour la suite",
        texte: "Des données saines facilitent vos futurs projets d’IA.",
        public: "Dirigeants",
        icone: "t-box",
      },
    ],
    h2Installe: { avant: "Ce que change l’IA pour vos ", accent: "données", apres: "" },
    intro: "Trois bénéfices quand vos fichiers deviennent des données exploitables.",
    exemple: {
      recu: "Une facture fournisseur arrive en PDF",
      detail: "Trois pages, un tampon, un tableau de lignes.",
      prepare: "Champs extraits",
      texte:
        "Fournisseur, date, montant HT et TVA lus et rangés dans le tableau, un champ à vérifier.",
      etat: "Prêt à enregistrer après votre relecture",
    },
    etapes: [
      { titre: "Cartographie", texte: "Vos sources, vos formats, vos champs utiles." },
      { titre: "Lecture", texte: "Une chaîne qui lit vos fichiers, format par format." },
      { titre: "Contrôle", texte: "Les cas douteux passent en relecture." },
      { titre: "Mise en service", texte: "Le tableau ou votre logiciel se remplit." },
    ],
    h2Faq: { avant: "Vos ", accent: "questions", apres: " sur la structuration" },
    fin: { avant: "Vos fichiers, enfin en ", accent: "ordre", apres: "" },
    faq: [
      {
        q: "Quelle différence avec un simple scan de nos documents ?",
        r: "Un scan produit une image, ou au mieux du texte brut. Ici, l’IA comprend le document : elle repère le fournisseur, la date, le montant ou les lignes, et les range dans des champs que votre tableau ou votre logiciel peut exploiter, trier et additionner.",
      },
      {
        q: "Quels types de documents peut-on transformer en données ?",
        r: "Factures, bons de commande, devis, relevés, fiches, courriers : tout document dont les informations reviennent d’un exemplaire à l’autre. Le cadrage fait l’inventaire des formats que vous recevez, et précise lesquels se lisent bien avant de vous engager.",
      },
      {
        q: "Comment vérifier que les données extraites sont justes ?",
        r: "Chaque information extraite passe par des contrôles, par exemple un total qui doit correspondre à la somme des lignes. Ce qui paraît douteux est mis de côté et montré à une personne. Vous voyez ce qui a été lu, et vous corrigez au besoin.",
      },
      {
        q: "Où arrivent les données une fois structurées ?",
        r: "Dans l’endroit que vous choisissez : un tableau partagé, votre logiciel de gestion ou une base. Ce choix est fait avec vous au cadrage et écrit au devis, de sorte que les données restent dans vos outils.",
      },
    ],
  },
  {
    slug: "crm-erp",
    title: "L’IA dans votre CRM ou ERP : moins de saisie · Axion-IA.com",
    meta: "L’IA se relie à votre CRM ou ERP : fiches enrichies, affaires triées, moins de saisie pour vos équipes. Sur devis écrit.",
    h1: { avant: "Votre ", accent: "logiciel", apres: " de gestion, enrichi par l’IA." },
    appui: "Moins de saisie, plus de relation.",
    enBref:
      "L’IA se relie à votre CRM ou à votre ERP pour enrichir les fiches, trier les affaires et préparer les mises à jour, sans que vos équipes ressaisissent. Axion-IA.com la met en place pour les entreprises, associations et collectivités, sur devis écrit.",
    scene: [
      ["t-people", "Un contact entre dans le logiciel"],
      ["t-spark", "L’IA enrichit la fiche"],
      ["t-chart", "Les affaires sont triées"],
    ],
    coches: ["Fiches", "Affaires", "Saisie"],
    benefices: [
      {
        titre: "Commerciaux orientés",
        texte: "Les affaires sont triées, vos équipes appellent d’abord les bons comptes.",
        public: "Ventes",
        icone: "t-handshake",
      },
      {
        titre: "Des estimations utiles",
        texte: "Une probabilité de signature, à confirmer par vos équipes.",
        public: "Direction commerciale",
        icone: "t-chart",
      },
      {
        titre: "Moins de saisie",
        texte: "Notes et fiches rédigées, rangées dans les bons champs.",
        public: "Commerciaux",
        icone: "t-pen",
      },
    ],
    h2Installe: { avant: "Ce que change l’IA dans votre ", accent: "logiciel", apres: "" },
    intro: "Trois bénéfices quand l’IA travaille dans le logiciel que vous utilisez déjà.",
    exemple: {
      recu: "Un nouveau contact arrive",
      detail: "Un nom, une société, un mail.",
      prepare: "Fiche enrichie",
      texte: "Secteur, taille et dernier échange rangés dans les champs prévus, prêts à relire.",
      etat: "Enregistrée après votre relecture",
    },
    etapes: [
      { titre: "Cadrage", texte: "Votre logiciel, vos champs, vos usages." },
      { titre: "Raccordement", texte: "Une liaison avec votre outil, vérifiée avant le devis." },
      { titre: "Écriture", texte: "L’IA remplit vos champs existants." },
      { titre: "Ajustements", texte: "Les règles se recalent avec votre retour." },
    ],
    h2Faq: { avant: "Vos ", accent: "questions", apres: " sur le CRM et l’ERP" },
    fin: { avant: "Un logiciel qui se remplit ", accent: "presque seul", apres: "" },
    faq: [
      {
        q: "Faut-il changer de CRM ou d’ERP pour ajouter de l’IA ?",
        r: "Non : l’IA se relie à votre logiciel actuel et écrit dans vos champs existants. Vos équipes gardent leur outil et leurs habitudes. La compatibilité avec votre logiciel est vérifiée avant le devis, pour que vous sachiez ce qui sera possible avant de vous engager.",
      },
      {
        q: "Notre logiciel est-il compatible ?",
        r: "Cela dépend de votre logiciel : la compatibilité est vérifiée avant le devis. Si votre outil ne se relie pas directement, une autre voie, comme l’échange de fichiers, est étudiée et proposée au devis, avec ce qu’elle permet et ce qu’elle ne permet pas.",
      },
      {
        q: "Les estimations remplacent-elles le jugement des commerciaux ?",
        r: "Non. Une estimation aide à choisir par où commencer, elle ne décide pas à la place de vos équipes. Elle se fonde sur votre historique, et vous pouvez la corriger. Ce sont vos commerciaux qui connaissent le client et gardent la décision.",
      },
      {
        q: "Les données commerciales restent-elles dans notre logiciel ?",
        r: "Vos données restent dans votre logiciel : l’IA lit et écrit dans les champs prévus, avec les droits que vous accordez. Ce qu’elle lit, où elle le traite et qui y accède sont décidés avec vous avant l’installation, et écrits au devis.",
      },
    ],
  },
  {
    slug: "integrations",
    title: "L’IA reliée à vos outils du quotidien · Axion-IA.com",
    meta: "L’IA se branche sur votre messagerie, Slack, Teams, tableurs et logiciels, sans changer vos habitudes. Sur devis écrit.",
    h1: { avant: "L’IA dans vos ", accent: "outils", apres: ", sans changer vos habitudes." },
    appui: "Vos outils, avec l’IA.",
    enBref:
      "L’IA se relie aux outils que vos équipes utilisent déjà : messagerie, Slack, Teams, tableurs, logiciels de gestion. Axion-IA.com la branche pour les entreprises, associations et collectivités, avec des accès limités et un suivi, sur devis écrit.",
    scene: [
      ["t-mail", "Un message arrive"],
      ["t-box", "L’IA le relie à vos outils"],
      ["t-chat", "L’information arrive où il faut"],
    ],
    coches: ["Messagerie", "Outils", "Accès"],
    benefices: [
      {
        titre: "Vos habitudes intactes",
        texte: "Vos équipes gardent leurs outils et leur quotidien.",
        public: "Tous",
        icone: "t-people",
      },
      {
        titre: "Des connexions pilotables",
        texte: "Vous voyez où l’IA agit, outil par outil.",
        public: "Direction",
        icone: "t-shield",
      },
      {
        titre: "Un outil de plus, sans tout refaire",
        texte: "Un nouveau branchement se greffe sur l’existant.",
        public: "Équipes",
        icone: "t-box",
      },
    ],
    h2Installe: { avant: "Ce que change l’IA reliée à vos ", accent: "outils", apres: "" },
    intro: "Trois bénéfices d’une IA branchée sur ce que vos équipes utilisent déjà.",
    exemple: {
      recu: "Un mail important arrive",
      detail: "Une demande de rendez-vous d’un client.",
      prepare: "Message transmis",
      texte: "Résumé posté dans le bon canal Slack, avec le lien vers le mail d’origine.",
      etat: "Rien n’est supprimé dans vos outils",
    },
    etapes: [
      { titre: "Cartographie", texte: "Vos outils, ce qu’on y lit et ce qu’on y écrit." },
      { titre: "Accès", texte: "Des droits limités, outil par outil." },
      { titre: "Connexions", texte: "Les liaisons sont posées et testées." },
      { titre: "Suivi", texte: "Un journal de ce que l’IA fait dans chaque outil." },
    ],
    h2Faq: { avant: "Vos ", accent: "questions", apres: " sur les intégrations" },
    fin: { avant: "Vos outils, enfin ", accent: "reliés", apres: "" },
    faq: [
      {
        q: "Peut-on relier l’IA à des outils internes, pas seulement à des services en ligne ?",
        r: "Oui, si l’outil permet un échange de données, par une interface ou par fichiers. La faisabilité est vérifiée avant le devis, outil par outil, pour que vous sachiez ce qui sera possible et sous quelle forme avant de vous engager.",
      },
      {
        q: "Faut-il remplacer nos outils actuels ?",
        r: "Non. L’IA se branche sur ce que vous utilisez déjà : messagerie, Slack, Teams, tableur, logiciel de gestion. Vos équipes gardent leur façon de travailler, et l’IA s’ajoute dans les outils où elles se trouvent déjà.",
      },
      {
        q: "Que se passe-t-il si un outil change ou tombe en panne ?",
        r: "Les liaisons sont suivies : en cas d’erreur, le travail est mis en attente et vous êtes prévenu, plutôt que perdu. Si un outil change sa façon de se relier, la liaison est ajustée. Ce suivi et ses conditions sont précisés au devis.",
      },
      {
        q: "Qui détient les connexions et les accès une fois livrés ?",
        r: "Les accès restent à votre nom, dans vos comptes : vous pouvez les retirer à tout moment. La documentation des liaisons vous est remise, afin que vos équipes ou un autre prestataire puissent les reprendre. Les conditions sont écrites au devis.",
      },
    ],
  },
  {
    slug: "no-code",
    title: "L’IA dans vos scénarios Make, Zapier, n8n · Axion-IA.com",
    meta: "Vous utilisez déjà Make, Zapier ou n8n ? On y ajoute l’IA, proprement, sans tout refaire. Sur devis écrit.",
    h1: { avant: "Make, Zapier, n8n : l’", accent: "IA", apres: " ajoutée à vos scénarios." },
    appui: "On part de l’existant.",
    enBref:
      "Si vous utilisez déjà Make, Zapier ou n8n, Axion-IA.com y ajoute des étapes d’IA : lire, classer, résumer, rédiger. Pour les entreprises, associations et collectivités, avec des garde-fous et une gestion des erreurs, sans tout refaire, sur devis écrit.",
    scene: [
      ["t-flag", "Votre scénario existe déjà"],
      ["t-spark", "Une étape d’IA s’y ajoute"],
      ["t-shield", "Les erreurs sont gérées"],
    ],
    coches: ["Scénarios", "IA", "Erreurs"],
    benefices: [
      {
        titre: "On part de l’existant",
        texte: "Pas de refonte : l’IA se greffe sur vos scénarios.",
        public: "Équipes",
        icone: "t-flag",
      },
      {
        titre: "Une greffe propre",
        texte: "Garde-fous, gestion des erreurs, coûts suivis.",
        public: "Responsables",
        icone: "t-shield",
      },
      {
        titre: "Un avis honnête",
        texte: "On dit où le no-code atteint ses limites.",
        public: "Direction",
        icone: "t-handshake",
      },
    ],
    h2Installe: { avant: "Ce que change l’IA dans vos ", accent: "scénarios", apres: "" },
    intro: "Trois bénéfices quand l’IA s’ajoute à ce qui tourne déjà.",
    exemple: {
      recu: "Un formulaire est rempli",
      detail: "Un client décrit son besoin en quelques lignes.",
      prepare: "Étape d’IA ajoutée",
      texte: "Demande classée par thème, résumée en deux phrases et envoyée à la bonne personne.",
      etat: "Votre scénario continue de tourner",
    },
    etapes: [
      { titre: "Audit", texte: "Vos scénarios actuels, leurs points fragiles." },
      { titre: "Conception", texte: "Où l’IA apporte vraiment quelque chose." },
      { titre: "Greffe", texte: "Les étapes d’IA sont ajoutées et testées." },
      { titre: "Transmission", texte: "Votre équipe sait les faire évoluer." },
    ],
    h2Faq: { avant: "Vos ", accent: "questions", apres: " sur le no-code" },
    fin: { avant: "Vos scénarios, avec un peu d’", accent: "intelligence", apres: "" },
    faq: [
      {
        q: "Le no-code est-il votre réponse par défaut ?",
        r: "Non. C’est un bon choix quand le besoin est simple et que vous utilisez déjà ces outils. Quand le besoin devient complexe, sensible ou très volumineux, nous le disons et proposons une autre voie. L’avis est donné au cadrage, avant le devis.",
      },
      {
        q: "Quels outils no-code prenez-vous en charge ?",
        r: "Make, Zapier et n8n sont les plus courants. Si vous en utilisez un autre, indiquez-le dans votre demande : la possibilité d’y ajouter l’IA est vérifiée avant le devis, outil par outil, pour que vous sachiez ce qui est faisable.",
      },
      {
        q: "Quelles sont les limites de l’IA dans un outil no-code ?",
        r: "Les outils no-code gèrent mal les gros volumes, les règles très complexes ou les traitements très sensibles. L’IA y ajoute des étapes de lecture, de tri ou de rédaction, mais on vous dit franchement quand il vaut mieux passer à une autre solution.",
      },
      {
        q: "Pourra-t-on migrer ces scénarios plus tard ?",
        r: "Oui. Les scénarios sont documentés et leurs règles décrites, ce qui permet de les reprendre dans une autre solution si votre besoin grandit. Rien ne vous enferme : vos comptes, vos scénarios et vos accès restent à votre nom.",
      },
    ],
  },
  {
    slug: "processus",
    title: "Processus et validations préparés par l’IA · Axion-IA.com",
    meta: "Vos étapes s’enchaînent, l’IA prépare chaque validation et seuls les cas hors règle remontent à vous. Sur devis écrit.",
    h1: { avant: "Vos ", accent: "processus", apres: " enchaînés, vous validez." },
    appui: "Les exceptions remontent à vous.",
    enBref:
      "L’IA enchaîne les étapes d’un processus, du devis à la facture, et prépare chaque validation : seuls les cas hors règle remontent à vous. Axion-IA.com la met en place pour les entreprises, associations et collectivités, avec un journal des décisions, sur devis écrit.",
    scene: [
      ["t-flag", "Une étape se termine"],
      ["t-bolt", "La suivante est préparée"],
      ["t-shield", "Vous validez l’exception"],
    ],
    coches: ["Étapes", "Validation", "Journal"],
    benefices: [
      {
        titre: "Les échéances suivies",
        texte: "Un suivi des échéances, étape par étape.",
        public: "Équipes",
        icone: "t-bell",
      },
      {
        titre: "D’une étape à l’autre",
        texte: "Validation, facturation, suivi s’enchaînent.",
        public: "Administratif, ventes",
        icone: "t-flag",
      },
      {
        titre: "Les exceptions remontent",
        texte: "Un cas hors règle vous est signalé. Le reste avance.",
        public: "Dirigeants",
        icone: "t-shield",
      },
    ],
    h2Installe: { avant: "Ce que change l’IA dans vos ", accent: "processus", apres: "" },
    intro: "Trois bénéfices d’un processus qui avance sans que vous le poussiez.",
    exemple: {
      recu: "Une commande est validée",
      detail: "Le client a signé, la livraison est prévue.",
      prepare: "Étape suivante préparée",
      texte:
        "Facture rédigée, mail de confirmation prêt, un écart de tarif signalé pour votre décision.",
      etat: "L’exception attend votre décision",
    },
    etapes: [
      { titre: "Cartographie", texte: "Vos étapes, vos règles, vos exceptions." },
      { titre: "Enchaînement", texte: "Les étapes sont reliées entre elles." },
      { titre: "Connexion", texte: "Vos outils sont branchés et testés." },
      { titre: "Mesure", texte: "Vous suivez ce qui avance et ce qui coince." },
    ],
    h2Faq: { avant: "Vos ", accent: "questions", apres: " sur les processus" },
    fin: { avant: "Des processus qui avancent, sans ", accent: "relâche", apres: "" },
    faq: [
      {
        q: "Quels processus confier à l’IA en premier ?",
        r: "Ceux qui reviennent souvent, suivent des règles claires et font perdre du temps à chaque passage : validation d’une commande, suivi d’un dossier, enchaînement d’une facture. La Journée IA classe ces candidats par gain et recommande l’ordre à suivre.",
      },
      {
        q: "Faut-il changer de logiciel pour enchaîner nos étapes ?",
        r: "Non. Les étapes se relient à vos outils actuels : messagerie, tableur, logiciel de gestion. La compatibilité avec votre logiciel est vérifiée avant le devis, pour que vous sachiez ce qui est possible avant de vous engager.",
      },
      {
        q: "Comment garder le contrôle sur les actions enchaînées ?",
        r: "Vous fixez les règles : ce qui avance seul, ce qui attend votre validation, ce qui remonte comme exception. Chaque décision est notée dans un journal, que vous pouvez relire à tout moment pour corriger une règle.",
      },
      {
        q: "Comment mesure-t-on le gain ?",
        r: "On compare, avant et après, le temps passé sur chaque étape et le nombre de dossiers qui coincent. Les chiffres sont posés avec vous au cadrage, à partir de vos propres données, plutôt que des moyennes d’autres entreprises.",
      },
    ],
  },
  {
    slug: "ia-custom",
    title: "IA sur mesure pour votre métier · Axion-IA.com",
    meta: "Quand les outils du marché ne suffisent plus : une IA conçue pour votre métier, vos données et vos règles. Sur devis écrit.",
    h1: { avant: "Une ", accent: "IA", apres: " sur mesure pour votre métier." },
    appui: "Conçue pour vos règles.",
    enBref:
      "Quand un assistant standard ne suffit plus, Axion-IA.com conçoit une IA sur mesure : adaptée à votre métier, à vos données et à vos règles, avec le code et sa documentation remis. Pour les entreprises, associations et collectivités, sur devis écrit.",
    scene: [
      ["t-helmet", "Votre métier est cadré"],
      ["t-pen", "Votre IA est construite"],
      ["t-spark", "Elle tourne chez vous"],
    ],
    coches: ["Métier", "Données", "Code"],
    benefices: [
      {
        titre: "Conçue pour votre métier",
        texte: "Elle comprend votre vocabulaire et vos règles.",
        public: "Métiers spécialisés",
        icone: "t-helmet",
      },
      {
        titre: "Bâtie sur votre cahier des charges",
        texte: "Vos contraintes et vos objectifs en point de départ.",
        public: "Direction",
        icone: "t-pen",
      },
      {
        titre: "Un suivi dans la durée",
        texte: "Une équipe à vos côtés, de la conception à la mise en service.",
        public: "Tous",
        icone: "t-people",
      },
    ],
    h2Installe: { avant: "Ce que change une IA ", accent: "sur mesure", apres: "" },
    intro: "Trois bénéfices d’une IA pensée pour vous, quand le standard ne suffit plus.",
    exemple: {
      recu: "Un technicien pose une question",
      detail: "« Quelle procédure pour cette panne sur ce modèle ? »",
      prepare: "Réponse issue de vos données",
      texte:
        "Procédure retrouvée dans vos manuels internes, avec le passage cité pour vérification.",
      etat: "Source citée dans la réponse",
    },
    etapes: [
      { titre: "Cadrage", texte: "Vos données, vos contraintes, votre objectif." },
      { titre: "Construction", texte: "L’IA est bâtie sur vos documents et vos règles." },
      { titre: "Mise en service", texte: "Elle tourne là où vous l’avez décidé." },
      { titre: "Évolution", texte: "Documentation remise, votre équipe la fait évoluer." },
    ],
    h2Faq: { avant: "Vos ", accent: "questions", apres: " sur l’IA sur mesure" },
    fin: { avant: "Une IA qui parle votre ", accent: "métier", apres: "" },
    faq: [
      {
        q: "Quelle différence avec un chatbot ou une automatisation ?",
        r: "Un chatbot ou une automatisation s’appuie sur des briques standard. Une IA sur mesure est conçue autour de vos données et de vos règles. On choisit cette voie quand le besoin est complexe, sensible ou stratégique, et qu’un assemblage d’outils existants ne suffit plus.",
      },
      {
        q: "Une IA sur mesure est-elle toujours nécessaire ?",
        r: "Non, et nous le disons franchement. Dans bien des cas, une brique plus simple suffit, pour moins cher et plus vite. L’IA sur mesure se justifie quand le standard atteint ses limites. Le cadrage tranche, avant le devis, sur votre besoin réel.",
      },
      {
        q: "Qui est propriétaire du code et de la documentation ?",
        r: "Pour une IA sur mesure, vous gardez le code et sa documentation. Les conditions exactes pour chaque élément livré, y compris les modèles et les accès, sont écrites au devis avant toute signature, pour que vous sachiez ce qui est à vous.",
      },
      {
        q: "Comment une IA sur mesure est-elle maintenue ?",
        r: "Elle évolue avec votre activité : documents à jour, règles ajustées, résultats relus. La documentation remise permet à vos équipes de la faire évoluer ; la façon dont nous pouvons vous accompagner ensuite est précisée au devis.",
      },
    ],
  },
];

export const ficheBriqueParSlug = (slug: string): FicheBrique | undefined =>
  FICHES_BRIQUES.find((f) => f.slug === slug);

/** Méta description d'une brique : phrase de bénéfice (elle porte déjà « Sur devis écrit. »). */
export const descriptionBrique = (f: FicheBrique): string => f.meta;

/* ───────────────────────── Pages d'index ───────────────────────── */

export const CHEMIN_TECHNO = "/implementation/par-techno";

export const INDEX_FONCTIONS = {
  // V3b : titre et description EXACTS de la page ancienne (clé éteinte).
  title: "Automatisation IA : RH, ventes et clients · Axion-IA.com",
  description:
    "Service client, ventes, marketing, administratif, RH, pilotage. Voici ce que l’IA peut faire à votre place, fonction par fonction. Sur devis écrit.",
  nomFil: "Par fonction",
  h1: { avant: "L’IA mise en place ", accent: "fonction", apres: " par fonction." },
  appui: "Choisissez la vôtre.",
  enBref:
    "Axion-IA.com met l’IA en place fonction par fonction : service client, ventes, marketing, administratif, RH, données, métier et communication interne. Pour les entreprises, associations et collectivités, partout en France, sur devis écrit.",
  h2Liste: { avant: "Quelle fonction ", accent: "allégez", apres: "-vous ?" },
  fin: { avant: "Une fonction à ", accent: "alléger", apres: " ?" },
} as const;

export const INDEX_TECHNO = {
  // V3b : titre et description EXACTS de la page ancienne (clé éteinte).
  title: "Implémentation IA par technologie · 9 offres · Axion-IA.com",
  description:
    "9 prestations d'implémentation IA par brique technologique : chatbot, agents autonomes, structuration, CRM/ERP, documents, intégrations, no-code, IA Custom premium.",
  nomFil: "Par technologie",
  h1: { avant: "Neuf façons de brancher l’", accent: "IA", apres: "." },
  appui: "Choisissez la vôtre.",
  enBref:
    "Axion-IA.com branche l’IA de neuf façons : chatbot, assistants qui agissent, documents, factures et PDF, logiciels de gestion, outils du quotidien, no-code, processus et IA sur mesure. Pour les entreprises, associations et collectivités, sur devis écrit.",
  h2Liste: { avant: "L’IA branchée là où ", accent: "vous gagnez", apres: "" },
  fin: { avant: "Une brique à ", accent: "choisir", apres: " ?" },
} as const;

/** FAQ de `par-techno`, reprise de l'ancienne page : visible ET déclarée (FAQPage), jamais l'un sans l'autre. */
export const FAQ_TECHNO: ReadonlyArray<{ q: string; r: string }> = [
  {
    q: "Quelle différence entre un chatbot et un agent IA ?",
    r: "Un chatbot répond à des questions sur une base documentaire (RAG). Un agent IA agit de manière autonome : il prend des décisions, exécute des tâches, appelle des APIs. Pour une FAQ ou un support client, optez pour le chatbot. Pour automatiser un process métier, optez pour les agents.",
  },
  {
    q: "Quand a-t-on besoin de structurer ses données avant une implémentation IA ?",
    r: "Quand vos données sont non structurées (PDF, emails, notes libres) ou dispersées dans plusieurs systèmes sans API commune. La structuration préalable améliore la qualité des résultats. Si vos données sont déjà en base SQL ou exposent une API, on peut aller directement à l'implémentation.",
  },
  {
    q: "Vaut-il mieux partir sur du no-code ou du code custom pour une IA ?",
    r: "No-code (Make, n8n, Zapier) si le besoin est simple et qu'une petite équipe doit maintenir en autonomie. Code custom si vous avez des règles métier complexes, des volumes élevés, ou des exigences de performance et de sécurité spécifiques. On vous aide à choisir lors du cadrage.",
  },
  {
    q: "Avec quelle stack travaillez-vous ?",
    r: "Next.js, Laravel, Django, Rails, FastAPI, Node.js pour le backend. OpenAI, Anthropic, Mistral pour les LLMs. Pinecone, pgvector pour les bases vectorielles. Make, n8n pour le no-code. On s'adapte à votre stack existante.",
  },
];

/** FAQ de `par-fonction` : visible ET déclarée (FAQPage, émis par `Faq`), jamais l'un sans l'autre. Aucun prix. */
export const FAQ_FONCTION: ReadonlyArray<QuestionFaq> = [
  {
    q: "Par quelle fonction commencer la mise en place de l’IA ?",
    r: "Commencez par la fonction où la même tâche revient le plus souvent. Au service client, c’est souvent le tri des mails. Dans l’administratif, c’est souvent la saisie des factures. Vous hésitez entre plusieurs fonctions ? La Journée IA chiffre le gain de chaque tâche et classe vos priorités. Son rapport recommande l’ordre à suivre.",
  },
  {
    q: "Faut-il traiter toutes les fonctions de l’entreprise ?",
    r: "Non, une seule fonction suffit pour démarrer. Vous pouvez même commencer par une seule tâche, celle qui pèse le plus sur vos équipes. Vous jugez ensuite sur du concret, avec vos propres dossiers. Les autres fonctions viennent plus tard, si vous le décidez. Le devis écrit précise les tâches retenues : rien n’est ajouté sans votre accord.",
  },
  {
    q: "Qui s’occupe du projet, dans mon entreprise et chez Axion-IA.com ?",
    r: "L’équipe d’Axion-IA.com suit votre dossier, du premier échange à la mise en place. Elle relie l’IA à vos outils et règle son fonctionnement avec vous. De votre côté, il faut une personne qui connaît bien la tâche à confier à l’IA. Elle montre comment le travail se fait aujourd’hui, puis relit les premiers résultats. Aucune équipe technique n’est nécessaire.",
  },
  {
    q: "Combien coûte la mise en place de l’IA dans une fonction ?",
    r: "La mise en place est sur devis, après un échange. Le montant dépend des tâches confiées à l’IA, des outils à relier et du volume à traiter. Le premier pas est un échange gratuit et sans engagement : vous décrivez votre besoin, nous vous disons ce qui est possible. Vous recevez ensuite un devis écrit, et vous décidez.",
  },
  {
    q: "Que deviennent mes outils actuels ?",
    r: "Vous les gardez. L’IA se relie aux outils que vous utilisez déjà : messagerie, tableur, logiciel de gestion ou CRM. Vos équipes conservent leurs habitudes. La compatibilité avec vos logiciels est vérifiée avant le devis. Si l’un d’eux ne se relie pas directement, une autre voie est étudiée, comme l’échange de fichiers.",
  },
];

/** H2 de la FAQ de `par-fonction`. */
export const H2_FAQ_FONCTION = {
  avant: "Vos ",
  accent: "questions",
  apres: " avant de commencer",
} as const;
