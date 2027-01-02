import { MOTS_RESEAU } from "@/features/apporteurs-reseau/mots-reseau";

/**
 * Textes visibles de « Mes entreprises » et de « Demandes reçues » dans le nouveau design (V10).
 * Un seul endroit. Aucune formule de pression (« encore », « plus que »), aucun point d'exclamation (les jours restants,
 * promis par le contrat, viennent de `textes-declaration.ts`). Les textes
 * de fond des demandes (ce que fait Axion-IA.com, à quelle heure) restent ceux de
 * `demandes/textes-demandes.ts`, réemployés tels quels.
 */
export const TEXTES_ENTREPRISES = {
  titre: "Mes entreprises",
  voirMaPage: "Voir ma page web",
  ecrire: "Écrire",
  commentCaMarche: "Comment ça marche",
  /**
   * « Comment ça marche ? » (audit I3). « Personne d'autre ne le voit » n'est pas écrit : l'équipe voit le nom
   * noté lors d'un effacement demandé par téléphone, et reçoit le carnet en fin de contrat.
   */
  modeDEmploi: {
    titre: "Comment ça marche ?",
    trouver: {
      geste: "Trouver",
      phrase: "je cherche une entreprise et je vois si elle est libre.",
    },
    carnet: { geste: "Mon carnet", phrase: "je note pour moi." },
    transmettre: {
      geste: "Transmettre",
      phrase: "je donne un contact à Axion-IA.com. Rien ne m'est réservé.",
    },
    declarer: {
      geste: "Déclarer",
      phrase: "je présente une entreprise, pour qu'elle me soit réservée.",
    },
  },
  etiquetteOnglets: "Dans cette rubrique",
  ongletDeclarations: "Mes déclarations",
  ongletDemandes: "Demandes reçues",
  ongletEchanges: "Mes échanges",

  declarer: "Déclarer une entreprise",
  declarerCette: "Déclarer cette entreprise",
  voirMesDeclarations: "Voir mes déclarations",
  etiquetteResume: "Résumé de mes entreprises",
  tuileSuivre: "À suivre en ce moment",
  tuileProtegees: "Réservées et protégées",
  tuileTerminees: "Terminées",
  voirToutes: "Voir toutes mes entreprises",
  filtreVide: "Aucune entreprise dans cette liste pour l'instant.",

  videPhrase: "Déclarez votre première entreprise",

  /** Décor des cartes : la phrase complète est toujours écrite à côté. */
  jours: (n: number) => (n > 1 ? "jours" : "jour"),
  expireeLe: "expirée le",
  termineeLe: "terminée le",
  siret: "SIRET",
  cheminTitre: "Le chemin d'une vente",
  etapes: {
    declaree: "Déclarée",
    rendez_vous: "Rendez-vous",
    payee: "Payée",
    versee: "Versée",
  },
  aucuneEntreprise: "aucune",
  dejaTraitees: "Déjà traitées",
  clientAppele: "Client appelé",
  axionSOccupe: "Axion-IA.com s'en occupe",
  /** En-tête de la feuille de calendrier d'une demande. */
  jusqua: "jusqu'à",

  /** Intertitres des groupes de cartes (les trois premiers sont aussi les tuiles de la bande de résumé). */
  groupeSuivre: "À suivre en ce moment",
  groupeProtegees: "Réservées et protégées",
  groupeTerminees: "Terminées",
  groupeIndisponibles: MOTS_RESEAU.nonDisponible,

  voirDetail: "Voir le détail",
  voirLienEtDetail: "Voir le lien de réservation et le détail",
  declareeLe: (date: string) => `Déclarée le ${date}`,
  commission: "Commission",
  commissionDue: (montant: string) => `Commission due ${montant} HT`,
  commissionVersee: (montant: string) => `Commission versée ${montant} HT`,
  commissionSuspendue: "Commission suspendue",
  /** Statuts sans montant : le statut en toutes lettres, jamais un chiffre. */
  commissionSansMontant: {
    annulee: "Commission annulée",
    a_qualifier: "Commission à qualifier",
    en_attente_vigilance: "Commission en attente de pièces",
    reprise: "Commission à déduire",
    retenue: "Commission retenue",
  } as Readonly<Record<string, string>>,

  feuilleTitre: "Déclarer une entreprise",
  /** Dans la feuille, la liste est cachée derrière : on nomme la rubrique, pas « ci-dessous ». */
  confirmationDeclaration:
    "Merci. Nous vérifions. La réponse s'affiche dans «\u00a0Mes entreprises\u00a0».",
  commentTitre: "Comment bien déclarer",
  commentAide: "Ouvrir l'aide",

  demandesTitre: "Demandes reçues",
  /** « À rappeler avant 14 h 05 » ou « À rappeler avant demain 10 h 05 » : une heure limite, jamais un décompte. */
  aRappelerAvant: (quand: string) => `À rappeler avant ${quand}`,
} as const;
