// FICHIER GÉNÉRÉ, ne pas éditer : `pnpm contenu:plan-365` (scripts/contenu/plan-365-vers-ts.mjs).
// Source : docs/contenu/plan-editorial-365.csv. Worker uniquement (jamais importé côté client).
import type { SujetPlan365 } from "./types";

export const PLAN_365: ReadonlyArray<SujetPlan365> = [
  {
    "n": 1,
    "jourCible": "2026-12-01",
    "id": "E01",
    "question": "Dans une PME de vingt personnes, à quoi ressemble une semaine de travail avec l'IA ?",
    "motCle": "travailler avec l'IA dans une PME",
    "intention": "information",
    "modele": "guide-pilier",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Une semaine décrite poste par poste (accueil, devis, comptabilité, direction), avec pour chaque usage le temps de relecture qu'il demande et aucun gain non sourcé.",
    "longueurCible": 2200,
    "liensInternes": [
      "/journee-ia",
      "/implementation/par-fonction",
      "/glossaire/assistant-ia"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (DGE)",
      "CNIL, fiches « Utiliser l'IA générative dans les TPE et PME » (2025)"
    ]
  },
  {
    "n": 2,
    "jourCible": "2026-12-02",
    "id": "E02",
    "question": "Avec cinq salariés, l'IA vaut-elle vraiment le coup pour moi ?",
    "motCle": "IA pour une entreprise de moins de 10 salariés",
    "intention": "décision",
    "modele": "analyse",
    "cta": "journee-ia",
    "cible": "TPE",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Faire le calcul avec ses propres heures : trois tâches, leur temps par semaine et le coût d'une heure, avant de regarder le moindre outil.",
    "longueurCible": 1300,
    "liensInternes": [
      "/journee-ia",
      "/audit/tpe-1-jour",
      "/simulateur"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (DGE), résultats par taille d'entreprise"
    ]
  },
  {
    "n": 3,
    "jourCible": "2026-12-03",
    "id": "E09",
    "question": "Quelles tâches de dirigeant puis-je confier à l'IA dès cette semaine ?",
    "motCle": "tâches du dirigeant confiées à l'IA",
    "intention": "information",
    "modele": "selection",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "Huit tâches de dirigeant, classées de la plus sûre à la plus délicate, avec pour chacune ce qu'on garde soi-même.",
    "longueurCible": 1600,
    "liensInternes": [
      "/interventions/dirigeants",
      "/un-a-un",
      "/glossaire/assistant-ia"
    ]
  },
  {
    "n": 4,
    "jourCible": "2026-12-04",
    "id": "E04",
    "question": "Peut-on enfin arrêter de saisir les notes de frais à la main ?",
    "motCle": "automatiser les notes de frais",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Photo du ticket, lecture automatique, contrôle humain des cas limites : ce qui s'automatise vraiment et les justificatifs qu'il faut garder.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/processus",
      "/glossaire/ocr",
      "/implementation/par-fonction/administratif"
    ],
    "sourcesOfficielles": [
      "URSSAF, frais professionnels (justificatifs)",
      "impots.gouv.fr, conservation des pièces justificatives"
    ]
  },
  {
    "n": 5,
    "jourCible": "2026-12-05",
    "id": "E11",
    "question": "Faut-il changer nos ordinateurs pour utiliser l'IA ?",
    "motCle": "matériel nécessaire pour utiliser l'IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Les usages en ligne ne demandent qu'un navigateur à jour ; on liste les rares cas (IA installée en local, vidéo) où le matériel compte.",
    "longueurCible": 900,
    "liensInternes": [
      "/stack-ia",
      "/glossaire/inference",
      "/glossaire/on-premise-ai"
    ]
  },
  {
    "n": 6,
    "jourCible": "2026-12-06",
    "id": "C035",
    "question": "Planning des équipes et absences : l'IA peut-elle construire un planning plus juste et plus vite ?",
    "motCle": "planning des équipes avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "L'IA propose, le responsable arbitre : comment lui donner les contraintes, et pourquoi le dernier mot doit rester humain.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/ressources-humaines",
      "/implementation/processus"
    ],
    "sourcesOfficielles": [
      "Code du travail (durées et repos) — Légifrance"
    ]
  },
  {
    "n": 7,
    "jourCible": "2026-12-07",
    "id": "C083",
    "question": "Sauvegardes, accès, mots de passe : quelles bases de sécurité avant de déployer l'IA ?",
    "motCle": "sécurité informatique avant l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "L'IA amplifie l'existant : si les accès sont en désordre, elle les rend plus visibles. La liste minimale avant de commencer.",
    "longueurCible": 1350,
    "liensInternes": [
      "/stack-ia",
      "/glossaire/gouvernance-ia"
    ],
    "sourcesOfficielles": [
      "Cybermalveillance.gouv.fr (mémento TPE et PME 2026)",
      "ANSSI, guide d'hygiène informatique"
    ]
  },
  {
    "n": 8,
    "jourCible": "2026-12-08",
    "id": "E06",
    "question": "Combien de temps faut-il à un salarié pour être à l'aise avec l'IA ?",
    "motCle": "temps d'apprentissage de l'IA pour un salarié",
    "intention": "information",
    "modele": "faq",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Pas de durée universelle : les paliers que l'on peut observer (premier usage, usage quotidien, usage autonome) et ce qui les accélère, sans chiffre inventé.",
    "longueurCible": 1000,
    "liensInternes": [
      "/formations/entreprise",
      "/glossaire/prompt",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689, art. 4 (maîtrise de l'IA)"
    ]
  },
  {
    "n": 9,
    "jourCible": "2026-12-09",
    "id": "C053",
    "question": "Répondre à un appel d'offres public avec l'aide de l'IA : est-ce permis, et où sont les pièges ?",
    "motCle": "répondre à un appel d'offres avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Les acheteurs repèrent les mémoires génériques : l'IA sert à vérifier la conformité au règlement de consultation et à structurer, pas à inventer les références.",
    "longueurCible": 1600,
    "liensInternes": [
      "/implementation/documents",
      "/glossaire/hallucination",
      "/implementation/par-fonction/ventes-prospection"
    ],
    "sourcesOfficielles": [
      "Code de la commande publique (Légifrance)",
      "règlement de consultation du marché"
    ]
  },
  {
    "n": 10,
    "jourCible": "2026-12-10",
    "id": "C005",
    "question": "Combien d'heures par semaine l'IA peut-elle vraiment faire gagner à une PME ? Ce que disent les chiffres sérieux",
    "motCle": "gain de temps IA PME chiffres",
    "intention": "information",
    "modele": "chiffres",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": true,
    "angle": "Distinguer le gain ressenti (enquêtes déclaratives) du gain mesuré, et dire pourquoi la différence compte pour un budget.",
    "longueurCible": 1300,
    "liensInternes": [
      "/roi",
      "/observatoire-ia",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (DGE)",
      "INSEE Première n° 2120 (enquête TIC 2025)",
      "Bpifrance Le Lab (juin 2025)"
    ]
  },
  {
    "n": 11,
    "jourCible": "2026-12-11",
    "id": "C341",
    "question": "Je tape mes devis le soir après les visites : l'IA peut-elle m'en préparer un premier jet à partir de mes notes vocales ?",
    "motCle": "devis artisan avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "De la note dictée sur le chantier au brouillon de devis : l'IA met en forme les postes, l'artisan garde la main sur les métrés et les prix, jamais l'inverse.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/par-fonction/metier-production",
      "/glossaire/transcription",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "DGE, fiches pratiques IA pour les artisans",
      "CAPEB"
    ]
  },
  {
    "n": 12,
    "jourCible": "2026-12-12",
    "id": "C176",
    "question": "Comment rédiger une charte d'utilisation de l'IA pour mes salariés ?",
    "motCle": "rédiger une charte IA",
    "intention": "information",
    "modele": "guide-pilier",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "La charte rubrique par rubrique, avec des règles écrites en langage de salarié et son lien au règlement intérieur.",
    "longueurCible": 2200,
    "liensInternes": [
      "/glossaire/charte-ia",
      "/glossaire/shadow-ai",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "CNIL, fiches « Utiliser l'IA générative dans les TPE et PME » (mars 2025)",
      "Code du travail art. L1321-1 et s. (règlement intérieur)"
    ]
  },
  {
    "n": 13,
    "jourCible": "2026-12-13",
    "id": "C361",
    "question": "Comment répondre aux demandes de retour et de remboursement plus vite sans dire de bêtise sur les droits du client ?",
    "motCle": "réponses aux retours clients e-commerce",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "commerce_retail",
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Des réponses types validées une fois à partir des textes officiels, que l'IA adapte au cas ; elle ne tranche jamais seule un litige.",
    "longueurCible": 1250,
    "liensInternes": [
      "/implementation/par-fonction/service-client",
      "/glossaire/human-in-the-loop"
    ],
    "sourcesOfficielles": [
      "service-public.fr, droit de rétractation pour un achat à distance"
    ]
  },
  {
    "n": 14,
    "jourCible": "2026-12-14",
    "id": "E22",
    "question": "Peut-on répondre aux avis Google avec l'IA sans paraître automatique ?",
    "motCle": "répondre aux avis clients avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": null,
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "L'IA propose un brouillon à partir du détail de l'avis, le dirigeant ajoute le fait précis que seul lui connaît : c'est ce qui évite le ton automatique.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/service-client",
      "/glossaire/ia-generative",
      "/visibilite-entreprise"
    ],
    "sourcesOfficielles": [
      "DGCCRF, avis en ligne (Code de la consommation, art. L111-7-2)"
    ]
  },
  {
    "n": 15,
    "jourCible": "2026-12-15",
    "id": "E23",
    "question": "Mes fichiers sont en désordre : est-ce que ça bloque l'IA ?",
    "motCle": "données en désordre et IA",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Le désordre bloque certains usages (recherche dans les documents, tableaux de bord) et pas d'autres (rédaction) : par quoi commencer sans tout ranger d'abord.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/structuration",
      "/glossaire/rag",
      "/glossaire/base-de-connaissances"
    ]
  },
  {
    "n": 16,
    "jourCible": "2026-12-16",
    "id": "C174",
    "question": "L'IA connaît-elle l'actualité et les dernières règles en vigueur ?",
    "motCle": "IA date des connaissances",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "La date limite des connaissances, la recherche web, et comment savoir d'où vient une réponse.",
    "longueurCible": 900,
    "liensInternes": [
      "/glossaire/llm",
      "/glossaire/rag",
      "/glossaire/hallucination"
    ]
  },
  {
    "n": 17,
    "jourCible": "2026-12-17",
    "id": "E10",
    "question": "Peut-on rédiger nos annonces immobilières avec l'IA sans qu'elles se ressemblent toutes ?",
    "motCle": "annonces immobilières rédigées avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Donner à l'IA ce que l'agent a vu sur place (lumière, quartier, défauts assumés) et garder les mentions obligatoires sous contrôle humain.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/documents",
      "/glossaire/ia-generative",
      "/implementation/par-fonction/marketing-communication"
    ],
    "sourcesOfficielles": [
      "Arrêté du 10 janvier 2017 relatif à l'information des consommateurs par les professionnels de l'immobilier (Légifrance)",
      "DGCCRF"
    ]
  },
  {
    "n": 18,
    "jourCible": "2026-12-18",
    "id": "C483",
    "question": "Psychologue : puis-je utiliser l'IA pour mes notes de séance ?",
    "motCle": "notes de séance psychologue et IA",
    "intention": "décision",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "sante_medecine",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Le secret pèse personnellement sur le praticien : ce qui ne doit jamais entrer dans un outil grand public, et les questions à poser à un outil spécialisé.",
    "longueurCible": 1100,
    "liensInternes": [
      "/glossaire/donnee-personnelle",
      "/glossaire/on-premise-ai",
      "/rgpd"
    ],
    "sourcesOfficielles": [
      "Code pénal, art. 226-13",
      "code de déontologie des psychologues",
      "CNIL"
    ]
  },
  {
    "n": 19,
    "jourCible": "2026-12-19",
    "id": "C402",
    "question": "Nos machines intègrent de l'IA : l'AI Act nous classe-t-il en haut risque ?",
    "motCle": "AI Act et machines industrielles",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Expliquer le lien entre l'AI Act et la réglementation des produits (annexe I), les cas concernés, et renvoyer au texte et aux organismes notifiés plutôt que trancher.",
    "longueurCible": 1400,
    "liensInternes": [
      "/glossaire/systeme-ia-haut-risque",
      "/glossaire/ai-act"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689, art. 6 et annexe I",
      "règlement (UE) 2023/1230 relatif aux machines"
    ]
  },
  {
    "n": 20,
    "jourCible": "2026-12-20",
    "id": "E18",
    "question": "Peut-on préparer nos fiches techniques de cuisine avec l'IA sans perdre la main ?",
    "motCle": "fiches techniques de restaurant avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "restauration_hotellerie",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "La recette reste celle du chef : l'IA met en forme, calcule grammages et coût portion à partir des données fournies, et chaque chiffre est revérifié.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/par-fonction/metier-production",
      "/glossaire/hallucination",
      "/implementation/documents"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) n° 1169/2011 (INCO), information sur les allergènes"
    ]
  },
  {
    "n": 21,
    "jourCible": "2026-12-21",
    "id": "C418",
    "question": "Optimiser mes tournées : un logiciel d'optimisation ou mon exploitant, qui a raison ?",
    "motCle": "optimisation des tournées",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "L'outil propose, l'exploitant ajuste : comparer selon la qualité des adresses, les contraintes clients et la stabilité des tournées.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/agents",
      "/implementation/par-fonction/metier-production"
    ],
    "sourcesOfficielles": [
      "DGE, guide IA (mars 2026)"
    ]
  },
  {
    "n": 22,
    "jourCible": "2026-12-22",
    "id": "E15",
    "question": "Un document préparé avec l'IA part avec une erreur : qui en répond, l'entreprise, le salarié ou l'outil ?",
    "motCle": "responsabilité en cas d'erreur de l'IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "juridique",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Expliqué sans conseil juridique : l'outil n'est pas une personne, l'entreprise reste l'émetteur du document ; la relecture et les règles internes comme parade.",
    "longueurCible": 1100,
    "liensInternes": [
      "/glossaire/hallucination",
      "/glossaire/human-in-the-loop",
      "/glossaire/charte-ia"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689, art. 26 (obligations des déployeurs)",
      "Code civil, art. 1242 (Légifrance)"
    ]
  },
  {
    "n": 23,
    "jourCible": "2026-12-23",
    "id": "C410",
    "question": "Dossiers de compétences des consultants : l'IA peut-elle les mettre à jour pour chaque appel d'offres ?",
    "motCle": "dossier de compétences consultant",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "artisanat_services",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Adapter le dossier au besoin du client sans enjoliver une expérience, informer les consultants, et ne transmettre que ce qui est nécessaire.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/donnee-personnelle",
      "/glossaire/pii-detection"
    ],
    "sourcesOfficielles": [
      "CNIL, données des salariés"
    ]
  },
  {
    "n": 24,
    "jourCible": "2026-12-24",
    "id": "C291",
    "question": "Les TPE utilisent-elles moins l'IA que les PME ? Les chiffres par taille d'entreprise",
    "motCle": "IA par taille d'entreprise",
    "intention": "information",
    "modele": "chiffres",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": true,
    "angle": "Lire la progression de 36 % (1-4 salariés) à 62 % (50-249) en 2026 et l'évolution 2024-2026, sans en tirer de promesse.",
    "longueurCible": 1150,
    "liensInternes": [
      "/observatoire-ia",
      "/audit/tpe-1-jour",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026) (rapport p. 53-54)"
    ]
  },
  {
    "n": 25,
    "jourCible": "2026-12-25",
    "id": "C070",
    "question": "Gestion des achats : l'IA peut-elle repérer quand je paie trop cher un fournisseur ?",
    "motCle": "maîtriser ses achats avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Partir de l'export comptable des douze derniers mois : l'IA classe et compare, l'acheteur négocie.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/administratif",
      "/implementation/par-fonction/donnees-pilotage"
    ]
  },
  {
    "n": 26,
    "jourCible": "2026-12-26",
    "id": "E12",
    "question": "Un assistant IA polyvalent ou un outil d'IA propre à notre métier : que choisir ?",
    "motCle": "assistant IA polyvalent ou outil d'IA de son métier",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Le polyvalent couvre vite beaucoup de tâches, l'outil métier en couvre peu mais profondément : comment choisir selon ses trois tâches principales.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/integrations",
      "/comparaisons/cabinet-ia-vs-saas-generique",
      "/stack-ia"
    ]
  },
  {
    "n": 27,
    "jourCible": "2026-12-27",
    "id": "C379",
    "question": "Je facture au temps passé : l'IA peut-elle reconstituer mes feuilles de temps sans me fliquer ?",
    "motCle": "feuilles de temps avec l'IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Proposer une feuille de temps à partir de l'agenda et des dossiers ouverts, que le professionnel corrige ; et ce que ça implique pour les collaborateurs (information, CSE le cas échéant).",
    "longueurCible": 1000,
    "liensInternes": [
      "/implementation/par-fonction/administratif",
      "/implementation/integrations"
    ],
    "sourcesOfficielles": [
      "CNIL, surveillance des salariés"
    ]
  },
  {
    "n": 28,
    "jourCible": "2026-12-28",
    "id": "C443",
    "question": "Les dossiers de subvention nous épuisent : l'IA peut-elle nous aider à les écrire sans tout uniformiser ?",
    "motCle": "demande de subvention avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "collectivites_public",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Une base de textes propres à l'association (projet, chiffres réels, bilans), adaptée par l'IA à chaque financeur ; rien n'est inventé, tout chiffre vient du bilan.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/documents",
      "/glossaire/base-de-connaissances",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "service-public.fr / associations.gouv.fr, demande de subvention (Cerfa n° 12156)"
    ]
  },
  {
    "n": 29,
    "jourCible": "2026-12-29",
    "id": "C014",
    "question": "Un salarié refuse d'utiliser l'IA : je peux l'y obliger ?",
    "motCle": "salarié qui refuse l'IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Avant la question du droit, celle du pourquoi : peur, surcharge ou mauvaise expérience, chacune appelle une réponse différente.",
    "longueurCible": 1100,
    "liensInternes": [
      "/formations/entreprise",
      "/glossaire/charte-ia"
    ],
    "sourcesOfficielles": [
      "Code du travail (pouvoir de direction, formation à l'adaptation au poste, art. L.6321-1) — à vérifier sur Légifrance"
    ]
  },
  {
    "n": 30,
    "jourCible": "2026-12-30",
    "id": "C017",
    "question": "Un salarié a collé un fichier clients dans ChatGPT : que faire dans l'heure qui suit ?",
    "motCle": "fuite de données dans ChatGPT",
    "intention": "décision",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Une checklist calme : identifier ce qui est parti, couper l'accès, vérifier s'il y a violation à notifier, puis corriger la règle plutôt que punir d'abord.",
    "longueurCible": 1400,
    "liensInternes": [
      "/glossaire/donnee-personnelle",
      "/glossaire/shadow-ai",
      "/rgpd"
    ],
    "sourcesOfficielles": [
      "CNIL (notification des violations de données, RGPD art. 33)"
    ]
  },
  {
    "n": 31,
    "jourCible": "2026-12-31",
    "id": "E08",
    "question": "Formation IA générique ou formation sur nos propres dossiers : qu'est-ce que ça change pour mes équipes ?",
    "motCle": "formation IA sur ses propres dossiers",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Ce qu'on retient trois semaines après : exercices sur des exemples génériques ou sur ses propres devis, mails et tableaux.",
    "longueurCible": 1550,
    "liensInternes": [
      "/formations/entreprise",
      "/formations/metiers",
      "/glossaire/prompt"
    ]
  },
  {
    "n": 32,
    "jourCible": "2027-01-01",
    "id": "E20",
    "question": "Comment préparer un rendez-vous commercial en dix minutes avec l'IA ?",
    "motCle": "préparer un rendez-vous commercial avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Une routine de dix minutes : ce qu'on donne à l'IA (historique, site du client), ce qu'elle rend (questions, objections probables) et ce qu'on vérifie.",
    "longueurCible": 1200,
    "liensInternes": [
      "/implementation/par-fonction/ventes-prospection",
      "/glossaire/prompt",
      "/implementation/crm-erp"
    ]
  },
  {
    "n": 33,
    "jourCible": "2027-01-02",
    "id": "C475",
    "question": "Le livre blanc de l'ACTA sur l'IA générative en agriculture : que retenir pour une exploitation ?",
    "motCle": "IA générative en agriculture",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Les usages présentés, les limites signalées par les instituts techniques, et la traduction concrète pour une exploitation ou une petite coopérative.",
    "longueurCible": 1300,
    "liensInternes": [
      "/glossaire/ia-generative",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "ACTA, livre blanc IA générative (2026)"
    ]
  },
  {
    "n": 34,
    "jourCible": "2027-01-03",
    "id": "C001",
    "question": "Je passe mes soirées sur les mails : l'IA peut-elle trier et préparer mes réponses sans que je perde la main ?",
    "motCle": "trier ses mails avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Le dirigeant garde l'envoi : l'IA classe, résume et propose un brouillon, jamais elle n'envoie seule.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/administratif",
      "/glossaire/assistant-ia",
      "/interventions/dirigeants"
    ],
    "sourcesOfficielles": [
      "France Num (guide assistant IA)",
      "CNIL, fiches IA générative TPE PME"
    ]
  },
  {
    "n": 35,
    "jourCible": "2027-01-04",
    "id": "C375",
    "question": "Architecte ou bureau d'études : l'IA peut-elle écrire un premier jet de CCTP ou de notice descriptive ?",
    "motCle": "rédiger un CCTP avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Partir de ses propres CCTP passés et des références normatives citées par l'agence ; l'IA assemble, le rédacteur vérifie chaque norme et chaque quantité.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/documents",
      "/glossaire/rag"
    ],
    "sourcesOfficielles": [
      "CNOA, rapport IA (2026)"
    ]
  },
  {
    "n": 36,
    "jourCible": "2027-01-05",
    "id": "E03",
    "question": "Mes salariés utilisent déjà ChatGPT dans leur coin : j'interdis ou j'encadre ?",
    "motCle": "usage de l'IA non encadré par les salariés",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Interdire déplace l'usage hors de vue ; encadrer demande trois décisions (outils autorisés, données exclues, relecture) : on compare les deux sur des critères concrets.",
    "longueurCible": 1500,
    "liensInternes": [
      "/glossaire/shadow-ai",
      "/glossaire/charte-ia",
      "/rgpd"
    ],
    "sourcesOfficielles": [
      "CNIL, fiches IA générative TPE et PME (2025)",
      "Règlement (UE) 2024/1689, art. 4"
    ]
  },
  {
    "n": 37,
    "jourCible": "2027-01-06",
    "id": "E07",
    "question": "Je forme toute l'équipe d'un coup ou je commence par un service pilote ?",
    "motCle": "service pilote IA",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Tout le monde d'un coup crée une culture commune, un pilote crée une preuve : on compare selon la taille de l'équipe et le type de tâches.",
    "longueurCible": 1500,
    "liensInternes": [
      "/journee-ia",
      "/glossaire/poc",
      "/formations/entreprise"
    ]
  },
  {
    "n": 38,
    "jourCible": "2027-01-07",
    "id": "E25",
    "question": "Comment préparer notre comité de direction du mois avec l'IA sans y passer la veille au soir ?",
    "motCle": "préparer un comité de direction avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "Rassembler les chiffres et les comptes rendus du mois, faire préparer une synthèse et les points de décision, garder la discussion pour la réunion.",
    "longueurCible": 1200,
    "liensInternes": [
      "/implementation/par-fonction/communication-interne",
      "/implementation/par-fonction/donnees-pilotage",
      "/glossaire/assistant-ia"
    ]
  },
  {
    "n": 39,
    "jourCible": "2027-01-08",
    "id": "C358",
    "question": "Le guide de l'État sur l'IA pour les commerçants : qu'est-ce qu'il faut vraiment en retenir ?",
    "motCle": "guide IA commerçants",
    "intention": "information",
    "modele": "actualite",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "commerce_retail",
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "Lecture commentée du guide public : les usages qu'il recommande, les points de vigilance (responsabilité envers le client, RGPD), et par quoi commencer en boutique.",
    "longueurCible": 1100,
    "liensInternes": [
      "/guide-ia",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "DGE et Conseil national du commerce, guide d'adoption de l'IA (mars 2026)"
    ]
  },
  {
    "n": 40,
    "jourCible": "2027-01-09",
    "id": "E32",
    "question": "Comment traduire nos documents commerciaux avec l'IA sans perdre en qualité ?",
    "motCle": "traduire des documents commerciaux avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Un glossaire maison, une traduction par l'IA, une relecture par un locuteur natif sur les passages qui engagent (prix, engagements contractuels, sécurité).",
    "longueurCible": 1400,
    "liensInternes": [
      "/stack-ia",
      "/implementation/documents",
      "/glossaire/llm"
    ]
  },
  {
    "n": 41,
    "jourCible": "2027-01-10",
    "id": "E16",
    "question": "Peut-on demander à l'IA de comparer trois devis fournisseurs ?",
    "motCle": "comparer des devis fournisseurs avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Faire extraire les postes dans un même tableau, repérer ce qui manque d'un devis à l'autre, puis décider soi-même : l'IA compare, elle ne choisit pas.",
    "longueurCible": 1250,
    "liensInternes": [
      "/implementation/par-fonction/administratif",
      "/implementation/documents",
      "/glossaire/assistant-ia"
    ]
  },
  {
    "n": 42,
    "jourCible": "2027-01-11",
    "id": "E21",
    "question": "Et si l'outil d'IA qu'on utilise change ses conditions ou disparaît ?",
    "motCle": "dépendance à un outil d'IA",
    "intention": "décision",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Ce qui est vraiment perdu quand un outil change (consignes, historiques, intégrations) et les trois habitudes qui rendent le changement indolore.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/ia-custom",
      "/glossaire/open-source-open-weight",
      "/glossaire/dpa"
    ]
  },
  {
    "n": 43,
    "jourCible": "2027-01-12",
    "id": "C129",
    "question": "On a testé l'IA, puis plus personne ne s'en sert : pourquoi, et comment relancer ?",
    "motCle": "relancer l'usage de l'IA",
    "intention": "information",
    "modele": "analyse",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Rarement l'outil : pas de tâche précise, pas de temps prévu, pas de suivi. Trois causes, trois remèdes.",
    "longueurCible": 1300,
    "liensInternes": [
      "/journee-ia",
      "/formations/entreprise"
    ]
  },
  {
    "n": 44,
    "jourCible": "2027-01-13",
    "id": "E05",
    "question": "Avant de recruter un assistant administratif, dois-je regarder ce que l'IA peut prendre ?",
    "motCle": "IA ou embauche d'un assistant administratif",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Lister les tâches du futur poste, séparer celles que l'IA prépare de celles qui demandent une présence, puis choisir : embauche, embauche différée ou poste redessiné.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/par-fonction/administratif",
      "/comparaisons/internalisation-vs-externalisation",
      "/simulateur"
    ]
  },
  {
    "n": 45,
    "jourCible": "2027-01-14",
    "id": "C175",
    "question": "Pourquoi l'IA oublie-t-elle le début d'un long document qu'on lui a donné ?",
    "motCle": "IA long document limite",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "La fenêtre de contexte expliquée avec un exemple de contrat long et trois parades.",
    "longueurCible": 800,
    "liensInternes": [
      "/glossaire/context-window",
      "/glossaire/tokens",
      "/glossaire/rag"
    ]
  },
  {
    "n": 46,
    "jourCible": "2027-01-15",
    "id": "C458",
    "question": "Questionnaires de satisfaction : comment exploiter enfin les commentaires des stagiaires ?",
    "motCle": "analyse des questionnaires de satisfaction",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Regrouper les commentaires par thème, repérer les signaux faibles, en tirer des actions tracées pour l'amélioration continue.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/par-fonction/donnees-pilotage",
      "/formations/entreprise"
    ]
  },
  {
    "n": 47,
    "jourCible": "2027-01-16",
    "id": "E34",
    "question": "Comment protéger mon entreprise des arnaques qui imitent ma voix ou mes mails grâce à l'IA ?",
    "motCle": "arnaque au faux dirigeant par IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Les mails sans faute et les voix imitées rendent les signaux habituels inutiles : une règle de double vérification pour tout virement ou changement de RIB.",
    "longueurCible": 1400,
    "liensInternes": [
      "/glossaire/hypertrucage",
      "/glossaire/ia-generative",
      "/rgpd"
    ],
    "sourcesOfficielles": [
      "Cybermalveillance.gouv.fr (fraude au président, hameçonnage)",
      "ANSSI"
    ]
  },
  {
    "n": 48,
    "jourCible": "2027-01-17",
    "id": "E13",
    "question": "Nos façons de faire sont dans la tête de deux anciens : l'IA peut-elle nous aider à les écrire ?",
    "motCle": "rédiger des procédures internes avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Interroger les anciens à l'oral, faire transcrire et structurer par l'IA, puis faire valider par eux : la procédure reste la leur. Inclut le cas du départ en retraite.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/par-fonction/metier-production",
      "/glossaire/base-de-connaissances",
      "/glossaire/transcription"
    ]
  },
  {
    "n": 49,
    "jourCible": "2027-01-18",
    "id": "C386",
    "question": "États des lieux dictés et photographiés : l'IA fait-elle gagner du temps sans fragiliser le document ?",
    "motCle": "état des lieux avec l'IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Ce que l'outil peut faire (décrire, comparer entrée et sortie), ce qui doit rester contradictoire et signé par les deux parties.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/vision-multimodal",
      "/implementation/documents"
    ],
    "sourcesOfficielles": [
      "Loi n° 89-462 du 6 juillet 1989, art. 3-2",
      "décret n° 2016-382 (modalités de l'état des lieux)"
    ]
  },
  {
    "n": 50,
    "jourCible": "2027-01-19",
    "id": "C482",
    "question": "Cabinet dentaire : un secrétariat téléphonique par IA, est-ce compatible avec le secret médical ?",
    "motCle": "secrétariat téléphonique IA cabinet dentaire",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "sante_medecine",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Comparer secrétariat humain à distance, prise de rendez-vous en ligne et agent vocal selon le tri des urgences, l'hébergement des données et l'information du patient.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/chatbot",
      "/glossaire/synthese-vocale"
    ],
    "sourcesOfficielles": [
      "Code de la santé publique, art. L1110-4 et L1111-8",
      "CNIL",
      "Ordre national des chirurgiens-dentistes"
    ]
  },
  {
    "n": 51,
    "jourCible": "2027-01-20",
    "id": "C396",
    "question": "Maintenance : par où commencer avec l'IA quand on n'a pas de capteurs partout ?",
    "motCle": "IA et maintenance industrielle",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Distinguer l'IA générative (exploiter les rapports et l'historique écrits) de la maintenance prédictive (qui demande des données machine) et choisir la bonne marche.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/metier-production",
      "/glossaire/machine-learning"
    ],
    "sourcesOfficielles": [
      "DGE, guide IA (mars 2026) : IA prédictive et IA d'optimisation"
    ]
  },
  {
    "n": 52,
    "jourCible": "2027-01-21",
    "id": "C060",
    "question": "Mes commerciaux passent plus de temps à préparer qu'à vendre : que peut l'IA pour eux ?",
    "motCle": "productivité des commerciaux IA",
    "intention": "information",
    "modele": "selection",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Les cinq usages qui rendent du temps de terrain, classés du plus simple au plus engageant, sans marque imposée.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/ventes-prospection",
      "/journee-ia"
    ]
  },
  {
    "n": 53,
    "jourCible": "2027-01-22",
    "id": "C137",
    "question": "Transport et logistique : où l'IA fait-elle gagner du temps au bureau d'exploitation ?",
    "motCle": "IA transport PME",
    "intention": "information",
    "modele": "selection",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Les documents (lettres de voiture, réclamations, relances) avant l'optimisation des tournées : du plus simple au plus engageant.",
    "longueurCible": 1400,
    "liensInternes": [
      "/formations/secteurs",
      "/implementation/processus",
      "/journee-ia"
    ]
  },
  {
    "n": 54,
    "jourCible": "2027-01-23",
    "id": "C116",
    "question": "Dirigeant, j'utilise l'IA en cachette : faut-il le dire à mon équipe ?",
    "motCle": "dirigeant qui cache son usage de l'IA",
    "intention": "décision",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "Le dirigeant qui cache son usage autorise implicitement l'usage caché : montrer comment on s'en sert, et comment on vérifie.",
    "longueurCible": 1150,
    "liensInternes": [
      "/interventions/dirigeants",
      "/glossaire/shadow-ai"
    ]
  },
  {
    "n": 55,
    "jourCible": "2027-01-24",
    "id": "E28",
    "question": "Comment suivre la réglementation de mon métier sans y passer mes soirées ?",
    "motCle": "suivre la réglementation de son métier avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Choisir ses sources officielles, faire résumer chaque nouveauté par l'IA, et toujours remonter au texte avant d'agir.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/par-fonction/donnees-pilotage",
      "/glossaire/rag",
      "/glossaire/hallucination"
    ],
    "sourcesOfficielles": [
      "Légifrance",
      "service-public.fr (rubrique professionnels)"
    ]
  },
  {
    "n": 56,
    "jourCible": "2027-01-25",
    "id": "C433",
    "question": "L'IA dans les hôtels et restaurants : que disent vraiment les enquêtes de la profession ?",
    "motCle": "IA hôtellerie restauration chiffres",
    "intention": "information",
    "modele": "chiffres",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "restauration_hotellerie",
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "Lire les enquêtes disponibles avec leur méthode (qui a répondu, combien, quand) et en tirer des questions utiles pour un établissement indépendant, sans extrapoler.",
    "longueurCible": 1150,
    "liensInternes": [
      "/observatoire-ia",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Enquête Food Hotel Tech 2026 (méthode à vérifier)",
      "UMIH",
      "France Num, IA générative pour l'hôtellerie et la restauration"
    ]
  },
  {
    "n": 57,
    "jourCible": "2027-01-26",
    "id": "E27",
    "question": "Je dois présenter une demande de prêt à mon banquier : l'IA peut-elle m'aider à la préparer ?",
    "motCle": "préparer une demande de prêt bancaire avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "L'IA aide à structurer le dossier et à anticiper les questions du banquier ; les chiffres viennent de la comptabilité et sont vérifiés avec l'expert-comptable.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/donnees-pilotage",
      "/glossaire/hallucination",
      "/roi"
    ],
    "sourcesOfficielles": [
      "Banque de France, financement des TPE et PME",
      "Médiation du crédit"
    ]
  },
  {
    "n": 58,
    "jourCible": "2027-01-27",
    "id": "C103",
    "question": "Combien coûte un audit IA, et qu'est-ce qui justifie l'écart entre les offres ?",
    "motCle": "prix d'un audit IA",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Comparer des livrables, pas des journées : ce qui doit figurer dans un rapport pour que l'audit vaille son prix.",
    "longueurCible": 1550,
    "liensInternes": [
      "/prix-audit-ia",
      "/audit",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Bpifrance (Diagnostic Data IA, coût affiché sur la fiche officielle)"
    ]
  },
  {
    "n": 59,
    "jourCible": "2027-01-28",
    "id": "C342",
    "question": "Mon client a fait analyser mon devis par ChatGPT et me demande de baisser : comment je réponds ?",
    "motCle": "client qui compare un devis avec ChatGPT",
    "intention": "décision",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Ce qu'une IA généraliste ne voit pas dans un devis (état réel du support, accès, normes, assurances) et comment l'expliquer calmement au client sans dénigrer l'outil.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/hallucination",
      "/implementation/par-fonction/ventes-prospection"
    ],
    "sourcesOfficielles": [
      "service-public.fr, fiche « Devis de travaux » (mentions obligatoires)"
    ]
  },
  {
    "n": 60,
    "jourCible": "2027-01-29",
    "id": "C310",
    "question": "Peut-on enregistrer et transcrire une réunion avec l'IA ?",
    "motCle": "transcription réunion IA légal",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Information des participants, durée de conservation, outil et hébergement : répondre question par question en renvoyant à la CNIL.",
    "longueurCible": 1200,
    "liensInternes": [
      "/glossaire/transcription",
      "/implementation/par-fonction/communication-interne",
      "/rgpd"
    ],
    "sourcesOfficielles": [
      "CNIL (enregistrement des conversations, information des personnes)",
      "RGPD art. 13"
    ]
  },
  {
    "n": 61,
    "jourCible": "2027-01-30",
    "id": "C063",
    "question": "Mes clients savent-ils que j'utilise l'IA, et dois-je le leur dire ?",
    "motCle": "dire à ses clients qu'on utilise l'IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "juridique",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Ce que l'AI Act impose réellement (chatbot, contenus de synthèse) et ce qui relève du choix de transparence de l'entreprise.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/ai-act",
      "/transparence"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689, art. 50",
      "lignes directrices de la Commission sur la transparence"
    ]
  },
  {
    "n": 62,
    "jourCible": "2027-01-31",
    "id": "C415",
    "question": "Imprimeur ou enseigniste : l'IA peut-elle contrôler les fichiers clients avant le bon à tirer ?",
    "motCle": "contrôle des fichiers avant impression",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "artisanat_services",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Relire textes et mentions, signaler les incohérences de cotes ou de formats, et laisser la validation du BAT au client, par écrit.",
    "longueurCible": 900,
    "liensInternes": [
      "/implementation/documents",
      "/glossaire/vision-multimodal"
    ]
  },
  {
    "n": 63,
    "jourCible": "2027-02-01",
    "id": "E26",
    "question": "Peut-on préparer les entretiens annuels avec l'IA sans les déshumaniser ?",
    "motCle": "préparer les entretiens annuels avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "L'IA prépare la trame et relit le compte rendu ; l'évaluation et les mots qui comptent restent au manager, et les données des salariés ne sortent pas.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/par-fonction/ressources-humaines",
      "/rgpd",
      "/glossaire/human-in-the-loop"
    ],
    "sourcesOfficielles": [
      "Code du travail, art. L6315-1 (entretien professionnel)",
      "CNIL, guide RH"
    ]
  },
  {
    "n": 64,
    "jourCible": "2027-02-02",
    "id": "C359",
    "question": "Puis-je écrire ma lettre d'information clients avec l'IA sans enfreindre le RGPD ?",
    "motCle": "newsletter commerçant avec l'IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "commerce_retail",
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Distinguer ce que l'IA écrit (le texte) de ce qu'elle ne doit pas recevoir (le fichier clients), et rappeler les règles de consentement à vérifier avant l'envoi.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/donnee-personnelle",
      "/rgpd",
      "/implementation/par-fonction/marketing-communication"
    ],
    "sourcesOfficielles": [
      "CNIL, prospection commerciale par courrier électronique"
    ]
  },
  {
    "n": 65,
    "jourCible": "2027-02-03",
    "id": "E36",
    "question": "Peut-on créer nos visuels publicitaires avec l'IA sans graphiste ?",
    "motCle": "créer des visuels publicitaires avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Ce que l'IA fait bien (déclinaisons, fonds, maquettes), ce qui demande encore un graphiste (identité, typographie), et quand signaler une image générée.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/par-fonction/marketing-communication",
      "/glossaire/ia-generative",
      "/glossaire/hypertrucage"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689, art. 50 (transparence)"
    ]
  },
  {
    "n": 66,
    "jourCible": "2027-02-04",
    "id": "E40",
    "question": "Avant une décision importante, puis-je demander à l'IA de jouer le contradicteur ?",
    "motCle": "tester une décision avec l'IA",
    "intention": "décision",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "Demander à l'IA les meilleures objections, les hypothèses fragiles et le scénario d'échec, puis trancher : utile surtout au dirigeant qui décide seul.",
    "longueurCible": 1200,
    "liensInternes": [
      "/un-a-un",
      "/interventions/dirigeants",
      "/glossaire/biais"
    ]
  },
  {
    "n": 67,
    "jourCible": "2027-02-05",
    "id": "E14",
    "question": "Dois-je former aussi les salariés qui n'ont pas d'ordinateur ?",
    "motCle": "former à l'IA les salariés sans poste informatique",
    "intention": "décision",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Les salariés de terrain ont souvent les tâches les plus faciles à alléger (rapports, photos, consignes) : ce qu'on leur apprend, et sur quel appareil.",
    "longueurCible": 1400,
    "liensInternes": [
      "/formations/metiers",
      "/formations/entreprise",
      "/glossaire/maitrise-ia-article-4"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689, art. 4 (maîtrise de l'IA)"
    ]
  },
  {
    "n": 68,
    "jourCible": "2027-02-06",
    "id": "C261",
    "question": "Qu'est-ce que l'IA souveraine, et une PME doit-elle s'en préoccuper ?",
    "motCle": "IA souveraine",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Séparer trois notions confondues : où sont hébergées les données, quel droit s'applique au fournisseur, d'où vient le modèle.",
    "longueurCible": 850,
    "liensInternes": [
      "/glossaire/ia-souveraine",
      "/glossaire/on-premise-ai",
      "/stack-ia"
    ],
    "sourcesOfficielles": [
      "CNIL (transferts hors UE)",
      "ANSSI (SecNumCloud)"
    ]
  },
  {
    "n": 69,
    "jourCible": "2027-02-07",
    "id": "E24",
    "question": "Quel est le bon moment dans l'année pour lancer l'IA dans l'entreprise ?",
    "motCle": "période de l'année pour lancer l'IA",
    "intention": "décision",
    "modele": "analyse",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Le bon moment dépend de sa saisonnalité : partir des semaines creuses et des pics d'activité pour placer la journée de démarrage et les premiers usages.",
    "longueurCible": 1300,
    "liensInternes": [
      "/journee-ia",
      "/simulateur",
      "/methodologie"
    ]
  },
  {
    "n": 70,
    "jourCible": "2027-02-08",
    "id": "C221",
    "question": "Une automatisation tombe en panne : comment s'en rendre compte avant les clients ?",
    "motCle": "surveiller une automatisation",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Alertes, journal et contrôle hebdomadaire : la surveillance minimale de toute automatisation.",
    "longueurCible": 1250,
    "liensInternes": [
      "/glossaire/workflow",
      "/implementation/no-code",
      "/implementation/processus"
    ]
  },
  {
    "n": 71,
    "jourCible": "2027-02-09",
    "id": "C203",
    "question": "Mon commercial s'en va : comment garder la mémoire de ses relations clients ?",
    "motCle": "mémoire client départ commercial",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Reconstituer l'historique client à partir des mails et du CRM avant le départ, avec ce que le RGPD permet.",
    "longueurCible": 1250,
    "liensInternes": [
      "/implementation/crm-erp",
      "/implementation/par-fonction/ventes-prospection",
      "/glossaire/base-de-connaissances"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2016/679 (RGPD)",
      "CNIL"
    ]
  },
  {
    "n": 72,
    "jourCible": "2027-02-10",
    "id": "C050",
    "question": "Tableau de bord du dirigeant : l'IA peut-elle me sortir mes chiffres du lundi sans que je les cherche ?",
    "motCle": "tableau de bord automatique dirigeant",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Cinq chiffres choisis par le dirigeant avant tout outil ; l'IA rédige le commentaire, pas le choix des indicateurs.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/donnees-pilotage",
      "/implementation/crm-erp"
    ]
  },
  {
    "n": 73,
    "jourCible": "2027-02-11",
    "id": "E37",
    "question": "Avant de lancer une automatisation, que doit contenir le devis que je signe ?",
    "motCle": "devis de projet d'automatisation IA",
    "intention": "décision",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Les points à trouver écrits dans le devis : périmètre, données utilisées, maintenance, propriété du travail livré, réversibilité et critères de réussite.",
    "longueurCible": 1400,
    "liensInternes": [
      "/demande-devis",
      "/glossaire/poc",
      "/comparaisons/cabinet-ia-vs-saas-generique"
    ]
  },
  {
    "n": 74,
    "jourCible": "2027-02-12",
    "id": "E33",
    "question": "L'IA peut-elle m'aider à tenir à jour le document unique de l'entreprise ?",
    "motCle": "mettre à jour le document unique avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "L'IA aide à structurer, à reformuler et à repérer les oublis ; l'évaluation des risques reste faite sur le terrain avec les salariés.",
    "longueurCible": 1450,
    "liensInternes": [
      "/implementation/par-fonction/administratif",
      "/implementation/documents",
      "/glossaire/human-in-the-loop"
    ],
    "sourcesOfficielles": [
      "Code du travail, art. R4121-1 et suivants (Légifrance)",
      "INRS, document unique"
    ]
  },
  {
    "n": 75,
    "jourCible": "2027-02-13",
    "id": "C263",
    "question": "Qu'est-ce que la « validation humaine » (human in the loop) et où la placer dans une PME ?",
    "motCle": "validation humaine IA",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Définir la validation humaine par le risque de chaque document : qui relit quoi, avant quel envoi.",
    "longueurCible": 850,
    "liensInternes": [
      "/glossaire/human-in-the-loop",
      "/glossaire/hallucination",
      "/journee-ia"
    ]
  },
  {
    "n": 76,
    "jourCible": "2027-02-14",
    "id": "C234",
    "question": "Cabinet de courtage : préparer les dossiers clients plus vite avec l'IA sans manquer au devoir de conseil ?",
    "motCle": "IA cabinet de courtage",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "L'IA prépare la collecte et la comparaison ; le conseil et sa traçabilité restent au courtier.",
    "longueurCible": 1500,
    "liensInternes": [
      "/formations/secteurs",
      "/implementation/documents",
      "/glossaire/human-in-the-loop"
    ],
    "sourcesOfficielles": [
      "Code des assurances (devoir de conseil, art. L521-4)",
      "ACPR"
    ]
  },
  {
    "n": 77,
    "jourCible": "2027-02-15",
    "id": "C452",
    "question": "Où en sont les associations avec l'IA ? Ce que dit le baromètre Solidatech",
    "motCle": "baromètre numérique associations IA",
    "intention": "information",
    "modele": "chiffres",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "collectivites_public",
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "Les chiffres du baromètre avec leur méthode et leur date, l'écart entre associations employeuses et non employeuses, et ce que ça dit des freins.",
    "longueurCible": 1100,
    "liensInternes": [
      "/observatoire-ia",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Recherches & Solidarités et Solidatech, baromètre « La place du numérique dans le projet associatif » (2025)"
    ]
  },
  {
    "n": 78,
    "jourCible": "2027-02-16",
    "id": "C374",
    "question": "Les images d'architecture générées par l'IA : le rapport de l'Ordre des architectes dit quoi ?",
    "motCle": "rapport IA de l'Ordre des architectes",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Lecture du rapport ordinal : l'architecte comprend, contrôle et assume chaque production ; focus sur les images, le droit d'auteur et la confidentialité des plans.",
    "longueurCible": 1300,
    "liensInternes": [
      "/glossaire/ia-generative",
      "/glossaire/gouvernance-ia"
    ],
    "sourcesOfficielles": [
      "CNOA, « L'IA et les architectes : concilier opportunités et déontologie » (2026)"
    ]
  },
  {
    "n": 79,
    "jourCible": "2027-02-17",
    "id": "C270",
    "question": "Mon logiciel est-il un « système d'IA » au sens de l'AI Act ?",
    "motCle": "définition système d'IA AI Act",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Appliquer la définition de l'article 3 et les lignes directrices de la Commission à trois outils courants : tableur, logiciel de règles, assistant génératif.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/ai-act",
      "/glossaire/intelligence-artificielle",
      "/glossaire/machine-learning"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689 (AI Act) sur EUR-Lex, modifié par le règlement (UE) 2026/1744 (JO du 24/07/2026) (art. 3)",
      "lignes directrices de la Commission sur la définition de système d'IA (février 2025)"
    ]
  },
  {
    "n": 80,
    "jourCible": "2027-02-18",
    "id": "C297",
    "question": "Qui sont les entreprises qui utilisent déjà l'IA : âge du dirigeant, diplôme, clientèle ?",
    "motCle": "profil entreprises utilisant l'IA",
    "intention": "information",
    "modele": "chiffres",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": true,
    "angle": "Lire trois écarts de France Num 2026 (57 % vs 25 % selon l'âge, 53 % vs 20 % selon le diplôme, 48 % BtoB vs 33 % BtoC) sans stéréotype.",
    "longueurCible": 1200,
    "liensInternes": [
      "/observatoire-ia",
      "/interventions/dirigeants",
      "/un-a-un"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026)"
    ]
  },
  {
    "n": 81,
    "jourCible": "2027-02-19",
    "id": "C468",
    "question": "Registre phytosanitaire numérique : comment s'y préparer, et l'IA peut-elle aider ?",
    "motCle": "registre phytosanitaire numérique",
    "intention": "information",
    "modele": "actualite",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": true,
    "angle": "Le calendrier officiel, ce qui change par rapport au cahier papier, et les usages d'IA (dictée, transcription des notes) qui allègent la saisie sans fausser la traçabilité.",
    "longueurCible": 900,
    "liensInternes": [
      "/glossaire/transcription",
      "/implementation/structuration"
    ],
    "sourcesOfficielles": [
      "Ministère de l'Agriculture (calendrier du registre numérique, à vérifier à la date de rédaction)"
    ]
  },
  {
    "n": 82,
    "jourCible": "2027-02-20",
    "id": "C021",
    "question": "Ai-je le droit de surveiller avec un logiciel ce que mes salariés font de l'IA, ou leur productivité ?",
    "motCle": "surveiller les salariés logiciel IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Ce que la CNIL a déjà sanctionné, les trois conditions qu'elle pose, et pourquoi la confiance coûte moins cher qu'un logiciel.",
    "longueurCible": 1100,
    "liensInternes": [
      "/rgpd",
      "/glossaire/donnee-personnelle"
    ],
    "sourcesOfficielles": [
      "CNIL, « Le contrôle de l'activité des personnes employées »",
      "délibération de sanction citée"
    ]
  },
  {
    "n": 83,
    "jourCible": "2027-02-21",
    "id": "C384",
    "question": "Syndic : l'IA peut-elle m'aider à rédiger le procès-verbal d'assemblée générale sans erreur ?",
    "motCle": "procès-verbal d'AG de copropriété",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Préparer la trame à partir de l'ordre du jour, saisir les votes en séance, contrôler les majorités et la feuille de présence ; ce qui doit être vérifié à la main avant signature.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/documents",
      "/glossaire/human-in-the-loop"
    ],
    "sourcesOfficielles": [
      "Décret n° 67-223 du 17 mars 1967, art. 17",
      "justice.fr, procès-verbal d'AG"
    ]
  },
  {
    "n": 84,
    "jourCible": "2027-02-22",
    "id": "C484",
    "question": "Pharmacien d'officine : que dit l'Ordre sur l'IA, et qu'en faire au comptoir ?",
    "motCle": "IA à l'officine",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "sante_medecine",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Lecture du cahier thématique de l'Ordre : l'IA ne remplace pas le pharmacien, la confiance passe par les données ; usages administratifs possibles et limites au comptoir.",
    "longueurCible": 1300,
    "liensInternes": [
      "/glossaire/gouvernance-ia",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Ordre national des pharmaciens, cahier thématique n° 23",
      "code de déontologie, art. R.4235-10"
    ]
  },
  {
    "n": 85,
    "jourCible": "2027-02-23",
    "id": "C405",
    "question": "Planifier la production : un outil d'optimisation ou mon tableur suffit-il encore ?",
    "motCle": "planification de production et IA",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Tableur, module de l'ERP ou outil d'optimisation : à partir de quel niveau de contraintes l'un devient meilleur que l'autre, et ce que l'IA générative n'y fait pas.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/crm-erp",
      "/comparaisons/cabinet-ia-vs-saas-generique"
    ],
    "sourcesOfficielles": [
      "DGE, guide IA (mars 2026)"
    ]
  },
  {
    "n": 86,
    "jourCible": "2027-02-24",
    "id": "C301",
    "question": "Combien de PME ont des compétences en IA en interne ?",
    "motCle": "compétences IA PME",
    "intention": "information",
    "modele": "chiffres",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": true,
    "angle": "Parmi les utilisatrices, 51 % disposent de compétences IA (40 % en interne), 31 % n'en ont pas et n'ont pas de projet : ce que cela dit du besoin de formation.",
    "longueurCible": 1150,
    "liensInternes": [
      "/observatoire-ia",
      "/formations/entreprise",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026)"
    ]
  },
  {
    "n": 87,
    "jourCible": "2027-02-25",
    "id": "C420",
    "question": "Avaries et réserves à la livraison : l'IA peut-elle m'aider à monter un dossier de réclamation dans les temps ?",
    "motCle": "réclamation pour avarie de transport",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Rassembler photos, lettre de voiture et échanges, préparer un courrier factuel et suivre les délais ; les délais eux-mêmes se vérifient dans les textes, pas dans l'IA.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/documents",
      "/implementation/processus"
    ],
    "sourcesOfficielles": [
      "Code de commerce, art. L133-3",
      "Convention CMR, art. 30 et 32"
    ]
  },
  {
    "n": 88,
    "jourCible": "2027-02-26",
    "id": "C284",
    "question": "Où sont stockées mes données : IA hébergée en France, dans l'UE ou aux États-Unis ?",
    "motCle": "hébergement données IA",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Comparer trois cas d'hébergement par leurs conséquences concrètes : droit applicable, engagements contractuels, documents à demander au fournisseur.",
    "longueurCible": 1500,
    "liensInternes": [
      "/glossaire/ia-souveraine",
      "/sous-processeurs",
      "/rgpd"
    ],
    "sourcesOfficielles": [
      "CNIL (transferts de données hors UE)",
      "Commission européenne (Data Privacy Framework, 2023)"
    ]
  },
  {
    "n": 89,
    "jourCible": "2027-02-27",
    "id": "C208",
    "question": "Assurance, énergie, télécoms : l'IA peut-elle relire nos contrats pour baisser nos frais généraux ?",
    "motCle": "réduire frais généraux IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Inventorier les contrats en cours, repérer échéances et clauses de reconduction, préparer la renégociation.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/par-fonction/administratif",
      "/implementation/documents",
      "/roi"
    ]
  },
  {
    "n": 90,
    "jourCible": "2027-02-28",
    "id": "C099",
    "question": "Copilot Microsoft 365 ou ChatGPT Business : lequel pour une PME déjà équipée ?",
    "motCle": "Copilot ou ChatGPT pour une PME",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Partir de la suite bureautique déjà en place et des tâches réelles, pas des démonstrations ; prix et conditions vérifiés le jour de la rédaction.",
    "longueurCible": 1700,
    "liensInternes": [
      "/stack-ia",
      "/glossaire/copilote",
      "/comparaisons/cabinet-ia-vs-saas-generique"
    ],
    "sourcesOfficielles": [
      "Pages tarifaires et contractuelles officielles de Microsoft et d'OpenAI, datées"
    ]
  },
  {
    "n": 91,
    "jourCible": "2027-03-01",
    "id": "E29",
    "question": "Peut-on trouver le nom d'un nouveau produit ou d'une nouvelle offre avec l'IA ?",
    "motCle": "trouver un nom de produit avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "L'IA produit des dizaines de pistes ; le tri se fait sur des critères écrits d'avance, et la disponibilité se vérifie auprès de l'INPI.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/marketing-communication",
      "/glossaire/ia-generative",
      "/glossaire/prompt"
    ],
    "sourcesOfficielles": [
      "INPI, recherche de marques"
    ]
  },
  {
    "n": 92,
    "jourCible": "2027-03-02",
    "id": "C136",
    "question": "Commandes reçues par mail, PDF ou téléphone : l'IA peut-elle les saisir dans notre logiciel ?",
    "motCle": "saisie automatique des commandes",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "commerce_retail",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Lire, proposer, faire valider : le circuit qui supprime la ressaisie sans laisser passer une commande erronée.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/crm-erp",
      "/glossaire/ocr",
      "/formations/secteurs"
    ]
  },
  {
    "n": 93,
    "jourCible": "2027-03-03",
    "id": "C277",
    "question": "Chatbot sur mon site : widget clé en main ou assistant connecté à mes documents ?",
    "motCle": "chatbot site internet PME",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Comparer par la question que posent vos visiteurs : réponses génériques ou réponses tirées de vos tarifs, fiches et conditions.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/chatbot",
      "/sites-web-augmentes/chatbot-rag",
      "/glossaire/rag"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689 (AI Act) sur EUR-Lex, modifié par le règlement (UE) 2026/1744 (JO du 24/07/2026) (art. 50, information des utilisateurs)"
    ]
  },
  {
    "n": 94,
    "jourCible": "2027-03-04",
    "id": "C437",
    "question": "Séminaires et groupes : peut-on sortir un devis complet en une heure au lieu d'une journée ?",
    "motCle": "devis séminaire hôtel",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "restauration_hotellerie",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Lire la demande, assembler les prestations à partir de la grille de l'établissement, préparer la proposition ; le prix et les conditions restent validés par le responsable.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/ventes-prospection",
      "/implementation/documents"
    ]
  },
  {
    "n": 95,
    "jourCible": "2027-03-05",
    "id": "C478",
    "question": "Vente directe à la ferme : comment communiquer sans y passer ses soirées ?",
    "motCle": "vente directe et communication",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Une routine simple (disponibilités de la semaine, recette, coulisses) préparée en quelques minutes avec l'IA, à partir des vraies photos et des vrais produits.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/par-fonction/marketing-communication",
      "/journee-ia"
    ]
  },
  {
    "n": 96,
    "jourCible": "2027-03-06",
    "id": "C114",
    "question": "Mes concurrents utilisent-ils déjà l'IA ? Comment le savoir et faut-il s'inquiéter ?",
    "motCle": "concurrents et IA",
    "intention": "information",
    "modele": "chiffres",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": true,
    "angle": "Ce que disent les enquêtes officielles par taille et par secteur, et pourquoi le retard d'usage se rattrape plus vite qu'un retard de méthode.",
    "longueurCible": 1200,
    "liensInternes": [
      "/observatoire-ia",
      "/ressources",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "INSEE Première n° 2120 (enquête TIC 2025)",
      "Baromètre France Num 2026",
      "Bpifrance Le Lab (juin 2025)"
    ]
  },
  {
    "n": 97,
    "jourCible": "2027-03-07",
    "id": "C338",
    "question": "Quels outils pour transcrire et résumer les réunions, selon le niveau de confidentialité ?",
    "motCle": "outils transcription réunion IA",
    "intention": "décision",
    "modele": "selection",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Classer les outils par où part l'audio (intégré à la visio, service tiers, local) plutôt que par fonctions.",
    "longueurCible": 1450,
    "liensInternes": [
      "/glossaire/transcription",
      "/implementation/par-fonction/communication-interne",
      "/sous-processeurs"
    ],
    "sourcesOfficielles": [
      "CNIL",
      "documentation officielle des éditeurs, datée"
    ]
  },
  {
    "n": 98,
    "jourCible": "2027-03-08",
    "id": "C220",
    "question": "Comment brancher l'IA sur notre logiciel de gestion ou notre CRM ?",
    "motCle": "connecter IA logiciel de gestion",
    "intention": "information",
    "modele": "guide-pilier",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Vérifier d'abord ce que votre logiciel ouvre (API, exports, connecteurs) : ça décide de tout le reste.",
    "longueurCible": 2000,
    "liensInternes": [
      "/implementation/crm-erp",
      "/glossaire/api",
      "/implementation/integrations"
    ]
  },
  {
    "n": 99,
    "jourCible": "2027-03-09",
    "id": "C038",
    "question": "Avec l'IA, mes fiches de poste doivent-elles changer ?",
    "motCle": "fiche de poste et IA",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Ajouter « utiliser l'IA » ne veut rien dire : décrire les tâches qui changent et le contrôle qui reste au salarié.",
    "longueurCible": 1350,
    "liensInternes": [
      "/formations/metiers",
      "/implementation/par-fonction/ressources-humaines"
    ]
  },
  {
    "n": 100,
    "jourCible": "2027-03-10",
    "id": "E38",
    "question": "Comment convaincre mes associés de consacrer une journée à l'IA ?",
    "motCle": "convaincre ses associés d'investir dans l'IA",
    "intention": "décision",
    "modele": "guide",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Parler leur langue : le coût d'une journée face à un cas d'usage concret et mesuré, le risque de ne rien faire, et un engagement limité à une journée.",
    "longueurCible": 1350,
    "liensInternes": [
      "/journee-ia",
      "/roi",
      "/simulateur"
    ]
  },
  {
    "n": 101,
    "jourCible": "2027-03-11",
    "id": "E17",
    "question": "Les textes et les images produits par l'IA appartiennent-ils à mon entreprise ?",
    "motCle": "propriété des contenus générés par l'IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "juridique",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Ce que dit le droit d'auteur français (une œuvre suppose un auteur humain) et ce que disent les conditions des éditeurs, sans conseil juridique, avec les précautions pratiques.",
    "longueurCible": 1100,
    "liensInternes": [
      "/glossaire/ia-generative",
      "/glossaire/donnees-entrainement",
      "/glossaire/gouvernance-ia"
    ],
    "sourcesOfficielles": [
      "Code de la propriété intellectuelle, art. L111-1 (Légifrance)",
      "conditions d'utilisation des éditeurs"
    ]
  },
  {
    "n": 102,
    "jourCible": "2027-03-12",
    "id": "C407",
    "question": "Comment envoyer à mes clients un compte rendu de prestation qui prouve le travail fait ?",
    "motCle": "compte rendu de prestation client",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "artisanat_services",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "De la check-list cochée sur le téléphone au compte rendu mensuel lisible par le client, avec anomalies et suites données.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/documents",
      "/journee-ia"
    ]
  },
  {
    "n": 103,
    "jourCible": "2027-03-13",
    "id": "C344",
    "question": "Mes gars remplissent mal les bons d'intervention : l'IA peut-elle les aider à faire un rapport propre sur place ?",
    "motCle": "rapport d'intervention avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Dicter trois phrases et prendre deux photos sur place, obtenir un rapport lisible pour le client, avec une relecture par le technicien avant signature.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/documents",
      "/formations/metiers",
      "/journee-ia"
    ]
  },
  {
    "n": 104,
    "jourCible": "2027-03-14",
    "id": "C088",
    "question": "Fournisseur ou déployeur : quel est mon rôle dans l'AI Act quand j'utilise ChatGPT ou un logiciel avec IA ?",
    "motCle": "déployeur AI Act définition",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "La plupart des PME sont déployeurs : ce que ça implique, et le cas où l'on devient fournisseur sans le savoir (outil revendu sous son nom).",
    "longueurCible": 900,
    "liensInternes": [
      "/glossaire/ai-act",
      "/glossaire/gouvernance-ia"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689, art. 3 (définitions) et art. 26"
    ]
  },
  {
    "n": 105,
    "jourCible": "2027-03-15",
    "id": "C039",
    "question": "Relancer les factures impayées avec l'IA : jusqu'où automatiser sans abîmer la relation client ?",
    "motCle": "relance des factures impayées avec l'IA",
    "intention": "décision",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Comprendre pourquoi le client ne paie pas avant de relancer plus vite : l'IA trie les cas, l'humain garde les appels délicats.",
    "longueurCible": 1600,
    "liensInternes": [
      "/implementation/par-fonction/administratif",
      "/implementation/processus",
      "/glossaire/automatisation"
    ],
    "sourcesOfficielles": [
      "Banque de France, Observatoire des délais de paiement",
      "Code de commerce art. L.441-10 (pénalités) — Légifrance"
    ]
  },
  {
    "n": 106,
    "jourCible": "2027-03-16",
    "id": "C101",
    "question": "Comment choisir un prestataire IA sans se faire vendre du rêve ?",
    "motCle": "choisir un prestataire IA",
    "intention": "décision",
    "modele": "guide-pilier",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Les questions qui font tomber les promesses : comment mesurez-vous le résultat, quelles limites, que se passe-t-il si on arrête ?",
    "longueurCible": 2200,
    "liensInternes": [
      "/methodologie",
      "/comparaisons/cabinet-ia-vs-saas-generique",
      "/demande-devis"
    ],
    "sourcesOfficielles": [
      "France Num (questions pour choisir un prestataire)"
    ]
  },
  {
    "n": 107,
    "jourCible": "2027-03-17",
    "id": "E19",
    "question": "Mes salariés ont plus de cinquante ans : l'IA, c'est vraiment pour eux ?",
    "motCle": "salariés seniors et IA",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "L'expérience du métier est ce qui permet de juger une réponse de l'IA : les seniors sont souvent les meilleurs relecteurs, à condition d'un démarrage adapté.",
    "longueurCible": 1400,
    "liensInternes": [
      "/formations/entreprise",
      "/formations/metiers",
      "/glossaire/human-in-the-loop"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (DGE), usage selon l'âge du dirigeant"
    ]
  },
  {
    "n": 108,
    "jourCible": "2027-03-18",
    "id": "C214",
    "question": "Les fonctions d'IA de nos logiciels s'activent toutes seules : faut-il les désactiver ?",
    "motCle": "fonctions IA activées par défaut",
    "intention": "décision",
    "modele": "actualite",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "Faire l'inventaire des IA arrivées sans qu'on les choisisse, et décider lesquelles garder.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/shadow-ai",
      "/glossaire/opt-out-training",
      "/stack-ia"
    ],
    "sourcesOfficielles": [
      "CNIL, fiches « Utiliser l'IA générative dans les TPE et PME » (mars 2025)"
    ]
  },
  {
    "n": 109,
    "jourCible": "2027-03-19",
    "id": "C253",
    "question": "Qu'est-ce qu'une hallucination de l'IA, et comment la repérer dans un document de travail ?",
    "motCle": "hallucination IA",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Les sources citées aujourd'hui (IBM, Asana, Datacamp) restent théoriques : donner une grille de repérage sur un devis, un compte rendu, une citation de loi.",
    "longueurCible": 850,
    "liensInternes": [
      "/glossaire/hallucination",
      "/glossaire/human-in-the-loop",
      "/glossaire/rag"
    ],
    "sourcesOfficielles": [
      "OQLF, Vitrine linguistique (fiche « hallucination d'IA »)"
    ]
  },
  {
    "n": 110,
    "jourCible": "2027-03-20",
    "id": "C113",
    "question": "Je n'ai pas le temps de me former à l'IA : quel est le minimum pour un dirigeant ?",
    "motCle": "formation IA minimum dirigeant",
    "intention": "information",
    "modele": "guide",
    "cta": "journee-ia",
    "cible": "TPE",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "Pas un cours : trois usages sur ses propres tâches, pratiqués une semaine, et une règle de prudence.",
    "longueurCible": 1350,
    "liensInternes": [
      "/interventions/individuel",
      "/un-a-un",
      "/journee-ia"
    ]
  },
  {
    "n": 111,
    "jourCible": "2027-03-21",
    "id": "E30",
    "question": "Comment écrire un message délicat à un client (retard, refus, hausse de tarif) avec l'aide de l'IA ?",
    "motCle": "écrire des messages délicats aux clients avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Trois situations, une méthode : donner à l'IA le contexte et la relation, lui demander plusieurs tons, choisir et signer soi-même.",
    "longueurCible": 1200,
    "liensInternes": [
      "/implementation/par-fonction/ventes-prospection",
      "/implementation/par-fonction/service-client",
      "/glossaire/prompt"
    ]
  },
  {
    "n": 112,
    "jourCible": "2027-03-22",
    "id": "C391",
    "question": "Prospecter des propriétaires avec des courriers personnalisés par l'IA : qu'est-ce qui est permis ?",
    "motCle": "prospection des propriétaires et RGPD",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "L'IA personnalise le texte, pas le fichier : origine des adresses, information des personnes, droit d'opposition, et les limites à vérifier auprès de la CNIL.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/donnee-personnelle",
      "/rgpd",
      "/implementation/par-fonction/ventes-prospection"
    ],
    "sourcesOfficielles": [
      "CNIL, prospection commerciale",
      "CNIL, fiches immobilier"
    ]
  },
  {
    "n": 113,
    "jourCible": "2027-03-23",
    "id": "C489",
    "question": "Mes patients arrivent avec un diagnostic trouvé sur ChatGPT : comment le gérer en consultation ?",
    "motCle": "patient qui consulte ChatGPT",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "sante_medecine",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Accueillir la démarche plutôt que la balayer, corriger avec des sources reconnues, et proposer au patient des ressources fiables à consulter.",
    "longueurCible": 1300,
    "liensInternes": [
      "/glossaire/hallucination",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "HAS, « Intelligence artificielle en santé : bien l'utiliser et bien se protéger »"
    ]
  },
  {
    "n": 114,
    "jourCible": "2027-03-24",
    "id": "C141",
    "question": "L'AI Act a été en partie repoussé : qu'est-ce qui change vraiment pour ma PME en 2027 et 2028 ?",
    "motCle": "report AI Act PME",
    "intention": "information",
    "modele": "actualite",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "Uniquement ce que le règlement (UE) 2026/1744 a décalé (haut risque) et ce qu'il n'a pas reporté (article 4, article 50), lu depuis une PME qui UTILISE l'IA (pas qui la fabrique) ; le calendrier complet relève du guide C086.",
    "longueurCible": 1100,
    "liensInternes": [
      "/glossaire/ai-act",
      "/glossaire/systeme-ia-haut-risque",
      "/glossaire/maitrise-ia-article-4"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689 (AI Act), texte au JOUE",
      "règlement (UE) 2026/1744 (« omnibus numérique IA », JO du 24/07/2026, en vigueur le 27/07/2026)",
      "AI Act Service Desk de la Commission européenne"
    ]
  },
  {
    "n": 115,
    "jourCible": "2027-03-25",
    "id": "C403",
    "question": "Mes fournisseurs livrent en retard et je relance à la main : l'IA peut-elle suivre ça à ma place ?",
    "motCle": "relance des fournisseurs en retard",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Rapprocher commandes, accusés de réception et dates promises, préparer les relances et signaler les retards qui menacent une livraison client.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/processus",
      "/implementation/agents"
    ]
  },
  {
    "n": 116,
    "jourCible": "2027-03-26",
    "id": "C333",
    "question": "Quels outils d'IA pour un restaurant ou un commerce de proximité ?",
    "motCle": "IA restaurant commerce",
    "intention": "information",
    "modele": "selection",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "commerce_retail",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Partir des 34 % d'usage mesurés en commerce et en hébergement-restauration et lister les tâches de comptoir et de bureau concernées.",
    "longueurCible": 1450,
    "liensInternes": [
      "/implementation/par-fonction/marketing-communication",
      "/implementation/par-fonction/service-client",
      "/observatoire-ia"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026)"
    ]
  },
  {
    "n": 117,
    "jourCible": "2027-03-27",
    "id": "C422",
    "question": "Temps de conduite et de repos : l'IA peut-elle m'aider à lire les données du chronotachygraphe ?",
    "motCle": "analyse des temps de conduite",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Ce que les logiciels d'analyse font déjà, ce que l'IA peut ajouter (expliquer, anticiper un planning), et pourquoi la règle de référence reste le texte européen.",
    "longueurCible": 1000,
    "liensInternes": [
      "/implementation/par-fonction/donnees-pilotage",
      "/glossaire/hallucination"
    ],
    "sourcesOfficielles": [
      "Règlement (CE) n° 561/2006",
      "ministère chargé des Transports"
    ]
  },
  {
    "n": 118,
    "jourCible": "2027-03-28",
    "id": "C206",
    "question": "L'IA peut-elle rendre nos documents plus accessibles (sous-titres, langage simple, lecture vocale) ?",
    "motCle": "accessibilité documents IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Trois usages rapides (sous-titres, version simplifiée, lecture vocale) et les vérifications humaines nécessaires.",
    "longueurCible": 1250,
    "liensInternes": [
      "/implementation/documents",
      "/glossaire/synthese-vocale",
      "/glossaire/transcription"
    ],
    "sourcesOfficielles": [
      "Directive (UE) 2019/882 (acte européen sur l'accessibilité, applicable depuis le 28 juin 2025)",
      "Unapei (méthode FALC)"
    ]
  },
  {
    "n": 119,
    "jourCible": "2027-03-29",
    "id": "C002",
    "question": "Quelles tâches répétitives de mes équipes l'IA peut-elle vraiment reprendre, et comment le vérifier avant d'acheter quoi que ce soit ?",
    "motCle": "repérer les tâches répétitives automatisables",
    "intention": "décision",
    "modele": "guide-pilier",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Une semaine de relevé honnête vaut mieux que n'importe quel chiffre moyen de cabinet : on montre comment la faire.",
    "longueurCible": 2000,
    "liensInternes": [
      "/journee-ia",
      "/simulateur",
      "/roi"
    ]
  },
  {
    "n": 120,
    "jourCible": "2027-03-30",
    "id": "C300",
    "question": "Plan « Osez l'IA » : où en est-on des objectifs fixés par l'État pour 2030 ?",
    "motCle": "plan Osez l'IA bilan",
    "intention": "information",
    "modele": "actualite",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": true,
    "angle": "Rapprocher les objectifs officiels par taille d'entreprise du niveau mesuré en 2026 par le Baromètre France Num, chaque chiffre avec sa source et sa date.",
    "longueurCible": 1000,
    "liensInternes": [
      "/observatoire-ia",
      "/diagnostic",
      "/formations/entreprise"
    ],
    "sourcesOfficielles": [
      "entreprises.gouv.fr (plan Osez l'IA, 2025 et bilan 2026)",
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026)"
    ]
  },
  {
    "n": 121,
    "jourCible": "2027-03-31",
    "id": "C032",
    "question": "Peut-on rédiger contrats de travail, avenants ou courriers RH avec ChatGPT ?",
    "motCle": "documents RH avec ChatGPT",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "L'IA aide à la forme, pas au fond juridique : ce qu'on peut lui confier, ce qui doit passer par un modèle à jour ou un professionnel.",
    "longueurCible": 1100,
    "liensInternes": [
      "/implementation/par-fonction/ressources-humaines",
      "/glossaire/hallucination"
    ],
    "sourcesOfficielles": [
      "Code du travail (Légifrance)",
      "convention collective applicable"
    ]
  },
  {
    "n": 122,
    "jourCible": "2027-04-01",
    "id": "C331",
    "question": "Quels outils d'IA pour tenir la comptabilité et la facturation d'une PME ?",
    "motCle": "outils IA comptabilité PME",
    "intention": "information",
    "modele": "selection",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Une sélection par besoin (saisie des pièces, rapprochement bancaire, relances, lecture des factures reçues), avec ce que chaque outil fait ou ne fait pas ; la réforme de la facture électronique a son article dédié (C191).",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/par-fonction/administratif",
      "/implementation/crm-erp",
      "/glossaire/ocr"
    ],
    "sourcesOfficielles": [
      "impots.gouv.fr (facturation électronique, liste officielle des plateformes agréées)",
      "éditeurs cités : à recouper"
    ]
  },
  {
    "n": 123,
    "jourCible": "2027-04-02",
    "id": "C274",
    "question": "Quels mots de l'IA faut-il comprendre avant de signer un devis avec un prestataire ?",
    "motCle": "vocabulaire IA",
    "intention": "information",
    "modele": "selection",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Un mini-glossaire orienté contrat : API, RAG, token, DPA, hébergement, réversibilité… chaque mot avec la question à poser.",
    "longueurCible": 1500,
    "liensInternes": [
      "/glossaire",
      "/glossaire/api",
      "/demande-devis"
    ]
  },
  {
    "n": 124,
    "jourCible": "2027-04-03",
    "id": "C115",
    "question": "Je n'y comprends rien à l'IA : est-ce grave pour un chef d'entreprise ?",
    "motCle": "dirigeant qui ne comprend pas l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "journee-ia",
    "cible": "TPE",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "Pas besoin de comprendre le moteur pour conduire : les quatre notions utiles à un dirigeant, et celles qu'il peut ignorer.",
    "longueurCible": 1300,
    "liensInternes": [
      "/guide-ia",
      "/glossaire/intelligence-artificielle",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "France Num, « 10 réponses concrètes aux questions que se posent les dirigeants »"
    ]
  },
  {
    "n": 125,
    "jourCible": "2027-04-04",
    "id": "C181",
    "question": "Comment vérifier une réponse de l'IA avant de l'envoyer à un client ?",
    "motCle": "vérifier une réponse de l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "La relecture en cinq points, proportionnée à l'enjeu du document.",
    "longueurCible": 1250,
    "liensInternes": [
      "/glossaire/hallucination",
      "/glossaire/human-in-the-loop",
      "/journee-ia"
    ]
  },
  {
    "n": 126,
    "jourCible": "2027-04-05",
    "id": "C106",
    "question": "Aides publiques à l'IA en 2027 : lesquelles existent vraiment pour une TPE ou une PME ?",
    "motCle": "aides publiques IA PME 2027",
    "intention": "information",
    "modele": "selection",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "Un tableau par taille d'entreprise des aides à l'investissement IA (hors formation) : ce qui existe au niveau national, ce qui dépend de la région, ce qui est fermé, avec la fiche officielle de chacune.",
    "longueurCible": 1600,
    "liensInternes": [
      "/roi",
      "/formations/tarifs",
      "/audit/strategique-pme"
    ],
    "sourcesOfficielles": [
      "DGE, plan « Osez l'IA »",
      "Bpifrance (Prêt Boost IA, Diagnostic Data IA)",
      "Régions (fiches officielles des dispositifs)"
    ]
  },
  {
    "n": 127,
    "jourCible": "2027-04-06",
    "id": "C075",
    "question": "ChatGPT gratuit au bureau : mes données servent-elles à entraîner l'IA ?",
    "motCle": "ChatGPT gratuit données entreprise",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Le réglage qui existe, ce qu'il ne fait pas, et pourquoi un compte personnel au travail reste le vrai problème.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/opt-out-training",
      "/glossaire/shadow-ai",
      "/sous-processeurs"
    ],
    "sourcesOfficielles": [
      "Documentation officielle de l'éditeur (contrôles des données), datée au jour de la rédaction",
      "CNIL"
    ]
  },
  {
    "n": 128,
    "jourCible": "2027-04-07",
    "id": "C467",
    "question": "Déclaration PAC : l'IA peut-elle m'aider sans que je prenne de risque sur mes aides ?",
    "motCle": "déclaration PAC et IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Ce que l'IA peut faire (expliquer une notice, vérifier une liste de pièces) et ne doit pas faire (remplir à l'aveugle) ; la déclaration reste celle de l'exploitant ou de son conseiller.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/hallucination",
      "/implementation/par-fonction/administratif"
    ],
    "sourcesOfficielles": [
      "Telepac (ministère de l'Agriculture)",
      "Cour des comptes, rapport sur la déclaration PAC"
    ]
  },
  {
    "n": 129,
    "jourCible": "2027-04-08",
    "id": "C346",
    "question": "Un fournisseur décale une livraison : l'IA peut-elle m'aider à recaler le planning de chantier sans tout refaire ?",
    "motCle": "planning de chantier avec l'IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Ce que l'IA sait faire (repérer les tâches impactées, rédiger les messages aux équipes et au client) et ce qu'elle ne sait pas (connaître les contraintes réelles du chantier).",
    "longueurCible": 1000,
    "liensInternes": [
      "/implementation/par-fonction/metier-production",
      "/implementation/agents"
    ]
  },
  {
    "n": 130,
    "jourCible": "2027-04-09",
    "id": "C091",
    "question": "Analyse d'impact (AIPD) : quand un projet d'IA m'oblige-t-il à en faire une ?",
    "motCle": "AIPD projet IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Les critères de la CNIL appliqués à trois projets courants de PME, et pourquoi documenter même une réponse négative.",
    "longueurCible": 1100,
    "liensInternes": [
      "/rgpd",
      "/glossaire/rgpd-gdpr"
    ],
    "sourcesOfficielles": [
      "CNIL (liste des traitements soumis à AIPD)",
      "RGPD art. 35",
      "lignes directrices CEPD"
    ]
  },
  {
    "n": 131,
    "jourCible": "2027-04-10",
    "id": "C132",
    "question": "Comment mesurer, trois mois après, si l'IA a vraiment changé quelque chose ?",
    "motCle": "mesurer les résultats de l'IA",
    "intention": "décision",
    "modele": "guide",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Comparer à la situation de départ notée avant de commencer : sans point zéro, aucun bilan honnête.",
    "longueurCible": 1400,
    "liensInternes": [
      "/roi",
      "/glossaire/roi-ia",
      "/journee-ia"
    ]
  },
  {
    "n": 132,
    "jourCible": "2027-04-11",
    "id": "C231",
    "question": "Restaurant : l'IA peut-elle aider à prévoir la fréquentation et les commandes ?",
    "motCle": "IA restaurant prévision",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "restauration_hotellerie",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Ce qu'il faut d'historique pour prévoir, et la version simple à partir des réservations et de la météo.",
    "longueurCible": 1150,
    "liensInternes": [
      "/formations/secteurs",
      "/implementation/par-fonction/donnees-pilotage",
      "/glossaire/machine-learning"
    ]
  },
  {
    "n": 133,
    "jourCible": "2027-04-12",
    "id": "C373",
    "question": "Expliquer son bilan à un client qui ne lit pas les chiffres : l'IA peut-elle aider l'expert-comptable ?",
    "motCle": "présenter le bilan à un client",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Préparer une page en langage simple et trois questions à poser au dirigeant ; les chiffres viennent des comptes validés, l'IA ne fait que les mettre en mots.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/par-fonction/donnees-pilotage",
      "/interventions/dirigeants"
    ]
  },
  {
    "n": 134,
    "jourCible": "2027-04-13",
    "id": "C450",
    "question": "Structure d'insertion : l'IA peut-elle alléger les bilans de parcours sans réduire les personnes à des cases ?",
    "motCle": "bilans de parcours insertion",
    "intention": "décision",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "collectivites_public",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Ce que l'IA peut mettre en forme (synthèses à partir des notes du conseiller) et ce qui reste du jugement professionnel ; vigilance renforcée sur les données personnelles.",
    "longueurCible": 1200,
    "liensInternes": [
      "/glossaire/donnee-personnelle",
      "/glossaire/human-in-the-loop"
    ],
    "sourcesOfficielles": [
      "CNIL",
      "ministère du Travail (insertion par l'activité économique)"
    ]
  },
  {
    "n": 135,
    "jourCible": "2027-04-14",
    "id": "E31",
    "question": "Avant d'envoyer une offre commerciale, l'IA peut-elle traquer les fautes et les incohérences d'une page à l'autre ?",
    "motCle": "relire une offre commerciale avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Faire relire les chiffres, les noms et les engagements d'une page à l'autre, pas seulement l'orthographe, et garder la dernière lecture pour soi.",
    "longueurCible": 1250,
    "liensInternes": [
      "/implementation/documents",
      "/implementation/par-fonction/ventes-prospection",
      "/glossaire/hallucination"
    ]
  },
  {
    "n": 136,
    "jourCible": "2027-04-15",
    "id": "C289",
    "question": "Diagnostic subventionné, audit privé ou Journée IA : comment choisir son premier accompagnement ?",
    "motCle": "premier accompagnement IA PME",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Comparer honnêtement délai, livrables, présence sur place et formation incluse ; la Journée IA est une option parmi d'autres.",
    "longueurCible": 1500,
    "liensInternes": [
      "/journee-ia",
      "/audit",
      "/prix-audit-ia"
    ],
    "sourcesOfficielles": [
      "entreprises.gouv.fr (plan Osez l'IA)",
      "Bpifrance"
    ]
  },
  {
    "n": 137,
    "jourCible": "2027-04-16",
    "id": "C042",
    "question": "Comment calculer le retour sur investissement d'un projet IA avant de signer ?",
    "motCle": "calculer le ROI d'un projet IA",
    "intention": "décision",
    "modele": "guide-pilier",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Un calcul en quatre lignes que le dirigeant peut refaire seul, avec l'hypothèse la plus prudente en premier.",
    "longueurCible": 2200,
    "liensInternes": [
      "/roi",
      "/simulateur",
      "/journee-ia"
    ]
  },
  {
    "n": 138,
    "jourCible": "2027-04-17",
    "id": "C162",
    "question": "Make, Zapier ou n8n : quel outil d'automatisation pour une petite entreprise ?",
    "motCle": "Make Zapier n8n comparatif",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Le bon outil dépend de qui le maintiendra dans un an, pas de la démonstration du premier jour.",
    "longueurCible": 1600,
    "liensInternes": [
      "/implementation/no-code",
      "/glossaire/workflow",
      "/glossaire/webhook"
    ],
    "sourcesOfficielles": [
      "Pages tarifs officielles des trois éditeurs (date de consultation)"
    ]
  },
  {
    "n": 139,
    "jourCible": "2027-04-18",
    "id": "C018",
    "question": "Peut-on sanctionner un salarié qui a mis des données confidentielles dans une IA ?",
    "motCle": "sanction salarié usage IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "La sanction dépend d'abord de la règle posée avant : sans consigne écrite et connue, la question est mal engagée.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/charte-ia",
      "/glossaire/shadow-ai"
    ],
    "sourcesOfficielles": [
      "Code du travail (règlement intérieur, art. L.1321-1 et s.) — Légifrance"
    ]
  },
  {
    "n": 140,
    "jourCible": "2027-04-19",
    "id": "C073",
    "question": "Automatisation, RPA, IA : quelle différence pour un dirigeant qui veut juste que ça marche ?",
    "motCle": "différence automatisation et IA",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Une règle simple : si la tâche suit toujours le même chemin, pas besoin d'IA ; si elle demande de lire ou de juger, l'IA entre en jeu.",
    "longueurCible": 1450,
    "liensInternes": [
      "/glossaire/rpa",
      "/glossaire/automatisation",
      "/implementation/no-code"
    ]
  },
  {
    "n": 141,
    "jourCible": "2027-04-20",
    "id": "C462",
    "question": "Mes stagiaires rendent des travaux écrits par ChatGPT : je change mes évaluations ou j'interdis ?",
    "motCle": "évaluation et IA générative",
    "intention": "décision",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Pourquoi les détecteurs ne tranchent pas, comment déplacer l'évaluation vers ce que l'IA ne fait pas (oral, mise en situation), et quoi écrire dans le règlement intérieur.",
    "longueurCible": 1300,
    "liensInternes": [
      "/glossaire/ia-generative",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Code du travail, art. L6352-3 (règlement intérieur des organismes de formation)"
    ]
  },
  {
    "n": 142,
    "jourCible": "2027-04-21",
    "id": "C294",
    "question": "La France est-elle en retard sur l'IA en entreprise par rapport au reste de l'Europe ?",
    "motCle": "France IA Europe comparaison",
    "intention": "information",
    "modele": "chiffres",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": true,
    "angle": "Montrer que l'écart (18,16 % contre 19,95 % en 2025) se concentre sur les 10-49 personnes occupées, la France étant au niveau de l'UE au-delà de 50.",
    "longueurCible": 1300,
    "liensInternes": [
      "/ressources",
      "/observatoire-ia"
    ],
    "sourcesOfficielles": [
      "Eurostat isoc_eb_ai (2024-2025)",
      "Insee Première n° 2120"
    ]
  },
  {
    "n": 143,
    "jourCible": "2027-04-22",
    "id": "C065",
    "question": "Classer et retrouver nos documents : l'IA peut-elle remplacer le dossier « Divers » du serveur ?",
    "motCle": "classer ses documents avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Retrouver avant de ranger : la recherche par le sens dans ses propres fichiers, et les règles de nommage qui la rendent fiable.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/structuration",
      "/glossaire/semantic-search",
      "/glossaire/rag"
    ]
  },
  {
    "n": 144,
    "jourCible": "2027-04-23",
    "id": "C153",
    "question": "Peut-on donner à l'IA des articles, photos ou documents trouvés sur Internet ?",
    "motCle": "droit d'auteur contenus fournis à l'IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "juridique",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "L'envers du sujet propriété : ce qu'on a le droit de fournir à l'IA, pas ce qu'elle produit.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/ia-generative",
      "/glossaire/donnees-entrainement",
      "/glossaire/opt-out-training"
    ],
    "sourcesOfficielles": [
      "Code de la propriété intellectuelle (art. L122-5-3, fouille de textes et de données)",
      "Directive (UE) 2019/790"
    ]
  },
  {
    "n": 145,
    "jourCible": "2027-04-24",
    "id": "C416",
    "question": "Dépannage informatique : comment transformer nos tickets résolus en base de connaissances utilisable ?",
    "motCle": "base de connaissances support informatique",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "artisanat_services",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Résumer chaque ticket clos en fiche réutilisable, retirer les données personnelles, et faire valider par le technicien qui a résolu.",
    "longueurCible": 1250,
    "liensInternes": [
      "/glossaire/base-de-connaissances",
      "/glossaire/pii-detection",
      "/journee-ia"
    ]
  },
  {
    "n": 146,
    "jourCible": "2027-04-25",
    "id": "C364",
    "question": "Peut-on générer des avis clients avec l'IA pour lancer un nouveau produit ?",
    "motCle": "faux avis clients IA",
    "intention": "décision",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "commerce_retail",
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Réponse nette : non, et pourquoi (faux avis = pratique commerciale trompeuse ; l'article n'est jamais un mode d'emploi). Puis ce que l'IA peut faire honnêtement : inviter les vrais clients à donner leur avis au bon moment.",
    "longueurCible": 800,
    "liensInternes": [
      "/implementation/par-fonction/service-client",
      "/glossaire/ia-generative"
    ],
    "sourcesOfficielles": [
      "DGCCRF, avis en ligne",
      "Code de la consommation, art. L121-4"
    ]
  },
  {
    "n": 147,
    "jourCible": "2027-04-26",
    "id": "C152",
    "question": "Les textes de mon site écrits avec l'IA sont-ils pénalisés par Google ?",
    "motCle": "contenu IA pénalisé Google",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Ce que Google dit vraiment (la qualité, pas l'outil) et les trois pratiques qui, elles, font chuter un site.",
    "longueurCible": 1300,
    "liensInternes": [
      "/glossaire/ia-et-seo",
      "/visibilite-entreprise",
      "/glossaire/geo"
    ],
    "sourcesOfficielles": [
      "Google Search Central, « Conseils de la recherche Google sur le contenu généré par IA » (février 2023) et règles anti-spam (mars 2024)"
    ]
  },
  {
    "n": 148,
    "jourCible": "2027-04-27",
    "id": "C022",
    "question": "Comment éviter que l'IA crée deux vitesses dans l'équipe, ceux qui s'y mettent et les autres ?",
    "motCle": "écart d'usage de l'IA dans l'équipe",
    "intention": "information",
    "modele": "analyse",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Le binôme et la tâche commune plutôt que la formation descendante : faire apprendre les uns par les autres.",
    "longueurCible": 1300,
    "liensInternes": [
      "/journee-ia",
      "/formations/metiers"
    ]
  },
  {
    "n": 149,
    "jourCible": "2027-04-28",
    "id": "C080",
    "question": "Comptes IA partagés entre salariés : pourquoi c'est risqué et comment s'organiser ?",
    "motCle": "compte IA partagé salariés",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Un compte partagé, c'est un historique partagé et aucun moyen de couper l'accès au départ d'un salarié.",
    "longueurCible": 900,
    "liensInternes": [
      "/glossaire/gouvernance-ia",
      "/stack-ia"
    ]
  },
  {
    "n": 150,
    "jourCible": "2027-04-29",
    "id": "C347",
    "question": "Répondre à un marché public de travaux avec l'IA : le mémoire technique peut-il être rédigé plus vite sans être générique ?",
    "motCle": "mémoire technique avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Partir des critères de notation du règlement de consultation et des vraies références de l'entreprise ; l'IA aide à structurer, jamais à inventer moyens ou chantiers.",
    "longueurCible": 1800,
    "liensInternes": [
      "/implementation/documents",
      "/implementation/par-fonction/ventes-prospection",
      "/glossaire/rag"
    ],
    "sourcesOfficielles": [
      "Code de la commande publique (Légifrance)",
      "DAJ de Bercy, guides de l'achat public"
    ]
  },
  {
    "n": 151,
    "jourCible": "2027-04-30",
    "id": "C095",
    "question": "Système d'IA à haut risque : comment savoir si un de mes logiciels en est un ?",
    "motCle": "système d'IA à haut risque",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Repérer par l'usage, pas par la technologie : recrutement, crédit, accès à un service essentiel… et ce que ça demande au déployeur.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/systeme-ia-haut-risque",
      "/glossaire/ai-act"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689, art. 6 et annexe III (calendrier à vérifier dans la version consolidée)"
    ]
  },
  {
    "n": 152,
    "jourCible": "2027-05-01",
    "id": "C389",
    "question": "Estimer un bien avec l'IA : peut-on s'appuyer dessus pour un avis de valeur ?",
    "motCle": "estimation immobilière par l'IA",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Ce que valent les estimations automatiques, à partir de quelles données publiques, et pourquoi l'avis de valeur reste un travail de terrain que l'agent signe.",
    "longueurCible": 1300,
    "liensInternes": [
      "/glossaire/hallucination",
      "/implementation/par-fonction/donnees-pilotage"
    ],
    "sourcesOfficielles": [
      "data.gouv.fr, base « Demandes de valeurs foncières » (DVF)"
    ]
  },
  {
    "n": 153,
    "jourCible": "2027-05-02",
    "id": "C479",
    "question": "Médecin libéral : puis-je faire rédiger mes comptes rendus par une IA qui écoute la consultation ?",
    "motCle": "assistant IA en consultation",
    "intention": "décision",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "sante_medecine",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Les questions à poser avant tout outil (hébergement certifié, contrat, information du patient), et la règle qui ne bouge pas : le médecin relit et signe.",
    "longueurCible": 1500,
    "liensInternes": [
      "/glossaire/transcription",
      "/glossaire/donnee-personnelle",
      "/rgpd"
    ],
    "sourcesOfficielles": [
      "Code de la santé publique, art. L1111-8 (hébergement des données de santé)",
      "Agence du numérique en santé, référentiel HDS",
      "CNOM"
    ]
  },
  {
    "n": 154,
    "jourCible": "2027-05-03",
    "id": "C395",
    "question": "Chiffrer un devis technique sur plan en moins de temps : que peut faire l'IA dans un atelier ?",
    "motCle": "devis technique industriel",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Lire la demande, retrouver les pièces similaires déjà chiffrées, préparer la trame ; le chiffreur garde les temps machine et les marges.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/par-fonction/ventes-prospection",
      "/glossaire/semantic-search"
    ]
  },
  {
    "n": 155,
    "jourCible": "2027-05-04",
    "id": "C264",
    "question": "Qu'est-ce que l'OCR, et que change l'IA pour lire factures et bons de livraison ?",
    "motCle": "OCR IA factures",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Expliquer l'écart entre reconnaître des caractères (OCR) et comprendre un document (IA), avec le 13-14 % d'usage « analyse de documents » mesuré par France Num.",
    "longueurCible": 850,
    "liensInternes": [
      "/glossaire/ocr",
      "/implementation/documents",
      "/implementation/par-fonction/administratif"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026)"
    ]
  },
  {
    "n": 156,
    "jourCible": "2027-05-05",
    "id": "C425",
    "question": "Écarts d'inventaire en entrepôt : l'IA peut-elle m'aider à comprendre d'où ils viennent ?",
    "motCle": "écarts d'inventaire entrepôt",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Croiser mouvements, réceptions et préparations pour proposer des causes probables à vérifier sur le terrain ; l'IA ne remplace pas le comptage.",
    "longueurCible": 1100,
    "liensInternes": [
      "/implementation/par-fonction/donnees-pilotage",
      "/implementation/structuration"
    ]
  },
  {
    "n": 157,
    "jourCible": "2027-05-06",
    "id": "C276",
    "question": "Version gratuite ou offre entreprise d'un assistant IA : qu'est-ce qui change vraiment ?",
    "motCle": "IA gratuite ou payante entreprise",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Appuyer sur le chiffre France Num (84 % d'impact jugé positif chez les payants contre 56 % chez les gratuits) sans en faire une causalité, puis comparer contrat, données, administration.",
    "longueurCible": 1500,
    "liensInternes": [
      "/stack-ia",
      "/glossaire/opt-out-training",
      "/observatoire-ia"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026)"
    ]
  },
  {
    "n": 158,
    "jourCible": "2027-05-07",
    "id": "E35",
    "question": "Peut-on remplir les questionnaires de nos clients donneurs d'ordre plus vite avec l'IA ?",
    "motCle": "remplir les questionnaires fournisseurs avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Constituer une base de réponses validées une fois, la faire réutiliser par l'IA, et faire relire tout ce qui engage l'entreprise.",
    "longueurCible": 1200,
    "liensInternes": [
      "/implementation/documents",
      "/glossaire/rag",
      "/implementation/par-fonction/administratif"
    ]
  },
  {
    "n": 159,
    "jourCible": "2027-05-08",
    "id": "C237",
    "question": "Entreprise agroalimentaire : l'IA peut-elle aider à tenir la traçabilité et le plan HACCP ?",
    "motCle": "IA agroalimentaire traçabilité",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "L'IA aide à tenir et relire les enregistrements ; la décision sanitaire reste au responsable qualité.",
    "longueurCible": 1300,
    "liensInternes": [
      "/formations/secteurs",
      "/implementation/documents",
      "/glossaire/human-in-the-loop"
    ],
    "sourcesOfficielles": [
      "Règlement (CE) n° 852/2004 (hygiène, HACCP)",
      "Règlement (CE) n° 178/2002 (traçabilité)"
    ]
  },
  {
    "n": 160,
    "jourCible": "2027-05-09",
    "id": "C196",
    "question": "Comment fixer ses prix quand l'IA fait gagner du temps sur nos prestations ?",
    "motCle": "prix prestation et IA",
    "intention": "décision",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "Le temps passé baisse, la valeur non : passer du taux horaire au forfait sans perdre la confiance du client.",
    "longueurCible": 1300,
    "liensInternes": [
      "/interventions/dirigeants",
      "/un-a-un",
      "/roi"
    ]
  },
  {
    "n": 161,
    "jourCible": "2027-05-10",
    "id": "C278",
    "question": "No-code ou développement sur mesure : comment automatiser une tâche dans une PME ?",
    "motCle": "no-code ou sur mesure IA",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Trancher par trois critères : volume, criticité, dépendance à une personne qui sait maintenir le scénario.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/no-code",
      "/implementation/ia-custom",
      "/glossaire/no-code"
    ]
  },
  {
    "n": 162,
    "jourCible": "2027-05-11",
    "id": "C030",
    "question": "Comment préparer l'intégration d'un nouveau salarié avec l'IA : livret d'accueil, premières semaines, questions fréquentes ?",
    "motCle": "onboarding avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Le nouveau pose les mêmes questions que les précédents : on les rassemble une fois, l'IA aide à y répondre, un humain reste le parrain.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/ressources-humaines",
      "/glossaire/base-de-connaissances",
      "/implementation/chatbot"
    ]
  },
  {
    "n": 163,
    "jourCible": "2027-05-12",
    "id": "C006",
    "question": "Je retape les mêmes informations dans trois logiciels : l'IA peut-elle faire le lien entre eux ?",
    "motCle": "double saisie entre logiciels",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Souvent, la double saisie relève d'une simple automatisation sans IA : on dit honnêtement quand l'IA est inutile.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/integrations",
      "/implementation/no-code",
      "/glossaire/automatisation"
    ]
  },
  {
    "n": 164,
    "jourCible": "2027-05-13",
    "id": "C246",
    "question": "Quels métiers de mon entreprise l'IA va-t-elle le plus transformer ?",
    "motCle": "métiers transformés par l'IA",
    "intention": "information",
    "modele": "chiffres",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": true,
    "angle": "Lire les indices d'exposition des métiers et les traduire en postes concrets d'une PME.",
    "longueurCible": 1300,
    "liensInternes": [
      "/formations/metiers",
      "/implementation/par-fonction",
      "/observatoire-ia"
    ],
    "sourcesOfficielles": [
      "OIT (indice d'exposition, mai 2025)",
      "OCDE, Perspectives de l'emploi",
      "DARES (à sourcer)"
    ]
  },
  {
    "n": 165,
    "jourCible": "2027-05-14",
    "id": "C298",
    "question": "Cybersécurité et IA : combien de TPE et PME ont subi un incident, et faut-il s'en inquiéter ?",
    "motCle": "cybersécurité TPE PME chiffres",
    "intention": "information",
    "modele": "chiffres",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "53 % des dirigeants craignent la perte de données, 39 % ont subi un incident en 12 mois : relier ces chiffres aux règles d'usage de l'IA.",
    "longueurCible": 1250,
    "liensInternes": [
      "/observatoire-ia",
      "/glossaire/hypertrucage",
      "/rgpd"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026)",
      "Cybermalveillance.gouv.fr",
      "ANSSI"
    ]
  },
  {
    "n": 166,
    "jourCible": "2027-05-15",
    "id": "C431",
    "question": "Hôtel indépendant : comment répondre aux mails des voyageurs sans y passer la matinée ?",
    "motCle": "répondre aux demandes des voyageurs",
    "intention": "information",
    "modele": "guide",
    "cta": "journee-ia",
    "cible": "TPE",
    "secteurSlug": "restauration_hotellerie",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Trier les demandes, préparer des réponses à partir des informations de l'hôtel, garder pour la réception tout ce qui engage un tarif ou une exception.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/par-fonction/service-client",
      "/glossaire/base-de-connaissances",
      "/journee-ia"
    ]
  },
  {
    "n": 167,
    "jourCible": "2027-05-16",
    "id": "C192",
    "question": "L'IA peut-elle repérer les erreurs dans nos factures avant qu'elles partent ?",
    "motCle": "erreurs de facturation IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Les erreurs typiques (prix, remises, mentions) et les contrôles automatiques qui les attrapent.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/administratif",
      "/implementation/processus",
      "/glossaire/human-in-the-loop"
    ],
    "sourcesOfficielles": [
      "Code de commerce art. L441-9 (mentions obligatoires des factures)"
    ]
  },
  {
    "n": 168,
    "jourCible": "2027-05-17",
    "id": "C328",
    "question": "Quels outils d'IA gratuits pour une TPE en 2027 ?",
    "motCle": "outils IA gratuits TPE",
    "intention": "décision",
    "modele": "selection",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "Les sélections citées sont des blogs commerciaux aux quotas non datés : retenir 10 outils, avec limites de l'offre gratuite et conditions de données relevées à date.",
    "longueurCible": 1450,
    "liensInternes": [
      "/stack-ia",
      "/glossaire/opt-out-training",
      "/observatoire-ia"
    ],
    "sourcesOfficielles": [
      "Pages officielles des éditeurs, relevées et datées",
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026) (52 % des utilisatrices surtout sur du gratuit)"
    ]
  },
  {
    "n": 169,
    "jourCible": "2027-05-18",
    "id": "C252",
    "question": "Qu'est-ce qu'un LLM, et pourquoi un dirigeant devrait-il savoir ce que c'est ?",
    "motCle": "LLM définition",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Expliquer le LLM comme le moteur sous ChatGPT, Copilot ou Le Chat, pour comprendre pourquoi les réponses varient d'un essai à l'autre.",
    "longueurCible": 850,
    "liensInternes": [
      "/glossaire/llm",
      "/glossaire/modele-de-fondation",
      "/stack-ia"
    ]
  },
  {
    "n": 170,
    "jourCible": "2027-05-19",
    "id": "C160",
    "question": "Nous payons des abonnements IA pour toute l'équipe : comment savoir s'ils sont vraiment utilisés ?",
    "motCle": "licences IA inutilisées",
    "intention": "décision",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Le bilan à trois mois : lire les tableaux d'usage, reclasser les licences, sans fliquer personne.",
    "longueurCible": 1200,
    "liensInternes": [
      "/stack-ia",
      "/glossaire/roi-ia",
      "/formations/entreprise"
    ]
  },
  {
    "n": 171,
    "jourCible": "2027-05-20",
    "id": "C122",
    "question": "Une journée suffit-elle vraiment pour savoir quoi faire de l'IA dans mon entreprise ?",
    "motCle": "audit IA en une journée",
    "intention": "information",
    "modele": "analyse",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Ce qu'une journée sur place permet (observer les tâches réelles, former sur elles) et ce qu'elle ne remplace pas (un projet de développement).",
    "longueurCible": 1300,
    "liensInternes": [
      "/journee-ia",
      "/methodologie"
    ],
    "sourcesOfficielles": [
      "Fiche offre interne : src/content/journee-ia-commun.ts (rapport, délai, remboursement, condition)"
    ]
  },
  {
    "n": 172,
    "jourCible": "2027-05-21",
    "id": "C339",
    "question": "Quels prompts types un dirigeant peut-il réutiliser chaque semaine ?",
    "motCle": "prompts dirigeant",
    "intention": "information",
    "modele": "selection",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "Dix modèles de prompts commentés (synthèse, contradicteur, préparation d'entretien…) avec la vérification attendue pour chacun.",
    "longueurCible": 1500,
    "liensInternes": [
      "/interventions/dirigeants",
      "/glossaire/prompt",
      "/un-a-un"
    ]
  },
  {
    "n": 173,
    "jourCible": "2027-05-22",
    "id": "C365",
    "question": "Surveiller les prix de mes concurrents avec l'IA, c'est faisable pour une petite enseigne ?",
    "motCle": "veille tarifaire concurrents",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "commerce_retail",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Ce qu'une petite enseigne peut suivre sans outil coûteux, la limite des pages publiques, et pourquoi le prix n'est qu'une donnée parmi d'autres pour décider.",
    "longueurCible": 1000,
    "liensInternes": [
      "/implementation/par-fonction/donnees-pilotage",
      "/implementation/agents"
    ]
  },
  {
    "n": 174,
    "jourCible": "2027-05-23",
    "id": "C198",
    "question": "Peut-on écrire les posts LinkedIn de l'entreprise avec l'IA sans que ça se voie ?",
    "motCle": "posts LinkedIn IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Partir de vos vraies histoires de terrain, l'IA met en forme ; jamais l'inverse.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/par-fonction/marketing-communication",
      "/glossaire/ia-generative",
      "/visibilite-entreprise"
    ]
  },
  {
    "n": 175,
    "jourCible": "2027-05-24",
    "id": "C330",
    "question": "Quels outils d'IA pour un artisan ou une entreprise du bâtiment ?",
    "motCle": "IA bâtiment artisan",
    "intention": "information",
    "modele": "selection",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Partir des 30 % d'usage mesurés dans le bâtiment (France Num 2026) et des tâches de bureau du soir : photos de chantier, dossiers, planning.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/metier-production",
      "/formations/metiers",
      "/observatoire-ia"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026)"
    ]
  },
  {
    "n": 176,
    "jourCible": "2027-05-25",
    "id": "C306",
    "question": "Est-il légal d'utiliser ChatGPT au travail avec des données de clients ?",
    "motCle": "ChatGPT RGPD entreprise",
    "intention": "information",
    "modele": "guide-pilier",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Les sources citées (CNIL) portent surtout sur le développement des modèles ; répondre pour le déploiement : base légale, information, offre et contrat.",
    "longueurCible": 2300,
    "liensInternes": [
      "/rgpd",
      "/glossaire/donnee-personnelle",
      "/glossaire/dpa"
    ],
    "sourcesOfficielles": [
      "CNIL (fiches IA, recommandations 2024-2025)",
      "RGPD art. 5, 6, 28"
    ]
  },
  {
    "n": 177,
    "jourCible": "2027-05-26",
    "id": "C197",
    "question": "Comment préparer une campagne de prospection avec l'IA sans tomber dans le spam ?",
    "motCle": "prospection commerciale IA",
    "intention": "information",
    "modele": "guide-pilier",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Cibler moins et mieux : l'IA prépare la recherche et le premier jet, le commercial signe le message.",
    "longueurCible": 2000,
    "liensInternes": [
      "/implementation/par-fonction/ventes-prospection",
      "/implementation/crm-erp",
      "/glossaire/donnee-personnelle"
    ],
    "sourcesOfficielles": [
      "CNIL, règles de la prospection commerciale par courrier électronique (B2B)",
      "Code des postes et communications électroniques art. L34-5"
    ]
  },
  {
    "n": 178,
    "jourCible": "2027-05-27",
    "id": "C337",
    "question": "Quels outils d'IA pour les ressources humaines d'une PME, hors tri de candidatures ?",
    "motCle": "IA ressources humaines PME",
    "intention": "information",
    "modele": "selection",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Usages RH à faible risque (fiches de poste, livret d'accueil, FAQ interne) séparés des usages à haut risque de l'annexe III.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/ressources-humaines",
      "/glossaire/systeme-ia-haut-risque",
      "/glossaire/biais"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689 (AI Act) sur EUR-Lex, modifié par le règlement (UE) 2026/1744 (JO du 24/07/2026) (annexe III point 4)"
    ]
  },
  {
    "n": 179,
    "jourCible": "2027-05-28",
    "id": "C010",
    "question": "Que vaut une heure de mon temps de dirigeant, et quelles tâches devraient sortir de mon bureau en premier ?",
    "motCle": "coût horaire du dirigeant",
    "intention": "décision",
    "modele": "guide",
    "cta": "journee-ia",
    "cible": "TPE",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "Un calcul que le dirigeant fait lui-même sur ses chiffres, puis un tri en trois colonnes : garder, déléguer, confier à l'IA.",
    "longueurCible": 1200,
    "liensInternes": [
      "/roi",
      "/interventions/dirigeants",
      "/journee-ia"
    ]
  },
  {
    "n": 180,
    "jourCible": "2027-05-29",
    "id": "C044",
    "question": "Diagnostic Data IA de Bpifrance : est-ce pour ma PME, et qu'est-ce que ça m'apporte ?",
    "motCle": "Diagnostic Data IA Bpifrance",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Éligibilité, part prise en charge et durée selon la fiche officielle, puis pour qui ce format est trop lourd ou trop léger.",
    "longueurCible": 1000,
    "liensInternes": [
      "/audit/strategique-pme",
      "/audit",
      "/comparaisons/internalisation-vs-externalisation"
    ],
    "sourcesOfficielles": [
      "Bpifrance (fiche Diagnostic Data IA)",
      "DGE, programme IA Booster France 2030 (sources divergentes sur le taux : vérifier)"
    ]
  },
  {
    "n": 181,
    "jourCible": "2027-05-30",
    "id": "C110",
    "question": "Faut-il une licence d'IA pour chaque salarié dans une équipe de quinze personnes ?",
    "motCle": "nombre de licences IA",
    "intention": "décision",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Commencer par ceux qui ont une tâche identifiée, mesurer l'usage réel, puis étendre : la règle qui évite les licences dormantes.",
    "longueurCible": 900,
    "liensInternes": [
      "/stack-ia",
      "/roi"
    ],
    "sourcesOfficielles": [
      "Conditions tarifaires officielles des éditeurs (minimum de sièges, prorata), datées"
    ]
  },
  {
    "n": 182,
    "jourCible": "2027-05-31",
    "id": "C013",
    "question": "Mes salariés ont peur que l'IA prenne leur poste : qu'est-ce que je leur dis, concrètement ?",
    "motCle": "rassurer les salariés sur l'IA",
    "intention": "décision",
    "modele": "guide-pilier",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Ne pas promettre ce qu'on ne sait pas : dire ce qui change, ce qui ne change pas, et ce qu'on décidera ensemble.",
    "longueurCible": 2100,
    "liensInternes": [
      "/journee-ia",
      "/formations/entreprise",
      "/glossaire/charte-ia"
    ],
    "sourcesOfficielles": [
      "CESE (avis sur l'IA et le travail, 2025)"
    ]
  },
  {
    "n": 183,
    "jourCible": "2027-06-01",
    "id": "C215",
    "question": "Les extensions d'IA du navigateur et les assistants de messagerie lisent-ils nos données ?",
    "motCle": "extensions IA navigateur risques",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Ce qu'une extension voit réellement, et la règle simple pour l'équipe : liste blanche.",
    "longueurCible": 1100,
    "liensInternes": [
      "/glossaire/shadow-ai",
      "/glossaire/prompt-injection",
      "/glossaire/donnee-personnelle"
    ],
    "sourcesOfficielles": [
      "ANSSI",
      "cybermalveillance.gouv.fr"
    ]
  },
  {
    "n": 184,
    "jourCible": "2027-06-02",
    "id": "C009",
    "question": "Peut-on faire préparer nos procédures et modes opératoires par l'IA à partir de vidéos ou de photos du poste ?",
    "motCle": "mode opératoire à partir de vidéo IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Partir de ce que l'opérateur montre, pas de ce qu'il écrit : la vidéo du geste devient une fiche relue par lui.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/par-fonction/metier-production",
      "/glossaire/vision-multimodal"
    ]
  },
  {
    "n": 185,
    "jourCible": "2027-06-03",
    "id": "C130",
    "question": "Comment écrire de bonnes consignes à l'IA quand on n'est pas technicien ?",
    "motCle": "écrire une bonne consigne à l'IA",
    "intention": "information",
    "modele": "guide-pilier",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Comme pour briefer un nouveau collègue : contexte, tâche, exemple, format attendu — avec un avant/après sur une tâche réelle.",
    "longueurCible": 2100,
    "liensInternes": [
      "/glossaire/prompt",
      "/glossaire/prompt-engineering",
      "/glossaire/few-shot"
    ],
    "sourcesOfficielles": [
      "France Num (5 compétences clés pour utiliser l'IA générative)"
    ]
  },
  {
    "n": 186,
    "jourCible": "2027-06-04",
    "id": "C385",
    "question": "Syndic : comment répondre aux dizaines de mails de copropriétaires sans y passer mes journées ?",
    "motCle": "répondre aux copropriétaires",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Trier les messages par sujet et urgence, préparer des réponses à partir des documents de l'immeuble, garder pour soi tout ce qui touche à un sinistre ou à un litige.",
    "longueurCible": 1200,
    "liensInternes": [
      "/implementation/par-fonction/service-client",
      "/glossaire/base-de-connaissances",
      "/journee-ia"
    ]
  },
  {
    "n": 187,
    "jourCible": "2027-06-05",
    "id": "C481",
    "question": "Infirmière libérale : l'IA peut-elle m'aider à organiser mes tournées et mon administratif ?",
    "motCle": "IA pour infirmier libéral",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "sante_medecine",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Ce qui relève de l'organisation (tournées, rappels, courriers) et peut être aidé, ce qui touche aux soins et reste dans le logiciel métier, données de santé obligent.",
    "longueurCible": 1000,
    "liensInternes": [
      "/implementation/par-fonction/administratif",
      "/implementation/agents"
    ],
    "sourcesOfficielles": [
      "Ordre national des infirmiers",
      "Agence du numérique en santé"
    ]
  },
  {
    "n": 188,
    "jourCible": "2027-06-06",
    "id": "C273",
    "question": "Qu'est-ce que la vision par ordinateur, et peut-elle servir au contrôle qualité d'un petit atelier ?",
    "motCle": "vision par ordinateur contrôle qualité",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Partir du chiffre France Num sur le contrôle qualité dans les TPE et PME (à citer avec sa date) pour expliquer ce que la vision par ordinateur demande vraiment à un petit atelier.",
    "longueurCible": 850,
    "liensInternes": [
      "/glossaire/vision-par-ordinateur",
      "/implementation/par-fonction/metier-production",
      "/observatoire-ia"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026)"
    ]
  },
  {
    "n": 189,
    "jourCible": "2027-06-07",
    "id": "C092",
    "question": "Contrat avec un éditeur d'IA : que doit contenir la clause sur les données (DPA) ?",
    "motCle": "contrat de sous-traitance données IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "juridique",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Les points à vérifier dans le contrat proposé par l'éditeur (finalité, entraînement, sous-traitants, suppression), en langage clair.",
    "longueurCible": 1400,
    "liensInternes": [
      "/glossaire/dpa",
      "/sous-processeurs",
      "/rgpd"
    ],
    "sourcesOfficielles": [
      "RGPD art. 28",
      "CNIL, guide du sous-traitant"
    ]
  },
  {
    "n": 190,
    "jourCible": "2027-06-08",
    "id": "C424",
    "question": "Répondre plus vite aux demandes de cotation de transport : que peut faire l'IA ?",
    "motCle": "cotation transport avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Lire la demande, retrouver les trajets comparables déjà cotés, préparer la réponse ; le prix reste décidé par l'exploitant ou le commercial.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/ventes-prospection",
      "/glossaire/semantic-search"
    ]
  },
  {
    "n": 191,
    "jourCible": "2027-06-09",
    "id": "C414",
    "question": "Maintenance multisite : comment ne plus perdre une demande d'intervention entre le mail, le téléphone et le portail ?",
    "motCle": "suivi des demandes d'intervention",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "artisanat_services",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Faire converger toutes les entrées vers un seul suivi, laisser l'IA classer et résumer, garder la décision de priorité au responsable.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/par-fonction/service-client",
      "/implementation/integrations"
    ]
  },
  {
    "n": 192,
    "jourCible": "2027-06-10",
    "id": "C368",
    "question": "Expert-comptable, ai-je le droit de mettre les données de mes clients dans ChatGPT ?",
    "motCle": "secret professionnel expert-comptable et IA",
    "intention": "décision",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Partir du secret professionnel de la profession, distinguer outil grand public et outil sous contrat, et lister ce qui ne sort jamais du cabinet.",
    "longueurCible": 1100,
    "liensInternes": [
      "/glossaire/donnee-personnelle",
      "/glossaire/dpa",
      "/rgpd"
    ],
    "sourcesOfficielles": [
      "Ordonnance n° 45-2138 du 19 septembre 1945 (secret professionnel)",
      "Code pénal, art. 226-13",
      "CNIL"
    ]
  },
  {
    "n": 193,
    "jourCible": "2027-06-11",
    "id": "C445",
    "question": "Nous accompagnons des personnes vulnérables : peut-on utiliser l'IA sans mettre leurs données en danger ?",
    "motCle": "données des bénéficiaires et IA",
    "intention": "décision",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "collectivites_public",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Distinguer ce qui peut passer par un outil (textes anonymes, modèles) et ce qui ne sort jamais (situations individuelles), et poser une règle simple pour salariés et bénévoles.",
    "longueurCible": 1100,
    "liensInternes": [
      "/glossaire/donnee-personnelle",
      "/glossaire/pii-detection",
      "/rgpd"
    ],
    "sourcesOfficielles": [
      "CNIL, RGPD et associations",
      "RGPD art. 9 (données sensibles)"
    ]
  },
  {
    "n": 194,
    "jourCible": "2027-06-12",
    "id": "C024",
    "question": "Faut-il un accord ou une note de service pour encadrer l'IA quand on a moins de cinquante salariés ?",
    "motCle": "encadrer l'IA moins de 50 salariés",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Sous le seuil du règlement intérieur, les outils existent quand même : ce qu'on peut écrire, et ce que ça vaut.",
    "longueurCible": 900,
    "liensInternes": [
      "/glossaire/charte-ia",
      "/glossaire/gouvernance-ia"
    ],
    "sourcesOfficielles": [
      "Code du travail art. L.1311-2 (seuil du règlement intérieur) — Légifrance"
    ]
  },
  {
    "n": 195,
    "jourCible": "2027-06-13",
    "id": "E39",
    "question": "Comment préparer un salon professionnel avec l'IA ?",
    "motCle": "préparer un salon professionnel avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Avant (liste de visiteurs, messages), pendant (notes vocales sur chaque contact), après (relances personnalisées sous 48 heures).",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/marketing-communication",
      "/implementation/par-fonction/ventes-prospection",
      "/glossaire/prompt"
    ]
  },
  {
    "n": 196,
    "jourCible": "2027-06-14",
    "id": "C348",
    "question": "La FFB propose une charte éthique sur l'IA : qu'est-ce que ça change concrètement pour une entreprise de quinze salariés ?",
    "motCle": "charte IA FFB",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Lire la charte proposée aux adhérents comme une trame à adapter : ce qu'elle demande, ce qu'il reste à écrire pour sa propre entreprise.",
    "longueurCible": 1300,
    "liensInternes": [
      "/glossaire/charte-ia",
      "/glossaire/gouvernance-ia",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "FFB, charte éthique IA (2025)",
      "FFB, doctrine « IA et travail » (2026)"
    ]
  },
  {
    "n": 197,
    "jourCible": "2027-06-15",
    "id": "C098",
    "question": "L'IA prend une décision sur un client (crédit, tarif, refus) : qu'est-ce que le RGPD m'impose ?",
    "motCle": "décision automatisée RGPD",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Quand un humain doit garder la main, et comment l'organiser pour que ce ne soit pas un simple tampon.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/human-in-the-loop",
      "/glossaire/explicabilite",
      "/rgpd"
    ],
    "sourcesOfficielles": [
      "RGPD art. 22",
      "CNIL"
    ]
  },
  {
    "n": 198,
    "jourCible": "2027-06-16",
    "id": "C363",
    "question": "Vendre aussi sur les places de marché : l'IA peut-elle adapter mes fiches à chaque plateforme ?",
    "motCle": "fiches produits places de marché",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "commerce_retail",
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Une fiche source unique, tenue à jour, déclinée par l'IA selon les champs de chaque plateforme ; contrôle des mentions obligatoires avant envoi.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/integrations",
      "/implementation/structuration"
    ],
    "sourcesOfficielles": [
      "DGCCRF, vente en ligne : informations obligatoires"
    ]
  },
  {
    "n": 199,
    "jourCible": "2027-06-17",
    "id": "C335",
    "question": "Quels outils d'IA pour le service client d'une PME ?",
    "motCle": "IA service client PME",
    "intention": "information",
    "modele": "selection",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Classer les outils par degré d'autonomie (suggestion, réponse validée, réponse automatique) et par cas sensibles à garder humains.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/service-client",
      "/implementation/chatbot",
      "/glossaire/human-in-the-loop"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689 (AI Act) sur EUR-Lex, modifié par le règlement (UE) 2026/1744 (JO du 24/07/2026) (art. 50)"
    ]
  },
  {
    "n": 200,
    "jourCible": "2027-06-18",
    "id": "C292",
    "question": "Quels secteurs utilisent le plus l'IA en France ?",
    "motCle": "IA par secteur France",
    "intention": "information",
    "modele": "chiffres",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": true,
    "angle": "Classer les dix secteurs mesurés par France Num 2026 (numérique 72 %, agriculture 18 %) et signaler l'écart page/rapport sur les activités financières.",
    "longueurCible": 1200,
    "liensInternes": [
      "/observatoire-ia",
      "/formations/secteurs",
      "/cas-concrets"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026)"
    ]
  },
  {
    "n": 201,
    "jourCible": "2027-06-19",
    "id": "C325",
    "question": "Les détecteurs de texte écrit par IA sont-ils fiables ?",
    "motCle": "détecteur IA fiabilité",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Expliquer les faux positifs et pourquoi un dirigeant ne doit pas sanctionner un salarié ou écarter un candidat sur ce seul indice.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/ia-generative",
      "/glossaire/biais",
      "/implementation/par-fonction/ressources-humaines"
    ],
    "sourcesOfficielles": [
      "Études publiques sur les détecteurs à sourcer à la rédaction"
    ]
  },
  {
    "n": 202,
    "jourCible": "2027-06-20",
    "id": "C191",
    "question": "Facture électronique obligatoire : l'IA peut-elle traiter les factures qu'on reçoit désormais ?",
    "motCle": "facture électronique et IA",
    "intention": "information",
    "modele": "actualite",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": true,
    "angle": "Ce que la réforme impose depuis septembre 2026, et où l'IA aide réellement après la plateforme agréée.",
    "longueurCible": 1100,
    "liensInternes": [
      "/implementation/par-fonction/administratif",
      "/implementation/crm-erp",
      "/implementation/documents"
    ],
    "sourcesOfficielles": [
      "economie.gouv.fr (coup d'envoi de la réforme)",
      "impots.gouv.fr, FAQ facturation électronique",
      "dates : réception 1er septembre 2026, émission PME 1er septembre 2027"
    ]
  },
  {
    "n": 203,
    "jourCible": "2027-06-21",
    "id": "C321",
    "question": "Quand ne faut-il pas utiliser l'IA dans une PME ?",
    "motCle": "quand ne pas utiliser l'IA",
    "intention": "décision",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Une liste franche des cas où l'IA est une mauvaise idée : tâche rare, décision réglementée, données sensibles, contrôle de sécurité.",
    "longueurCible": 1000,
    "liensInternes": [
      "/methodologie",
      "/glossaire/human-in-the-loop",
      "/audit"
    ]
  },
  {
    "n": 204,
    "jourCible": "2027-06-22",
    "id": "C438",
    "question": "Suivre le coût matière et les commandes fournisseurs avec l'IA, c'est réaliste pour un restaurant ?",
    "motCle": "coût matière restaurant",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "restauration_hotellerie",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Lire les factures fournisseurs, suivre les variations de prix, alerter quand une recette dérive ; à condition que les fiches recettes soient tenues.",
    "longueurCible": 1000,
    "liensInternes": [
      "/implementation/par-fonction/donnees-pilotage",
      "/glossaire/ocr"
    ]
  },
  {
    "n": 205,
    "jourCible": "2027-06-23",
    "id": "C124",
    "question": "Qu'est-ce que je reçois après la Journée IA, et comment l'utiliser les trois mois suivants ?",
    "motCle": "rapport après audit IA",
    "intention": "information",
    "modele": "guide",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Le rapport n'est utile que s'il est relu en équipe : comment transformer le plan à 90 jours en trois rendez-vous internes.",
    "longueurCible": 1500,
    "liensInternes": [
      "/journee-ia",
      "/roi"
    ],
    "sourcesOfficielles": [
      "Fiche offre interne : src/content/journee-ia-commun.ts (rapport, délai, remboursement, condition)"
    ]
  },
  {
    "n": 206,
    "jourCible": "2027-06-24",
    "id": "C256",
    "question": "Qu'est-ce qu'un prompt, et à quoi ressemble un bon prompt pour un usage professionnel ?",
    "motCle": "prompt définition",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Montrer le même besoin écrit en prompt faible puis en prompt structuré (rôle, contexte, format, limites), sur un cas de PME.",
    "longueurCible": 850,
    "liensInternes": [
      "/glossaire/prompt",
      "/glossaire/prompt-engineering",
      "/formations/entreprise"
    ]
  },
  {
    "n": 207,
    "jourCible": "2027-06-25",
    "id": "C217",
    "question": "Le CLOUD Act, c'est quoi, et faut-il s'en inquiéter quand on utilise une IA américaine ?",
    "motCle": "CLOUD Act IA",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Expliquer la portée réelle pour une PME sans dramatiser, et la question à poser à son fournisseur.",
    "longueurCible": 900,
    "liensInternes": [
      "/glossaire/ia-souveraine",
      "/glossaire/rgpd-gdpr",
      "/sous-processeurs"
    ],
    "sourcesOfficielles": [
      "CLOUD Act (loi fédérale américaine de 2018)",
      "CNIL (transferts hors UE)",
      "cadre de protection des données UE–États-Unis (décision du 10 juillet 2023)"
    ]
  },
  {
    "n": 208,
    "jourCible": "2027-06-26",
    "id": "C012",
    "question": "Le téléphone sonne toute la journée pour les mêmes questions : peut-on y faire répondre une IA ?",
    "motCle": "standard téléphonique IA",
    "intention": "décision",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Commencer par écrire les dix réponses que donne déjà l'accueil : sans elles, aucun agent vocal ne vaut rien.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/chatbot",
      "/glossaire/synthese-vocale",
      "/implementation/par-fonction/service-client"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689, art. 50 (information de l'interlocuteur)"
    ]
  },
  {
    "n": 209,
    "jourCible": "2027-06-27",
    "id": "C029",
    "question": "Les candidats envoient tous des lettres écrites par l'IA : comment repérer les vrais profils ?",
    "motCle": "candidatures générées par l'IA",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Inutile de chasser l'IA : déplacer l'évaluation vers ce qu'elle ne peut pas écrire à la place du candidat (mise en situation, échange).",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/ressources-humaines",
      "/glossaire/ia-generative"
    ]
  },
  {
    "n": 210,
    "jourCible": "2027-06-28",
    "id": "C128",
    "question": "Par quelle tâche commencer avec l'IA quand tout semble prioritaire ?",
    "motCle": "première tâche à confier à l'IA",
    "intention": "décision",
    "modele": "guide-pilier",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Une grille à deux axes (fréquence de la tâche, risque d'erreur) remplie en équipe en une heure.",
    "longueurCible": 2000,
    "liensInternes": [
      "/journee-ia",
      "/implementation/processus",
      "/simulateur"
    ],
    "sourcesOfficielles": [
      "France Num (exploiter l'IA dans sa TPE PME)"
    ]
  },
  {
    "n": 211,
    "jourCible": "2027-06-29",
    "id": "C287",
    "question": "Pour sa veille, un dirigeant doit-il passer de Google à Perplexity ou ChatGPT Search ?",
    "motCle": "recherche IA veille dirigeant",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "Comparer sur la vérifiabilité : sources affichées, fraîcheur, erreurs de citation, plutôt que sur la vitesse.",
    "longueurCible": 1500,
    "liensInternes": [
      "/interventions/dirigeants",
      "/glossaire/hallucination",
      "/stack-ia"
    ]
  },
  {
    "n": 212,
    "jourCible": "2027-06-30",
    "id": "C051",
    "question": "Mes devis partent trop tard et je perds des affaires : l'IA peut-elle accélérer leur rédaction ?",
    "motCle": "rédiger ses devis plus vite avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Le délai se perd rarement dans la rédaction : on cherche d'abord où, puis on place l'IA à l'endroit qui coince.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/ventes-prospection",
      "/implementation/documents",
      "/implementation/processus"
    ]
  },
  {
    "n": 213,
    "jourCible": "2027-07-01",
    "id": "C474",
    "question": "Monter un dossier d'aide à l'investissement agricole avec l'IA : par où commencer ?",
    "motCle": "dossier d'aide investissement agricole",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Lire l'appel à projets, construire la liste des pièces, mettre en forme le projet à partir des chiffres réels ; l'éligibilité se vérifie auprès de l'organisme payeur.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/documents",
      "/implementation/par-fonction/administratif"
    ],
    "sourcesOfficielles": [
      "FranceAgriMer",
      "régions (autorités de gestion du FEADER)"
    ]
  },
  {
    "n": 214,
    "jourCible": "2027-07-02",
    "id": "C286",
    "question": "Abonnement par utilisateur ou paiement à l'usage (API) : quel modèle de coût pour l'IA en PME ?",
    "motCle": "coût IA abonnement ou API",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Comparer les deux modèles sur un exemple à hypothèses écrites, sans tarif inventé (grilles relevées à date).",
    "longueurCible": 1500,
    "liensInternes": [
      "/glossaire/tokens",
      "/glossaire/api",
      "/roi"
    ],
    "sourcesOfficielles": [
      "Grilles tarifaires publiques des éditeurs, datées"
    ]
  },
  {
    "n": 215,
    "jourCible": "2027-07-03",
    "id": "C108",
    "question": "Un outil IA qui ne sert plus : comment récupérer mes données et en sortir proprement ?",
    "motCle": "réversibilité outil IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Vérifier dès l'achat le format d'export et la durée de conservation après résiliation : la sortie se prépare à l'entrée.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/integrations",
      "/glossaire/dpa"
    ],
    "sourcesOfficielles": [
      "RGPD art. 20 (portabilité) et art. 28"
    ]
  },
  {
    "n": 216,
    "jourCible": "2027-07-04",
    "id": "C381",
    "question": "Peut-on envoyer au vendeur un compte rendu de visite propre le jour même grâce à l'IA ?",
    "motCle": "compte rendu de visite immobilière",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Dicter juste après la visite, obtenir un compte rendu factuel pour le vendeur et une fiche interne ; rien ne part sans relecture, et aucun propos de visiteur n'est déformé.",
    "longueurCible": 1500,
    "liensInternes": [
      "/glossaire/transcription",
      "/implementation/par-fonction/service-client",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Loi n° 70-9 du 2 janvier 1970 (loi Hoguet), devoir d'information"
    ]
  },
  {
    "n": 217,
    "jourCible": "2027-07-05",
    "id": "C228",
    "question": "Logiciel d'IA au cabinet : doit-il être chez un hébergeur certifié pour les données de santé (HDS) ?",
    "motCle": "hébergeur de données de santé et IA",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "sante_medecine",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Quand un outil d'IA traite des données de santé pour le compte du cabinet : ce que prévoit l'article L1111-8, comment vérifier la certification de l'éditeur, et ce qui reste possible sans données de santé. Le téléphone et l'accueil relèvent de C482.",
    "longueurCible": 1400,
    "liensInternes": [
      "/glossaire/donnee-personnelle",
      "/glossaire/dpa",
      "/rgpd"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2016/679 (RGPD)",
      "CNIL (art. 9)",
      "Code de la santé publique art. L1111-8 (hébergement de données de santé)",
      "Agence du numérique en santé"
    ]
  },
  {
    "n": 218,
    "jourCible": "2027-07-06",
    "id": "C400",
    "question": "Nos plans et nos procédés sont notre fortune : peut-on utiliser l'IA sans les exposer ?",
    "motCle": "secret industriel et IA",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Outil grand public, outil sous contrat, modèle hébergé chez soi : ce que chaque option protège pour un plan ou un procédé, et la règle simple à donner aux équipes.",
    "longueurCible": 1500,
    "liensInternes": [
      "/glossaire/on-premise-ai",
      "/glossaire/ia-souveraine",
      "/glossaire/shadow-ai"
    ],
    "sourcesOfficielles": [
      "Code de commerce, art. L151-1 (secret des affaires)",
      "ANSSI, recommandations de sécurité pour l'IA générative"
    ]
  },
  {
    "n": 219,
    "jourCible": "2027-07-07",
    "id": "C134",
    "question": "Artisan du bâtiment : chiffrer un chantier à partir de photos avec l'IA, c'est fiable ?",
    "motCle": "chiffrage chantier par photo IA",
    "intention": "information",
    "modele": "guide",
    "cta": "journee-ia",
    "cible": "TPE",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Bon pour une première estimation, jamais pour le métré final : où placer la visite et la validation humaine.",
    "longueurCible": 1400,
    "liensInternes": [
      "/formations/secteurs",
      "/implementation/par-fonction/metier-production",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "CAPEB",
      "DGE, fiches pratiques IA pour les artisans"
    ]
  },
  {
    "n": 220,
    "jourCible": "2027-07-08",
    "id": "C426",
    "question": "Documents d'export et de douane : l'IA peut-elle éviter les erreurs qui bloquent une expédition ?",
    "motCle": "documents export avec l'IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Vérifier la cohérence entre facture, liste de colisage et déclaration ; ne jamais laisser l'IA choisir seule un code douanier, et savoir où vérifier.",
    "longueurCible": 1000,
    "liensInternes": [
      "/implementation/documents",
      "/glossaire/hallucination"
    ],
    "sourcesOfficielles": [
      "douane.gouv.fr (nomenclature, renseignement tarifaire contraignant)"
    ]
  },
  {
    "n": 221,
    "jourCible": "2027-07-09",
    "id": "C148",
    "question": "Les contenus créés avec l'IA devront-ils être signalés comme tels, et à partir de quand ?",
    "motCle": "signaler un contenu écrit par une IA",
    "intention": "information",
    "modele": "actualite",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "Qui doit signaler quoi (fournisseur ou utilisateur), et ce que ça change pour nos posts, visuels et vidéos.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/hypertrucage",
      "/glossaire/ai-act",
      "/glossaire/ia-generative"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689 (AI Act), texte au JOUE",
      "AI Act Service Desk de la Commission européenne (art. 50)",
      "Accord provisoire « omnibus numérique » sur l'IA du 7 mai 2026 (Commission européenne)",
      "vérifier la publication au JOUE avant rédaction"
    ]
  },
  {
    "n": 222,
    "jourCible": "2027-07-10",
    "id": "C019",
    "question": "Qui, dans l'équipe, doit devenir le référent IA, et combien de temps lui donner ?",
    "motCle": "référent IA en PME",
    "intention": "décision",
    "modele": "guide",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Pas forcément le plus geek : celui qui connaît les process et que les collègues écoutent.",
    "longueurCible": 1500,
    "liensInternes": [
      "/journee-ia",
      "/formations/entreprise",
      "/glossaire/gouvernance-ia"
    ]
  },
  {
    "n": 223,
    "jourCible": "2027-07-11",
    "id": "C085",
    "question": "Une IA installée sur nos propres serveurs : est-ce réaliste pour une PME ?",
    "motCle": "IA sur ses propres serveurs",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Possible, rarement nécessaire : les cas où ça vaut la peine (données très sensibles) et le coût de maintenance qu'on oublie.",
    "longueurCible": 1500,
    "liensInternes": [
      "/glossaire/on-premise-ai",
      "/glossaire/open-source-open-weight",
      "/implementation/ia-custom"
    ]
  },
  {
    "n": 224,
    "jourCible": "2027-07-12",
    "id": "C135",
    "question": "Commerçant indépendant : l'IA peut-elle m'éviter les ruptures et le surstock ?",
    "motCle": "prévision des stocks commerce IA",
    "intention": "information",
    "modele": "guide",
    "cta": "journee-ia",
    "cible": "TPE",
    "secteurSlug": "commerce_retail",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Commencer par une seule famille de produits et comparer pendant quelques semaines aux commandes habituelles avant de généraliser.",
    "longueurCible": 1400,
    "liensInternes": [
      "/formations/secteurs",
      "/implementation/par-fonction/donnees-pilotage",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "DGE, guide sur l'adoption de l'IA à destination des commerçants (2026)"
    ]
  },
  {
    "n": 225,
    "jourCible": "2027-07-13",
    "id": "C054",
    "question": "Mon entreprise apparaît-elle quand on demande conseil à ChatGPT ? Comment le vérifier et l'améliorer",
    "motCle": "apparaître dans les réponses de ChatGPT",
    "intention": "information",
    "modele": "guide-pilier",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Commencer par interroger soi-même les IA sur son métier et sa zone, puis corriger les informations fausses avant d'en ajouter.",
    "longueurCible": 2200,
    "liensInternes": [
      "/visibilite-entreprise",
      "/glossaire/geo",
      "/glossaire/aeo"
    ],
    "sourcesOfficielles": [
      "France Num (référencement local et IA)",
      "documentation officielle des éditeurs d'IA sur leurs robots d'indexation"
    ]
  },
  {
    "n": 226,
    "jourCible": "2027-07-14",
    "id": "C209",
    "question": "Peut-on rédiger les procès-verbaux d'assemblée générale de sa société (SAS, SARL) avec l'IA ?",
    "motCle": "PV d'assemblée générale de société avec l'IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "juridique",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "L'IA met en forme à partir de vos statuts et décisions ; les mentions obligatoires se vérifient à la source.",
    "longueurCible": 1000,
    "liensInternes": [
      "/implementation/documents",
      "/implementation/par-fonction/administratif",
      "/glossaire/hallucination"
    ],
    "sourcesOfficielles": [
      "Code de commerce (art. R225-106, SA",
      "art. R223-24, SARL",
      "statuts pour la SAS)",
      "service-public.fr (approbation des comptes)"
    ]
  },
  {
    "n": 227,
    "jourCible": "2027-07-15",
    "id": "C245",
    "question": "Mon métier de service (conseil, rédaction, traduction) va-t-il perdre des clients à cause de l'IA ?",
    "motCle": "IA menace métier de service",
    "intention": "décision",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "artisanat_services",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Ce qui se banalise, ce qui prend de la valeur, et comment repositionner l'offre.",
    "longueurCible": 1400,
    "liensInternes": [
      "/interventions/dirigeants",
      "/un-a-un",
      "/observatoire-ia"
    ],
    "sourcesOfficielles": [
      "OIT, « Generative AI and Jobs: A Refined Global Index of Occupational Exposure » (mai 2025)"
    ]
  },
  {
    "n": 228,
    "jourCible": "2027-07-16",
    "id": "C011",
    "question": "Est-ce que l'IA fait vraiment gagner du temps, ou est-ce qu'on passe autant de temps à vérifier ce qu'elle produit ?",
    "motCle": "temps de vérification IA",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Le gain réel = temps économisé moins temps de contrôle ; on montre sur quelles tâches le solde est positif et sur lesquelles il ne l'est pas.",
    "longueurCible": 1400,
    "liensInternes": [
      "/journee-ia",
      "/glossaire/human-in-the-loop",
      "/glossaire/hallucination"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (satisfaction des utilisateurs)"
    ]
  },
  {
    "n": 229,
    "jourCible": "2027-07-17",
    "id": "C299",
    "question": "40 %, 55 % ou 26 % : pourquoi les chiffres sur l'IA dans les PME ne disent pas la même chose ?",
    "motCle": "chiffres IA PME contradictoires",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "Décortiquer périmètres et questions (TPE et PME vs PME-ETI, « utiliser » vs « IA générative », dirigeant vs entreprise) des trois sources les plus citées.",
    "longueurCible": 1400,
    "liensInternes": [
      "/ressources",
      "/observatoire-ia",
      "/methodologie"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026)",
      "Bpifrance Le Lab (baromètre de janvier 2026",
      "étude PME-ETI 2025)",
      "Insee Première n° 2120"
    ]
  },
  {
    "n": 230,
    "jourCible": "2027-07-18",
    "id": "C036",
    "question": "Les questions RH répétitives (congés, mutuelle, frais) : un assistant interne peut-il y répondre ?",
    "motCle": "assistant RH interne",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Le vrai travail est d'écrire les réponses officielles une fois ; l'assistant ne fait que les retrouver.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/chatbot",
      "/glossaire/rag",
      "/implementation/par-fonction/ressources-humaines"
    ]
  },
  {
    "n": 231,
    "jourCible": "2027-07-19",
    "id": "C254",
    "question": "Qu'est-ce que le RAG, et quand une PME en a-t-elle vraiment besoin ?",
    "motCle": "RAG définition",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Les pages citées (OVHcloud, HubSpot, Blog du Modérateur) expliquent la technique ; ici, le critère de décision : vos réponses dépendent-elles de vos propres documents ?",
    "longueurCible": 850,
    "liensInternes": [
      "/glossaire/rag",
      "/comparaisons/fine-tuning-vs-rag",
      "/sites-web-augmentes/chatbot-rag"
    ]
  },
  {
    "n": 232,
    "jourCible": "2027-07-20",
    "id": "C459",
    "question": "Générer des quiz d'évaluation avec l'IA : comment éviter les questions fausses ou à côté ?",
    "motCle": "créer un quiz avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Partir des objectifs pédagogiques, faire produire questions et justifications, relire chaque bonne réponse ; la responsabilité de l'évaluation reste au formateur.",
    "longueurCible": 1400,
    "liensInternes": [
      "/glossaire/hallucination",
      "/formations"
    ]
  },
  {
    "n": 233,
    "jourCible": "2027-07-21",
    "id": "C041",
    "question": "Combien coûte vraiment l'IA dans une PME, abonnements, temps et formation compris ?",
    "motCle": "coût réel de l'IA en PME",
    "intention": "information",
    "modele": "chiffres",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "Le prix de la licence est le plus petit poste : on additionne licences inutilisées, temps d'apprentissage et relecture.",
    "longueurCible": 1400,
    "liensInternes": [
      "/roi",
      "/tarifs",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Pages tarifaires officielles des éditeurs, datées au jour de la rédaction"
    ]
  },
  {
    "n": 234,
    "jourCible": "2027-07-22",
    "id": "C285",
    "question": "Copilot pour Microsoft 365 ou Gemini pour Google Workspace : choisir selon sa suite bureautique ?",
    "motCle": "Copilot ou Gemini Workspace",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Partir de l'existant : on choisit rarement l'IA avant la suite ; comparer intégration, droits d'accès, offres à date.",
    "longueurCible": 1500,
    "liensInternes": [
      "/stack-ia",
      "/glossaire/copilote",
      "/implementation/integrations"
    ],
    "sourcesOfficielles": [
      "Pages officielles Microsoft et Google (offres, conditions), relevées et datées"
    ]
  },
  {
    "n": 235,
    "jourCible": "2027-07-23",
    "id": "C061",
    "question": "Fixer mes prix : l'IA peut-elle m'aider à savoir si je suis trop cher ou pas assez ?",
    "motCle": "fixer ses prix avec l'IA",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "L'IA aide à structurer la réflexion (coûts, valeur perçue, concurrence publique) ; elle ne connaît pas vos clients mieux que vous.",
    "longueurCible": 1300,
    "liensInternes": [
      "/interventions/dirigeant-vision-strategique",
      "/implementation/par-fonction/donnees-pilotage"
    ]
  },
  {
    "n": 236,
    "jourCible": "2027-07-24",
    "id": "C127",
    "question": "Journée IA sur place ou formation à distance : qu'est-ce qui marche le mieux pour une petite équipe ?",
    "motCle": "formation IA sur place ou à distance",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "journee-ia",
    "cible": "TPE",
    "secteurSlug": null,
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "À distance pour apprendre un outil, sur place pour revoir une façon de travailler : comparer selon l'objectif, pas selon le prix.",
    "longueurCible": 1400,
    "liensInternes": [
      "/journee-ia",
      "/formations",
      "/politique-deplacement"
    ],
    "sourcesOfficielles": [
      "Fiche offre interne : src/content/journee-ia-commun.ts (rapport, délai, remboursement, condition)"
    ]
  },
  {
    "n": 237,
    "jourCible": "2027-07-25",
    "id": "C369",
    "question": "Chaque fin de mois je cours après les pièces de mes clients : l'IA peut-elle s'en charger ?",
    "motCle": "collecte des pièces comptables",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Repérer ce qui manque, préparer la relance au bon client avec la bonne liste ; le collaborateur valide ce qui part et traite les pièces atypiques.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/par-fonction/administratif",
      "/glossaire/ocr",
      "/journee-ia"
    ]
  },
  {
    "n": 238,
    "jourCible": "2027-07-26",
    "id": "C444",
    "question": "Comment produire le rapport d'activité pour l'assemblée générale sans y passer tout le mois ?",
    "motCle": "rapport d'activité d'association",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "collectivites_public",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Rassembler au fil de l'année les comptes rendus et indicateurs, puis demander à l'IA un premier jet que le bureau réécrit à sa voix.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/communication-interne",
      "/journee-ia"
    ]
  },
  {
    "n": 239,
    "jourCible": "2027-07-27",
    "id": "C436",
    "question": "Décrire mes chambres et mes offres sur toutes les plateformes : l'IA peut-elle garder tout cohérent ?",
    "motCle": "descriptions de chambres d'hôtel",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "restauration_hotellerie",
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Une description de référence par chambre, déclinée selon les formats ; et la vérification des équipements annoncés, pour éviter la promesse que le client ne retrouve pas.",
    "longueurCible": 1250,
    "liensInternes": [
      "/implementation/par-fonction/marketing-communication",
      "/sites-web-augmentes/wordpress"
    ],
    "sourcesOfficielles": [
      "DGCCRF, pratiques commerciales trompeuses"
    ]
  },
  {
    "n": 240,
    "jourCible": "2027-07-28",
    "id": "C131",
    "question": "Construire une bibliothèque de consignes partagée pour toute l'équipe : comment s'y prendre ?",
    "motCle": "bibliothèque de prompts entreprise",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Une consigne qui marche doit servir à tous : où la ranger, qui la valide, comment la tenir à jour.",
    "longueurCible": 1250,
    "liensInternes": [
      "/glossaire/system-prompt",
      "/glossaire/base-de-connaissances"
    ]
  },
  {
    "n": 241,
    "jourCible": "2027-07-29",
    "id": "C353",
    "question": "Comment écrire des consignes de sécurité que mes intérimaires et mes apprentis lisent vraiment ?",
    "motCle": "consignes de sécurité chantier",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Réécrire une consigne en phrases courtes, avec pictogrammes et traduction, à partir du texte validé par l'entreprise : l'IA reformule, elle ne fixe pas les règles.",
    "longueurCible": 1350,
    "liensInternes": [
      "/formations/metiers",
      "/implementation/par-fonction/ressources-humaines"
    ],
    "sourcesOfficielles": [
      "OPPBTP",
      "INRS (accueil sécurité des nouveaux arrivants)"
    ]
  },
  {
    "n": 242,
    "jourCible": "2027-07-30",
    "id": "C086",
    "question": "AI Act : qu'est-ce qui s'applique déjà à ma PME, et à partir de quand ?",
    "motCle": "AI Act calendrier PME",
    "intention": "information",
    "modele": "guide-pilier",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "Une frise des obligations par date, du point de vue d'une entreprise qui utilise l'IA sans en fabriquer, avec renvoi au texte en vigueur.",
    "longueurCible": 2200,
    "liensInternes": [
      "/glossaire/ai-act",
      "/glossaire/maitrise-ia-article-4",
      "/glossaire/systeme-ia-haut-risque"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689, texte consolidé sur EUR-Lex, modifié par le règlement (UE) 2026/1744 (« omnibus numérique IA », JO du 24/07/2026)",
      "service d'assistance AI Act de la Commission"
    ]
  },
  {
    "n": 243,
    "jourCible": "2027-07-31",
    "id": "C026",
    "question": "Apprentis et stagiaires utilisent l'IA pour tout : comment leur apprendre le métier quand même ?",
    "motCle": "apprentis et IA",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Faire d'abord à la main, puis avec l'IA, et comparer : la règle du tuteur qui protège l'apprentissage.",
    "longueurCible": 1250,
    "liensInternes": [
      "/formations/metiers",
      "/glossaire/ia-generative"
    ]
  },
  {
    "n": 244,
    "jourCible": "2027-08-01",
    "id": "C260",
    "question": "Mon fournisseur d'IA m'annonce un nouveau sous-traitant : dois-je réagir, et comment ?",
    "motCle": "sous-traitants ultérieurs fournisseur IA",
    "intention": "décision",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Lire l'e-mail de notification : qui est le nouveau sous-traitant, où vont les données, quel délai pour s'opposer, et quand cela appelle une décision plutôt qu'un classement.",
    "longueurCible": 900,
    "liensInternes": [
      "/sous-processeurs",
      "/glossaire/dpa",
      "/rgpd"
    ],
    "sourcesOfficielles": [
      "RGPD, article 28 (paragraphe 2, sous-traitants ultérieurs)",
      "CNIL, guide du sous-traitant"
    ]
  },
  {
    "n": 245,
    "jourCible": "2027-08-02",
    "id": "C244",
    "question": "Où en sont les PME françaises avec l'IA ? Les derniers chiffres officiels",
    "motCle": "PME françaises IA chiffres officiels",
    "intention": "information",
    "modele": "chiffres",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": true,
    "angle": "Mettre côte à côte les sources officielles (méthode, date, champ) et expliquer pourquoi leurs chiffres diffèrent.",
    "longueurCible": 1200,
    "liensInternes": [
      "/observatoire-ia",
      "/ressources",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "INSEE (enquête TIC entreprises)",
      "Baromètre France Num",
      "economie.gouv.fr (28/09/2026) : chaque chiffre avec source et date"
    ]
  },
  {
    "n": 246,
    "jourCible": "2027-08-03",
    "id": "C320",
    "question": "L'IA est-elle fiable pour faire des calculs et des tableaux de chiffres ?",
    "motCle": "IA calculs fiabilité",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Expliquer pourquoi un modèle de langage peut se tromper en calcul et quand il délègue à un outil fiable (tableur, code).",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/hallucination",
      "/glossaire/tool-use",
      "/implementation/par-fonction/donnees-pilotage"
    ]
  },
  {
    "n": 247,
    "jourCible": "2027-08-04",
    "id": "C158",
    "question": "ChatGPT, Claude, Gemini ou Mistral : quel assistant choisir pour quel usage dans une PME ?",
    "motCle": "quel assistant IA choisir PME",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Choisir par tâche (rédiger, analyser un tableur, lire un long PDF) plutôt que chercher « la meilleure IA ».",
    "longueurCible": 1800,
    "liensInternes": [
      "/stack-ia",
      "/glossaire/llm",
      "/comparaisons/cabinet-ia-vs-saas-generique"
    ],
    "sourcesOfficielles": [
      "Pages officielles des éditeurs (offres pro, date de consultation)"
    ]
  },
  {
    "n": 248,
    "jourCible": "2027-08-05",
    "id": "C089",
    "question": "Mon chatbot doit-il dire qu'il est une IA ? Ce qui s'applique depuis le 2 août 2026",
    "motCle": "chatbot obligation d'information AI Act",
    "intention": "information",
    "modele": "actualite",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "Où et quand afficher l'information, qui en répond entre l'éditeur et l'entreprise, et pourquoi une mention dans les CGU ne suffit pas.",
    "longueurCible": 1000,
    "liensInternes": [
      "/sites-web-augmentes/chatbot-rag",
      "/glossaire/chatbot",
      "/glossaire/ai-act"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689, art. 50",
      "lignes directrices de la Commission sur la transparence (2026)"
    ]
  },
  {
    "n": 249,
    "jourCible": "2027-08-06",
    "id": "C281",
    "question": "Recruter un profil IA ou faire monter en compétences un salarié en place ?",
    "motCle": "recruter un profil IA ou former",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "S'appuyer sur France Num (51 % des utilisatrices disposent de compétences IA, 31 % sans projet d'en acquérir) pour comparer délai, coût, connaissance du métier.",
    "longueurCible": 1500,
    "liensInternes": [
      "/formations/entreprise",
      "/carrieres",
      "/observatoire-ia"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026)"
    ]
  },
  {
    "n": 250,
    "jourCible": "2027-08-07",
    "id": "C004",
    "question": "Mon agenda est saturé de réunions : l'IA peut-elle m'aider à dire non et à préparer moins mais mieux ?",
    "motCle": "réduire ses réunions avec l'IA",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "L'IA ne supprime pas les réunions ; elle rend visible celles qui pourraient être un message écrit.",
    "longueurCible": 1400,
    "liensInternes": [
      "/interventions/dirigeants",
      "/implementation/par-fonction/communication-interne"
    ]
  },
  {
    "n": 251,
    "jourCible": "2027-08-08",
    "id": "C238",
    "question": "Réseau de franchise : comment harmoniser l'usage de l'IA entre les points de vente ?",
    "motCle": "IA réseau de franchise",
    "intention": "décision",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "commerce_retail",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Ce que la tête de réseau fixe (marque, données), ce que le franchisé adapte localement.",
    "longueurCible": 1350,
    "liensInternes": [
      "/formations/secteurs",
      "/glossaire/gouvernance-ia",
      "/glossaire/charte-ia"
    ]
  },
  {
    "n": 252,
    "jourCible": "2027-08-09",
    "id": "C262",
    "question": "Qu'est-ce que le GEO, et comment faire citer son entreprise par ChatGPT ou Perplexity ?",
    "motCle": "GEO référencement IA",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Définir le GEO à partir de ce que les assistants citent réellement : réponses directes, tableaux, chiffres datés, sources nommées.",
    "longueurCible": 850,
    "liensInternes": [
      "/glossaire/geo",
      "/glossaire/aeo",
      "/visibilite-entreprise"
    ]
  },
  {
    "n": 253,
    "jourCible": "2027-08-10",
    "id": "C382",
    "question": "Trop de demandes d'acquéreurs qui ne donnent rien : l'IA peut-elle m'aider à qualifier les contacts ?",
    "motCle": "qualifier les demandes d'acquéreurs",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Poser les mêmes questions à chaque contact (budget, financement, délai) et trier sans écarter personne pour un motif interdit.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/ventes-prospection",
      "/implementation/crm-erp"
    ],
    "sourcesOfficielles": [
      "Défenseur des droits, discriminations dans l'accès au logement"
    ]
  },
  {
    "n": 254,
    "jourCible": "2027-08-11",
    "id": "C487",
    "question": "Maison de santé : l'IA peut-elle faciliter la coordination entre professionnels ?",
    "motCle": "coordination maison de santé et IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "sante_medecine",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Préparer ordres du jour, comptes rendus de réunions organisationnelles et suivis d'actions ; les échanges sur des patients restent dans les outils de santé adaptés.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/communication-interne",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Ministère de la Santé (maisons de santé pluriprofessionnelles)",
      "Agence du numérique en santé"
    ]
  },
  {
    "n": 255,
    "jourCible": "2027-08-12",
    "id": "C393",
    "question": "Rédiger les fiches de non-conformité et les rapports 8D avec l'IA : gain de temps ou fausse bonne idée ?",
    "motCle": "rapport 8D avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "L'IA structure le constat et propose des pistes de causes à partir de l'historique ; l'équipe qualité tranche, et l'IA retrouve les récurrences que personne ne voyait.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/par-fonction/metier-production",
      "/implementation/documents",
      "/journee-ia"
    ]
  },
  {
    "n": 256,
    "jourCible": "2027-08-13",
    "id": "C052",
    "question": "Relancer les devis restés sans réponse : quel message, quand, et l'IA peut-elle s'en charger ?",
    "motCle": "relancer un devis sans réponse",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Une relance qui apporte quelque chose (une option, une date) plutôt qu'un « avez-vous pu regarder » : l'IA rédige, le commercial choisit.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/ventes-prospection",
      "/implementation/crm-erp"
    ]
  },
  {
    "n": 257,
    "jourCible": "2027-08-14",
    "id": "C427",
    "question": "Information CO2 des prestations de transport : l'IA peut-elle m'aider à la calculer et à l'expliquer ?",
    "motCle": "information CO2 transport",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Rappeler l'obligation et la méthode officielle, puis utiliser l'IA pour préparer les données et le texte remis au client, jamais pour inventer un facteur d'émission.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/donnees-pilotage",
      "/implementation/documents"
    ],
    "sourcesOfficielles": [
      "Code des transports, art. L1431-3",
      "décret n° 2017-639",
      "ministère de la Transition écologique (guide méthodologique)"
    ]
  },
  {
    "n": 258,
    "jourCible": "2027-08-15",
    "id": "C329",
    "question": "Quelles ressources officielles et gratuites pour comprendre l'IA quand on dirige une PME ?",
    "motCle": "ressources officielles IA PME",
    "intention": "information",
    "modele": "selection",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "Une sélection uniquement publique : France Num, Académie de l'IA (Osez l'IA), CNIL, service AI Act de la Commission, Cybermalveillance.",
    "longueurCible": 1500,
    "liensInternes": [
      "/guide-ia",
      "/ressources",
      "/glossaire/ai-act"
    ],
    "sourcesOfficielles": [
      "francenum.gouv.fr",
      "entreprises.gouv.fr (Osez l'IA)",
      "cnil.fr",
      "ai-act-service-desk.ec.europa.eu",
      "cybermalveillance.gouv.fr"
    ]
  },
  {
    "n": 259,
    "jourCible": "2027-08-16",
    "id": "C255",
    "question": "Qu'est-ce qu'un agent IA, et en quoi est-ce différent d'un chatbot ?",
    "motCle": "agent IA définition",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Distinguer celui qui répond (chatbot) de celui qui agit dans vos outils (agent), et dire pourquoi l'agent demande des garde-fous écrits.",
    "longueurCible": 850,
    "liensInternes": [
      "/glossaire/agent",
      "/glossaire/ia-agentique",
      "/implementation/agents"
    ]
  },
  {
    "n": 260,
    "jourCible": "2027-08-17",
    "id": "C023",
    "question": "Mes managers de proximité sont-ils prêts à accompagner l'IA dans leurs équipes ?",
    "motCle": "managers et IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Le manager n'a pas à être expert ; il doit savoir quelles tâches on teste, comment on relit, et à qui remonter un problème.",
    "longueurCible": 1450,
    "liensInternes": [
      "/formations/entreprise",
      "/journee-ia"
    ]
  },
  {
    "n": 261,
    "jourCible": "2027-08-18",
    "id": "C332",
    "question": "Quels assistants d'IA hébergés en Europe pour une PME ?",
    "motCle": "assistant IA hébergé en Europe",
    "intention": "décision",
    "modele": "selection",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Sélection vérifiable : lieu d'hébergement, existence d'un DPA, offre entreprise, relevés à date sur les pages des éditeurs.",
    "longueurCible": 1400,
    "liensInternes": [
      "/glossaire/ia-souveraine",
      "/glossaire/mistral-model",
      "/stack-ia"
    ],
    "sourcesOfficielles": [
      "Pages officielles des éditeurs (hébergement, DPA), datées"
    ]
  },
  {
    "n": 262,
    "jourCible": "2027-08-19",
    "id": "C322",
    "question": "L'IA peut-elle remplir nos déclarations sociales et fiscales ?",
    "motCle": "IA déclarations URSSAF TVA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Séparer préparation (rassembler, vérifier la cohérence) et dépôt (acte engageant sur les portails officiels).",
    "longueurCible": 1000,
    "liensInternes": [
      "/implementation/par-fonction/administratif",
      "/implementation/crm-erp",
      "/glossaire/hallucination"
    ],
    "sourcesOfficielles": [
      "URSSAF",
      "impots.gouv.fr",
      "net-entreprises.fr"
    ]
  },
  {
    "n": 263,
    "jourCible": "2027-08-20",
    "id": "C104",
    "question": "Projet sur mesure ou outil du marché : quand faut-il faire développer une IA pour son entreprise ?",
    "motCle": "IA sur mesure ou outil du marché",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Le sur-mesure se justifie par un processus qui vous est propre et répété souvent ; sinon, l'outil du marché gagne.",
    "longueurCible": 1600,
    "liensInternes": [
      "/implementation/ia-custom",
      "/comparaisons/internalisation-vs-externalisation",
      "/implementation/no-code"
    ]
  },
  {
    "n": 264,
    "jourCible": "2027-08-21",
    "id": "C352",
    "question": "Je suis sur le toit quand le téléphone sonne : un répondeur intelligent, c'est une bonne idée pour un artisan ?",
    "motCle": "répondeur IA pour artisan",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Messagerie classique, secrétariat à distance ou agent vocal : ce que chacun capte d'un appel, ce que le client accepte, et l'information à lui donner sur l'enregistrement.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/chatbot",
      "/glossaire/synthese-vocale"
    ],
    "sourcesOfficielles": [
      "CNIL, enregistrement des appels téléphoniques"
    ]
  },
  {
    "n": 265,
    "jourCible": "2027-08-22",
    "id": "C096",
    "question": "Qui contrôle l'AI Act en France, et que risque une PME en pratique ?",
    "motCle": "contrôle AI Act France",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Qui contrôle quoi, le plafond de sanction applicable aux PME tel que prévu par le texte, et pourquoi la priorité reste l'organisation interne.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/ai-act",
      "/glossaire/gouvernance-ia"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689, art. 99",
      "désignations des autorités françaises (texte national à vérifier à la date de rédaction)"
    ]
  },
  {
    "n": 266,
    "jourCible": "2027-08-23",
    "id": "C111",
    "question": "Mon assurance RC Pro couvre-t-elle une erreur commise avec l'aide de l'IA ?",
    "motCle": "assurance erreur intelligence artificielle",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "juridique",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Les trois questions précises à poser à son assureur ou courtier avant le prochain renouvellement.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/hallucination",
      "/glossaire/gouvernance-ia"
    ],
    "sourcesOfficielles": [
      "Contrat d'assurance de l'entreprise",
      "France Assureurs (publications sur l'IA)"
    ]
  },
  {
    "n": 267,
    "jourCible": "2027-08-24",
    "id": "C406",
    "question": "Entreprise de nettoyage : un salarié absent à 6 h du matin, l'IA peut-elle m'aider à réorganiser les tournées ?",
    "motCle": "planning d'une entreprise de nettoyage",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "artisanat_services",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Préparer des propositions de remplacement selon les habilitations et les distances, le responsable choisit ; et prévenir le client sans y passer une heure.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/agents",
      "/implementation/processus"
    ]
  },
  {
    "n": 268,
    "jourCible": "2027-08-25",
    "id": "C027",
    "question": "Je ne reçois aucune candidature : l'IA peut-elle m'aider à écrire une annonce qui donne envie, sans discriminer personne ?",
    "motCle": "rédiger une offre d'emploi avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "L'IA écrit vite des annonces qui se ressemblent toutes ; on lui fait d'abord dire ce qui est vrai et singulier chez vous.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/ressources-humaines",
      "/glossaire/prompt"
    ],
    "sourcesOfficielles": [
      "APEC, pratiques de recrutement 2026",
      "CNIL, fiche IA et recrutement",
      "Défenseur des droits (discrimination à l'embauche)"
    ]
  },
  {
    "n": 269,
    "jourCible": "2027-08-26",
    "id": "C293",
    "question": "À quoi les TPE et PME utilisent-elles concrètement l'IA ?",
    "motCle": "usages IA TPE PME",
    "intention": "information",
    "modele": "chiffres",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": true,
    "angle": "Partir des usages mesurés (34 % génération de contenus, 24 % assistants, 9-11 % automatisation) pour montrer l'écart entre écrire et automatiser.",
    "longueurCible": 1250,
    "liensInternes": [
      "/observatoire-ia",
      "/implementation/par-fonction",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026)"
    ]
  },
  {
    "n": 270,
    "jourCible": "2027-08-27",
    "id": "C125",
    "question": "Audit le matin, formation l'après-midi : pourquoi ce format plutôt que deux prestations séparées ?",
    "motCle": "audit et formation IA le même jour",
    "intention": "information",
    "modele": "analyse",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Former l'après-midi sur ce qu'on a observé le matin : le lien direct entre diagnostic et pratique, et ses limites.",
    "longueurCible": 1100,
    "liensInternes": [
      "/journee-ia",
      "/formations/entreprise"
    ],
    "sourcesOfficielles": [
      "Fiche offre interne : src/content/journee-ia-commun.ts (rapport, délai, remboursement, condition)"
    ]
  },
  {
    "n": 271,
    "jourCible": "2027-08-28",
    "id": "C068",
    "question": "Remplir les formulaires administratifs et dossiers de subvention avec l'IA : gain réel ou fausse bonne idée ?",
    "motCle": "dossier de subvention avec l'IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "L'IA aide à reformuler et à vérifier les pièces demandées ; elle ne doit jamais inventer un chiffre ou un engagement.",
    "longueurCible": 1000,
    "liensInternes": [
      "/implementation/par-fonction/administratif",
      "/glossaire/hallucination"
    ]
  },
  {
    "n": 272,
    "jourCible": "2027-08-29",
    "id": "C296",
    "question": "Pourquoi les entreprises n'adoptent-elles pas l'IA ? Les freins chiffrés",
    "motCle": "freins adoption IA",
    "intention": "information",
    "modele": "chiffres",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": true,
    "angle": "Lire le classement Eurostat 2025 (manque de compétences en tête, devant l'incertitude juridique) et dire que France Num ne publie pas d'équivalent TPE et PME.",
    "longueurCible": 1150,
    "liensInternes": [
      "/observatoire-ia",
      "/formations/entreprise",
      "/glossaire/ai-act"
    ],
    "sourcesOfficielles": [
      "Eurostat isoc_eb_ai (2025, UE27)",
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026)"
    ]
  },
  {
    "n": 273,
    "jourCible": "2027-08-30",
    "id": "C202",
    "question": "Peut-on faire une étude de marché ou de concurrence avec l'IA ?",
    "motCle": "étude de marché IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "L'IA structure et synthétise ; les chiffres viennent de sources publiques nommées que l'on vérifie.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/marketing-communication",
      "/glossaire/hallucination",
      "/interventions/dirigeants"
    ],
    "sourcesOfficielles": [
      "INSEE (données sectorielles), Bpifrance Création (fiches marché) à citer comme sources de données"
    ]
  },
  {
    "n": 274,
    "jourCible": "2027-08-31",
    "id": "C355",
    "question": "J'ai trois cents fiches produits à écrire : l'IA peut-elle le faire sans me mettre en faute avec la DGCCRF ?",
    "motCle": "fiches produits avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "commerce_retail",
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Une méthode en deux temps : l'IA rédige à partir de la fiche technique du fournisseur, un humain vérifie chaque allégation (origine, composition, écologie) avant publication.",
    "longueurCible": 1600,
    "liensInternes": [
      "/implementation/documents",
      "/sites-web-augmentes/shopify",
      "/implementation/par-fonction/marketing-communication"
    ],
    "sourcesOfficielles": [
      "DGCCRF, pratiques commerciales trompeuses",
      "Code de la consommation, art. L121-2"
    ]
  },
  {
    "n": 275,
    "jourCible": "2027-09-01",
    "id": "C178",
    "question": "Comment éviter que l'IA uniformise nos écrits et nous fasse perdre notre ton ?",
    "motCle": "garder son ton avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Écrire une fiche de ton de l'entreprise que l'IA applique, et repérer les tics d'écriture IA à retirer.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/par-fonction/marketing-communication",
      "/glossaire/system-prompt",
      "/glossaire/few-shot"
    ]
  },
  {
    "n": 276,
    "jourCible": "2027-09-02",
    "id": "C442",
    "question": "Traiteur : comment préparer plus vite les propositions pour les mariages et les événements ?",
    "motCle": "devis traiteur",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "restauration_hotellerie",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Assembler menus, quantités indicatives et conditions à partir des propositions déjà faites, personnaliser le texte, laisser le chiffrage final au traiteur.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/ventes-prospection",
      "/implementation/documents"
    ]
  },
  {
    "n": 277,
    "jourCible": "2027-09-03",
    "id": "C476",
    "question": "Domaine viticole : l'IA peut-elle rédiger nos fiches techniques et nos textes export sans erreur de mention ?",
    "motCle": "fiches techniques vin avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Rédiger à partir des données réelles de la cuvée, faire vérifier les mentions réglementées (appellation, allergènes) par celui qui les connaît.",
    "longueurCible": 1250,
    "liensInternes": [
      "/implementation/par-fonction/marketing-communication",
      "/implementation/documents"
    ],
    "sourcesOfficielles": [
      "INAO (cahiers des charges des appellations)",
      "DGCCRF, étiquetage des vins"
    ]
  },
  {
    "n": 278,
    "jourCible": "2027-09-04",
    "id": "C195",
    "question": "Peut-on suivre la marge de chaque chantier ou de chaque client avec l'IA ?",
    "motCle": "marge par chantier IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Croiser devis, heures et achats pour voir les chantiers qui coûtent, sans logiciel nouveau au départ.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/donnees-pilotage",
      "/roi",
      "/implementation/structuration"
    ]
  },
  {
    "n": 279,
    "jourCible": "2027-09-05",
    "id": "C157",
    "question": "Gemini arrive dans Google Workspace : faut-il l'activer pour toute l'équipe ?",
    "motCle": "Gemini Google Workspace entreprise",
    "intention": "décision",
    "modele": "actualite",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "Les réglages d'administration à regarder avant d'ouvrir Gemini à tous, et les usages qui en valent la peine.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/gemini-google",
      "/stack-ia",
      "/implementation/integrations"
    ],
    "sourcesOfficielles": [
      "Documentation administrateur Google Workspace (date de consultation)"
    ]
  },
  {
    "n": 280,
    "jourCible": "2027-09-06",
    "id": "C180",
    "question": "Mes jeunes salariés utilisent déjà l'IA : faut-il quand même les former ?",
    "motCle": "former les jeunes salariés à l'IA",
    "intention": "décision",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "L'aisance n'est pas le bon usage professionnel : confidentialité, vérification, responsabilité.",
    "longueurCible": 900,
    "liensInternes": [
      "/formations/entreprise",
      "/glossaire/maitrise-ia-article-4",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689 (AI Act), texte au JOUE",
      "AI Act Service Desk de la Commission européenne (art. 4)"
    ]
  },
  {
    "n": 281,
    "jourCible": "2027-09-07",
    "id": "C266",
    "question": "Qu'est-ce que l'injection de prompt, et le chatbot de mon site peut-il être détourné ?",
    "motCle": "injection de prompt",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Montrer par un exemple inoffensif comment une consigne cachée détourne un assistant, et les garde-fous attendus d'un prestataire.",
    "longueurCible": 850,
    "liensInternes": [
      "/glossaire/prompt-injection",
      "/glossaire/guardrails",
      "/implementation/chatbot"
    ],
    "sourcesOfficielles": [
      "ANSSI, recommandations de sécurité pour un système d'IA générative (2024)"
    ]
  },
  {
    "n": 282,
    "jourCible": "2027-09-08",
    "id": "C392",
    "question": "Lutte anti-blanchiment en agence : l'IA peut-elle m'aider à tenir mes obligations de vigilance ?",
    "motCle": "vigilance anti-blanchiment agence immobilière",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Ce que l'IA peut faciliter (vérifier qu'un dossier est complet, tracer les diligences) et ce qui reste une appréciation humaine ; renvoi systématique aux lignes directrices officielles.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/processus",
      "/glossaire/human-in-the-loop"
    ],
    "sourcesOfficielles": [
      "DGCCRF et Tracfin, lignes directrices LCB-FT pour les professionnels de l'immobilier"
    ]
  },
  {
    "n": 283,
    "jourCible": "2027-09-09",
    "id": "C480",
    "question": "Kiné : l'IA peut-elle m'aider à envoyer enfin des transmissions systématiques au médecin ?",
    "motCle": "transmissions kiné au médecin",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "sante_medecine",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Un modèle court rempli à partir des notes du bilan, dans un outil adapté aux données de santé ; la transmission reste un acte du kiné.",
    "longueurCible": 1200,
    "liensInternes": [
      "/implementation/documents",
      "/glossaire/transcription"
    ],
    "sourcesOfficielles": [
      "Ordre des masseurs-kinésithérapeutes",
      "Code de la santé publique (données de santé)"
    ]
  },
  {
    "n": 284,
    "jourCible": "2027-09-10",
    "id": "C399",
    "question": "Le cahier des charges de mon client fait quatre-vingts pages : l'IA peut-elle en sortir les exigences qui comptent ?",
    "motCle": "analyser un cahier des charges avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Extraire les exigences, les classer (technique, qualité, logistique, pénalités) et signaler les ambiguïtés à poser au client ; chaque exigence garde son renvoi à la page source.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/documents",
      "/glossaire/chunking",
      "/glossaire/rag"
    ]
  },
  {
    "n": 285,
    "jourCible": "2027-09-11",
    "id": "C184",
    "question": "L'IA peut-elle aider un salarié dyslexique, malvoyant ou en situation de handicap ?",
    "motCle": "IA aide salarié handicap",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Des usages concrets (lecture, dictée, reformulation) à construire avec le salarié, pas pour lui.",
    "longueurCible": 1300,
    "liensInternes": [
      "/formations/entreprise",
      "/glossaire/synthese-vocale",
      "/glossaire/transcription"
    ],
    "sourcesOfficielles": [
      "Agefiph (ressources sur la compensation du handicap)",
      "Code du travail art. L5213-6"
    ]
  },
  {
    "n": 286,
    "jourCible": "2027-09-12",
    "id": "C428",
    "question": "Sinistres sur ma flotte : comment monter les déclarations plus vite avec l'IA ?",
    "motCle": "déclaration de sinistre flotte",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Lire le constat et les photos, préparer la déclaration et la liste des pièces pour l'assureur ou le courtier ; le conducteur relit sa version des faits.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/documents",
      "/implementation/processus"
    ],
    "sourcesOfficielles": [
      "Code des assurances (délais de déclaration, à citer depuis Légifrance)"
    ]
  },
  {
    "n": 287,
    "jourCible": "2027-09-13",
    "id": "C241",
    "question": "Me former seul à l'IA, avec d'autres dirigeants ou en même temps que mon équipe : qu'est-ce qui marche pour moi ?",
    "motCle": "formation IA dirigeant seul ou avec son équipe",
    "intention": "décision",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "Comparer trois formats sur trois critères (temps disponible, pratique sur ses propres tâches, effet sur l'équipe), sans hiérarchie toute faite, avec la limite de chacun.",
    "longueurCible": 1300,
    "liensInternes": [
      "/interventions/dirigeants",
      "/un-a-un",
      "/journee-ia"
    ]
  },
  {
    "n": 288,
    "jourCible": "2027-09-14",
    "id": "C345",
    "question": "Peut-on envoyer le compte rendu de réunion de chantier le soir même grâce à l'IA ?",
    "motCle": "compte rendu de réunion de chantier",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Des notes prises sur le moment au compte rendu par lot avec actions, responsables et dates : l'IA structure, le conducteur de travaux valide chaque engagement écrit.",
    "longueurCible": 1200,
    "liensInternes": [
      "/implementation/par-fonction/communication-interne",
      "/glossaire/transcription"
    ]
  },
  {
    "n": 289,
    "jourCible": "2027-09-15",
    "id": "C087",
    "question": "Article 4 de l'AI Act : quelles mesures pour la maîtrise de l'IA de mes salariés ?",
    "motCle": "article 4 AI Act maîtrise de l'IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Ce que dit la FAQ officielle de la Commission (pas d'obligation de mesurer les connaissances), et ce qu'il est raisonnable de garder comme trace.",
    "longueurCible": 1100,
    "liensInternes": [
      "/glossaire/maitrise-ia-article-4",
      "/formations/entreprise",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Commission européenne, FAQ AI literacy",
      "Règlement (UE) 2024/1689 art. 4 (version consolidée EUR-Lex, possible modification 2026 à vérifier)"
    ]
  },
  {
    "n": 290,
    "jourCible": "2027-09-16",
    "id": "C371",
    "question": "Comment préparer la saison des bilans sans y laisser l'équipe ?",
    "motCle": "saison fiscale cabinet comptable",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Envoyer plus tôt des questionnaires adaptés à chaque client, suivre l'avancement dossier par dossier, et repérer les retards avant qu'ils ne coincent.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/processus",
      "/implementation/par-fonction/donnees-pilotage",
      "/journee-ia"
    ]
  },
  {
    "n": 291,
    "jourCible": "2027-09-17",
    "id": "C448",
    "question": "Repérer les appels à projets des fondations sans passer ses soirées à chercher : l'IA peut-elle faire la veille ?",
    "motCle": "veille appels à projets",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "collectivites_public",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Définir ses critères (thème, territoire, montant, calendrier), laisser l'IA résumer les appels repérés, garder la décision d'y répondre au bureau.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/agents",
      "/implementation/par-fonction/donnees-pilotage"
    ]
  },
  {
    "n": 292,
    "jourCible": "2027-09-18",
    "id": "C268",
    "question": "Qu'est-ce qu'un modèle « open weight », et une PME peut-elle l'héberger elle-même ?",
    "motCle": "modèle open weight",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Distinguer open source et open weight, puis dire honnêtement ce que l'auto-hébergement demande (matériel, maintenance).",
    "longueurCible": 850,
    "liensInternes": [
      "/glossaire/open-source-open-weight",
      "/glossaire/on-premise-ai",
      "/implementation/ia-custom"
    ]
  },
  {
    "n": 293,
    "jourCible": "2027-09-19",
    "id": "C165",
    "question": "L'IA peut-elle mettre à jour nos tableaux Excel à notre place ?",
    "motCle": "IA Excel mise à jour tableau",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Ce que l'IA fait bien dans Excel (formules, nettoyage, synthèse) et là où elle se trompe en silence.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/donnees-pilotage",
      "/implementation/processus",
      "/glossaire/automatisation"
    ]
  },
  {
    "n": 294,
    "jourCible": "2027-09-20",
    "id": "C043",
    "question": "Le Prêt Boost IA de Bpifrance : pour qui, pour quoi, et à quoi faire attention ?",
    "motCle": "Prêt Boost IA Bpifrance",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Ce que dit la fiche officielle de Bpifrance au jour de la rédaction (montants, conditions, durée), et la question à se poser d'abord : le projet tient-il sans le prêt ?",
    "longueurCible": 900,
    "liensInternes": [
      "/roi",
      "/audit/strategique-pme"
    ],
    "sourcesOfficielles": [
      "Bpifrance, fiche officielle « Prêt Boost IA » (montants divergents selon les fiches : vérifier sur bpifrance.fr à la date de rédaction)"
    ]
  },
  {
    "n": 295,
    "jourCible": "2027-09-21",
    "id": "C102",
    "question": "Un logiciel « avec IA » : comment savoir si l'IA apporte vraiment quelque chose ?",
    "motCle": "logiciel avec IA argument marketing",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Tester sur vos propres documents pendant l'essai, pas sur ceux de la démonstration : la méthode en trois essais.",
    "longueurCible": 1300,
    "liensInternes": [
      "/stack-ia",
      "/glossaire/benchmark-mmlu",
      "/glossaire/golden-dataset"
    ]
  },
  {
    "n": 296,
    "jourCible": "2027-09-22",
    "id": "C059",
    "question": "Réclamations clients : l'IA peut-elle m'aider à répondre plus vite sans répondre mal ?",
    "motCle": "traiter les réclamations clients avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Classer, prioriser et préparer la réponse : l'IA prend le tri, la personne qui signe prend la responsabilité du ton et du geste commercial.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/par-fonction/service-client",
      "/implementation/processus"
    ]
  },
  {
    "n": 297,
    "jourCible": "2027-09-23",
    "id": "C288",
    "question": "Assistants personnalisés : GPTs, Gems, Projets ou agents Copilot, lequel pour partager un savoir-faire ?",
    "motCle": "assistant IA personnalisé",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Comparer partage en équipe, contrôle des documents chargés et réversibilité, avec relevé daté des fonctions.",
    "longueurCible": 1500,
    "liensInternes": [
      "/glossaire/system-prompt",
      "/glossaire/assistant-ia",
      "/implementation/ia-custom"
    ],
    "sourcesOfficielles": [
      "Documentation officielle des éditeurs, datée"
    ]
  },
  {
    "n": 298,
    "jourCible": "2027-09-24",
    "id": "C008",
    "question": "Mes salariés gagnent du temps avec l'IA : qu'est-ce qu'on fait des heures libérées ?",
    "motCle": "temps libéré par l'IA",
    "intention": "décision",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Sans décision du dirigeant, le temps gagné se dilue : trois usages possibles et ce que chacun implique pour l'équipe.",
    "longueurCible": 1300,
    "liensInternes": [
      "/journee-ia",
      "/formations/entreprise"
    ]
  },
  {
    "n": 299,
    "jourCible": "2027-09-25",
    "id": "C216",
    "question": "Un salarié quitte l'entreprise : que deviennent ses conversations et ses comptes d'IA ?",
    "motCle": "compte IA salarié départ",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Pourquoi les comptes personnels posent problème au départ, et la procédure de sortie à ajouter.",
    "longueurCible": 1250,
    "liensInternes": [
      "/glossaire/shadow-ai",
      "/glossaire/gouvernance-ia",
      "/glossaire/charte-ia"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2016/679 (RGPD)",
      "CNIL"
    ]
  },
  {
    "n": 300,
    "jourCible": "2027-09-26",
    "id": "C118",
    "question": "Écrire mon plan stratégique à trois ans avec l'IA : outil d'aide ou piège à banalités ?",
    "motCle": "plan stratégique avec l'IA",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "L'IA produit la stratégie moyenne de votre secteur ; on lui fait plutôt challenger vos hypothèses et vos chiffres.",
    "longueurCible": 1300,
    "liensInternes": [
      "/interventions/dirigeant-vision-strategique",
      "/un-a-un"
    ]
  },
  {
    "n": 301,
    "jourCible": "2027-09-27",
    "id": "C360",
    "question": "Photos produits retouchées par l'IA : jusqu'où peut-on aller sans tromper le client ?",
    "motCle": "photos produits générées par l'IA",
    "intention": "décision",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "commerce_retail",
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Fond, lumière, mise en scène : ce qui reste une présentation, et ce qui devient une caractéristique fausse du produit au sens de la DGCCRF.",
    "longueurCible": 900,
    "liensInternes": [
      "/glossaire/ia-generative",
      "/implementation/par-fonction/marketing-communication"
    ],
    "sourcesOfficielles": [
      "DGCCRF, pratiques commerciales trompeuses"
    ]
  },
  {
    "n": 302,
    "jourCible": "2027-09-28",
    "id": "C199",
    "question": "Comment analyser les avis et retours clients avec l'IA pour savoir quoi corriger ?",
    "motCle": "analyser avis clients IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Regrouper 200 avis en cinq irritants classés, et décider lequel traiter en premier.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/service-client",
      "/implementation/par-fonction/donnees-pilotage",
      "/glossaire/nlp"
    ]
  },
  {
    "n": 303,
    "jourCible": "2027-09-29",
    "id": "C126",
    "question": "Journée IA : comment les gains sont-ils chiffrés dans le rapport, et que se passe-t-il s'ils n'atteignent pas le seuil de remboursement ?",
    "motCle": "gains chiffrés après la Journée IA",
    "intention": "information",
    "modele": "faq",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Reprendre mot pour mot la phrase du site et la condition de présence du décideur, puis montrer comment un gain est chiffré (heures, coût horaire) dans le rapport.",
    "longueurCible": 900,
    "liensInternes": [
      "/journee-ia",
      "/conditions-generales"
    ],
    "sourcesOfficielles": [
      "src/content/journee-ia-commun.ts (texte officiel du remboursement et de sa condition)",
      "CGV art. 47.10"
    ]
  },
  {
    "n": 304,
    "jourCible": "2027-09-30",
    "id": "C142",
    "question": "Je trie des CV avec l'IA : est-ce un usage « à haut risque » au sens de l'AI Act ?",
    "motCle": "IA tri des CV haut risque",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Distinguer l'outil qui aide à lire 80 CV de celui qui écarte des candidats, avec ce que cela déclenche pour l'employeur.",
    "longueurCible": 1400,
    "liensInternes": [
      "/glossaire/systeme-ia-haut-risque",
      "/implementation/par-fonction/ressources-humaines",
      "/glossaire/biais"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689 (AI Act), texte au JOUE",
      "AI Act Service Desk de la Commission européenne (annexe III, point 4",
      "art. 26)",
      "Règlement (UE) 2016/679 (RGPD)",
      "CNIL (art. 22)",
      "Défenseur des droits"
    ]
  },
  {
    "n": 305,
    "jourCible": "2027-10-01",
    "id": "C144",
    "question": "Mon contrat client contient une clause de confidentialité : ai-je le droit de passer ses documents dans une IA ?",
    "motCle": "clause de confidentialité et IA",
    "intention": "décision",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "juridique",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Relire sa propre clause : sous-traitant, tiers, finalité ; trois situations et la question à poser au client.",
    "longueurCible": 1400,
    "liensInternes": [
      "/glossaire/dpa",
      "/glossaire/opt-out-training",
      "/sous-processeurs"
    ],
    "sourcesOfficielles": [
      "Code de commerce art. L151-1 et s. (secret des affaires)",
      "Règlement (UE) 2016/679 (RGPD)",
      "CNIL"
    ]
  },
  {
    "n": 306,
    "jourCible": "2027-10-02",
    "id": "C138",
    "question": "Services à la personne : l'IA peut-elle alléger les plannings et les comptes rendus d'intervention ?",
    "motCle": "IA services à la personne",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "artisanat_services",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Gagner du temps sur l'administratif sans jamais mettre de données de santé des bénéficiaires dans un outil non adapté.",
    "longueurCible": 1450,
    "liensInternes": [
      "/formations/secteurs",
      "/glossaire/donnee-personnelle"
    ],
    "sourcesOfficielles": [
      "CNIL (données de santé, RGPD art. 9)"
    ]
  },
  {
    "n": 307,
    "jourCible": "2027-10-03",
    "id": "C349",
    "question": "J'ai des centaines de photos de chantier en vrac : l'IA peut-elle les trier et les légender pour la réception ?",
    "motCle": "trier les photos de chantier avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Nommer, dater et classer les photos par pièce et par lot pour retrouver la preuve le jour d'une réserve ; l'IA décrit, l'humain confirme ce qui est montré.",
    "longueurCible": 1400,
    "liensInternes": [
      "/glossaire/vision-multimodal",
      "/implementation/structuration"
    ]
  },
  {
    "n": 308,
    "jourCible": "2027-10-04",
    "id": "C090",
    "question": "RGPD et IA : faut-il ajouter nos outils d'IA au registre des traitements ?",
    "motCle": "registre des traitements IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Une fiche par usage (pas par outil) : modèle de ligne de registre pour l'assistant de rédaction et pour le tri de CV.",
    "longueurCible": 1400,
    "liensInternes": [
      "/rgpd",
      "/glossaire/rgpd-gdpr",
      "/glossaire/donnee-personnelle"
    ],
    "sourcesOfficielles": [
      "CNIL (registre des activités de traitement, RGPD art. 30",
      "analyse d'impact, art. 35)",
      "CNIL, questions-réponses IA générative"
    ]
  },
  {
    "n": 309,
    "jourCible": "2027-10-05",
    "id": "C048",
    "question": "Mon expert-comptable utilise l'IA : dois-je m'attendre à payer moins, ou à recevoir plus ?",
    "motCle": "expert-comptable et IA",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Ce que l'automatisation change dans la production comptable, et les trois questions à poser à son cabinet à la prochaine lettre de mission.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/donnees-pilotage",
      "/interventions/dirigeants"
    ],
    "sourcesOfficielles": [
      "Ordre des experts-comptables (publications sur l'IA)"
    ]
  },
  {
    "n": 310,
    "jourCible": "2027-10-06",
    "id": "C156",
    "question": "Le Chat de Mistral ou ChatGPT : lequel pour une entreprise qui veut garder ses données en Europe ?",
    "motCle": "Mistral Le Chat ou ChatGPT entreprise",
    "intention": "comparaison",
    "modele": "comparatif",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Comparer les offres professionnelles et non les marques : l'hébergement dépend du contrat souscrit.",
    "longueurCible": 1500,
    "liensInternes": [
      "/glossaire/ia-souveraine",
      "/glossaire/mistral-model",
      "/stack-ia"
    ],
    "sourcesOfficielles": [
      "Conditions et DPA publiés par Mistral AI et OpenAI (version datée)",
      "CNIL"
    ]
  },
  {
    "n": 311,
    "jourCible": "2027-10-07",
    "id": "C434",
    "question": "Comment intégrer vite mes saisonniers sans répéter dix fois la même chose ?",
    "motCle": "intégration des saisonniers",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "restauration_hotellerie",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Un livret d'accueil court et une fiche par poste, préparés avec l'IA à partir des vraies règles de la maison, puis un binôme le premier jour.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/ressources-humaines",
      "/formations/metiers"
    ]
  },
  {
    "n": 312,
    "jourCible": "2027-10-08",
    "id": "C167",
    "question": "L'IA peut-elle extraire les données de nos PDF et bons de livraison sans se tromper ?",
    "motCle": "extraire données PDF IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Taux d'erreur, contrôles de cohérence et validation humaine : ce qu'il faut prévoir avant de brancher la saisie.",
    "longueurCible": 1400,
    "liensInternes": [
      "/glossaire/ocr",
      "/implementation/documents",
      "/glossaire/human-in-the-loop"
    ]
  },
  {
    "n": 313,
    "jourCible": "2027-10-09",
    "id": "C121",
    "question": "Charge mentale du dirigeant : quelles décisions répétitives puis-je cesser de porter seul ?",
    "motCle": "charge mentale du chef d'entreprise",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "Transformer les arbitrages qui reviennent en règles écrites que l'équipe applique : l'IA aide à les formuler, pas à les décider.",
    "longueurCible": 1250,
    "liensInternes": [
      "/interventions/dirigeants",
      "/un-a-un"
    ],
    "sourcesOfficielles": [
      "Service de prévention et de santé au travail (SPST)",
      "sources santé des dirigeants à dater"
    ]
  },
  {
    "n": 314,
    "jourCible": "2027-10-10",
    "id": "C064",
    "question": "Garder les clients qu'on a : l'IA peut-elle repérer ceux qui s'éloignent avant qu'ils partent ?",
    "motCle": "fidéliser ses clients avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Un fichier de commandes suffit souvent : repérer les clients dont la fréquence baisse, et décider qui les appelle.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/crm-erp",
      "/implementation/par-fonction/donnees-pilotage"
    ]
  },
  {
    "n": 315,
    "jourCible": "2027-10-11",
    "id": "C314",
    "question": "Quelles pratiques d'IA sont interdites en Europe depuis février 2025 ?",
    "motCle": "pratiques IA interdites",
    "intention": "information",
    "modele": "selection",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "Lister les pratiques de l'article 5 et indiquer celles qu'une PME pourrait croiser (émotions au travail, manipulation).",
    "longueurCible": 1500,
    "liensInternes": [
      "/glossaire/ai-act",
      "/glossaire/biais",
      "/glossaire/systeme-ia-haut-risque"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689 (AI Act) sur EUR-Lex, modifié par le règlement (UE) 2026/1744 (JO du 24/07/2026) (art. 5)",
      "lignes directrices de la Commission sur les pratiques interdites (février 2025)"
    ]
  },
  {
    "n": 316,
    "jourCible": "2027-10-12",
    "id": "C388",
    "question": "Vérifier les dossiers de candidats locataires avec l'IA : qu'a-t-on le droit de demander et de traiter ?",
    "motCle": "dossier de candidature locataire et IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Contrôler la complétude à partir de la liste officielle des pièces, détecter une incohérence sans exclure automatiquement, et ne jamais conserver ce qui est interdit.",
    "longueurCible": 1450,
    "liensInternes": [
      "/glossaire/donnee-personnelle",
      "/glossaire/biais",
      "/rgpd"
    ],
    "sourcesOfficielles": [
      "Décret n° 2015-1437 (liste des pièces)",
      "CNIL, gestion locative",
      "Défenseur des droits"
    ]
  },
  {
    "n": 317,
    "jourCible": "2027-10-13",
    "id": "C485",
    "question": "Relances de rendez-vous, documents manquants, rappels administratifs : que peut faire l'IA dans un cabinet sans toucher au médical ?",
    "motCle": "relances administratives cabinet de santé",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "sante_medecine",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Tracer la frontière entre administratif et médical, automatiser ce qui est purement administratif, et vérifier que même un rappel ne révèle rien de la pathologie.",
    "longueurCible": 1200,
    "liensInternes": [
      "/implementation/par-fonction/administratif",
      "/implementation/processus"
    ],
    "sourcesOfficielles": [
      "CNIL, référentiel cabinets médicaux et paramédicaux"
    ]
  },
  {
    "n": 318,
    "jourCible": "2027-10-14",
    "id": "C394",
    "question": "L'audit de certification approche : l'IA peut-elle m'aider à remettre la documentation qualité à jour ?",
    "motCle": "documentation qualité avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Comparer les procédures écrites à la pratique réelle, repérer les versions contradictoires et préparer les révisions que le responsable qualité valide.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/structuration",
      "/implementation/documents"
    ]
  },
  {
    "n": 319,
    "jourCible": "2027-10-15",
    "id": "C025",
    "question": "Comment faire remonter les bonnes idées d'usage de l'IA venues du terrain ?",
    "motCle": "idées d'usage IA des salariés",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Les meilleurs cas d'usage viennent de ceux qui font la tâche : un rituel mensuel de quinze minutes pour les recueillir et les trier.",
    "longueurCible": 1200,
    "liensInternes": [
      "/journee-ia",
      "/implementation/processus"
    ]
  },
  {
    "n": 320,
    "jourCible": "2027-10-16",
    "id": "C419",
    "question": "Peut-on extraire automatiquement les données des lettres de voiture et des bons de livraison ?",
    "motCle": "lecture automatique des lettres de voiture",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Photo ou PDF en entrée, champs vérifiés en sortie ; ce qui se lit bien, ce qui se lit mal (manuscrit, tampons) et où placer le contrôle humain.",
    "longueurCible": 1500,
    "liensInternes": [
      "/glossaire/ocr",
      "/implementation/documents",
      "/journee-ia"
    ]
  },
  {
    "n": 321,
    "jourCible": "2027-10-17",
    "id": "C081",
    "question": "Relier l'IA à ma messagerie et à mon drive : quels risques j'ouvre ?",
    "motCle": "connecter l'IA à sa messagerie",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "L'IA voit ce que voit le compte connecté : faire le ménage des droits de partage avant de brancher quoi que ce soit.",
    "longueurCible": 1350,
    "liensInternes": [
      "/implementation/integrations",
      "/glossaire/prompt-injection",
      "/glossaire/mcp"
    ],
    "sourcesOfficielles": [
      "ANSSI (recommandations de sécurité pour l'IA générative, 2024)"
    ]
  },
  {
    "n": 322,
    "jourCible": "2027-10-18",
    "id": "C015",
    "question": "Mon CSE doit-il être consulté avant que j'introduise un outil d'IA ?",
    "motCle": "consultation du CSE sur l'IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Ce que disent les décisions publiées depuis 2025, ce qu'elles ne disent pas encore, et comment associer le CSE tôt plutôt que tard.",
    "longueurCible": 1200,
    "liensInternes": [
      "/glossaire/gouvernance-ia",
      "/glossaire/charte-ia",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Code du travail, art. L2312-8 (Légifrance)",
      "décisions de tribunaux judiciaires publiées en 2025 sur l'introduction d'outils d'IA (références exactes à vérifier sur Judilibre à la rédaction)"
    ]
  },
  {
    "n": 323,
    "jourCible": "2027-10-19",
    "id": "C251",
    "question": "Qu'est-ce que l'IA générative, expliqué simplement à un dirigeant de PME ?",
    "motCle": "IA générative définition",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Définir l'IA générative par ce qu'elle produit (texte, image, voix) et par ce qu'elle ne promet pas (l'exactitude), avec le premier usage mesuré dans les TPE et PME.",
    "longueurCible": 850,
    "liensInternes": [
      "/glossaire/ia-generative",
      "/glossaire/llm",
      "/observatoire-ia"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026)"
    ]
  },
  {
    "n": 324,
    "jourCible": "2027-10-20",
    "id": "C456",
    "question": "Conventions, convocations, émargements : comment alléger l'administratif des sessions de formation ?",
    "motCle": "gestion administrative des sessions de formation",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Automatiser la production des documents à partir d'une seule fiche session, et garder les contrôles humains sur ce qui engage (dates, heures, financeur).",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/processus",
      "/implementation/documents",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Code du travail, art. L6353-1 et suivants"
    ]
  },
  {
    "n": 325,
    "jourCible": "2027-10-21",
    "id": "C302",
    "question": "40 % des PME utilisent l'IA mais 11 % automatisent : pourquoi un tel écart ?",
    "motCle": "IA automatisation PME écart",
    "intention": "information",
    "modele": "analyse",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Expliquer l'écart entre usage individuel (génération de contenus) et transformation d'un processus, à partir des chiffres France Num 2026.",
    "longueurCible": 1400,
    "liensInternes": [
      "/observatoire-ia",
      "/implementation/processus",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Baromètre France Num 2026 (Crédoc et CRC pour la DGE, 9 655 entreprises, publié le 28/09/2026)"
    ]
  },
  {
    "n": 326,
    "jourCible": "2027-10-22",
    "id": "C067",
    "question": "Contrats fournisseurs et échéances : l'IA peut-elle me prévenir avant une reconduction tacite ?",
    "motCle": "suivi des échéances de contrats",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Un registre des contrats tenu par l'IA à partir des PDF, relu une fois, et des alertes là où elles servent.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/documents",
      "/implementation/par-fonction/administratif"
    ]
  },
  {
    "n": 327,
    "jourCible": "2027-10-23",
    "id": "C326",
    "question": "À partir de quand une PME doit-elle passer d'un usage individuel de l'IA à un outil d'entreprise ?",
    "motCle": "outil IA entreprise quand",
    "intention": "décision",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "Donner des signaux concrets (données clients en jeu, plusieurs salariés, besoin de partager des assistants) plutôt qu'un seuil d'effectif.",
    "longueurCible": 1000,
    "liensInternes": [
      "/stack-ia",
      "/glossaire/shadow-ai",
      "/journee-ia"
    ]
  },
  {
    "n": 328,
    "jourCible": "2027-10-24",
    "id": "C362",
    "question": "Mes vendeurs ne connaissent pas tout le catalogue : une base de réponses alimentée par l'IA peut-elle les aider en magasin ?",
    "motCle": "aide à la vente en magasin",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "commerce_retail",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Rassembler fiches fournisseurs et réponses éprouvées dans un outil interrogeable depuis le comptoir, avec une règle simple : la source s'affiche à chaque réponse.",
    "longueurCible": 1500,
    "liensInternes": [
      "/glossaire/base-de-connaissances",
      "/glossaire/rag",
      "/journee-ia"
    ]
  },
  {
    "n": 329,
    "jourCible": "2027-10-25",
    "id": "C200",
    "question": "Comment construire une FAQ client avec l'IA à partir des questions qu'on reçoit déjà ?",
    "motCle": "FAQ client IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Extraire les vraies questions des mails et appels, puis écrire des réponses validées par l'équipe.",
    "longueurCible": 1200,
    "liensInternes": [
      "/implementation/par-fonction/service-client",
      "/glossaire/base-de-connaissances",
      "/implementation/chatbot"
    ]
  },
  {
    "n": 330,
    "jourCible": "2027-10-26",
    "id": "C247",
    "question": "L'IA consomme-t-elle beaucoup d'énergie, et faut-il en tenir compte dans notre démarche RSE ?",
    "motCle": "impact environnemental IA",
    "intention": "information",
    "modele": "chiffres",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": true,
    "angle": "Remettre les ordres de grandeur sourcés à l'échelle d'une PME et en tirer trois habitudes sobres.",
    "longueurCible": 1200,
    "liensInternes": [
      "/glossaire/slm",
      "/glossaire/inference",
      "/stack-ia"
    ],
    "sourcesOfficielles": [
      "ADEME",
      "Arcep",
      "AFNOR, référentiel IA frugale (AFNOR Spec 2314, 2024)",
      "AIE (rapport Energy and AI, avril 2025)"
    ]
  },
  {
    "n": 331,
    "jourCible": "2027-10-27",
    "id": "C350",
    "question": "Les dossiers d'aides à la rénovation de mes clients me prennent un temps fou : l'IA peut-elle vérifier qu'il ne manque rien ?",
    "motCle": "dossier d'aide à la rénovation énergétique",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Une liste de contrôle construite à partir de la source officielle, appliquée par l'IA aux pièces reçues ; elle signale les manques, elle ne certifie jamais l'éligibilité.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/administratif",
      "/implementation/documents"
    ],
    "sourcesOfficielles": [
      "France Rénov' et Anah (pièces exigées, à vérifier à la date de rédaction)"
    ]
  },
  {
    "n": 332,
    "jourCible": "2027-10-28",
    "id": "C154",
    "question": "Que recommande la CNIL aux TPE et PME qui utilisent l'IA générative ?",
    "motCle": "CNIL IA générative TPE PME",
    "intention": "information",
    "modele": "actualite",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "Les fiches CNIL lues par un dirigeant : ce qui s'applique dès demain, ce qui demande un prestataire.",
    "longueurCible": 1100,
    "liensInternes": [
      "/rgpd",
      "/glossaire/rgpd-gdpr",
      "/glossaire/charte-ia"
    ],
    "sourcesOfficielles": [
      "CNIL, fiches « Utiliser l'IA générative dans les TPE et PME » (mars 2025)"
    ]
  },
  {
    "n": 333,
    "jourCible": "2027-10-29",
    "id": "C003",
    "question": "Compte rendu de réunion : peut-on laisser l'IA prendre les notes et envoyer la synthèse ?",
    "motCle": "compte rendu de réunion avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "L'IA tient la plume, le dirigeant tient la liste des décisions : qui relit, qui envoie, quoi ne jamais enregistrer.",
    "longueurCible": 1450,
    "liensInternes": [
      "/implementation/par-fonction/communication-interne",
      "/glossaire/transcription",
      "/rgpd"
    ],
    "sourcesOfficielles": [
      "CNIL (information des personnes, RGPD art. 13)"
    ]
  },
  {
    "n": 334,
    "jourCible": "2027-10-30",
    "id": "C123",
    "question": "Comment préparer la Journée IA : qui doit être là, et quoi rassembler avant ?",
    "motCle": "préparer la Journée IA",
    "intention": "information",
    "modele": "guide",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Les tâches qui agacent, les documents types, les bonnes personnes : la présence du décideur pendant l'audit est une condition prévue par les CGV, on explique pourquoi elle compte.",
    "longueurCible": 1350,
    "liensInternes": [
      "/journee-ia",
      "/contact"
    ],
    "sourcesOfficielles": [
      "Fiche offre interne : src/content/journee-ia-commun.ts (rapport, délai, remboursement, condition)"
    ]
  },
  {
    "n": 335,
    "jourCible": "2027-10-31",
    "id": "C057",
    "question": "Comment faire le compte rendu de chaque appel commercial dans le CRM sans y passer la soirée ?",
    "motCle": "compte rendu d'appel commercial IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Le CRM vide n'est pas un problème de discipline, c'est un problème de temps : dicter deux minutes après l'appel, l'IA range.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/crm-erp",
      "/implementation/par-fonction/ventes-prospection",
      "/glossaire/transcription"
    ],
    "sourcesOfficielles": [
      "CNIL (information des personnes en cas d'enregistrement d'appel)"
    ]
  },
  {
    "n": 336,
    "jourCible": "2027-11-01",
    "id": "C469",
    "question": "PME agroalimentaire : peut-on confier à l'IA la vérification des étiquettes et des allergènes ?",
    "motCle": "étiquetage alimentaire et IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "L'IA compare fiche technique, recette et étiquette pour signaler les incohérences ; la validation réglementaire reste humaine et tracée.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/documents",
      "/glossaire/human-in-the-loop"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) n° 1169/2011 (INCO)",
      "DGCCRF, étiquetage des denrées"
    ]
  },
  {
    "n": 337,
    "jourCible": "2027-11-02",
    "id": "C182",
    "question": "À force de tout confier à l'IA, mes salariés vont-ils perdre leurs compétences ?",
    "motCle": "IA perte de compétences",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Ce que disent les premières études, et l'organisation qui garde la main (tâches à faire sans IA).",
    "longueurCible": 1300,
    "liensInternes": [
      "/formations/entreprise",
      "/glossaire/human-in-the-loop",
      "/glossaire/gouvernance-ia"
    ],
    "sourcesOfficielles": [
      "Études à sourcer (ex. MIT Media Lab, « Your Brain on ChatGPT », juin 2025, prépublication)"
    ]
  },
  {
    "n": 338,
    "jourCible": "2027-11-03",
    "id": "C076",
    "question": "Quelles informations ne jamais mettre dans un outil d'IA, même payant ?",
    "motCle": "données à ne pas mettre dans l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Une liste rouge en une page, affichable dans le bureau, avec le pourquoi de chaque ligne.",
    "longueurCible": 1250,
    "liensInternes": [
      "/glossaire/donnee-personnelle",
      "/glossaire/pii-detection",
      "/glossaire/charte-ia"
    ],
    "sourcesOfficielles": [
      "CNIL fiche IA n° 4 (précautions)",
      "RGPD art. 9 (données sensibles)"
    ]
  },
  {
    "n": 339,
    "jourCible": "2027-11-04",
    "id": "C189",
    "question": "Peut-on utiliser l'IA pour vérifier les bulletins de paie ?",
    "motCle": "contrôle de paie IA",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Contrôles de cohérence d'un mois sur l'autre oui ; calcul de paie et données en clair dans un outil grand public, non.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/ressources-humaines",
      "/glossaire/donnee-personnelle",
      "/glossaire/pii-detection"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2016/679 (RGPD)",
      "CNIL",
      "CNIL, référentiel gestion du personnel"
    ]
  },
  {
    "n": 340,
    "jourCible": "2027-11-05",
    "id": "C380",
    "question": "Facture électronique : comment un cabinet comptable peut-il préparer ses clients TPE sans y passer l'hiver ?",
    "motCle": "facture électronique cabinet comptable",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Segmenter le portefeuille, préparer des messages et une FAQ par profil de client, et suivre qui est prêt ; l'IA prépare, le cabinet valide chaque conseil.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/processus",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "impots.gouv.fr, calendrier de la facturation électronique"
    ]
  },
  {
    "n": 341,
    "jourCible": "2027-11-06",
    "id": "C453",
    "question": "SCOP ou coopérative : comment décider collectivement de la place de l'IA ?",
    "motCle": "IA et gouvernance coopérative",
    "intention": "décision",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "collectivites_public",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Une démarche en trois temps (tester sur des cas réels, en parler en assemblée, écrire une règle commune) qui respecte la gouvernance coopérative.",
    "longueurCible": 1350,
    "liensInternes": [
      "/glossaire/charte-ia",
      "/glossaire/gouvernance-ia",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "Confédération générale des SCOP (CG Scop)"
    ]
  },
  {
    "n": 342,
    "jourCible": "2027-11-07",
    "id": "C049",
    "question": "Lire mon bilan et mes comptes avec l'IA : bonne idée, ou risque de mauvaise interprétation ?",
    "motCle": "analyser son bilan avec l'IA",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "L'IA aide à poser les bonnes questions à son comptable, pas à remplacer son analyse ; on montre lesquelles.",
    "longueurCible": 1300,
    "liensInternes": [
      "/implementation/par-fonction/donnees-pilotage",
      "/glossaire/hallucination",
      "/interventions/dirigeants"
    ],
    "sourcesOfficielles": [
      "Banque de France (diagnostic Opale)",
      "données comptables de l'entreprise"
    ]
  },
  {
    "n": 343,
    "jourCible": "2027-11-08",
    "id": "C109",
    "question": "Le catalogue de solutions IA de l'État : comment s'en servir pour choisir ?",
    "motCle": "catalogue solutions IA PME ETI",
    "intention": "information",
    "modele": "actualite",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "Un référencement n'est pas une recommandation : comment filtrer le catalogue par besoin et quoi vérifier ensuite soi-même.",
    "longueurCible": 1000,
    "liensInternes": [
      "/stack-ia",
      "/methodologie"
    ],
    "sourcesOfficielles": [
      "DGE, catalogue de solutions IA pour PME et ETI (édition datée)"
    ]
  },
  {
    "n": 344,
    "jourCible": "2027-11-09",
    "id": "C117",
    "question": "Préparer la transmission ou la vente de mon entreprise : l'IA peut-elle aider à documenter ce qui fait sa valeur ?",
    "motCle": "transmission d'entreprise et IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "Une entreprise qui tourne sans son dirigeant vaut plus : l'IA aide à écrire ce qui n'existe que dans sa tête.",
    "longueurCible": 1400,
    "liensInternes": [
      "/interventions/dirigeant-vision-strategique",
      "/implementation/structuration"
    ],
    "sourcesOfficielles": [
      "Bpifrance Création (transmission)",
      "CCI (bourse de transmission)"
    ]
  },
  {
    "n": 345,
    "jourCible": "2027-11-10",
    "id": "C210",
    "question": "Peut-on rédiger ses conditions générales de vente avec ChatGPT ?",
    "motCle": "CGV avec ChatGPT",
    "intention": "information",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "juridique",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Ce que l'IA fait bien (relire, comparer, simplifier) et pourquoi un texte généré ne suffit pas.",
    "longueurCible": 1100,
    "liensInternes": [
      "/implementation/documents",
      "/glossaire/hallucination",
      "/glossaire/ia-generative"
    ],
    "sourcesOfficielles": [
      "Code de commerce art. L441-1",
      "economie.gouv.fr (CGV)",
      "service-public.fr"
    ]
  },
  {
    "n": 346,
    "jourCible": "2027-11-11",
    "id": "C409",
    "question": "ESN : les comptes rendus d'activité des consultants retardent ma facturation, l'IA peut-elle fluidifier ça ?",
    "motCle": "comptes rendus d'activité consultants",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "artisanat_services",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Pré-remplir les CRA, relancer les retardataires, rapprocher CRA validés et factures ; la validation client reste une étape humaine.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/processus",
      "/implementation/crm-erp"
    ]
  },
  {
    "n": 347,
    "jourCible": "2027-11-12",
    "id": "C430",
    "question": "Peut-on préparer le tableau des allergènes de la carte avec l'IA sans prendre de risque pour les clients ?",
    "motCle": "tableau des allergènes avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "restauration_hotellerie",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "L'IA croise recettes et fiches fournisseurs pour proposer un tableau ; le restaurateur vérifie chaque ligne, et toute recette modifiée relance la vérification.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/documents",
      "/glossaire/hallucination"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) n° 1169/2011 (INCO)",
      "décret n° 2015-447",
      "UMIH, guide allergènes"
    ]
  },
  {
    "n": 348,
    "jourCible": "2027-11-13",
    "id": "C390",
    "question": "Comment expliquer un DPE à un vendeur ou à un acheteur sans jargon, avec l'aide de l'IA ?",
    "motCle": "expliquer un DPE au client",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Transformer le rapport du diagnostiqueur en une page lisible pour le client, en reprenant ses chiffres tels quels et en renvoyant au diagnostiqueur pour toute question technique.",
    "longueurCible": 1200,
    "liensInternes": [
      "/implementation/documents",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "ADEME et ministère de la Transition écologique, DPE"
    ]
  },
  {
    "n": 349,
    "jourCible": "2027-11-14",
    "id": "C486",
    "question": "Rédiger des fiches d'information pour mes patients en langage simple : l'IA est-elle fiable ?",
    "motCle": "fiche d'information patient",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "sante_medecine",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Réécrire en langage clair un contenu validé par le soignant, jamais produire une information médicale de zéro ; relecture ligne par ligne avant remise au patient.",
    "longueurCible": 1250,
    "liensInternes": [
      "/glossaire/hallucination",
      "/implementation/documents"
    ],
    "sourcesOfficielles": [
      "HAS, élaboration de documents d'information des patients",
      "HAS, IA en santé"
    ]
  },
  {
    "n": 350,
    "jourCible": "2027-11-15",
    "id": "C401",
    "question": "Instructions au poste : l'IA peut-elle les rendre lisibles pour des opérateurs qui ne parlent pas tous bien français ?",
    "motCle": "instructions au poste avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Réécrire une instruction validée en étapes courtes, avec photo et traduction, puis la faire relire par un opérateur expérimenté avant affichage.",
    "longueurCible": 1250,
    "liensInternes": [
      "/formations/metiers",
      "/implementation/par-fonction/metier-production"
    ],
    "sourcesOfficielles": [
      "INRS (consignes de sécurité au poste)"
    ]
  },
  {
    "n": 351,
    "jourCible": "2027-11-16",
    "id": "C265",
    "question": "Qu'est-ce qu'une base de connaissances interne interrogeable par IA ?",
    "motCle": "base de connaissances IA",
    "intention": "information",
    "modele": "definition",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Définir la base de connaissances par la question qu'elle résout (« où est la dernière version ? ») avant la technique.",
    "longueurCible": 850,
    "liensInternes": [
      "/glossaire/base-de-connaissances",
      "/glossaire/rag",
      "/implementation/structuration"
    ]
  },
  {
    "n": 352,
    "jourCible": "2027-11-17",
    "id": "C423",
    "question": "« Où en est ma livraison ? » : peut-on répondre aux clients sans mobiliser l'exploitation ?",
    "motCle": "suivi des livraisons pour les clients",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "industrie_logistique",
    "activiteSlug": "implementation",
    "titreDate": true,
    "angle": "Brancher les réponses sur les données de suivi existantes, annoncer honnêtement les retards, et faire remonter à un humain tout ce qui sort du cadre.",
    "longueurCible": 1500,
    "liensInternes": [
      "/implementation/chatbot",
      "/implementation/integrations"
    ]
  },
  {
    "n": 353,
    "jourCible": "2027-11-18",
    "id": "C224",
    "question": "Peut-on créer une petite application interne avec l'IA, sans développeur ?",
    "motCle": "créer une application avec l'IA",
    "intention": "décision",
    "modele": "analyse",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Ce qu'un dirigeant peut construire seul en une après-midi, et ce qu'il ne faut pas mettre en production.",
    "longueurCible": 1300,
    "liensInternes": [
      "/sites-web-augmentes/creer-saas-ia",
      "/implementation/ia-custom",
      "/glossaire/no-code"
    ]
  },
  {
    "n": 354,
    "jourCible": "2027-11-19",
    "id": "C366",
    "question": "Je n'ai pas le temps de publier sur les réseaux sociaux : l'IA peut-elle tenir le calendrier de ma boutique ?",
    "motCle": "réseaux sociaux commerçant avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "TPE",
    "secteurSlug": "commerce_retail",
    "activiteSlug": "sites-web-augmentes",
    "titreDate": true,
    "angle": "Une heure par mois pour préparer quatre semaines de publications à partir des vraies nouveautés du magasin, avec la voix du commerçant conservée.",
    "longueurCible": 1250,
    "liensInternes": [
      "/implementation/par-fonction/marketing-communication",
      "/journee-ia"
    ],
    "sourcesOfficielles": [
      "France Num, fiches IA pour les commerçants"
    ]
  },
  {
    "n": 355,
    "jourCible": "2027-11-20",
    "id": "C062",
    "question": "Comment écrire nos newsletters et publications avec l'IA sans que ça sonne faux ?",
    "motCle": "newsletter avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "sites-web-augmentes",
    "titreDate": false,
    "angle": "Donner à l'IA vos anciens textes et vos faits de la semaine ; lui interdire d'inventer anecdotes et chiffres.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/par-fonction/marketing-communication",
      "/glossaire/prompt-engineering"
    ]
  },
  {
    "n": 356,
    "jourCible": "2027-11-21",
    "id": "C226",
    "question": "Entreprise du bâtiment : l'IA peut-elle aider à préparer les chantiers ?",
    "motCle": "IA préparation de chantier",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "btp_immobilier",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Les étapes de préparation d'un chantier une à une (métrés, commandes, planning, documents de sécurité) et, pour chacune, ce que l'IA prépare et ce qui reste au conducteur de travaux.",
    "longueurCible": 1400,
    "liensInternes": [
      "/formations/secteurs",
      "/implementation/par-fonction/metier-production",
      "/formations/metiers"
    ],
    "sourcesOfficielles": [
      "CAPEB (actualités IA, 12 mai 2026)",
      "entreprises.gouv.fr (IA et artisanat)"
    ]
  },
  {
    "n": 357,
    "jourCible": "2027-11-22",
    "id": "C304",
    "question": "Quelles amendes prévoit l'AI Act, et comment s'appliquent-elles à une PME ?",
    "motCle": "sanctions AI Act PME",
    "intention": "information",
    "modele": "chiffres",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": true,
    "angle": "Présenter les trois paliers de l'article 99 et la règle propre aux PME (le montant le plus bas des deux), sans dramatiser.",
    "longueurCible": 1300,
    "liensInternes": [
      "/glossaire/ai-act",
      "/glossaire/systeme-ia-haut-risque",
      "/rgpd"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689 (AI Act) sur EUR-Lex, modifié par le règlement (UE) 2026/1744 (JO du 24/07/2026) (art. 99)"
    ]
  },
  {
    "n": 358,
    "jourCible": "2027-11-23",
    "id": "C007",
    "question": "Les documents longs (contrats, cahiers des charges, normes) : l'IA peut-elle me les résumer sans rien rater d'important ?",
    "motCle": "résumer un document long avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Le résumé sert à savoir où lire, pas à se dispenser de lire : la méthode des questions de contrôle.",
    "longueurCible": 1400,
    "liensInternes": [
      "/implementation/documents",
      "/glossaire/hallucination",
      "/glossaire/context-window"
    ],
    "sourcesOfficielles": [
      "CNIL fiche IA n° 4 (précautions)"
    ]
  },
  {
    "n": 359,
    "jourCible": "2027-11-24",
    "id": "C201",
    "question": "Comment transformer les notes d'un rendez-vous en proposition commerciale avec l'IA ?",
    "motCle": "proposition commerciale IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "Des notes brutes à une proposition qui reprend les mots du client, en une heure.",
    "longueurCible": 1250,
    "liensInternes": [
      "/implementation/par-fonction/ventes-prospection",
      "/implementation/documents",
      "/glossaire/prompt"
    ]
  },
  {
    "n": 360,
    "jourCible": "2027-11-25",
    "id": "C020",
    "question": "Comment savoir si mes équipes utilisent l'IA en cachette, sans les fliquer ?",
    "motCle": "repérer l'usage caché de l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "interventions-formations",
    "titreDate": false,
    "angle": "Demander plutôt que surveiller : un questionnaire anonyme et une amnistie rapportent plus qu'un outil de filtrage.",
    "longueurCible": 1200,
    "liensInternes": [
      "/glossaire/shadow-ai",
      "/glossaire/charte-ia"
    ],
    "sourcesOfficielles": [
      "CNIL, contrôle de l'activité des personnes employées"
    ]
  },
  {
    "n": 361,
    "jourCible": "2027-11-26",
    "id": "C084",
    "question": "Mes clients me demandent comment j'utilise l'IA avec leurs données : que leur répondre ?",
    "motCle": "questionnaire client usage IA données",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Écrire une fois sa politique d'usage de l'IA (outils, données, contrôles) pour répondre à tous sans improviser.",
    "longueurCible": 1400,
    "liensInternes": [
      "/glossaire/gouvernance-ia",
      "/transparence",
      "/glossaire/dpa"
    ],
    "sourcesOfficielles": [
      "CNIL (sous-traitance, RGPD art. 28)"
    ]
  },
  {
    "n": 362,
    "jourCible": "2027-11-27",
    "id": "C037",
    "question": "Faire passer des entretiens d'embauche avec l'aide de l'IA : préparer les questions, oui ; et le reste ?",
    "motCle": "entretien d'embauche et IA",
    "intention": "information",
    "modele": "faq",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "rh_recrutement",
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Grille et questions oui, analyse des émotions non : ce que l'AI Act interdit déjà au travail.",
    "longueurCible": 1000,
    "liensInternes": [
      "/glossaire/biais",
      "/glossaire/ai-act"
    ],
    "sourcesOfficielles": [
      "Règlement (UE) 2024/1689, art. 5 (pratiques interdites, reconnaissance des émotions au travail)"
    ]
  },
  {
    "n": 363,
    "jourCible": "2027-11-28",
    "id": "C040",
    "question": "Prévoir ma trésorerie à trois mois : l'IA peut-elle m'aider à construire un plan fiable ?",
    "motCle": "prévisionnel de trésorerie avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": "comptabilite_finance",
    "activiteSlug": "implementation",
    "titreDate": false,
    "angle": "L'IA ne devine pas l'avenir : elle aide à ranger l'historique et à tester des scénarios ; le plan reste celui que le dirigeant comprend.",
    "longueurCible": 1600,
    "liensInternes": [
      "/implementation/par-fonction/donnees-pilotage",
      "/glossaire/hallucination"
    ],
    "sourcesOfficielles": [
      "Banque de France (outils de pilotage, Opale)",
      "Médiation du crédit"
    ]
  },
  {
    "n": 364,
    "jourCible": "2027-11-29",
    "id": "C105",
    "question": "Projet pilote IA : comment le cadrer pour savoir en un mois si on continue ?",
    "motCle": "projet pilote IA",
    "intention": "décision",
    "modele": "guide",
    "cta": "journee-ia",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "audit",
    "titreDate": false,
    "angle": "Écrire avant de commencer ce qui fera dire « on arrête » : la règle qui évite les pilotes éternels.",
    "longueurCible": 1500,
    "liensInternes": [
      "/glossaire/poc",
      "/implementation/processus",
      "/journee-ia"
    ]
  },
  {
    "n": 365,
    "jourCible": "2027-11-30",
    "id": "C120",
    "question": "Comment préparer une négociation difficile (fournisseur, banquier, gros client) avec l'IA ?",
    "motCle": "préparer une négociation avec l'IA",
    "intention": "information",
    "modele": "guide",
    "cta": "diagnostic",
    "cible": "PME",
    "secteurSlug": null,
    "activiteSlug": "un-a-un",
    "titreDate": false,
    "angle": "Faire jouer l'autre partie à l'IA pour entendre ses objections avant le rendez-vous, puis préparer ses réponses chiffrées soi-même.",
    "longueurCible": 1200,
    "liensInternes": [
      "/un-a-un",
      "/interventions/dirigeants"
    ]
  }
];
