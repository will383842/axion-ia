/**
 * Textes SEO FR (V5b) des pages secteur : module SERVEUR uniquement.
 *
 * Séparé de `sectors.ts` exprès : celui-ci est importé par des composants
 * "use client" (ReportView, ReviewSubmissionForm) ; ces textes ne doivent pas
 * partir dans le JavaScript client (cliquet size-limit des pages publiques).
 * Ne l'importez jamais depuis un composant client.
 */
export interface SecteurSeo {
  readonly titreMeta: string;
  readonly descriptionMeta: string;
  readonly h1: string;
  readonly reponseDirecte: string;
}

export const SECTEURS_SEO: Readonly<Record<string, SecteurSeo>> = {
  comptabilite_finance: {
    titreMeta: "IA pour experts-comptables : moins de saisie · Axion-IA.com",
    descriptionMeta:
      "Vos collaborateurs valident au lieu de ressaisir. Pièces, rapprochements, relances : l’IA prépare, vous contrôlez. Pour experts-comptables et DAF.",
    h1: "L’IA pour les experts-comptables : moins de saisie, plus de conseil",
    reponseDirecte:
      "Chez un expert-comptable, beaucoup de temps part à ressaisir des données entre Excel, le logiciel comptable et les mails des clients. L’IA prend en charge l’extraction des pièces, le rapprochement bancaire et les relances : vos collaborateurs valident au lieu de saisir, et passent plus de temps à conseiller.",
  },
  btp_immobilier: {
    titreMeta: "IA pour le BTP : des devis plus vite · Axion-IA.com",
    descriptionMeta:
      "Vous décrivez le chantier, l’IA prépare la structure du devis, vous relisez et vous envoyez. Devis, avenants, comptes rendus : moins de paperasse le soir.",
    h1: "L’IA pour le BTP et l’immobilier : des devis qui partent plus vite",
    reponseDirecte:
      "Dans le bâtiment et l’immobilier, les devis, les avenants et les informations de chantier changent sans cesse. L’IA prépare la structure du devis à partir de votre description du chantier ; vous la relisez, l’ajustez et l’envoyez. Moins de temps sur les documents, plus de temps sur le terrain avec vos équipes.",
  },
  restauration_hotellerie: {
    titreMeta: "IA pour hôtels, restaurants : plannings, avis · Axion-IA.com",
    descriptionMeta:
      "Les plannings du dimanche soir et les avis Google en attente prennent du temps. Vous validez d’un clic ce que l’IA prépare. Pour hôtels et restaurants.",
    h1: "L’IA pour les hôtels et restaurants : plannings et avis sans le dimanche soir",
    reponseDirecte:
      "Dans un restaurant ou un hôtel, le planning de la semaine et les réponses aux avis en ligne se préparent souvent le soir, à la fin du service. L’IA aide à préparer le planning et rédige une réponse à chaque avis ; vous relisez et validez d’un clic. Vous gardez la main sur ce qui part.",
  },
  sante_medecine: {
    titreMeta: "IA pour la santé : moins d’administratif · Axion-IA.com",
    descriptionMeta:
      "Comptes rendus, courriers aux confrères : l’IA rédige et met en forme, le praticien relit et valide. Moins d’administratif, plus de temps pour les patients.",
    h1: "L’IA pour les professionnels de santé : moins d’administratif",
    reponseDirecte:
      "Les praticiens passent presque autant de temps sur l’administratif que sur leurs patients. L’IA transcrit un compte rendu dicté et le met au bon format ; le praticien le relit, le corrige et le valide. Vous gardez la main sur chaque document, du premier mot à l’envoi.",
  },
  juridique: {
    titreMeta: "IA pour avocats et notaires : moins de saisie · Axion-IA.com",
    descriptionMeta:
      "Retrouver le bon modèle d’acte, le pré-remplir, chercher de la jurisprudence : l’IA prépare, vous révisez. Plus de temps pour conseiller vos clients.",
    h1: "L’IA pour les avocats, notaires et juristes : moins de répétition",
    reponseDirecte:
      "Dans un office ou une direction juridique, les actes types sont dispersés et les recherches de jurisprudence prennent des heures. L’IA retrouve le modèle valide, le pré-remplit avec les données du dossier et l’affiche pour révision ; vous restez l’auteur de l’acte et vous gardez le temps de conseiller vos clients.",
  },
  commerce_retail: {
    titreMeta: "IA pour le commerce : réassort, fiches · Axion-IA.com",
    descriptionMeta:
      "Vous pilotez le réassort à l’instinct ? L’IA lit vos ventes et propose les quantités à recommander ; vous validez. Pour commerçants et e-commerçants.",
    h1: "L’IA pour les commerçants : un réassort et des fiches produit mieux tenus",
    reponseDirecte:
      "En magasin comme en ligne, on tombe en rupture sur les best-sellers et on garde du stock sur ce qui ne tourne pas. L’IA lit vos ventes, votre saisonnalité et vos délais fournisseurs, puis propose les quantités à recommander ; votre responsable achats valide ou ajuste en quelques clics.",
  },
  industrie_logistique: {
    titreMeta: "IA pour l’industrie : moins de ressaisie · Axion-IA.com",
    descriptionMeta:
      "Bons de commande en tous formats, historiques de pannes introuvables : l’IA extrait et retrouve, vos équipes contrôlent. Pour industriels et logisticiens.",
    h1: "L’IA pour l’industrie et la logistique : moins de ressaisie, des pannes retrouvées vite",
    reponseDirecte:
      "Dans l’industrie, les bons de commande arrivent dans tous les formats et l’équipe les ressaisit à la main, pendant que la maintenance cherche l’historique des pannes. L’IA extrait les données et les injecte dans votre ERP, ou retrouve les pannes similaires déjà traitées ; vos équipes valident les anomalies.",
  },
  artisanat_services: {
    titreMeta: "IA pour artisans : des devis qui partent vite · Axion-IA.com",
    descriptionMeta:
      "Vos devis partent vite, vos factures se relancent sans que vous y pensiez. L’IA prend l’administratif ; vous restez sur vos chantiers et avec vos clients.",
    h1: "L’IA pour les artisans et TPE de services : des devis qui partent vite",
    reponseDirecte:
      "Un artisan perd des contrats quand ses devis arrivent trop tard, et de la trésorerie quand ses relances partent au hasard. L’IA aide à préparer le devis et suit chaque facture envoyée, avec une relance courtoise puis ferme ; elle vous prévient seulement quand un client ne répond plus. Moins d’administratif le soir.",
  },
  rh_recrutement: {
    titreMeta: "IA pour recruter : moins d’administratif · Axion-IA.com",
    descriptionMeta:
      "Annonces, résumé des candidatures, refus, questions d’entretien : l’IA prépare, vous décidez. Les recruteurs passent plus de temps à recruter.",
    h1: "L’IA pour le recrutement et les RH : moins d’administratif, plus de recrutement",
    reponseDirecte:
      "Dans un service RH ou une société de recrutement, une grande part du temps part sur des tâches administratives : annonces, lecture des candidatures, courriers de refus, questions d’entretien. L’IA prépare chacune de ces tâches ; le recruteur relit et décide. Les équipes retrouvent du temps pour les candidats et les salariés.",
  },
  collectivites_public: {
    titreMeta: "IA pour les collectivités : moins de saisie · Axion-IA.com",
    descriptionMeta:
      "État civil, urbanisme, questions des administrés : l’IA contrôle les pièces et pré-remplit les dossiers, l’agent décide. Sans dégrader le service rendu.",
    h1: "L’IA pour les collectivités : des dossiers instruits avec moins de saisie",
    reponseDirecte:
      "Dans une collectivité, les agents recopient les mêmes informations d’un formulaire à l’autre et répondent aux mêmes questions des administrés. L’IA extrait les données du dossier déposé, contrôle les pièces obligatoires, signale les manques et pré-remplit les champs métier. L’agent vérifie et décide ; le service rendu n’est pas dégradé.",
  },
};
