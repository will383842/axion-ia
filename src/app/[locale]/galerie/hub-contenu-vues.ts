/**
 * Hub `/galerie`, lot L6 — textes des vues « voir tout » par THÈME (tâche de la mise en place sur
 * mesure) et par RÉGION. Module pur, aucun JS client. Aucun montant, aucun chiffre, aucun résultat
 * promis, aucune ville nommée : rien n'est inventé (faits de `reecriture/faits-autorises.ts`).
 * Contrôlés par `__tests__/hub-textes.spec.tsx`.
 */
import { nomRegion, prefectureRegion } from "@/lib/galerie/villes-par-region";
import type { ContenuHub } from "./hub-contenu";

export const HUB_PAR_THEME_FR: Readonly<Record<string, ContenuHub>> = {
  "emails-courrier": {
    h1: "E-mails et courrier : les images de la mise en place",
    titre: "E-mails et courrier avec l'IA en images",
    meta: "Une boîte mail qui déborde ? Parcourez les visuels sur le tri des e-mails et du courrier avec l'IA, à créditer, hors images à droits réservés.",
    intro:
      "Votre boîte mail déborde-t-elle avant même que la journée commence ? Les visuels de cette page montrent comment l'IA peut aider à trier les messages, à préparer des réponses et à classer le courrier qui arrive. Dans la mise en place sur mesure, l'outil est réglé pour votre métier et votre façon d'écrire. Une personne de l'équipe relit toujours la réponse avant l'envoi. Ces images aident à expliquer cette démarche à vos salariés, sans jargon. Vous pouvez les reprendre dans une réunion, un article ou un support interne, sous licence Creative Commons CC BY, en citant leur crédit. Certaines font exception, dont les images à droits réservés : la licence de chaque image est indiquée sur sa page.",
    faq: [
      {
        question: "L'IA peut-elle répondre seule à mes clients ?",
        answer:
          "Elle prépare une réponse, une personne la relit puis l'envoie. Vous gardez la décision sur ce qui part.",
      },
      {
        question: "Faut-il changer de messagerie ?",
        answer:
          "Pas forcément. Nous regardons d'abord celle que vous utilisez déjà et nous ajoutons seulement ce qui sert votre besoin.",
      },
      {
        question: "Par quel courrier commencer ?",
        answer:
          "Par celui qui revient le plus souvent : demandes de renseignements, relances, accusés de réception. Un début modeste permet à l'équipe de prendre ses repères.",
      },
    ],
  },
  "devis-factures-relances": {
    h1: "Devis, factures et relances : les images de la mise en place",
    titre: "Devis, factures et relances : l'IA en images",
    meta: "Vos soirées partent en papiers ? Parcourez les visuels sur les devis, les factures et les relances avec l'IA, à créditer, hors images à droits réservés.",
    intro:
      "Combien de soirées passez-vous encore à rédiger des devis et à relancer des factures ? Cette page réunit les visuels consacrés à ces tâches d'administration. Ils montrent comment un outil réglé pour votre métier peut préparer un devis, remplir une facture à partir de vos dossiers et rappeler les paiements en retard. Vous gardez la main : une personne vérifie, corrige et valide avant l'envoi. Ces images servent à expliquer le chemin à votre comptable ou à votre équipe. Elles sont proposées sous licence Creative Commons CC BY, à reprendre avec leur crédit. Certaines font exception, dont les images à droits réservés : la licence de chaque image est indiquée sur sa page.",
    faq: [
      {
        question: "Qui valide un devis préparé par l'IA ?",
        answer:
          "Vous ou la personne que vous désignez. L'outil prépare le document, l'humain relit et décide de l'envoi.",
      },
      {
        question: "Puis-je garder mon logiciel de facturation ?",
        answer:
          "Oui, dans la plupart des cas. Nous regardons ce que vous utilisez et nous nous y raccordons quand c'est possible.",
      },
      {
        question: "Les relances restent-elles aimables ?",
        answer:
          "Oui. Le ton se règle avec vous, et chaque message peut être relu avant son départ.",
      },
    ],
  },
  "stocks-commandes": {
    h1: "Stocks et commandes : les images de la mise en place",
    titre: "Stocks et commandes avec l'IA en images",
    meta: "Des commandes à saisir et des stocks à suivre ? Parcourez les visuels sur la gestion des stocks avec l'IA, à créditer, hors images à droits réservés.",
    intro:
      "Les commandes fournisseurs vous prennent-elles trop de temps, entre la boutique et l'atelier ? Les visuels de cette page parlent des stocks et des commandes. Ils montrent comment un outil peut suivre ce qui se vend, préparer la commande à passer et éviter la double saisie. Vous contrôlez le résultat avant de commander. Cela convient aux commerces, aux artisans et aux petites structures qui gèrent leurs approvisionnements à la main. Vous pouvez reprendre ces images pour en parler à votre équipe, sous licence Creative Commons CC BY, en citant leur auteur. Certaines font exception, dont les images à droits réservés : la licence de chaque image est indiquée sur sa page.",
    faq: [
      {
        question: "L'IA passe-t-elle les commandes toute seule ?",
        answer:
          "Elle prépare la commande, vous la vérifiez. Rien ne part chez le fournisseur sans votre accord.",
      },
      {
        question: "Faut-il un logiciel de stock particulier ?",
        answer:
          "Non. Nous partons de vos tableaux ou de vos outils actuels, puis nous voyons ce qu'il est utile d'ajouter.",
      },
      {
        question: "Cela concerne-t-il les petits commerces ?",
        answer:
          "Oui. Les exemples illustrent des boulangeries, des boutiques et des ateliers, pas seulement de grandes entreprises.",
      },
    ],
  },
  "recrutement-arrivee-salarie": {
    h1: "Recrutement et arrivée d'un salarié : les images",
    titre: "Recruter et accueillir avec l'IA, en images",
    meta: "Trier des candidatures et accueillir un nouveau salarié : parcourez les visuels sur le recrutement avec l'IA, à créditer, hors images à droits réservés.",
    intro:
      "Vous recevez des candidatures et vous manquez de temps pour toutes les lire ? Cette page rassemble les visuels sur le recrutement et sur l'arrivée d'un nouveau salarié. Ils montrent comment un outil peut aider à classer des candidatures et à préparer l'accueil, pendant que vous gardez le choix final. La décision d'embaucher reste humaine. Ces images aident à expliquer la démarche à votre équipe, avec des mots simples. Vous pouvez les reprendre dans une présentation ou un article, sous licence Creative Commons CC BY, avec le crédit affiché sur chaque page. Certaines font exception, dont les images à droits réservés : la licence de chaque image est indiquée sur sa page.",
    faq: [
      {
        question: "Qui décide d'embaucher ?",
        answer:
          "Vous. L'outil aide à trier et à préparer, la décision reste celle du dirigeant et de son équipe.",
      },
      {
        question: "Les données des candidats sont-elles protégées ?",
        answer:
          "Nous parlons de ce point dès le départ : quelles informations l'outil peut lire, et lesquelles restent chez vous.",
      },
      {
        question: "L'IA peut-elle aider à accueillir un nouveau salarié ?",
        answer:
          "Oui, par exemple en préparant les documents et les étapes du premier jour. Une personne reste présente pour l'accueillir.",
      },
    ],
  },
  "reunions-comptes-rendus": {
    h1: "Réunions et comptes rendus : les images de la mise en place",
    titre: "Réunions et comptes rendus : l'IA en images",
    meta: "Et si le compte rendu s'écrivait presque seul ? Parcourez les visuels sur les réunions et la transcription avec l'IA, à créditer, hors images à droits réservés.",
    intro:
      "Qui écrit le compte rendu quand la réunion se termine et que chacun repart à ses dossiers ? Les visuels de cette page parlent des réunions et de leurs suites. Ils montrent comment un outil peut transcrire la discussion, en tirer les décisions et les actions, puis préparer un texte à relire. Les participants gardent la main sur ce qui est diffusé. Ces images aident à présenter la démarche à votre équipe. Elles sont proposées sous licence Creative Commons CC BY : reprenez-les avec le crédit affiché sur la page de chaque image. Certaines font exception, dont les images à droits réservés : la licence de chaque image est indiquée sur sa page.",
    faq: [
      {
        question: "Faut-il enregistrer toutes les réunions ?",
        answer:
          "Non. Cela se décide avec vous, réunion par réunion, et les participants sont prévenus.",
      },
      {
        question: "Le compte rendu est-il envoyé automatiquement ?",
        answer:
          "Il est préparé, puis relu. Une personne choisit de le diffuser ou de le corriger d'abord.",
      },
      {
        question: "Que devient l'enregistrement ?",
        answer:
          "Cela se règle avec vous avant la mise en place : où il est gardé, qui y accède et pour combien de temps.",
      },
    ],
  },
  "veille-marches-publics": {
    h1: "Veille et marchés publics : les images de la mise en place",
    titre: "Veille et marchés publics : l'IA en images",
    meta: "Suivre les appels d'offres sans y passer vos soirées : parcourez les visuels sur la veille et les marchés publics, à créditer, hors images à droits réservés.",
    intro:
      "Comment repérer les appels d'offres qui vous concernent sans lire chaque annonce ? Cette page réunit les visuels sur la veille et les marchés publics. Ils montrent comment un outil peut parcourir les publications, garder celles qui correspondent à votre activité et vous les présenter dans un résumé. Vous décidez ensuite de répondre ou non. La veille peut aussi suivre un secteur ou des concurrents, selon votre besoin. Ces images aident à expliquer la démarche à vos associés. Vous pouvez les reprendre sous licence Creative Commons CC BY, avec leur crédit. Certaines font exception, dont les images à droits réservés : la licence de chaque image est indiquée sur sa page.",
    faq: [
      {
        question: "Qui choisit les appels d'offres à suivre ?",
        answer:
          "Vous. Nous réglons l'outil avec vous sur votre activité, votre zone et ce que vous savez faire.",
      },
      {
        question: "L'IA répond-elle à ma place à un appel d'offres ?",
        answer:
          "Elle peut aider à préparer des éléments de réponse, que votre équipe relit et complète. La réponse est signée par vous.",
      },
      {
        question: "La veille sert-elle à autre chose qu'aux marchés publics ?",
        answer:
          "Oui, elle peut suivre un secteur, une réglementation ou des concurrents, selon ce qui compte pour vous.",
      },
    ],
  },
  "clients-ventes-service-client": {
    h1: "Clients, ventes et service client : les images",
    titre: "Clients et ventes avec l'IA, en images",
    meta: "Mieux suivre vos clients et vos contacts : parcourez les visuels sur les ventes et le service client avec l'IA, à créditer, hors images à droits réservés.",
    intro:
      "Un contact intéressant attend-il une réponse pendant que vous êtes chez un autre client ? Les visuels de cette page parlent du suivi des clients, des ventes et du service client. Ils montrent comment un outil peut accueillir un nouveau client, classer les demandes, préparer une réponse et signaler ce qui mérite votre attention. Votre équipe garde le contact humain, l'outil s'occupe du reste. Ces images aident à présenter la démarche à vos vendeurs. Elles sont proposées sous licence Creative Commons CC BY, à reprendre avec le crédit affiché sur chaque page. Certaines font exception, dont les images à droits réservés : la licence de chaque image est indiquée sur sa page.",
    faq: [
      {
        question: "Un robot parlera-t-il à mes clients ?",
        answer:
          "Cela dépend de ce que vous souhaitez. Beaucoup de mises en place préparent le travail de l'équipe, qui reste en contact avec le client.",
      },
      {
        question: "Faut-il un logiciel de suivi des clients ?",
        answer:
          "Pas obligatoirement. Nous partons de ce que vous utilisez déjà, même un simple tableau.",
      },
      {
        question: "Comment éviter de perdre un contact ?",
        answer:
          "En classant chaque demande dès son arrivée et en vous signalant celles qui attendent. Vous voyez ce qui reste à traiter.",
      },
    ],
  },
  "tableaux-de-bord-suivi": {
    h1: "Tableaux de bord et suivi : les images de la mise en place",
    titre: "Tableaux de bord et suivi : l'IA en images",
    meta: "Voir où en est votre entreprise sans ouvrir dix fichiers : les visuels sur les rapports et le suivi avec l'IA, à créditer, hors images à droits réservés.",
    intro:
      "Où en est votre activité cette semaine, sans ouvrir dix fichiers différents ? Cette page rassemble les visuels sur les tableaux de bord et le suivi. Ils montrent comment un outil peut réunir vos données, préparer un rapport chaque semaine et signaler un chantier en retard ou une trésorerie à surveiller. Vous lisez, vous décidez. Ces images aident à expliquer le principe à votre équipe et à vos associés. Vous pouvez les reprendre dans une présentation ou un article, sous licence Creative Commons CC BY, en citant leur auteur. Certaines font exception, dont les images à droits réservés : la licence de chaque image est indiquée sur sa page.",
    faq: [
      {
        question: "D'où viennent les données du tableau de bord ?",
        answer:
          "De vos propres outils et fichiers. Nous regardons ensemble lesquels sont utiles et ce qu'il vaut mieux laisser de côté.",
      },
      {
        question: "Faut-il être à l'aise avec les chiffres ?",
        answer:
          "Non. Le rapport est écrit avec des mots simples, avec les points qui demandent votre attention.",
      },
      {
        question: "Qui reçoit le rapport ?",
        answer:
          "Les personnes que vous choisissez : vous seul, votre équipe de direction ou toute l'équipe.",
      },
    ],
  },
};

/** Texte d'une vue par région : un gabarit, rempli avec le nom et le chef-lieu des données du site. */
export function contenuRegion(region: string): ContenuHub | null {
  const nom = nomRegion(region);
  const prefecture = prefectureRegion(region);
  if (!nom || !prefecture) return null;
  return {
    h1: `${nom} : l'IA au travail en images`,
    titre: `${nom} : l'IA en images`,
    meta: `Votre entreprise est située en région ${nom} ? Parcourez les visuels Axion-IA.com de ses villes, à créditer, hors images à droits réservés.`,
    intro: `Votre entreprise se trouve dans la région ${nom} et vous vous demandez si un accompagnement sur l'IA peut venir jusqu'à vous ? Cette page réunit les visuels de la banque d'images liés aux villes de la région, autour de ${prefecture}. Une image porte le nom d'un lieu, mais l'accompagnement ne s'arrête pas à ces villes. Axion IA SAS, entreprise française, intervient partout en France avec ses collaborateurs, et la Journée IA se déroule dans les locaux de votre entreprise. Reprenez ces images pour une présentation locale ou un article sur votre territoire, avec leur crédit. Certaines font exception, dont les images à droits réservés : la licence de chaque image est indiquée sur sa page.`,
    faq: [
      {
        question: `Ma commune de la région ${nom} n'apparaît pas : pouvez-vous venir ?`,
        answer:
          "Oui. Nous intervenons partout en France, que votre commune figure ou non sur cette page.",
      },
      {
        question: "Où se déroule la Journée IA ?",
        answer: "Chez vous, pour partir de votre façon de travailler et de vos propres dossiers.",
      },
      {
        question: "Où voir les villes présentées sur le site ?",
        answer: "La page des implantations les rassemble, région par région.",
      },
    ],
  };
}
