// Exemples FICTIFS du dossier Spam : ce qu'on veut voir dans « Spam à vérifier », et ce qui n'est que compté.
export interface ExempleSpam {
  readonly subject: string;
  readonly summary?: string;
  readonly entetes?: Record<string, string>;
}

/** Des personnes qui demandent quelque chose : clients, prospects, partenaires, presse. */
export const PERSONNES: readonly ExempleSpam[] = [
  { subject: "Demande de devis", summary: "Bonjour, nous sommes 12 salariés." },
  { subject: "Formation IA pour notre équipe", summary: "Quelles dates en mars ?" },
  { subject: "Audit", summary: "Pouvez-vous auditer notre service client ?" },
  { subject: "Vos tarifs", summary: "Association de 8 personnes, merci de nous répondre." },
  { subject: "Prise de rendez-vous", summary: "Je suis disponible jeudi." },
  { subject: "Bonjour", summary: "Nous cherchons une formation pour la mairie." },
  { subject: "RDV la semaine prochaine ?", summary: "Suite au salon." },
  { subject: "Devis gratuit ?", summary: "Proposez-vous un premier échange sans frais ?" },
  { subject: "Formation", summary: "Accordez-vous une remise de 10 % aux associations ?" },
  { subject: "Partenariat local", summary: "Notre fédération souhaite vous rencontrer." },
  { subject: "Demande d'interview", summary: "Journaliste, je prépare un reportage." },
  { subject: "Intervention à notre assemblée", summary: "La presse sera présente." },
  { subject: "Formation : jusqu'à 80 % pris en charge par l'OPCO ?", summary: "Nous hésitons." },
  { subject: "Devis, -10 % possible ?", summary: "Pour notre association." },
];

/** Des personnes dont le message ne contient aucun mot reconnu : la règle ne peut pas les voir. */
export const PERSONNES_SANS_MOT_RECONNU: readonly ExempleSpam[] = [
  { subject: "Besoin d'aide", summary: "Nous voulons automatiser nos factures, rappelez-moi." },
  { subject: "Question sur votre offre", summary: "Combien coûte une journée chez nous ?" },
  { subject: "Contact", summary: "J'ai une petite entreprise et je voudrais vous parler." },
];

const DESABO = { "List-Unsubscribe": "<mailto:stop@exemple-fictif.fr>" };

/** Publicités et lettres qui emploient les mots de nos clients : rien de tout cela ne doit s'inscrire. */
export const PUBLICITES: readonly ExempleSpam[] = [
  { subject: "Nos formations du mois", entetes: DESABO },
  { subject: "Lettre d'information : tarifs 2027", entetes: { Precedence: "bulk" } },
  { subject: "Webinaire partenaires", entetes: { "List-Id": "<liste.exemple-fictif.fr>" } },
  { subject: "Communiqué de presse", entetes: DESABO },
  { subject: "Votre audit offert", entetes: { "Auto-Submitted": "auto-generated" } },
  { subject: "-50 % sur toutes les formations", summary: "Cette semaine seulement." },
  { subject: "Formations jusqu'à 70% de remise", summary: "Profitez-en." },
  { subject: "Offre exclusive : audit SEO", summary: "Réservée à votre domaine." },
  { subject: "Offre limitée sur nos tarifs", summary: "Dernières heures." },
  {
    subject: "Vente flash formation",
    summary: "Pour ne plus recevoir nos offres, cliquez ici pour vous désabonner.",
  },
  { subject: "New rates for your audit", summary: "Unsubscribe at any time. Devis en ligne." },
  { subject: "Devis mutuelle", summary: "Se désabonner de cette liste." },
];

/** Démarchage et arnaques sans aucune marque de publicité : indiscernables d'une personne. */
export const DEMARCHAGES: readonly ExempleSpam[] = [
  { subject: "Devenez notre partenaire", summary: "Revendez nos solutions dès aujourd'hui." },
  { subject: "Rendez-vous de 15 minutes ?", summary: "Je peux doubler vos prospects." },
  { subject: "Audit gratuit de votre site", summary: "J'ai relevé des erreurs sur vos pages." },
  { subject: "Devis en attente de paiement", summary: "Ouvrez le document joint." },
  { subject: "Rédaction d'articles sponsorisés", summary: "Nos tarifs pour votre blog." },
  { subject: "Gagnez un lot", summary: "Vous avez été tiré au sort." },
  { subject: "Votre colis est bloqué", summary: "Réglez les frais de livraison." },
  { subject: "Héritage", summary: "Un notaire vous cherche." },
];
