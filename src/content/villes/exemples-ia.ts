/**
 * Exemples concrets d'usage de l'IA, propres à chaque ville du lot pilote.
 *
 * Chaque texte décrit UN usage pour une entreprise d'un secteur présent dans
 * les données économiques de la ville (`economic-data/<slug>.ts`). Aucun
 * chiffre, aucun pourcentage, aucune promesse de résultat : seulement une
 * tâche et la relecture humaine qui l'accompagne.
 *
 * Clé = slug de la ville. Consommé par la porte de qualité des villes.
 */

export const EXEMPLES_IA_VILLES: Readonly<Record<string, string>> = {
  paris:
    "Dans une société de gestion parisienne, les notes d'analystes sont résumées par l'IA, qui signale aussi les clauses sensibles des contrats de financement. La synthèse sert de support : chaque conclusion est vérifiée dans les documents d'origine.",
  marseille:
    "Chez un transitaire marseillais, l'IA lit les connaissements et les documents douaniers d'une expédition. L'agent reçoit ensuite un résumé des pièces reçues, des informations manquantes et des points à contrôler avant l'envoi du dossier au client.",
  lyon: "Dans une biotech lyonnaise, les comptes rendus d'essais sont synthétisés par l'IA, qui repère les écarts entre le protocole et les résultats observés. Les chercheurs relisent la note, corrigent les formulations et gardent la main sur toute interprétation scientifique.",
  toulouse:
    "Chez un sous-traitant aéronautique toulousain, une panne décrite en langage courant peut être rapprochée par l'IA de la procédure correspondante dans les manuels de maintenance. Le technicien contrôle la référence et la version du document avant d'intervenir.",
  nice: "Un hôtel indépendant niçois fait rédiger par l'IA ses réponses multilingues aux demandes de clients, puis résume les avis de la semaine par thème. Le responsable ajuste le ton et vérifie chaque information avant publication.",
  nantes:
    "Pour une agence d'architecture nantaise, l'IA résume les comptes rendus de chantier et les remarques des bureaux d'études. L'architecte retrouve un relevé des points à trancher, valide les décisions et les transmet à l'équipe.",
  montpellier:
    "Dans une jeune entreprise montpelliéraine de santé numérique, les demandes du service client sont classées par l'IA. Un conseiller s'appuie sur une réponse proposée à partir de la base de connaissances, la relit et l'adapte avant envoi.",
  strasbourg:
    "Un cabinet strasbourgeois spécialisé en droit européen demande à l'IA de comparer plusieurs versions d'un texte réglementaire et de relever les passages modifiés. Le juriste vérifie les références et rédige lui-même l'avis final.",
  bordeaux:
    "Une maison de négoce bordelaise fait rédiger par l'IA ses fiches produits et traduire les mentions d'étiquetage pour ses marchés étrangers. Le responsable commercial relit les textes et valide les informations réglementaires.",
  lille:
    "Chez un distributeur lillois, l'IA enrichit les fiches de nombreuses références à partir des factures fournisseurs et des descriptions techniques. Un acheteur contrôle les attributs essentiels avant la mise en ligne du catalogue.",
  rennes:
    "Une PME rennaise du numérique s'appuie sur l'IA pour résumer les alertes de sécurité et préparer un compte rendu d'incident lisible par les équipes non techniques. L'ingénieur vérifie les journaux et complète l'analyse avant diffusion.",
  toulon:
    "Un sous-traitant de la construction navale toulonnaise fait extraire par l'IA les exigences d'un cahier des charges, puis les rapproche des procédures internes. Le responsable qualité valide la correspondance avant de lancer la production.",
  reims:
    "Une maison de champagne rémoise consigne avec l'IA ses observations de vignoble, formalisées en fiches par parcelle. Le vigneron retrouve ensuite l'historique d'une cuvée, relit les notes et décide des travaux à engager.",
  "saint-etienne":
    "Dans une PME stéphanoise de mécanique de précision, l'IA rédige les gammes de contrôle et synthétise les non-conformités relevées en atelier. L'opérateur vérifie les cotes et signe le dossier de fabrication.",
  "le-havre":
    "Un cabinet de courtage maritime havrais fait lire par l'IA les conditions de transport et les réserves portées sur les documents de livraison. Le gestionnaire vérifie les pièces, prépare une note de litige et engage la démarche auprès de l'assureur.",
  villeurbanne:
    "Une société villeurbannaise d'édition logicielle transforme avec l'IA ses tickets de support en articles de documentation et repère les questions récurrentes. L'équipe produit relit chaque fiche avant sa publication en ligne.",
  dijon:
    "Une entreprise agroalimentaire dijonnaise demande à l'IA de synthétiser les résultats de contrôles qualité et de préparer les fiches de traçabilité d'un lot. La responsable qualité vérifie les données avant de valider la libération du produit.",
  angers:
    "Un semencier angevin rédige avec l'IA les fiches descriptives de ses variétés à partir des observations de terrain et des comptes rendus d'essais. L'ingénieur vérifie les caractéristiques avant l'inscription au catalogue.",
  nimes:
    "Une entreprise nîmoise du bâtiment fait préparer par l'IA ses devis à partir de métrés et de descriptions de travaux, puis générer le planning prévisionnel du chantier. Le conducteur de travaux contrôle les quantités et ajuste les postes avant l'envoi.",
  "aix-en-provence":
    "Un bureau d'études aixois spécialisé en énergie confie à l'IA la synthèse des normes applicables et la préparation des réponses aux appels d'offres. L'ingénieur vérifie les références techniques et valide les engagements pris.",
  "saint-denis":
    "Une société de production installée à Saint-Denis utilise l'IA pour dépouiller les scénarios et repérer les scènes nécessitant des autorisations de tournage. La scripte relit le relevé et transmet les demandes aux équipes.",
  "clermont-ferrand":
    "Un industriel clermontois demande à l'IA de classer les rapports d'intervention de maintenance et de retrouver les pannes déjà traitées sur une ligne. Le technicien confirme le diagnostic sur place avant toute réparation.",
  "le-mans":
    "Un courtier en assurance manceau s'appuie sur l'IA pour résumer les déclarations de sinistres et préparer les courriers de suivi destinés aux clients. Le gestionnaire vérifie les pièces et valide chaque réponse avant envoi.",
  brest:
    "Une PME brestoise de technologies marines emploie l'IA pour résumer les rapports de campagne en mer et relever les mesures à comparer d'une mission à l'autre. L'ingénieur contrôle les séries de données avant de publier la synthèse.",
  tours:
    "Une agence tourangelle de tourisme réceptif compose avec l'IA des itinéraires de visite à partir des demandes de groupes et des disponibilités des guides. La responsable ajuste le programme et vérifie les horaires avant confirmation.",
  amiens:
    "Une PME amiénoise de la bioéconomie confie à l'IA la synthèse des études techniques et la préparation des dossiers d'appels à projets. Le responsable vérifie les sources et complète les éléments financiers avant le dépôt.",
  annecy:
    "Un studio d'animation annécien utilise l'IA pour résumer les points de production d'une séquence et repérer les plans dont les validations manquent. Le chef de projet relit la liste et relance les bonnes personnes avant la revue.",
  limoges:
    "Une manufacture de porcelaine limougeaude emploie l'IA pour rédiger les descriptifs de ses collections et retrouver l'historique d'un modèle dans ses archives. La responsable éditoriale vérifie les références avant la publication du catalogue.",
  metz: "Un équipementier automobile messin demande à l'IA de synthétiser les retours d'atelier et de rapprocher les défauts observés des gammes de contrôle existantes. Le responsable qualité valide les actions correctives avant leur diffusion.",
  perpignan:
    "Une conserverie perpignanaise confie à l'IA la préparation des dossiers de traçabilité et la rédaction des fiches de contrôle d'un lot. La responsable qualité vérifie les relevés et signe la libération avant expédition.",
  "boulogne-billancourt":
    "Une société de production audiovisuelle de Boulogne-Billancourt utilise l'IA pour transcrire les rushes et repérer les séquences correspondant à un thème demandé. La monteuse vérifie les extraits et valide le montage final.",
  besancon:
    "Une PME horlogère bisontine emploie l'IA pour résumer les rapports de contrôle et préparer les dossiers de certification d'un mouvement. L'horloger vérifie les mesures et valide les pièces avant l'assemblage.",
  rouen:
    "Un prestataire logistique rouennais confie à l'IA la lecture des documents d'expédition et la préparation des instructions de chargement. L'exploitant vérifie les quantités et les mentions de sécurité avant le départ du camion.",
  orleans:
    "Un cabinet orléanais de recrutement utilise l'IA pour classer les candidatures reçues et préparer une synthèse des entretiens téléphoniques. Le consultant relit chaque profil et vérifie les informations avant de transmettre une sélection.",
  montreuil:
    "Un studio de jeu vidéo montreuillois emploie l'IA pour regrouper les rapports de test par fonctionnalité et repérer les bugs décrits de façon similaire. Le testeur confirme chaque anomalie avant son entrée dans le suivi.",
  caen: "Un haras caennais confie à l'IA la rédaction des fiches de suivi de chaque cheval à partir des notes du palefrenier et des comptes rendus vétérinaires. Le responsable relit les informations et planifie les soins.",
  argenteuil:
    "Une entreprise argenteuillaise du second œuvre utilise l'IA pour rédiger les comptes rendus de réunion de chantier et suivre les réserves signalées par le maître d'ouvrage. Le conducteur vérifie chaque point et met à jour le planning.",
  mulhouse:
    "Un industriel mulhousien du textile technique demande à l'IA de résumer les résultats de tests et de préparer les fiches de conformité destinées aux clients. L'ingénieur vérifie les valeurs et valide le dossier avant livraison.",
  nancy:
    "Une PME industrielle nancéienne emploie l'IA pour résumer les publications techniques utiles à un nouveau procédé et préparer une note de veille pour l'équipe. L'ingénieur vérifie les sources et complète l'analyse avant diffusion.",
};
