/**
 * Règlement des challenges : textes juridiques des récompenses (LOT 5c).
 * Texte seul : aucun branchement dans l'application.
 * Source : JURIDIQUE-RECOMPENSES-EN-NATURE.md § 4.1, repris mot pour mot.
 * Seule déviation du source : R7 réécrit, décision de Will du 10/12/2026 (« pas d'alcool »).
 * R8 : première option du source (celle entre crochets), sans le mot « selon » ajouté.
 */
export type ArticleReglement = {
  readonly numero: string;
  readonly titre: string;
  readonly texte: string;
};

export const REGLEMENT_RECOMPENSES: readonly ArticleReglement[] = [
  {
    numero: "R1",
    titre: "Nature des récompenses",
    texte:
      "Chaque palier donne droit à la récompense décrite dans la fiche du challenge : soit une prime en argent exprimée hors TVA, soit une récompense en nature (coffret, carte cadeau ou bon d'achat, objet, repas, voyage). La fiche indique pour chaque récompense en nature son libellé, sa valeur (prix payé par AXION IA SAS, toutes taxes comprises), ce qui est inclus et ce qui ne l'est pas, sa date limite d'utilisation et son mode de remise.",
  },
  {
    numero: "R2",
    titre: "Condition",
    texte:
      "Une récompense n'est due que pour des Journées IA vendues et payées en totalité par le client pendant la période du challenge, selon la définition de la vente comptée. Aucune récompense n'est due sans chiffre d'affaires encaissé. Si une vente est annulée ou remboursée, la récompense correspondante n'est pas remise ou sa valeur est reprise sur les commissions suivantes.",
  },
  {
    numero: "R3",
    titre: "Rémunération, pas cadeau",
    texte:
      "La récompense, en argent comme en nature, rémunère la prestation d'apport d'affaires de l'apporteur. Sa valeur figure sur l'autofacture du mois de sa remise, avec le traitement de TVA applicable à l'apporteur. Elle constitue pour l'apporteur une recette professionnelle à déclarer, qui entre dans ses seuils de franchise de TVA et de micro-entreprise. AXION IA SAS la déclare, le cas échéant, dans la déclaration annuelle des honoraires et commissions (DAS2).",
  },
  {
    numero: "R4",
    titre: "Choix d'un lot à son nom",
    texte:
      "L'apporteur peut demander, au lieu d'une prime en argent, qu'AXION IA SAS en règle le montant directement à un fournisseur pour un lot commandé à son nom. La prime est alors facturée et payée comme une prime en argent.",
  },
  {
    numero: "R5",
    titre: "Pas d'échange contre de l'argent",
    texte:
      "Une récompense en nature n'est ni échangeable contre de l'argent ni cessible. Si elle est indisponible, AXION IA SAS la remplace par un lot de valeur égale ou supérieure. Une récompense non utilisée avant sa date limite est perdue, sauf faute d'AXION IA SAS.",
  },
  {
    numero: "R6",
    titre: "Voyages",
    texte:
      "Les voyages sont des forfaits achetés auprès d'un opérateur de voyages immatriculé, qui en est l'organisateur et en assure l'exécution, les garanties et l'assistance. La fiche indique les personnes incluses (la part d'un accompagnant fait partie de la valeur de la récompense), les dates ou la période, et les frais non inclus (transferts, repas non prévus, assurances facultatives, taxes locales, dépenses personnelles). Les formalités (pièce d'identité, visa, santé) sont à la charge du voyageur. AXION IA SAS n'est pas l'organisateur du voyage.",
  },
  {
    numero: "R7",
    titre: "Boissons alcooliques",
    texte: "Aucune récompense ne comprend de boisson alcoolique.",
  },
  {
    numero: "R8",
    titre: "Gratuité, absence de hasard",
    texte:
      "La participation est gratuite et facultative. Les récompenses sont attribuées selon les seuls résultats de ventes, sans tirage au sort. En cas d'égalité pour un lot limité, le premier à atteindre le palier, horodatage de l'encaissement, l'emporte.",
  },
  {
    numero: "R9",
    titre: "Interdictions",
    texte:
      "Il est interdit de remettre tout ou partie d'une récompense à un client, à un salarié ou à un dirigeant d'un client, ou de la promettre pour obtenir une vente. Toute fraude (vente fictive, achat par soi-même ou par un proche) entraîne la perte de la récompense.",
  },
  {
    numero: "R10",
    titre: "Aucune obligation",
    texte:
      "Ne pas participer, ou ne pas atteindre un palier, n'a aucune conséquence sur le contrat d'apporteur, les commissions ou l'accès aux outils.",
  },
];
