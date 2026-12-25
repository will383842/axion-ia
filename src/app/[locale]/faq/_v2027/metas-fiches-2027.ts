/**
 * Titre et description propres à chaque fiche de la FAQ (audit GEO et SEO du 25/12/2026). Chaque texte est tiré de la
 * réponse de la fiche, sans fait ajouté. Bornes : titre servi de 45 à 62 caractères, marque comprise ; description de
 * 130 à 158 (au-delà, `buildProductMetadata` coupe). `titre` absent : la question elle-même tient dans les bornes.
 * Verrou : `tests/unit/refonte/geo-seo-utilitaires/`.
 */
export interface MetaFiche2027 {
  titre?: string;
  description: string;
}

export const METAS_FICHES_FAQ_2027: Readonly<Record<string, MetaFiche2027>> = {
  "geo-france": {
    description:
      "Oui : nos intervenants se déplacent dans vos locaux, partout en France, ou travaillent à distance. Les cinq offres sont accessibles sur tout le territoire.",
  },
  "geo-metropoles": {
    titre: "Intervenez-vous dans les métropoles ?",
    description:
      "Oui, dans toutes : Lyon, Marseille, Toulouse, Bordeaux, Lille, Nantes, Strasbourg et les autres villes françaises. Vous connaissez le montant avant de signer.",
  },
  "geo-tpe-rural": {
    titre: "IA en zone rurale : intervenez-vous ?",
    description:
      "Oui : artisans, commerçants, associations et collectivités sont accompagnés partout en France, zones rurales comprises, aux mêmes conditions tarifaires.",
  },
  "geo-distance-international": {
    description:
      "Oui : la session se tient en visioconférence sécurisée, avec partage d’écran. Contenu, durée et ateliers sont identiques à ceux du présentiel.",
  },
  "definition-axion-ia": {
    titre: "Qu’est-ce qu’Axion-IA.com, entreprise française de l’IA ?",
    description:
      "Axion-IA.com est une entreprise française de l’IA : des intervenants seniors travaillent sur vos outils, vos données et vos dossiers réels, en cinq offres.",
  },
  "les-3-modules-axion-ia": {
    description:
      "Cinq offres : la Journée IA, l’audit IA approfondi, les formations IA en entreprise, les automatisations et la mise en place de l’IA. Ce que fait chacune.",
  },
  "securite-donnees-ia": {
    description:
      "Non : vos données ne sont ni revendues, ni partagées à des fins publicitaires. Aucune donnée sensible ne part chez un tiers sans votre accord explicite.",
  },
  "outils-ia": {
    description:
      "Des modèles ouverts (Llama, Mistral) et propriétaires (GPT-4, Claude), choisis cas par cas et justifiés dans chaque devis : aucun lien imposé avec un éditeur.",
  },
  "no-code-position": {
    titre: "Utilisez-vous Zapier, Make ou du no-code ?",
    description:
      "Pas par défaut : Axion-IA.com livre du code directement dans vos systèmes. Vos données restent chez vous et le code vous appartient.",
  },
  facturation: {
    description:
      "Un devis détaillé, valable 30 jours, puis un règlement par virement à la commande. Au-delà d’un certain montant, un échelonnement peut figurer au devis.",
  },
  "comment-commencer": {
    titre: "Par où commencer avec l’IA en entreprise ?",
    description:
      "Par un premier échange gratuit, puis par la Journée IA : l’audit le matin, la formation l’après-midi, sur vos tâches, dans vos locaux.",
  },
  "delai-implementation": {
    titre: "Quel délai pour mettre en place l’IA ?",
    description:
      "Le délai dépend du périmètre. On travaille par étapes courtes, avec des démonstrations régulières : vous validez chacune, sans attendre le dernier jour.",
  },
  "ia-remplace-salaries": {
    description:
      "Non : l’IA automatise des tâches, pas des métiers. Elle prend en charge la saisie, le classement ou les comptes rendus, et libère du temps pour le reste.",
  },
  "competences-techniques": {
    titre: "Faut-il être technique pour utiliser l’IA ?",
    description:
      "Non, aucune compétence technique n’est demandée, sauf pour la formation destinée aux profils IT. Chaque notion est montrée en direct, puis pratiquée aussitôt.",
  },
  "roi-mesurer": {
    titre: "Comment mesurer le gain d’un projet IA ?",
    description:
      "On part du temps, jamais de l’argent : les heures passées sur les tâches répétitives, l’effectif concerné, puis une hypothèse d’adoption prudente.",
  },
  "pme-ia": {
    titre: "Comment l’IA aide-t-elle une PME au quotidien ?",
    description:
      "Rédaction d’e-mails et de propositions, comptes rendus de réunion, recherche d’informations, veille : les usages de l’IA qui rapportent le plus vite.",
  },
  "chatgpt-vs-claude": {
    titre: "ChatGPT ou Claude : quelle différence ?",
    description:
      "Deux assistants très proches au quotidien. ChatGPT est le plus répandu et le plus riche en fonctions ; Claude est réputé pour les documents longs.",
  },
  "audit-ia-definition": {
    description:
      "L’audit IA cartographie vos processus, repère ce que l’IA peut prendre en charge, chiffre chaque piste, puis livre un plan de mise en place par priorité.",
  },
  "equipes-operationnelles": {
    titre: "Formation IA : quand l’équipe est-elle prête ?",
    description:
      "Dès le lendemain : chaque notion est démontrée puis pratiquée sur les tâches réelles des participants, qui repartent avec ce qu’ils ont produit en séance.",
  },
  "secteurs-ia": {
    titre: "Quels secteurs sont concernés par l’IA ?",
    description:
      "Tous, car l’IA générative agit sur des tâches communes : écrire, chercher, résumer, classer, analyser. Dix secteurs ont leur page dédiée sur le site.",
  },
  "choisir-cabinet-ia": {
    description:
      "Quatre critères suffisent à trancher, dont le travail sur vos données réelles, un gain chiffré et mesurable, et la maîtrise de plusieurs modèles d’IA.",
  },
  "ia-on-premise": {
    titre: "L’IA sans le cloud, est-ce possible ?",
    description:
      "Oui, à trois niveaux : hébergement dans l’Union européenne, infrastructure dédiée, ou modèles ouverts installés chez vous, sans qu’aucune donnée n’en sorte.",
  },
  "ia-vs-automatisation": {
    titre: "IA ou automatisation : quelle différence ?",
    description:
      "L’automatisation classique applique des règles écrites à l’avance ; l’IA générative interprète une consigne en langage naturel et s’adapte aux variations.",
  },
  "presentiel-distance": {
    description:
      "Les deux, au choix, avec le même programme. Le format par défaut est le présentiel dans vos locaux, au plus près de vos outils et de vos documents.",
  },
  "heures-semaine-pme": {
    titre: "Combien d’heures l’IA libère-t-elle ?",
    description:
      "Cela dépend du poste : plus il comporte d’écrit et de recherche d’informations, plus il y a de temps à récupérer. Le gain vient de la pratique sur vos cas.",
  },
  "tpe-ia": {
    titre: "L’IA est-elle adaptée aux petites structures ?",
    description:
      "Oui, et c’est souvent simple : peu de validations, des décisions rapides. Le seul vrai prérequis est une tâche répétitive ou un agacement quotidien à traiter.",
  },
  "confidentialite-projet-ia": {
    titre: "Projet IA : comment protéger vos données ?",
    description:
      "Par un cadre posé avant la première ligne de code : un engagement de confidentialité écrit, puis des démonstrations sur des échantillons anonymisés.",
  },
  "accompagnement-post-implementation": {
    titre: "Que se passe-t-il après la mise en place ?",
    description:
      "Le code, les workflows et la documentation sont à vous, et tout continue de tourner sans nous. Un contrat de maintenance reste possible, en option, sur devis.",
  },
  "cout-projet-ia-pme": {
    description:
      "Seule la Journée IA a un prix fixe. Audit approfondi, formations, automatisations et mise en place sont sur devis, selon l’effectif et le périmètre.",
  },
  "rgpd-ia": {
    titre: "RGPD et projets IA : quelles obligations ?",
    description:
      "Les mêmes obligations que pour tout traitement : base légale, information des personnes, respect de leurs droits, durées de conservation, mesures de sécurité.",
  },
  "formation-ia-difference": {
    titre: "Formation IA générale ou sur vos tâches ?",
    description:
      "La différence tient à la matière travaillée. Ici, les participants arrivent avec leurs dossiers et leurs courriers, et repartent avec ce qu’ils ont produit.",
  },
  "site-web-augmente-ia": {
    titre: "Qu’est-ce qu’un site web avec IA ?",
    description:
      "C’est un site qui comprend, répond et agit, grâce à des fonctions d’IA : recherche sémantique, chatbot ancré sur vos contenus, recommandation de produits.",
  },
  "coaching-1-to-1-dirigeant": {
    titre: "À quoi sert le coaching IA d’un dirigeant ?",
    description:
      "À prendre de la hauteur sur l’IA sans y passer vos soirées : une journée en tête-à-tête, préparée sur votre secteur. Étudié au cas par cas, sur devis.",
  },
  "tarifs-publics-transparents": {
    description:
      "Seule la Journée IA a un prix fixe affiché. Les autres offres sont sur devis, après un échange, selon l’effectif, le périmètre et le format.",
  },
  "aides-subventions-ia": {
    titre: "Aides et subventions pour un projet IA ?",
    description:
      "Des dispositifs publics existent, nationaux ou régionaux, selon votre taille, votre secteur et votre région. Aucun n’est automatique.",
  },
  "budget-demarrer-ia": {
    titre: "Quel budget pour démarrer l’IA ?",
    description:
      "Le ticket d’entrée est celui d’une journée : la Journée IA, à prix fixe, précédée d’un premier échange gratuit. Les autres offres sont chiffrées sur devis.",
  },
  "duree-audit-ia": {
    description:
      "La durée d’un audit IA suit son niveau, ciblé ou stratégique : ce sont des missions, avec des entretiens planifiés au fil de l’eau, sans gel d’activité.",
  },
  "livrables-audit-ia": {
    description:
      "Cinq blocs : la cartographie de vos processus, les cas d’usage classés par priorité, le gain estimé de chacun, les outils recommandés et la feuille de route.",
  },
  "automatiser-taches-ia": {
    titre: "Quelles tâches confier à l’IA en entreprise ?",
    description:
      "Les tâches répétitives et prévisibles, fonction par fonction : service client, ventes, marketing, administratif, RH. Partez d’un irritant précis.",
  },
  "ia-integration-outils": {
    titre: "Comment brancher l’IA sur votre CRM ?",
    description:
      "Par API ou par connecteurs, sans rien remplacer : Salesforce, HubSpot, Sage, Cegid, Slack, Teams, Notion ou votre messagerie. Vos outils restent les vôtres.",
  },
  "agent-ia-definition": {
    titre: "Qu’est-ce qu’un agent IA en entreprise ?",
    description:
      "Un agent IA accomplit une tâche de bout en bout : il consulte vos données, utilise des outils, enchaîne les étapes et corrige sa trajectoire si l’une échoue.",
  },
  "agent-vs-chatbot": {
    titre: "Agent IA ou chatbot : quelle différence ?",
    description:
      "Un chatbot répond à une question, puis attend la suivante. Un agent IA part d’un objectif, cherche l’information dans vos systèmes et déclenche une action.",
  },
  "former-equipes-ia": {
    titre: "Comment faire monter vos équipes sur l’IA ?",
    description:
      "Par la pratique, sur vos propres cas, en commençant par un périmètre restreint : une demi-journée, puis une journée, puis deux pour les automatisations.",
  },
  "ia-generative-definition": {
    description:
      "L’IA générative produit du contenu nouveau (texte, code, images, synthèses) à partir d’une consigne en langage courant. Exemples : ChatGPT, Claude.",
  },
  "risques-ia-entreprise": {
    titre: "Risques de l’IA : comment les maîtriser ?",
    description:
      "Fuite de données, erreurs dites avec assurance, dépendance à un fournisseur, non-conformité : les quatre risques de l’IA en entreprise, et leurs garde-fous.",
  },
  "ia-hallucinations-fiabilite": {
    titre: "Comment éviter les erreurs de l’IA ?",
    description:
      "Une hallucination est une réponse fausse, dite avec aplomb. Elle vient du fonctionnement même des modèles : voici pourquoi, et comment s’en protéger.",
  },
  "ia-souveraine-europe": {
    description:
      "Une architecture où vous savez où sont vos données, qui les traite et sous quel droit : hébergement dans l’Union européenne ou modèles installés chez vous.",
  },
  "deroule-mission-axion": {
    description:
      "Un échange gratuit pour cerner le besoin, puis quatre étapes : identifier, auditer, mettre en place, mesurer. Chacune a son livrable et peut être la dernière.",
  },
  "ia-commerce-retail": {
    description:
      "Sur trois fronts : la relation client (questions, avis, fidélisation), le catalogue (descriptions produits) et le pilotage (ventes, saisonnalité, ruptures).",
  },
  "ia-restauration-hotellerie": {
    titre: "L’IA pour un restaurant ou un hôtel : utile ?",
    description:
      "Oui, et le gain se joue hors de la salle, sur les heures de bureau : les avis en ligne laissés sans réponse, ou le planning refait chaque dimanche soir.",
  },
  "ia-btp-construction": {
    titre: "Comment l’IA s’applique-t-elle au BTP ?",
    description:
      "Par le bureau, pas par le chantier : l’IA accélère le chiffrage, lit les CCTP, DPGF et dossiers d’appel d’offres, et en fait ressortir les points d’attention.",
  },
  "ia-immobilier": {
    titre: "Comment l’IA aide une agence immobilière ?",
    description:
      "L’IA rédige les annonces et les décline pour chaque portail, qualifie les demandes entrantes et répond aux questions courantes en dehors des heures d’agence.",
  },
  "ia-cabinet-comptable-conseil": {
    titre: "L’IA pour un cabinet comptable : utile ?",
    description:
      "Oui, beaucoup : classement des pièces justificatives, pré-saisie des écritures, aide au rapprochement bancaire et au lettrage, pièces manquantes réclamées.",
  },
  "ia-industrie-production": {
    titre: "Comment l’IA s’applique à l’industrie ?",
    description:
      "Par deux portes : la production (prévisions, contrôle qualité) et, plus rapide, la documentation technique rendue interrogeable pour vos techniciens.",
  },
  "ia-e-commerce": {
    description:
      "Trois leviers, selon votre catalogue et votre trafic, dont le contenu (fiches produits) et un assistant qui oriente vers la bonne référence.",
  },
  "automatiser-facturation-ia": {
    titre: "Peut-on confier la facturation à l’IA ?",
    description:
      "Oui, pour la partie répétitive : l’IA se branche sur vos outils actuels. La validation des montants, des taux et des mentions obligatoires reste humaine.",
  },
  "automatiser-service-client-ia": {
    titre: "Confier le service client à l’IA : comment ?",
    description:
      "En commençant par le premier niveau : l’IA répond aux questions récurrentes, oriente les demandes et rédige des brouillons que vos agents valident.",
  },
  "ia-gestion-documents": {
    description:
      "L’IA lit vos PDF, e-mails et contrats, les classe dans le bon dossier et répond à vos questions en citant le document source : trois usages, expliqués.",
  },
  "ia-reporting-analyse-donnees": {
    titre: "L’IA peut-elle préparer vos tableaux de bord ?",
    description:
      "Oui : l’IA rassemble les chiffres de vos ERP, CRM et tableurs, rédige des tableaux de bord commentés en langage clair et signale les écarts inhabituels.",
  },
  "chatgpt-copilot-gemini-choisir": {
    titre: "ChatGPT, Copilot, Gemini, Claude : lequel ?",
    description:
      "Aucun n’est le meilleur dans l’absolu : le choix dépend des usages de vos équipes, de votre suite bureautique et de vos contraintes de confidentialité.",
  },
  "ia-gratuite-vs-payante": {
    titre: "IA gratuite ou payante : que choisir ?",
    description:
      "Les versions gratuites suffisent pour découvrir. Pour un usage professionnel régulier, le vrai sujet est la confidentialité de vos échanges, pas la puissance.",
  },
  "ia-droit-auteur-contenu": {
    titre: "Contenu généré par IA : usage commercial ?",
    description:
      "Le plus souvent oui, selon les conditions de l’outil. Mais sans apport humain, un contenu généré n’est pas automatiquement protégé par le droit d’auteur.",
  },
  "ia-biais-objectivite": {
    titre: "L’IA est-elle objective ou biaisée ?",
    description:
      "Non, l’IA n’est pas objective : elle reprend les angles morts et les stéréotypes de ses données d’entraînement, sans le signaler. Ce qu’il faut savoir avant.",
  },
  "ia-donnees-entrainement-confidentialite": {
    description:
      "Cela dépend de l’offre : possible avec les formules gratuites, généralement exclu avec les offres professionnelles et les accès par API. À vérifier.",
  },
  "erreurs-eviter-projet-ia": {
    titre: "Projet IA : les cinq erreurs à éviter",
    description:
      "Tout automatiser d’un coup, choisir l’outil avant le besoin, négliger la confidentialité, déployer sans former, ne jamais mesurer : cinq erreurs à éviter.",
  },
  "qui-pilote-ia-entreprise": {
    description:
      "Trois rôles : la direction donne la vision et arbitre, un référent métier porte l’usage au quotidien, un accompagnement externe apporte le cadrage.",
  },
  "audit-ia-tpe-pme": {
    titre: "Quel audit IA pour une petite structure ?",
    description:
      "Cela dépend du périmètre, un service ou plusieurs. Dans tous les cas, vous repartez avec une feuille de route chiffrée, à la taille de votre structure.",
  },
  "audit-maturite-ia-entreprise": {
    titre: "Qu’est-ce qu’un audit de maturité IA ?",
    description:
      "L’évaluation de votre point de départ : outils d’IA déjà utilisés, niveau des équipes, qualité des données, processus automatisables et respect du RGPD.",
  },
  "cout-audit-ia-entreprise": {
    description:
      "Les audits IA sont sur devis. Le montant suit le périmètre réel : services cartographiés, entretiens de terrain, profondeur des livrables, volet gouvernance.",
  },
  "premier-diagnostic-ia": {
    description:
      "Il est gratuit, en visio ou par téléphone. Vous décrivez votre activité, ce qui vous prend du temps et vos objectifs ; la suite habituelle est la Journée IA.",
  },
  "formation-ia-entreprise": {
    titre: "Comment se passe une formation IA ?",
    description:
      "Toujours en intra, dans vos locaux ou à distance, pour un groupe de 2 à 15 personnes. Chaque notion est démontrée, puis pratiquée sur vos tâches réelles.",
  },
  "formation-chatgpt-claude-entreprise": {
    titre: "Formation ChatGPT ou Claude en entreprise ?",
    description:
      "Oui, sans se limiter à un seul éditeur : ChatGPT, Claude et Gemini sont pratiqués côte à côte, pour que chacun sache lequel choisir selon le besoin.",
  },
  "atelier-ia-equipe": {
    description:
      "Le format court du catalogue : une demi-journée de 4 heures, en intra, où un groupe de 2 à 15 personnes travaille avec l’IA sur ses propres tâches.",
  },
  "formation-ia-dirigeants": {
    titre: "Formation IA pour dirigeants et managers ?",
    description:
      "Oui : dirigeants et managers se forment sur leurs propres tâches, réunions, analyse, rédaction, veille. Le format courant est une journée en intra, en groupe.",
  },
  "implementation-ia-sur-mesure": {
    titre: "Qu’est-ce que l’IA sur mesure ?",
    description:
      "La conception et le déploiement d’une solution d’IA calée sur vos processus : agent métier, traitement documentaire, assistant interne, lien avec vos outils.",
  },
  "integration-ia-entreprise-concrete": {
    titre: "Comment mettre l’IA en place concrètement ?",
    description:
      "Par étapes, en commençant petit : un audit repère les cas d’usage, une première solution est déployée, les équipes sont formées, puis on mesure et on étend.",
  },
  "chatbot-ia-entreprise": {
    titre: "Créer un chatbot IA pour votre entreprise ?",
    description:
      "Oui, branché sur vos propres contenus : il répond à vos clients hors horaires ou aide vos équipes, et cite le document d’où vient chaque réponse.",
  },
  "automatisation-ia-workflow-metier": {
    titre: "Comment confier une tâche métier à l’IA ?",
    description:
      "On cartographie d’abord le flux réel : étapes, décisions, exceptions, temps passé. Puis on fixe les seuils où l’IA décide seule et ceux où elle vous consulte.",
  },
  "creation-site-web-augmente-ia": {
    titre: "Axion-IA.com crée-t-il des sites web avec IA ?",
    description:
      "Ce n’est pas une offre à part : quand votre projet d’IA passe par votre site, il relève de la mise en place de l’IA, sur devis, après un échange.",
  },
  "saas-application-ia-sur-mesure": {
    titre: "Développez-vous des applications IA ?",
    description:
      "Oui, avec l’IA au cœur du produit : agents capables d’agir, processus automatisés, recherche sémantique, analyse de données, génération de contenu.",
  },
  "site-internet-intelligent-definition": {
    titre: "Qu’est-ce qu’un site qui s’appuie sur l’IA ?",
    description:
      "Un site dont certaines fonctions sont assurées par l’IA, à partir de vos contenus : assistant qui cite ses sources, recherche en langage naturel.",
  },
  "integration-ia-site-existant": {
    titre: "Peut-on ajouter l’IA à un site existant ?",
    description:
      "Oui, dans la grande majorité des cas et sans refonte : l’IA se greffe par une API, un widget ou un plugin, sans toucher au design ni à la structure du site.",
  },
  "accompagnement-ia-individuel-dirigeant": {
    titre: "Un coaching IA individuel pour dirigeant ?",
    description:
      "Un accompagnement strictement individuel : une personne, un intervenant senior. Il s’étudie au cas par cas, sur devis, sur une journée ou deux.",
  },
  "mentorat-ia-dirigeant": {
    description:
      "Un format qui s’inscrit dans la durée : vous appliquez entre deux sessions, puis on repart de ce qui a tenu et de ce qui a coincé. Sur devis.",
  },
  "coaching-ia-cadres-managers": {
    titre: "Le coaching IA convient-il aux managers ?",
    description:
      "Oui, à n’importe quel poste : administratif, comptabilité, achats, RH, marketing, encadrement. On part de vos tâches réelles ; sur devis, après un échange.",
  },
  "coaching-ia-prise-en-main-outils": {
    titre: "Un coaching pour prendre en main l’IA ?",
    description:
      "Possible au cas par cas, sur devis : une journée en tête-à-tête, sur votre poste et vos dossiers, avec ChatGPT, Claude, Gemini et vos propres assistants.",
  },
};
