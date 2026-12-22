# Inventaire des prix par mois et du mot « abonnement » (Guide de conviction v2, fiche 12)

Lecture seule du code, le 22 décembre 2026. Aucun fichier de code n'a été modifié : cette liste sert de base à la session de refonte du site.

## En deux mots

On a cherché `abonnement`, `par mois`, `/mois`, `€ HT/mois` et `mensuel` dans `src` (le dossier `messages` n'existe pas : les textes sont dans `src/messages`, `src/content` et `src/app`). Les fichiers de test sont comptés à part.

| Classe | Sens | Lignes |
|---|---|---|
| A | À corriger : texte lu par le public qui donne un prix par mois ou parle d'abonnement pour une offre d'Axion-IA.com | **35** |
| B | À garder | **1910** (dont 349 lues par le public, listées une à une, et 1561 de console, de serveur, de code ou de commentaires, résumées par fichier) |
| C | Doute | **1228** |
| | Total des lignes trouvées hors tests | 3173 |
| | Fichiers de test qui contiennent un de ces mots (non classés) | 298 |

Ce qu'il faut retenir :

- Le vrai prix par mois encore visible est **la maintenance à 290 € par mois** dans les données de prix (`src/content/pricing.ts`), et **« dès 500 €/mois »** dans une description de mots-clés (`src/content/keywords/g3-implementation-codage.ts`).
- Le mot « abonnement » pour notre offre apparaît dans **les conditions générales** (`src/content/legal.ts`, articles 20 « Formule B : mise en service et abonnement », 24 « grille … prix mensuel » et 41 « Abonnements : durée, reconduction et sortie »), dans **le portail client** (`PieceSignatureForm.tsx`, choix « Abonnement » avec montant mensuel) et dans **le devis PDF** (`devis.tsx`, « Prix par mois »).
- Les deux formules de rythme voulues par le dirigeant (« 1 journée de formation IA par mois, sur 6 ou 12 mois » et « 1 session par mois, sur un contrat de 6, 12 ou 24 mois ») sont rangées en B.
- La grande majorité des lignes C sont des phrases qui disent « sans abonnement imposé » ou « ce n'est pas un abonnement », surtout dans les pages de villes. Ce n'est pas un prix, mais les nouvelles pages (`_v2027`) écrivent qu'elles évitent le mot « abonnement » ; à la refonte de trancher si on garde ces phrases.
- Remplacement proposé pour toute ligne A : « sur devis, après un échange ». Aucun prix n'est proposé.

Les lignes qui parlent de désabonnement de la lettre d'information sont en B (sans rapport avec une offre). Les CGV datées de `src/content/cgv-archives/` sont en C : ce sont des archives qui ne se réécrivent pas comme une page.

## Tableau A — À corriger

| Chemin:ligne | Extrait | Remplacement proposé |
|---|---|---|
| `src/components/portail/PieceSignatureForm.tsx:683` | {'Abonnement : ${f.abonnement.mensuelLisible}' + | sur devis, après un échange (portail client : montre « Abonnement » et un montant mensuel) |
| `src/components/portail/PieceSignatureForm.tsx:693` | } : ${f.maintenance.mensuelLisible}.'} | sur devis, après un échange (portail client : montre « Abonnement » et un montant mensuel) |
| `src/components/portail/PieceSignatureForm.tsx:745` | {'La maintenance est incluse dans cette formule (${formuleChoisie.maintenance.mensuelLisible}).'} | sur devis, après un échange (portail client : montre « Abonnement » et un montant mensuel) |
| `src/components/portail/PieceSignatureForm.tsx:758` | <span>{'Je souscris la maintenance (${formuleChoisie.maintenance.mensuelLisible})'}</span> | sur devis, après un échange (portail client : montre « Abonnement » et un montant mensuel) |
| `src/server/qualiopi/documents/templates/devis.tsx:397` | <Text style={styles.formuleSousTitre}>Calendrier de paiement, hors abonnement (HT)</Text> | sur devis, après un échange (document remis au client (devis, contrat)) |
| `src/server/qualiopi/documents/templates/devis.tsx:407` | <Text style={styles.formuleSousTitre}>Abonnement</Text> | sur devis, après un échange (document remis au client (devis, contrat)) |
| `src/server/qualiopi/documents/templates/devis.tsx:409` | label={'Prix par mois (TVA ${pct(a.tauxTvaPercent)} %)'} | sur devis, après un échange (document remis au client (devis, contrat)) |
| `src/server/qualiopi/documents/templates/devis.tsx:410` | value={'${eur(a.mensuelCatalogueHtCents)} HT'} | sur devis, après un échange (document remis au client (devis, contrat)) |
| `src/server/qualiopi/documents/templates/devis.tsx:418` | <Text style={styles.fNote}>{'soit ${eur(p.mensuelNetHtCents)} HT par mois'}</Text> | sur devis, après un échange (document remis au client (devis, contrat)) |
| `src/server/qualiopi/documents/templates/devis.tsx:445` | <FRow label="Prix par mois" value={'${eur(m.mensuelHtCents)} HT'} /> | sur devis, après un échange (document remis au client (devis, contrat)) |
| `src/server/qualiopi/documents/templates/devis.tsx:455` | <FRow label="Prix par mois" value={'${eur(f.hebergementMensuelHtCents)} HT'} /> | sur devis, après un échange (document remis au client (devis, contrat)) |
| `src/content/keywords/g3-implementation-codage.ts:337` | "Oui : les coûts IA ont chuté de 80 % en 3 ans. Découvrez les solutions accessibles dès 500 €/mois et les cas concrets … | sur devis, après un échange (annonce « dès 500 €/mois » sur une page du site) |
| `src/content/pricing.ts:863` | recurrenceFr: "/mois", | sur devis, après un échange (maintenance affichée à 290 € par mois (données de prix)) |
| `src/content/pricing.ts:865` | durationFr: "4 h/mois forfait", | sur devis, après un échange (maintenance affichée à 290 € par mois (données de prix)) |
| `src/content/pricing.ts:867` | descriptionFr: "Contrat de maintenance optionnel, sur devis. Forfait 4 h/mois.", | sur devis, après un échange (maintenance affichée à 290 € par mois (données de prix)) |
| `src/content/legal.ts:253` | body: "• Automatisation : programme mis en place par Axion-IA qui exécute pour le Client des tâches définies au devis, … | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:263` | body: "5.1 Avant de signer, le Client lit les présentes conditions et coche une case distincte « J'ai lu et j'accepte l… | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:282` | body: "8.1 Le prix d'une prestation ponctuelle est ferme pour la prestation commandée ; il ne change que par avenant (a… | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:287` | body: "9.1 Phases. Le devis découpe le travail en phases ; à chaque phase correspond un versement et un déclencheur (si… | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:292` | body: "10.1 Tout retard entraîne de plein droit, dès le lendemain de l'échéance et sans rappel : des pénalités au taux … | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:342` | title: "Article 20. Formule B : mise en service et abonnement", | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:344` | body: "20.1 L'Automatisation fonctionne sur l'infrastructure d'Axion-IA. Le Client paie des frais de mise en service et… | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:349` | body: "21.1 Les données hébergées par Axion-IA sont stockées dans l'Union européenne. Le transit (réseau de distributio… | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:359` | body: "23.1 IA intégrée. L'utilisation de l'IA est fournie comme une fonction intégrée des services d'Axion-IA. Le Clie… | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:364` | body: "24.1 Grille. Le devis contient la grille complète des niveaux (volume, prix mensuel), acceptée par la signature,… | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:369` | body: "25.1 Si le prix public d'un fournisseur d'IA utilisé augmente de plus de 20 % par rapport au prix public à la si… | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:389` | body: "29.1 Principe. Le fonctionnement d'une Automatisation, d'un site ou d'un hébergement chez le Client peut nécessi… | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:405` | body: "32.1 Axion-IA reste titulaire de l'Automatisation et des Briques ; le Client en a l'usage défini à l'article 20.… | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:435` | body: "38.1 Chaque partie répond des dommages directs causés par sa faute prouvée.\n38.2 Plafond. La responsabilité tot… | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:440` | body: "39.1 Aucune partie n'est responsable d'un manquement causé par un cas de force majeure au sens de l'article 1218… | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:449` | "TITRE VII – DURÉE ET FIN DU CONTRAT · Article 41. Abonnements : durée, reconduction et sortie", | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:451` | body: "41.1 Durée. Un abonnement, un hébergement ou une maintenance commence à la Mise en service (ou à la fin des mois… | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:466` | body: "44.1 À la fin du contrat : les sommes dues deviennent exigibles ; sous réserve de l'article 43.3, le travail réa… | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:482` | body: '47.1 Contenu. La journée comprend, à la date fixée au devis : (a) un audit sur place de (durée : valeur fixée au… | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |
| `src/content/legal.ts:525` | body: "53.1 Champ. Le devis indique le type de Client (professionnel commerçant, professionnel non commerçant, personne… | sur devis, après un échange (CGV en ligne : décrit un abonnement / un prix mensuel) |

## Tableau B — À garder

### B1. Lignes lues par le public, sans prix d'Axion-IA.com

| Chemin:ligne | Extrait | Pourquoi |
|---|---|---|
| `src/components/roi/v2/ReportView.tsx:131` | label="libérés par mois" | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:308` | "une liste mensuelle d'entreprises ciblées, avec source indiquée, messages d'approche à valider et liste d'opposition t… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:537` | "une liste mensuelle des clients à réactiver avec messages prêts et désinscription en un clic.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:552` | "agence, négoce, PME industrielle, cabinet, services aux entreprises, vente en ligne (abonnements), organisme de format… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:584` | "agence, cabinet, services aux entreprises, négoce, transport, services à la personne, association (adhésions), immobil… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:618` | "un brouillon de lettre mensuelle prêt à relire le 1er de chaque mois, avec lien de désinscription.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:733` | ligneDevis: "une enquête de quelques questions avec tableau de résultats mensuel.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:782` | ligneDevis: "un tableau mensuel du nombre de clients et du coût par source.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:921` | "un tableau unique des informations de l'établissement, publié sur les cartes et annuaires, avec contrôle mensuel de co… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:1052` | vecu: "Chaque fin de mois, le responsable administratif refait les mêmes écritures : loyer, assurances, abonnements, am… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:1066` | titre: "Une clôture mensuelle qui avance avec une liste vivante", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:1121` | vecu: "Abonnements, contrats de maintenance, loyers, acomptes de projet : chaque mois, quelqu'un se demande qui a été f… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:1129` | "agence, entreprise de services, syndic, société de maintenance, gestion locative, association, cabinet, vente en ligne… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:1289` | vecu: "Deux fois par mois, le responsable passe une demi-journée à préparer les paiements : quelles factures sont valid… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:1337` | titre: "Les hausses de prix et abonnements oubliés repérés sur les factures", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:1340` | vecu: "Un abonnement logiciel a doublé de prix, un contrat d'entretien a été reconduit sans personne pour le remettre e… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:1342` | "Chaque facture est comparée aux précédentes et aux tarifs convenus. Une synthèse mensuelle liste les hausses et les ab… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:1344` | "Les dérives de prix et les abonnements oubliés sont repérés et renégociés ou résiliés : des charges récurrentes mieux … | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:1349` | "Une synthèse mensuelle des hausses de prix fournisseurs et des abonnements à revoir.", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:1372` | vecu: "Assurance, bail, contrat de maintenance, abonnement, location de véhicule : chacun se reconduit tacitement si l'… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:1374` | "Les dates de fin, de préavis et de reconduction sont relevées sur tous les contrats (assurances, baux, maintenance, ab… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:1419` | titre: "Les cartes et abonnements de l'équipe sous contrôle", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:1422` | vecu: "Chaque collaborateur a un abonnement ici, une carte là. Le dirigeant découvre au détour d'un relevé des logiciel… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:1424` | "Les dépenses par carte et les abonnements sont réunis dans une même vue, avec le nom de la personne qui s'en sert. Les… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:1426` | "Les abonnements doublés, essais devenus payants et comptes de personnes parties sont repérés et arrêtés : de petites f… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:1431` | "Une vue unique des abonnements et dépenses par carte, avec alerte sur les doublons et les oublis.", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:1582` | "Une veille mensuelle des aides adaptées à l'entreprise, avec dossier de demande prérempli.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:1617` | "Un tableau mensuel des variables de paie, rassemblé automatiquement et contrôlé avant envoi au cabinet ou au logiciel … | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:1788` | "Un tableau mensuel des factures d'énergie et de téléphonie, par site, avec alertes sur les écarts.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:2070` | titre: "Le rapport mensuel écrit tout seul, en mots simples", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:2084` | "Un rapport mensuel de direction généré automatiquement, avec chiffres, graphiques et commentaires, à relire en dix min… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:2101` | "Une série de graphiques sur plusieurs années, comparables mois par mois, avec explications des variations.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:2598` | "Un tableau de suivi des consommations et déchets avec évolution mensuelle et synthèse prête pour un bilan.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:3342` | "Un questionnaire rapide automatique, une synthèse mensuelle et un suivi des actions décidées.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:4940` | titre: "Les indicateurs et le rapport mensuel de production", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:4945` | "Les données de l'atelier remontent à un tableau de bord. Le rapport mensuel se rédige en mots simples avec les écarts … | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:4952` | ligneDevis: "Un tableau de bord de production et un rapport mensuel rédigé en mots simples.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:5038` | titre: "Les abonnements clients suivis de la souscription à la résiliation", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:5040` | section: "Abonnements, espaces en ligne et fournisseurs", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:5041` | vecu: "Une salle de sport, un éditeur de logiciel ou un service d'entretien vendent par abonnement. Chaque mois, quelqu… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:5052` | "Un parcours d'abonnement complet, de la souscription à la résiliation, avec la liste des prélèvements en échec à trait… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:5058` | section: "Abonnements, espaces en ligne et fournisseurs", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:5076` | section: "Abonnements, espaces en ligne et fournisseurs", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:5094` | section: "Abonnements, espaces en ligne et fournisseurs", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:5456` | titre: "L'inventaire informatique : postes, garanties et abonnements de logiciels inutilisés", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:5459` | vecu: "Personne ne sait exactement combien d'ordinateurs l'entreprise possède, lesquels ont plus de cinq ans, ni quand … | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:5461` | "Une liste à jour de tout le matériel et des abonnements, avec qui s'en sert, la date d'achat, la fin de garantie et le… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:5463` | "L'entreprise cesse de payer des abonnements que personne n'utilise et prépare ses remplacements au lieu de subir des a… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:5469` | "Un tableau d'inventaire du matériel et des abonnements, avec alertes de fin de garantie et liste des abonnements peu u… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:5479` | "Un calendrier unique des échéances informatiques : renouvellement du nom du site, certificat de sécurité, abonnements,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:5496` | "Des mises à jour programmées en dehors des heures de travail, un point mensuel qui liste les appareils en retard ou tr… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:5504` | "Un planning de mises à jour automatiques et un point mensuel d'état du parc, avec la liste des appareils à remplacer.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:5556` | "Un réglage de la messagerie prouvant l'origine des messages, avec un compte rendu mensuel des messages mal reçus.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:5573` | "Un programme de petits rappels mensuels avec faux messages d'entraînement, une page d'explication et un compte rendu d… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:5664` | "Chaque demande est rangée par appareil et par sujet. Un point mensuel fait ressortir ce qui revient souvent, avec une … | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:5671` | "Un point mensuel des pannes qui reviennent, avec une fiche de solution proposée pour chacune.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:5761` | vecu: "Un salarié a découvert un logiciel gratuit pratique, il s'en sert pour les dossiers des clients. Un autre a pris… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/server/realisations-concretes/donnees.generated.ts:5791` | titre: "Un rapport mensuel de sécurité lisible par le dirigeant", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:5796` | "Une page par mois, en mots clairs : copies réussies, mises à jour en retard, comptes à renforcer, messages suspects si… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:5876` | titre: "La clôture mensuelle du groupe pilotée par un calendrier vivant", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:6133` | vecu: "Chaque grand client envoie son propre questionnaire sur les pratiques sociales, environnementales et éthiques de… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:6434` | "Une boîte de questions des adhérents avec réponses préparées, base de réponses validées et liste mensuelle des questio… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:6973` | "Une boîte de remontées des franchisés, avec suivi jusqu'à la réponse et synthèse mensuelle des sujets récurrents.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:8735` | "Un suivi des réclamations avec réponses préparées à valider et synthèse mensuelle des motifs.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:9128` | "Une feuille de temps préremplie par avocat et un tableau mensuel comparant temps passé et honoraires par dossier.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:10071` | ligneDevis: "Un résumé mensuel des avis par produit avec les améliorations suggérées.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:10573` | "Un rapport mensuel par client alimenté par les vrais chiffres, avec commentaire à relire.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/server/realisations-concretes/donnees.generated.ts:10614` | titre: "Les renouvellements d'abonnements et de contrats anticipés client par client", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/journee-ia/contenu.ts:313` | reponse: 'Dans votre rapport, nous estimons ce que votre entreprise pourrait gagner sur une année pleine en appliquant … | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/journee-ia/_v2027/contenu-2027.ts:286` | return 'Exemple, pas le vôtre. Chiffres fictifs : ${HEURES_EXEMPLE_SEMAINE} h identifiées par semaine au total × ${EXEM… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/journee-ia/_v2027/contenu-2027.ts:292` | 'Dans votre rapport, nous chiffrons ce que votre entreprise peut gagner sur une année pleine en appliquant le plan : po… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/journee-ia/_v2027/contenu-2027.ts:317` | { nom: "TPE · PME", exemple: "Rapports mensuels." }, | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/app/[locale]/sites-web-augmentes/_v2027/contenu-2027.ts:368` | r: "Oui, dans la plupart des cas : il s’ajoute sans modifier vos extensions. Si l’une d’elles gère des contenus particu… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/sites-web-augmentes/_v2027/contenu-2027.ts:441` | r: "Dans la plupart des cas, oui : il s’ajoute sans modifier vos extensions. Si l’une d’elles gère des produits particu… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/sites-web-augmentes/_v2027/contenu-2027.ts:526` | r: "Dans la plupart des cas, oui : il s’ajoute sans remplacer vos applications. Si l’une d’elles gère des avis, des abo… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/implementation/_v2027/contenu-2027.ts:768` | public: "Abonnements, services récurrents", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/pour/[public]/_v2027/contenu-2027.ts:414` | "Des charges mieux tenues : abonnements en double et contrats à renégocier sont repérés.", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/pour/[public]/_v2027/contenu-2027.ts:485` | avant: "Abonnements jamais revus", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/roi/page.tsx:305` | "Parce que personne ne sait de tête s'il émet 34 ou 41 factures par mois, mais tout le monde sait que c'est entre 20 et… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/app/[locale]/roi/page.tsx:691` | sur un an l&apos;abonnement, la relecture et l&apos;entretien, et rembourse la mise en | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/roi/page.tsx:730` | {EXEMPLE.semaines} semaines, abonnement {euros(EXEMPLE.abonnementAn)} par an, | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/roi/page.tsx:795` | horaire, plus les dépenses et les erreurs évitées, moins les abonnements. La mise en | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/roi/_v2027/contenu-2027.ts:79` | { libelle: "Les abonnements et licences", picto: "cog" }, | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/roi/_v2027/contenu-2027.ts:95` | q: typo("Combien de factures émettez-vous par mois ?"), | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/app/[locale]/roi/_v2027/contenu-2027.ts:204` | r: "Parce que personne ne sait de tête s’il émet 34 ou 41 factures par mois, mais tout le monde sait que c’est entre 30… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/app/[locale]/un-a-un/page.tsx:573` | régulière » de /interventions/collectives. Sessions mensuelles | rythme (une journée ou une session par mois), formule conservée |
| `src/app/[locale]/un-a-un/page.tsx:574` | ou bi-mensuelles en tête-à-tête, sur contrat 6, 12 ou 24 mois. | rythme (une journée ou une session par mois), formule conservée |
| `src/app/[locale]/un-a-un/page.tsx:580` | titleEm={isFr ? "mensuel" : "monthly"} | rythme (une journée ou une session par mois), formule conservée |
| `src/app/[locale]/un-a-un/page.tsx:598` | {isFr ? "Formule mensuelle" : "Monthly programme"} | rythme (une journée ou une session par mois), formule conservée |
| `src/app/[locale]/un-a-un/page.tsx:602` | ? "1 session par mois, sur un contrat de 6, 12 ou 24 mois — le rythme soutenu pour transformer en profondeur votre faço… | rythme (une journée ou une session par mois), formule conservée |
| `src/app/[locale]/un-a-un/page.tsx:655` | {isFr ? "Formule bi-mensuelle" : "Bi-monthly programme"} | rythme (une journée ou une session par mois), formule conservée |
| `src/app/[locale]/un-a-un/page.tsx:731` | d: "Saisie, rapprochements, notes de frais, relances clients, reporting mensuel.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/app/[locale]/un-a-un/page.tsx:1027` | "Environ 7 à 8 h sur site, en tête-à-tête. La journée peut aussi se dérouler à distance ou en hybride selon votre préfé… | rythme (une journée ou une session par mois), formule conservée |
| `src/app/[locale]/formations/page.tsx:276` | ? 'Hub des formations IA opérationnelles Axion-IA.com : ${offresGenerales.length} offres générales, ${metiers.length} f… | rythme (une journée ou une session par mois), formule conservée |
| `src/app/[locale]/formations/page.tsx:722` | répétitives (mensuelles ou bi-mensuelles) pour installer | rythme (une journée ou une session par mois), formule conservée |
| `src/app/[locale]/formations/page.tsx:727` | continue IA », « formation IA mensuelle ». | rythme (une journée ou une session par mois), formule conservée |
| `src/app/[locale]/formations/page.tsx:733` | titleEm={isFr ? "mensuelle" : "monthly"} | rythme (une journée ou une session par mois), formule conservée |
| `src/app/[locale]/formations/page.tsx:799` | {isFr ? "Formule mensuelle" : "Monthly programme"} | rythme (une journée ou une session par mois), formule conservée |
| `src/app/[locale]/formations/page.tsx:803` | ? "1 journée de formation IA par mois, sur 6 ou 12 mois — le rythme soutenu pour installer rapidement la culture IA dan… | rythme (une journée ou une session par mois), formule conservée |
| `src/app/[locale]/formations/page.tsx:867` | {isFr ? "Formule bi-mensuelle" : "Bi-monthly programme"} | rythme (une journée ou une session par mois), formule conservée |
| `src/app/[locale]/formations/page.tsx:879` | "Mêmes bénéfices que mensuel, rythme ajusté", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/app/[locale]/formations/page.tsx:1098` | régulière mensuelle. Donne confiance avant la conversion (bandeau | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/app/[locale]/comparaisons/_v2027/contenu-2027.ts:127` | a: "Abonnement, en général par utilisateur (grille de l’éditeur)", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/comparaisons/_v2027/contenu-2027.ts:164` | note: "Prix d’abonnement : à lire chez l’éditeur, jamais recopié ici.", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/comparaisons/_v2027/contenu-2027.ts:193` | q: "Combien coûte une IA sur mesure, comparée à un abonnement\u00a0?", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/comparaisons/_v2027/contenu-2027.ts:194` | r: "Un outil prêt à l’emploi se facture en général par abonnement et par utilisateur, selon la grille publique de l’édi… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/secteurs/_v2027/contenu-2027.ts:82` | avant: "Abonnements jamais lus", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/secteurs/_v2027/contenu-2027.ts:390` | avant: "Abonnements non lus", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/guide-ia/_v2027/contenu-2027.ts:124` | "Trois modèles de coût et les abonnements", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/guide-ia/_v2027/contenu-2027.ts:264` | r: "Oui. Il vous est envoyé par e-mail dès que vous indiquez votre adresse. Avec une adresse professionnelle, vous rece… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/app/[locale]/faq/page.tsx:302` | { icon: Rss, label: isFr ? "Abonnement RSS" : "RSS feed" }, | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:853` | "Un abonnement à un assistant ne produit aucun gain s’il n’est pas pris en main sur des dossiers concrets. C’est ce que… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:1419` | "Le forfait couvre les corrections, les montées de version et les optimisations de ce qui a été livré. L’hébergement et… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:1472` | "Comptez aussi le temps de vos équipes, les abonnements aux outils IA retenus et, éventuellement, une maintenance optio… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:3188` | "Ramené au temps gagné sur une seule tâche récurrente, l’abonnement d’un collaborateur se rentabilise vite. L’erreur cl… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:3201` | titre: "Un abonnement ne rend pas l’usage conforme", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:3338` | "Compte personnel gratuit, abonnement professionnel ou accès par API : ce n’est pas le même régime, et les équipes méla… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:3377` | "Un dernier réflexe : distinguer l’outil de l’usage. Un abonnement souscrit pour toute l’entreprise, sans référent, san… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:3384` | "Un abonnement sans référent ni cas d’usage n’est qu’une dépense", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:4459` | legende: "session, mensuelle ou bimestrielle", | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/exemples-ia.ts:129` | "Un bureau d'études aixois spécialisé dans l'environnement suit son marché grâce à une veille simple, et la direction e… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/villes/copy/rouen.ts:368` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/rouen.ts:485` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/le-creusot.ts:243` | a: "Oui. Pour les missions récurrentes, planification mensuelle sur site et visio entre deux.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/villes/copy/nantes.ts:355` | a: "Oui. Ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/nantes.ts:476` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/vitry-sur-seine.ts:129` | a: "Oui. Ce sont des comptes individuels — gratuits ou avec abonnement employé — sur des outils comme ChatGPT, Claude, … | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/vitry-sur-seine.ts:223` | a: "Oui. Ce sont des comptes individuels — gratuits ou avec abonnement employé — sur des outils comme ChatGPT, Claude, … | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/orleans.ts:340` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/orleans.ts:457` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/rennes.ts:351` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/auch.ts:54` | "Filière Armagnac et agroalimentaire gasconne : pour les domaines, maisons d'eaux-de-vie et conserveries du Gers — dans… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/auch.ts:119` | a: "Oui. On construit des boutiques e-commerce pour les domaines, maisons d'eaux-de-vie et conserveries du Gers : vente… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/auch.ts:140` | "Filière Armagnac et agroalimentaire gasconne : pour les domaines, maisons d'eaux-de-vie et conserveries du Gers — dans… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/auch.ts:205` | a: "Oui. On construit des boutiques e-commerce pour les domaines, maisons d'eaux-de-vie et conserveries du Gers : vente… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/_auto-generated-index.ts:1243` | import { MOISSAC_COPY } from "./moissac"; | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/villes/copy/_auto-generated-index.ts:1244` | import { MOISSY_CRAMAYEL_COPY } from "./moissy-cramayel"; | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/villes/copy/brest.ts:348` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/brest.ts:466` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/brest.ts:707` | a: "La fréquence est définie ensemble lors du diagnostic initial selon votre rythme et vos objectifs — hebdomadaire, bi… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/besancon.ts:366` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/perpignan.ts:371` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/perpignan.ts:488` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/reims.ts:340` | a: "Oui. Le brief de cadrage nous permet d'ajuster les outils et les démos à votre réalité : fiches techniques viticole… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/reims.ts:457` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/caen.ts:370` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/caen.ts:487` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/tours.ts:345` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/tours.ts:460` | "Itérations à distance ensuite avec un point quotidien court, et visites mensuelles sur site pour démos d'avancement av… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/nice.ts:339` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/nice.ts:456` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/bordeaux.ts:342` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur Claude, ChatGPT, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/bordeaux.ts:459` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/bordeaux.ts:700` | a: "La fréquence est définie ensemble lors du diagnostic initial selon votre rythme et vos objectifs — hebdomadaire, bi… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/creteil.ts:129` | a: "Oui. Ce sont des comptes individuels, gratuits ou avec abonnement employé, sur des assistants comme ChatGPT, Claude… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/creteil.ts:226` | a: "Oui. Ce sont des comptes individuels, gratuits ou avec abonnement employé, sur des assistants comme ChatGPT, Claude… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/avignon.ts:129` | a: "Oui. Ce sont des comptes individuels, gratuits ou avec abonnement employé, sur des outils comme ChatGPT, Claude, Mi… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/avignon.ts:221` | a: "Oui. Ce sont des comptes individuels, gratuits ou avec abonnement employé, sur des outils comme ChatGPT, Claude, Mi… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/clermont-ferrand.ts:348` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/montpellier.ts:344` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/montpellier.ts:462` | "Itérations à distance avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement avec votr… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/saint-etienne.ts:346` | a: "Oui, ce sont des comptes individuels (gratuits ou abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI selon… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/saint-etienne.ts:464` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/argenteuil.ts:369` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/metz.ts:343` | a: "Oui, ce sont des comptes individuels (gratuits ou abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI, Gamm… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/metz.ts:460` | "Itérations Ã distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/angers.ts:352` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/angers.ts:466` | "Itérations à distance avec point quotidien court en visio et visite mensuelle à Angers pour démos d'avancement avec vo… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/angers.ts:707` | a: "La fréquence est définie ensemble lors du diagnostic initial selon votre rythme et vos objectifs — hebdomadaire, bi… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/nancy.ts:342` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/nancy.ts:459` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/dunkerque.ts:128` | a: "Oui. Ce sont des comptes individuels, gratuits ou avec abonnement employé, sur des assistants comme ChatGPT, Claude… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/dunkerque.ts:216` | a: "Oui. Ce sont des comptes individuels, gratuits ou avec abonnement employé, sur des assistants comme ChatGPT, Claude… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/boulogne-billancourt.ts:340` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/boulogne-billancourt.ts:457` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/boulogne-billancourt.ts:636` | "Disponibilité flexible : sessions ponctuelles ou programme régulier selon votre besoin — d'une session de cadrage à un… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/villes/copy/boulogne-billancourt.ts:698` | a: "Cela dépend de votre niveau de départ et de vos objectifs. Certains dirigeants atteignent l'autonomie sur leurs cas… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/villes/copy/grenoble.ts:339` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/limoges.ts:370` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/limoges.ts:488` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/amiens.ts:338` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/amiens.ts:456` | "Itérations à distance ensuite avec un point quotidien court en visio, visite mensuelle pour démos d'avancement avec vo… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/amiens.ts:645` | "Co-construction d'un programme de séances calé sur votre agenda : fréquence (hebdo, bimensuel ou mensuel), format (vis… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/amiens.ts:696` | a: "La fréquence est définie ensemble lors du diagnostic initial selon votre rythme et vos objectifs. Hebdomadaire, bim… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/paris.ts:344` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/paris.ts:460` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/annecy.ts:345` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/annecy.ts:463` | "Itérations à distance ensuite avec un point quotidien court et une visite mensuelle pour démos d'avancement avec votre… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/annecy.ts:704` | a: "La fréquence est définie ensemble lors du diagnostic initial selon votre rythme et vos objectifs — hebdomadaire, bi… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/marseille.ts:336` | a: "Oui. Ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/marseille.ts:454` | "Itérations à distance avec point quotidien court en visio et visite mensuelle pour démos d'avancement avec votre comit… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/le-mans.ts:344` | a: "Oui. Ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/le-mans.ts:460` | "Itérations à distance avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement avec votr… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/villeurbanne.ts:377` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/villeurbanne.ts:495` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/strasbourg.ts:354` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/nanterre.ts:127` | a: "Oui. Ce sont des comptes individuels (gratuits ou avec abonnement employé) sur des outils IA grand public, configur… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/nanterre.ts:219` | a: "Oui. Ce sont des comptes individuels (gratuits ou avec abonnement employé) sur des outils IA grand public, configur… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/lyon.ts:342` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/lyon.ts:459` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/lyon.ts:700` | a: "Sessions de deux heures en règle générale, présentiel dans vos locaux lyonnais ou à distance selon votre agenda. Ry… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/eysines.ts:60` | "Héritage maraîcher toujours vivant : la zone maraîchère de 162 hectares le long de la jalle abrite une quinzaine d'exp… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/eysines.ts:103` | "Conception ou refonte d'un site ou d'une boutique avec UX/UI et IA intégrée : vente directe de produits du terroir, ab… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/eysines.ts:125` | a: "Oui. Pour les exploitations de la zone maraîchère d'Eysines (pomme de terre, citrouille, paniers) et les circuits c… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/eysines.ts:146` | "Héritage maraîcher toujours vivant : la zone maraîchère de 162 hectares le long de la jalle abrite une quinzaine d'exp… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/eysines.ts:189` | "Conception ou refonte d'un site ou d'une boutique avec UX/UI et IA intégrée : vente directe de produits du terroir, ab… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/eysines.ts:211` | a: "Oui. Pour les exploitations de la zone maraîchère d'Eysines (pomme de terre, citrouille, paniers) et les circuits c… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/montreuil.ts:369` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/montreuil.ts:486` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/montreuil.ts:662` | "Le rythme est le vôtre : sessions ponctuelles à la demande, coaching régulier mensuel ou intensif sur quelques semaine… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/villes/copy/mulhouse.ts:376` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/mulhouse.ts:493` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/toulouse.ts:338` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/toulouse.ts:456` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/roubaix.ts:127` | a: "Oui. Ce sont des comptes individuels que vos collaborateurs gardent : aucun verrou Axion-IA.com. Vous restez maître… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/roubaix.ts:223` | a: "Oui. Ce sont des comptes individuels que vos collaborateurs gardent : aucun verrou Axion-IA.com. Vous restez maître… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/vanves.ts:80` | "Branchement à vos outils existants (CRM, ERP, DAM, systèmes éditoriaux ou de diffusion) et, si besoin, module e-commer… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/vanves.ts:121` | a: "Portails catalogue et gestion de droits pour l'édition, espaces clients et adhérents (utile aux acteurs de la prote… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/vanves.ts:125` | a: "Oui. Nous prenons en charge l'UX/UI complète, le responsive mobile-first et l'e-commerce multi-CMS (vente de livres… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/nimes.ts:338` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/dijon.ts:346` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/dijon.ts:467` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/tourcoing.ts:127` | a: "Oui. Ce sont des comptes individuels (gratuits ou avec abonnement employé) sur des outils du marché, configurés pou… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/tourcoing.ts:215` | a: "Oui. Ce sont des comptes individuels (gratuits ou avec abonnement employé) sur des outils du marché, configurés pou… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/poitiers.ts:129` | a: "Oui. Ce sont des comptes individuels — gratuits ou avec abonnement employé — sur des assistants IA grand public cho… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/poitiers.ts:221` | a: "Oui. Ce sont des comptes individuels — gratuits ou avec abonnement employé — sur des assistants IA grand public cho… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/le-havre.ts:345` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/le-havre.ts:463` | "Itérations à distance avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement avec votr… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/saint-denis.ts:196` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/aix-en-provence.ts:342` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/aix-en-provence.ts:699` | a: "La fréquence est définie ensemble lors du diagnostic initial selon votre rythme et vos objectifs. Elle peut être he… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/toulon.ts:340` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement employé) sur ChatGPT, Claude, Mistral, Notion AI,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/toulon.ts:453` | "Itérations à distance ensuite, avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement … | rythme (une journée ou une session par mois), formule conservée |
| `src/content/villes/copy/lille.ts:352` | a: "Oui, ce sont des comptes individuels (gratuits ou avec abonnement) sur ChatGPT, Claude, Mistral, Notion AI, Gamma, … | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/villes/copy/lille.ts:466` | "Itérations à distance ensuite avec un point quotidien court en visio et une visite mensuelle pour démos d'avancement a… | rythme (une journée ou une session par mois), formule conservée |
| `src/content/partenaires/offres.ts:40` | points: ["0 €/mois pour les indépendants", "IBAN français"], | prix d'un outil tiers ou d'une agence concurrente, pas le nôtre |
| `src/content/stack-ia-details.ts:177` | "Coût par siège élevé (~30 €/mois HT) à grande échelle", | prix d'un outil tiers ou d'une agence concurrente, pas le nôtre |
| `src/content/keywords/g2m-formation-clusters.ts:106` | note: "Catégorie RECURRENT (abonnement mensuel/bimensuel) — peu de concurrents le proposent.", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/keywords/g2m-formation-clusters.ts:109` | keyword: "formation IA mensuelle pour les équipes", | rythme (une journée ou une session par mois), formule conservée |
| `src/content/keywords/g2m-formation-clusters.ts:115` | urlCible: "/fr/formations/mensuelle", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/keywords/g1-audit.ts:658` | resultat: "éviter 1 000 € d'abonnements inadaptés", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/keywords/g6-sectoriels-coaching.ts:308` | h1: "IA en cabinet d'avocats : combien d'heures économisées par associé et par mois ?", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/keywords/g4-aeo.ts:1361` | "Oui : les outils IA gratuits ou à moins de 30 €/mois (ChatGPT, Claude, Mistral) sont accessibles à toute TPE.", | prix d'un outil tiers ou d'une agence concurrente, pas le nôtre |
| `src/content/keywords/g4-aeo.ts:1368` | variables: { resultat: "30 €/mois max pour démarrer" }, | prix d'un outil tiers ou d'une agence concurrente, pas le nôtre |
| `src/content/keywords/g3-implementation-codage.ts:402` | keyword: "automatiser reporting mensuel IA ETI", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/keywords/g3-implementation-codage.ts:410` | h1: "Automatiser le reporting mensuel en ETI avec l'IA — 2 jours/mois récupérés", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/keywords/g3-implementation-codage.ts:411` | metaTitle: "Automatiser reporting IA ETI — 2 jours/mois récupérés", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/keywords/g3-implementation-codage.ts:413` | "Consolidation multi-sources, visualisation automatique, distribution PDF planifiée : nos clients ETI récupèrent 2 jour… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/keywords/g3-implementation-codage.ts:417` | "Étude de cas : ETI 200 salariés, 2 jours/mois récupérés en 6 semaines", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/keywords/g3-implementation-codage.ts:421` | process: "reporting mensuel", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/keywords/g3-implementation-codage.ts:423` | unite: "jours/mois", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/keywords/g3-implementation-codage.ts:426` | urlCible: "/fr/blog/automatiser-reporting-mensuel-ia-eti", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/keywords/g3-implementation-codage.ts:1171` | condition: "ETI avec CRM structuré et volume >100 leads/mois entrants", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/keywords/g3-implementation-codage.ts:1185` | benefitLabel: "2 jours/mois récupérés sur les rapports", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/keywords/g3-implementation-codage.ts:1186` | h1Variant: "Récupérez 2 jours par mois sur la production de vos reportings grâce à l'IA", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/keywords/g3-implementation-codage.ts:1188` | unite: "jours/mois", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/keywords/g3-implementation-codage.ts:1194` | process: "reporting mensuel", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/keywords/g3-implementation-codage.ts:1197` | "/fr/blog/automatiser-reporting-mensuel-ia-eti", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/keywords/g3-implementation-codage.ts:1244` | condition: "SaaS B2B avec parcours onboarding manuel actuel et >50 nouveaux clients/mois", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/keywords/g3-implementation-codage.ts:1262` | condition: "SaaS B2B avec churn actuel >3 %/mois et données produit tracées (telemetry)", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/guide-ia-page.ts:173` | ["Trois modèles de coût et les abonnements", 18], | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/guide-ia-page.ts:306` | "Avec une adresse professionnelle, ou si vous cochez la case, vous recevrez ensuite 1 à 2 e-mails par mois, à chaque no… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/guide-ia-page.ts:449` | "Oui. Il vous est envoyé par e-mail dès que vous indiquez votre adresse. Avec une adresse professionnelle, vous recevez… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/guide-ia-page.ts:458` | "Pour vous envoyer le guide : l'e-mail contient votre lien de téléchargement. Avec une adresse professionnelle, vous re… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/roi/model/questions.ts:63` | questionFr: "Combien de factures émettez-vous par mois ?", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/roi/model/questions.ts:93` | questionFr: "Combien de documents saisissez-vous ou classez-vous à la main, par mois ?", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/roi/model/questions.ts:139` | questionFr: "Combien de demandes entrantes recevez-vous par mois ?", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/roi/model/questions.ts:153` | questionFr: "Combien de propositions commerciales détaillées produisez-vous par mois ?", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/roi/model/questions.ts:167` | questionFr: "Combien de relances commerciales écrivez-vous par mois ?", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/roi/model/questions.ts:213` | questionFr: "Combien de réclamations traitez-vous par mois ?", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/roi/model/questions.ts:273` | questionFr: "Combien de dossiers contrôlez-vous par mois ?", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/roi/model/questions.ts:291` | questionFr: "Combien de publications produisez-vous par mois ?", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/roi/model/questions.ts:305` | questionFr: "Combien d'articles de fond rédigez-vous par mois ?", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/roi/model/questions.ts:323` | questionFr: "Combien de candidatures recevez-vous par mois ?", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/roi/model/questions.ts:337` | questionFr: "Combien d'entretiens menez-vous par mois ?", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/roi/model/questions.ts:369` | questionFr: "Combien de rapports ou tableaux de bord produisez-vous par mois ?", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/roi/model/questions.ts:383` | questionFr: "Combien de rapprochements faites-vous par mois ?", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/roi/calcul-complet.ts:16` | abonnementAn: 600, | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/roi/calcul-complet.ts:42` | EXEMPLE.abonnementAn + | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/roi/calcul-complet.ts:80` | "Moins l'abonnement et les licences, sur 12 mois.", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/pricing.ts:761` | durationFr: "1 session/mois ou /2 mois · contrat 6, 12 ou 24 mois", | rythme (1 session par mois), formule conservée |
| `src/content/comparaisons.ts:58` | body: "Le SaaS IA générique (ChatGPT Enterprise, Microsoft Copilot, Gemini for Workspace) couvre l'essentiel des besoin… | prix d'un outil tiers ou d'une agence concurrente, pas le nôtre |
| `src/content/comparaisons.ts:123` | fr: "Commencez par le SaaS IA générique, qui couvre l'essentiel des besoins productivité standards pour 20-30 €/user/mo… | prix d'un outil tiers ou d'une agence concurrente, pas le nôtre |
| `src/content/comparaisons.ts:141` | optionB: { fr: "20-30 €/user/mois", en: "€20-30/user/month" }, | prix d'un outil tiers ou d'une agence concurrente, pas le nôtre |
| `src/content/comparaisons.ts:157` | optionB: { fr: "Abonnement par utilisateur", en: "Per-user subscription" }, | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/comparaisons.ts:183` | fr: "Le SaaS IA générique, à 20-30 €/user/mois, qui couvre l'essentiel de ces besoins", | prix d'un outil tiers ou d'une agence concurrente, pas le nôtre |
| `src/content/comparaisons.ts:215` | fr: "Il suffit pour les besoins productivité standards, qu'il couvre en grande partie (rédaction, résumés, traduction, … | prix d'un outil tiers ou d'une agence concurrente, pas le nôtre |
| `src/content/comparaisons.ts:235` | fr: "Un projet est un coût ponctuel de 5 à 50 k€, avec un ROI mesurable sur 6 à 12 mois, contre un abonnement récurrent… | prix d'un outil tiers ou d'une agence concurrente, pas le nôtre |
| `src/content/score-ia-pme/pistes.ts:10` | "Partez des outils déjà inclus dans vos abonnements actuels avant d'engager une dépense nouvelle.", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/guide-ia-formulaire-archive.ts:76` | fr: "Je veux aussi recevoir les nouveautés IA utiles (1 à 2 e-mails par mois).", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/guide-ia-formulaire-archive.ts:82` | fr: "Je veux aussi recevoir les nouveautés IA utiles (1 à 2 e-mails par mois).", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/guide-ia-formulaire-archive.ts:96` | fr: 'En recevant le guide, vous recevrez aussi 1 à 2 e-mails par mois, à chaque nouveauté utile. Désinscription en un c… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/guide-ia-formulaire-archive.ts:108` | fr: 'En recevant le guide, vous recevrez aussi 1 à 2 e-mails par mois, à chaque nouveauté utile. Désinscription en un c… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/guide-ia-formulaire-archive.ts:136` | fr: "Vous aviez quitté la lettre d'Axion-IA. Pour la recevoir à nouveau (1 à 2 e-mails par mois, à chaque nouveauté uti… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/stack-ia.ts:648` | "Non, on déploie les deux. ChatGPT pour la culture interne et la production quotidienne (interface familière, adoption … | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/glossaire-reference/termes-rag-agents.ts:78` | "La question et les documents sont convertis en plongements. Le système calcule leur proximité et classe les documents … | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/glossaire-reference/termes-securite-gouvernance.ts:397` | "Le retour sur investissement (ROI) de l'IA est le rapport entre ce qu'un projet d'IA apporte à l'entreprise, en temps … | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/legal.ts:339` | body: "19.1 Le Client paie un prix, éventuellement par phases, pour la mise en place de son Automatisation. Après paiem… | rythme ou fait sans rapport avec un prix |
| `src/content/legal.ts:650` | body: "Lorsque vous demandez le guide IA entreprise — depuis la page /guide-ia ou depuis l'encart en fin d'article —, n… | rythme ou fait sans rapport avec un prix |
| `src/content/audit-detail-configs.ts:215` | "Rapport de synthèse : outils recommandés avec leur coût mensuel, 3 à 5 quick-wins classés par impact et par facilité, … | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/audit-detail-configs.ts:268` | aFr: "Un rapport écrit de 8 à 15 pages, en PDF, structuré en quatre parties : la cartographie de votre activité (chrono… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/audit-detail-configs.ts:765` | "PDF : cartographie de votre activité, opportunités IA priorisées, outils recommandés avec leur coût mensuel, ordre de … | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/recrutement/commercial-offer.ts:169` | ? "À titre indicatif : commission fixe sur les formations, pourcentage de la facture sur les audits, sur la mise en ser… | commissions d'apporteurs, hors offre publique |
| `src/content/recrutement/commercial-offer.ts:308` | fr: "Chaque entreprise que vous nous déclarez vous est réservée 60 jours. Elle est validée à votre nom au premier rende… | commissions d'apporteurs, hors offre publique |
| `src/content/case-studies.ts:70` | "PME industrielle 80 personnes, 2 sites. Flux fournisseurs manuel : 4 ETP affectés au tri, validation et saisie de 1500… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/case-studies.ts:233` | "Agent IA de prospection LinkedIn ciblé + envoi de messages personnalisés sur 200 syndics/mois + qualification des répo… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/knowledge/sector-entries/doctrines-cross.ts:395` | Lors d'un audit IA, il est fréquent d'identifier des abonnements SaaS IA redondants (outils de génération de contenu, c… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/knowledge/sector-entries/doctrines-cross.ts:399` | \| Nombre d'abonnements SaaS IA identifiés \| [ ] \| 12 outils \| | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/knowledge/sector-entries/doctrines-cross.ts:400` | \| Coût annuel moyen par abonnement \| [ ] \| 3 600 €/an \| | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/knowledge/sector-entries/doctrines-cross.ts:449` | \| **Période de retour sur investissement** \| **investissement / bénéfices mensuels** \| | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/knowledge/sector-entries/commerce-logistique.ts:364` | Le facteur différenciateur numéro un dans les projets PME industrielles réussis est l'implication directe du dirigeant … | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/knowledge/sector-entries/it-cyber.ts:471` | - Score de satisfaction utilisateur (NPS interne, enquête mensuelle) | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/knowledge/sector-entries/industrie.ts:400` | \| Capacité de traitement (ICSR/mois/ETP) \| ~90 \| ~270 \| ×3 \| | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/knowledge/editor-templates.ts:184` | <p>ROI = (gain mensuel - coût solution) / coût solution × 100</p> | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/transversal.ts:706` | "Relance des factures impayées : 60 relances par mois, avec des modèles différents selon l'ancienneté. Un client en lit… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/transversal.ts:881` | "Mesurez le temps et les corrections avant et après, sur la même période, puis retirez l'abonnement, la relecture, l'en… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/transversal.ts:884` | "Retirer l'abonnement, la relecture, l'entretien et la mise en place", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/transversal.ts:900` | "Abonnement, temps de relecture, entretien, puis comparez au prix de la mise en place pour obtenir un délai de retour.", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/transversal.ts:1000` | "Un abonnement à un assistant ne produit aucun gain s'il n'est pas pris en main sur des dossiers concrets. C'est ce que… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/transversal.ts:1581` | "Le forfait couvre les corrections, les montées de version et les optimisations de ce qui a été livré. L'hébergement et… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/transversal.ts:1631` | "Comptez aussi le temps de vos équipes, les abonnements aux outils IA retenus et, éventuellement, une maintenance optio… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/transversal.ts:3452` | "Pour découvrir, les versions gratuites suffisent largement. Pour un usage professionnel régulier, elles montrent vite … | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/transversal.ts:3467` | title: "Un abonnement ne rend pas l'usage conforme", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/transversal.ts:3591` | "Compte personnel gratuit, abonnement professionnel ou accès par API : ce n'est pas le même régime, et les équipes méla… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/transversal.ts:3635` | "Cinq erreurs reviennent presque toujours : vouloir tout automatiser d'un coup, choisir l'outil avant d'avoir défini le… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/transversal.ts:3641` | "Un abonnement sans référent ni cas d'usage n'est qu'une dépense", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/transversal.ts:4767` | "Une session régulière, mensuelle ou tous les deux mois", | rythme (une journée ou une session par mois), formule conservée |
| `src/content/transversal.ts:4775` | { figure: "1", label: "session, mensuelle ou bimestrielle" }, | rythme (une journée ou une session par mois), formule conservée |
| `src/content/transversal.ts:5038` | body: 'Aucun support n'est inclus après la livraison : la mission s'arrête à la mise en production, avec le code et la … | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/formations/modules/ia-pour-la-finance.ts:277` | "DÉMONSTRATION 1 — Une formule sans livrer la moindre donnée\n\nMa feuille Excel s'appelle « Balance ». La ligne 1 port… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/formations/modules/ia-pour-bien-commencer-journee.ts:120` | "Elles se trompent moins souvent, mais aucune ne s'arrête d'elle-même à la frontière de ce qu'elle sait. La relecture r… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/formations/modules/seminaire-ia-toute-l-entreprise-1j.ts:145` | "Elles se trompent moins souvent, mais aucune ne s'arrête d'elle-même à la frontière de ce qu'elle sait. La relecture r… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/formations/modules/ia-pour-le-commerce.ts:402` | "PROMPT 1 — répondre à l'avis : « Voici un avis publié sur notre fiche, recopié sans le nom de son auteur : [coller le … | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/formations/modules/ia-pour-l-automatisation.ts:340` | "Enseignez les trois familles pour de vrai, elles ne sont pas un décor. UN — l'assistant conversationnel : rien ne pers… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/formations/catalog-v2.ts:1421` | "Les trois régimes d'usage des données RH (compte grand public, abonnement entreprise avec engagement de non-réutilisat… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/formations/catalog-v2.ts:4245` | "Les trois régimes d'usage des données : compte grand public, abonnement professionnel sans réutilisation des contenus,… | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/booking-catalog.ts:568` | scheduleHintFr: "1 session/mois · contrat 6, 12 ou 24 mois", | rythme (une journée ou une session par mois), formule conservée |
| `src/content/automatisations.ts:190` | "La fonction commerciale est celle où l'IA fait gagner le plus d'argent visible : plus de devis envoyés, mieux ciblés, … | commissions d'apporteurs, hors offre publique |
| `src/content/automatisations.ts:333` | "Votre site remonte sur Google sur vos mots-clés métier, sans payer 1 500 €/mois à une agence." /* price-exempt: coût a… | prix d'un outil tiers ou d'une agence concurrente, pas le nôtre |
| `src/content/automatisations.ts:488` | "Toute tâche administrative répétitive est automatisable : déclarations sociales, notes de frais, relances clients, éta… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/automatisations.ts:711` | audience: "Abonnement, services récurrents, B2B SaaS", | abonnement d'un outil tiers, d'un client ou statistique, pas une offre d'Axion-IA.com |
| `src/content/guide-ia-formulaire.ts:84` | fr: "1 à 2 e-mails par mois, à chaque nouveauté utile.", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/guide-ia-formulaire.ts:97` | fr: "Je veux aussi recevoir les nouveautés IA utiles (1 à 2 e-mails par mois).", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/guide-ia-formulaire.ts:101` | fr: "Je veux aussi recevoir les nouveautés IA utiles (1 à 2 e-mails par mois).", | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/guide-ia-formulaire.ts:118` | fr: 'En recevant le guide, vous recevrez aussi 1 à 2 e-mails par mois, à chaque nouveauté utile. Désinscription en un c… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/content/guide-ia-formulaire.ts:140` | fr: "Vous aviez quitté la lettre d'Axion-IA. Pour la recevoir à nouveau (1 à 2 e-mails par mois, à chaque nouveauté uti… | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/messages/fr.json:133` | "value4Bullet3": "Format flexible : 2 h ponctuelles, série de 3 séances, ou accompagnement mensuel sur 6 mois.", | rythme (une journée ou une session par mois), formule conservée |
| `src/lib/careers/format.ts:149` | ? "/mois" | fréquence, statistique ou fait sans rapport avec nos prix |
| `src/lib/seo.ts:2087` | priceRange?: string; // ex "€20-€200/mois" | fréquence, statistique ou fait sans rapport avec nos prix |

### B2. Console, serveur, apporteurs, formateurs, code et commentaires (résumé par fichier)

Ces lignes ne sont pas lues par le public ou n'ont aucun rapport avec une offre. Elles ne demandent aucune correction. Le détail ligne par ligne se retrouve avec la commande de recherche en tête de ce document.

| Fichier | Nombre de lignes | Nature |
|---|---|---|
| `src/app/[locale]/(admin)/[adminPrefix]/_v2/pilotage/ActiviteSection.tsx` | 4 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/_v2/pilotage/EnTetePilotage.tsx` | 1 | commentaire de code, non lu par le public |
| `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/page.tsx` | 7 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/releves/[periode]/page.tsx` | 4 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/releves/[periode]/pdf/route.ts` | 3 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/releves/page.tsx` | 4 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/chatbot/reglages/_v2/ReglagesForm.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/console-editoriale/export/route.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/content-gen/campaigns/new/_v2/CampaignWizardV2.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/content-gen/costs/_v2/CostsV2.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/content-gen/external-links/_v2/ExternalLinksV2.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/content-gen/layout.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/content-gen/pilotage/_v2/EquipeSeo.tsx` | 5 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/content-gen/pilotage/_v2/IaGenerative.tsx` | 1 | commentaire de code, non lu par le public |
| `src/app/[locale]/(admin)/[adminPrefix]/content-gen/pilotage/_v2/PilotageV2.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/content-gen/settings/_v2/SettingsIndexV2.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/content-gen/settings/providers/_v2/ProvidersV2.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/emails-envoyes/_components/EtatWebhookRebonds.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/infra/page.tsx` | 5 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/newsletter/_v2/NewsletterV2.tsx` | 1 | commentaire de code, non lu par le public |
| `src/app/[locale]/(admin)/[adminPrefix]/newsletter/_v2/StatistiquesLettre.tsx` | 12 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique); désabonnement de la lettre (rien à voir avec une offre) |
| `src/app/[locale]/(admin)/[adminPrefix]/newsletter/_v2/SubscriberRowActions.tsx` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/app/[locale]/(admin)/[adminPrefix]/newsletter/demandes-guide/page.tsx` | 1 | commentaire de code, non lu par le public |
| `src/app/[locale]/(admin)/[adminPrefix]/offres-emploi/JobOfferForm.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/page.tsx` | 1 | commentaire de code, non lu par le public |
| `src/app/[locale]/(admin)/[adminPrefix]/planning/charge/page.tsx` | 2 | commentaire de code, non lu par le public |
| `src/app/[locale]/(admin)/[adminPrefix]/planning/hub/page.tsx` | 1 | commentaire de code, non lu par le public |
| `src/app/[locale]/(admin)/[adminPrefix]/planning/page.tsx` | 2 | commentaire de code, non lu par le public |
| `src/app/[locale]/(admin)/[adminPrefix]/planning/timeline/page.tsx` | 1 | commentaire de code, non lu par le public |
| `src/app/[locale]/(admin)/[adminPrefix]/qualiopi/audits/page.tsx` | 1 | commentaire de code, non lu par le public |
| `src/app/[locale]/(admin)/[adminPrefix]/qualiopi/cockpit-financier/page.tsx` | 9 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/qualiopi/facturation/plans/page.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/qualiopi/formateurs/[id]/page.tsx` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/qualiopi/formateurs/interrupteurs/page.tsx` | 5 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/qualiopi/pilotage/page.tsx` | 3 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/qualiopi/remuneration/[id]/page.tsx` | 1 | commentaire de code, non lu par le public |
| `src/app/[locale]/(admin)/[adminPrefix]/qualiopi/remuneration/page.tsx` | 2 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(admin)/[adminPrefix]/qualiopi/remuneration/virements/page.tsx` | 7 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/(console-contenus)/[adminPrefix]/contenus/calendrier/page.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/desabonnement/_v2027/Desabonnement2027.tsx` | 9 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/app/[locale]/desabonnement/_v2027/contenu-2027.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/app/[locale]/desabonnement/page.tsx` | 16 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/app/[locale]/espace-formateur/remuneration/page.tsx` | 6 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/[locale]/formations/page.tsx` | 3 | commentaire de code, non lu par le public |
| `src/app/[locale]/implementation/_v2027/contenu-2027.ts` | 1 | commentaire de code, non lu par le public |
| `src/app/[locale]/implementation/_v2027/contenu-briques-2027.ts` | 1 | commentaire de code, non lu par le public |
| `src/app/[locale]/mes-donnees/_v2027/contenu-2027.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/app/[locale]/mes-donnees/page.tsx` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/app/[locale]/un-a-un/page.tsx` | 2 | commentaire de code, non lu par le public |
| `src/app/[locale]/vivier-opposition/page.tsx` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/app/api/calendly/webhook/route.ts` | 6 | commentaire de code, non lu par le public; désabonnement de la lettre (rien à voir avec une offre) |
| `src/app/api/chatbot/message/route.ts` | 2 | commentaire de code, non lu par le public |
| `src/app/api/internal/calendly-refresh/route.ts` | 1 | commentaire de code, non lu par le public |
| `src/app/api/unsubscribe/route.ts` | 10 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/app/api/zeptomail/webhook/route.ts` | 4 | commentaire de code, non lu par le public |
| `src/app/apporteur/dossier/[id]/[jeton]/BarresMois.tsx` | 3 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/apporteur/dossier/[id]/[jeton]/_v10/VueFacturesV10.tsx` | 2 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/apporteur/dossier/[id]/[jeton]/_v10/VueMesCommissionsV10.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/apporteur/dossier/[id]/[jeton]/_v10/factures/CorpsFacturesV10.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/apporteur/dossier/[id]/[jeton]/_v10/graphiques/AireMois.tsx` | 2 | commentaire de code, non lu par le public |
| `src/app/apporteur/dossier/[id]/[jeton]/_v10/graphiques/BarresArrondies.tsx` | 1 | commentaire de code, non lu par le public |
| `src/app/apporteur/dossier/[id]/[jeton]/_v10/textes-v10/activite.ts` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/apporteur/dossier/[id]/[jeton]/_v10/textes-v10/commissions.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/apporteur/dossier/[id]/[jeton]/_vues/SectionRelevesVue.tsx` | 2 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/apporteur/dossier/[id]/[jeton]/_vues/VueFactures.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/apporteur/dossier/[id]/[jeton]/_vues/VueMesCommissions.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/apporteur/dossier/[id]/[jeton]/_vues/VueStats.tsx` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/apporteur/dossier/[id]/[jeton]/avenant/AcceptationAvenant.tsx` | 1 | commentaire de code, non lu par le public |
| `src/app/apporteur/dossier/[id]/[jeton]/factures/page.tsx` | 2 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/apporteur/dossier/[id]/[jeton]/ma-page/actions-amelioration.ts` | 1 | commentaire de code, non lu par le public |
| `src/app/apporteur/dossier/[id]/[jeton]/mes-commissions/SectionReleves.tsx` | 2 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/apporteur/dossier/[id]/[jeton]/mes-commissions/page.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/apporteur/dossier/[id]/[jeton]/mes-commissions/textes.ts` | 2 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/apporteur/dossier/[id]/[jeton]/releves/[numero]/route.ts` | 2 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/app/sitemap-news.xml/route.ts` | 1 | commentaire de code, non lu par le public |
| `src/app/sitemap.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/components/admin/apporteurs/fiche/BoutonRectificatif.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/apporteurs/fiche/RelevesMensuels.tsx` | 4 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/apporteurs/releves/ActionsPreparation.tsx` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/apporteurs/releves/BandeauAnomalies.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/apporteurs/releves/BoutonEnvoyerATous.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/apporteurs/releves/CartesReleves.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/apporteurs/releves/ListePeriodes.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/apporteurs/releves/SerieDouzeMois.tsx` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/apporteurs/releves/TableauReleves.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/apporteurs/v10/argent/CartesRelevesV10.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/apporteurs/v10/fiche/CourbeDouzeMois.tsx` | 1 | commentaire de code, non lu par le public |
| `src/components/admin/apporteurs/v10/fiche/OngletActiviteV10.tsx` | 2 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/audit-terrain/PanneauAudit.tsx` | 6 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/collaborateurs/BlocAmeliorationTextes.tsx` | 3 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/content-gen/ProviderFormClient.tsx` | 3 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/content-gen/QualityLoopFormClient.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/dossier-client/ReponsePreaudit.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/AlertesLiveBadge.tsx` | 1 | commentaire de code, non lu par le public |
| `src/components/admin/qualiopi/DevisForm.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/DevisFormulesPanel.tsx` | 42 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/ResumeFormulesDevis.tsx` | 7 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/SessionForm.tsx` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/TrainerFixePanel.tsx` | 7 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/assistant-devis/AssistantDevisBranche.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/assistant-devis/calculs.ts` | 18 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique); désabonnement de la lettre (rien à voir avec une offre) |
| `src/components/admin/qualiopi/assistant-devis/etapes/formules/CarteFormuleA.tsx` | 6 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/assistant-devis/etapes/formules/CarteFormuleB.tsx` | 25 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/assistant-devis/etapes/formules/ServicesExterieurs.tsx` | 3 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/assistant-devis/etapes/paiement/ApercuClientVerra.tsx` | 5 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/assistant-devis/etapes/paiement/PaiementB.tsx` | 10 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique); désabonnement de la lettre (rien à voir avec une offre) |
| `src/components/admin/qualiopi/assistant-devis/etapes/phases/BlocMaintenance.tsx` | 7 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/assistant-devis/etat.ts` | 21 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/assistant-devis/fixtures.ts` | 8 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/assistant-devis/types.ts` | 6 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/assistant-devis/vers-offre.ts` | 9 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/assistant-devis/vers-payload.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/assistant-devis/vers-vue-apercu.ts` | 14 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/qualiopi/devis-formules/saisie.ts` | 51 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/admin/ui/MonthGridCalendar.tsx` | 1 | commentaire de code, non lu par le public |
| `src/components/admin/ui/charts.tsx` | 6 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/booking/CalendlySlotPicker.tsx` | 2 | commentaire de code, non lu par le public |
| `src/components/forms/ContactFormDepuis.tsx` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/forms/FormulaireContactCourt.tsx` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/pages-2027/donnees/GabaritDonnees.tsx` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/components/portail/PieceSignatureForm.tsx` | 13 | nom de variable ou de type dans le code |
| `src/components/portail/PositionnementPortailForm.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/components/services/implementation/ImplementationFaq.tsx` | 1 | commentaire de code, non lu par le public |
| `src/content/automatisations.ts` | 1 | commentaire de code, non lu par le public |
| `src/content/formations/catalog-v2-facts.ts` | 1 | commentaire de code, non lu par le public |
| `src/content/formations/materiel.ts` | 2 | commentaire de code, non lu par le public |
| `src/content/guide-ia-formulaire.ts` | 5 | commentaire de code, non lu par le public |
| `src/content/guide-ia-page.ts` | 1 | commentaire de code, non lu par le public |
| `src/content/ils-parlent-de-nous.ts` | 1 | commentaire de code, non lu par le public |
| `src/content/keywords/g1-audit.ts` | 1 | commentaire de code, non lu par le public |
| `src/content/keywords/g2m-formation-clusters.ts` | 1 | commentaire de code, non lu par le public |
| `src/content/keywords/g6c-coaching-clusters.ts` | 1 | commentaire de code, non lu par le public |
| `src/content/keywords/g6m-un-a-un-clusters.ts` | 1 | commentaire de code, non lu par le public |
| `src/content/keywords/types.ts` | 5 | commentaire de code, non lu par le public |
| `src/content/knowledge/sector-entries/commerce-logistique.ts` | 2 | commentaire de code, non lu par le public |
| `src/content/pricing.ts` | 6 | commentaire de code, non lu par le public |
| `src/content/roi/calcul-complet.ts` | 2 | commentaire de code, non lu par le public |
| `src/content/roi/model/questions.ts` | 1 | commentaire de code, non lu par le public |
| `src/content/roi/model/types.ts` | 2 | commentaire de code, non lu par le public |
| `src/content/subprocessors.ts` | 2 | commentaire de code, non lu par le public |
| `src/content/villes/copy/moissac.ts` | 1 | commentaire de code, non lu par le public |
| `src/content/villes/copy/moissy-cramayel.ts` | 1 | commentaire de code, non lu par le public |
| `src/data/external-links/types.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/env.ts` | 4 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/admin-imprimes/TrameEchangeApporteur.tsx` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/admin-planning/charge.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/admin-planning/pipeline-queries.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/admin-rendezvous/rendez-vous-tenu.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/admin-submissions/reads.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/apporteurs-reseau/actions-primes-console.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/apporteurs-reseau/autofacture-donnees.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/apporteurs-reseau/avenant/resume-changements.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/apporteurs-reseau/avenant/texte-avenant-2-8.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/apporteurs-reseau/avoir-client.ts` | 2 | commentaire de code, non lu par le public |
| `src/features/apporteurs-reseau/challenge-textes-interdits.ts` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/apporteurs-reseau/contrat-v2.ts` | 4 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/apporteurs-reseau/design-v10/douze-derniers-mois.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/apporteurs-reseau/envois.ts` | 3 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/apporteurs-reseau/facturation.ts` | 3 | commentaire de code, non lu par le public |
| `src/features/apporteurs-reseau/fiches-rejoindre-textes.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/apporteurs-reseau/manquement.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/apporteurs-reseau/passage-quotidien.ts` | 4 | commentaire de code, non lu par le public |
| `src/features/apporteurs-reseau/regles.ts` | 7 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/apporteurs-reseau/releve-mensuel/actions-envoi.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/apporteurs-reseau/releve-mensuel/actions-preparation.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/apporteurs-reseau/releve-mensuel/actions-rectificatif.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/apporteurs-reseau/releve-mensuel/calcul.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/apporteurs-reseau/releve-mensuel/empreinte.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/apporteurs-reseau/releve-mensuel/envoi.ts` | 19 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/apporteurs-reseau/releve-mensuel/espace.ts` | 3 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/apporteurs-reseau/releve-mensuel/lecture.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/apporteurs-reseau/releve-mensuel/numerotation.ts` | 4 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/apporteurs-reseau/releve-mensuel/passage-mensuel.ts` | 11 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/apporteurs-reseau/releve-mensuel/pdf.tsx` | 4 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/apporteurs-reseau/releve-mensuel/periode.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/apporteurs-reseau/releve-mensuel/preparation.ts` | 9 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/apporteurs-reseau/releve-mensuel/rectificatif.ts` | 5 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/apporteurs-reseau/releve-mensuel/reprise.ts` | 8 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/apporteurs-reseau/releve-mensuel/statistiques.ts` | 9 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/apporteurs-reseau/releve-mensuel/types.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/apporteurs-reseau/resiliation.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/apporteurs-reseau/retrait.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/features/apporteurs-reseau/stats-espace.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/campagnes/campagnes-vues.ts` | 1 | commentaire de code, non lu par le public |
| `src/features/console-contenus/publies/lire-publies.ts` | 1 | commentaire de code, non lu par le public |
| `src/generated/content-freshness.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/i18n/routing.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/lib/admin-nav.ts` | 4 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/lib/arrivee.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/lib/calendar-grid.ts` | 1 | commentaire de code, non lu par le public |
| `src/lib/contenu/interdits-publication.ts` | 1 | commentaire de code, non lu par le public |
| `src/lib/email/client.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/lib/email/templates/_layout.tsx` | 5 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/lib/email/templates/apporteur-releve-mensuel.tsx` | 8 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/lib/email/templates/autofacture-transmission.tsx` | 1 | commentaire de code, non lu par le public |
| `src/lib/email/templates/devis-commande-confirmation.tsx` | 1 | commentaire de code, non lu par le public |
| `src/lib/email/templates/guide-ia-envoi.tsx` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/lib/email/templates/index.tsx` | 6 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/lib/email/templates/newsletter-confirm-optin.tsx` | 2 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/lib/email/v2027/ChassisV2027.tsx` | 2 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/lib/email/v2027/familles.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/lib/email/v2027/familles/apporteurs-recap.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/lib/email/v2027/pied.tsx` | 2 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/lib/email/v2027/regles.ts` | 3 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/lib/equipe/exemples-concrets.ts` | 3 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/lib/i18n/en-to-fr-redirect.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/lib/knowledge/pack-journee-ia.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/lib/refonte/pages.ts` | 2 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/lib/routes.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/lib/score-ia-pme/libelles.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/actions/content-gen/_roles.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/actions/content-gen/external-links.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/actions/content-gen/pilotage-lecture-mensuelle.ts` | 3 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/actions/content-gen/providers.ts` | 5 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/actions/qualiopi/audit-missions.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/actions/qualiopi/choix-formateur.ts` | 2 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/actions/qualiopi/desaccord-mission.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/actions/qualiopi/devis-formules.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/actions/qualiopi/devis.ts` | 6 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique); désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/actions/qualiopi/documents.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/actions/qualiopi/facturation-hub.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/actions/qualiopi/formateur-presentation-methode.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/actions/qualiopi/indemnite-annulation.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/actions/qualiopi/piece-signature.ts` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/actions/qualiopi/rapprochement.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/actions/qualiopi/rattrapage-bascule.ts` | 2 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/actions/qualiopi/sessions-recurrentes.ts` | 5 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/actions/qualiopi/trainer-contrat.ts` | 6 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/actions/qualiopi/trainer-remuneration.ts` | 19 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/actions/qualiopi/trainers.ts` | 3 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/actions/qualiopi/virements-a-faire.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/admin/pilotage-dashboard.ts` | 18 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/audit-terrain/vue.ts` | 5 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/auth/habilitations.ts` | 3 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/backups/types.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/calendly/availability.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/calendly/webhook-signature.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/chatbot/constants.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/chatbot/cost/cost-guard.ts` | 5 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/chatbot/security/output-guard.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/content-gen/README.md` | 3 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/alertes-budget.ts` | 4 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/brand/consigne-contenu-utile.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/clients/claude-search.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/content-gen/depot/README.md` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/depot/depot.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/content-gen/depot/format.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/content-gen/depot/verification.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/content-gen/fact-check/fidelite-llm-sources.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/content-gen/fact-check/verificateur-deux-phases.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/content-gen/generators/v7-phase8-generators.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/kb/sector-pain-matrix.ts` | 19 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/kb/taches-secteurs.ts` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/kb/un-a-un.ts` | 5 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/lib/cost-tracker.ts` | 15 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/lifecycle/analytics-clients.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/content-gen/lifecycle/tier-decisions.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/content-gen/plan-365/donnees.ts` | 7 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/plan-365/titres-2027-donnees.ts` | 4 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/porte-qualite/criteres/doctrine.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/content-gen/providers/IProvider.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/content-gen/providers/blog-claude-alertes-plafond.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/content-gen/providers/blog-claude-ledger.ts` | 4 | commentaire de code, non lu par le public |
| `src/server/content-gen/providers/blog-claude-plafonds.ts` | 3 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/providers/blog-claude.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/providers/cle-alerte-plafond.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/content-gen/providers/job-porteur.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/content-gen/quality/benefit-concreteness-gate.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/quality/benefit-judge-llm.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/content-gen/quality/demande-humaine.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/quality/originality-ai-client.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/content-gen/quality/price-gate.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/quality/stats-boucle-qualite.ts` | 3 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/retrait-financement/familles.fixtures-reelles-v2.ts` | 20 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/retrait-financement/familles.fixtures-reelles.ts` | 6 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/rss/utilite-dirigeant.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/content-gen/seo/gsc-client.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/content-gen/seo/panel-geo/panel.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/crm-sync/event-id.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/crm-sync/inbound.ts` | 2 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/crm-sync/index.ts` | 3 | commentaire de code, non lu par le public; désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/crm-sync/lettre-guide.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/crm-sync/reconcile.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/crm-sync/types.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/editorial/exports.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/editorial/plan-production.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/editorial/queries.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/email/apercu/catalogue.ts` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/email/apercu/payloads-exemple.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/email/health.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/email/outbox-policy.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/email/suppression.ts` | 3 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/email/verdict-envoi.ts` | 16 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/email/webhook-battement.ts` | 5 | commentaire de code, non lu par le public |
| `src/server/equipe/chef/executer.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/equipe/examen/bornes.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/equipe/textes/plafonds.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/guide-ia/envoi.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/guide-ia/lettre.ts` | 3 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/guides-reseau/cibles-reseau.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/guides-reseau/mots-interdits-guide.ts` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/guides-reseau/oppositions-par-conv.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/image-bank/reecriture/grille.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/image-bank/utils/forbidden-claims.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/methode/decoupage.ts` | 2 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/newsletter/confirmer.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/newsletter/console.ts` | 8 | console, serveur, apporteurs, formateurs ou code (hors offre publique); désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/newsletter/desabonner.ts` | 10 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/newsletter/exports.ts` | 3 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/qualiopi/alertes/catalogue.ts` | 2 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/alertes/evaluateur.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/qualiopi/alertes/regle-etat-fonds-perime.ts` | 2 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/conformite/pilotage-service.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/devis/assistant/charger.ts` | 2 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/assistant/conversion.ts` | 11 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/assistant/modeles.ts` | 6 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/assistant/payload.ts` | 16 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/assistant/textes-rubriques.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/assistant/validation-etapes.ts` | 24 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/bibliotheque-constantes.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/choix-affichage.ts` | 24 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/choix-signature.ts` | 14 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/commande-signee.ts` | 14 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/confirmation-commande.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/email-devis-envoi.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/devis/montants-devis.ts` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/montants-mensuels.ts` | 5 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/offre-calculs.ts` | 7 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/offre-devis.ts` | 17 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/offre-fixtures.spec-util.ts` | 5 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/palier-suivant.ts` | 3 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/plan-recurrent-devis.ts` | 12 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/regles-commerciales.ts` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/devis/vue-formules.ts` | 27 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/documents/lettre-mission-v2-generation.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/documents/templates/archives/contrat-cadre.v3.tsx` | 2 | paie des formateurs ou code, hors offre publique |
| `src/server/qualiopi/documents/templates/archives/devis.v3.tsx` | 2 | nom de variable dans le code; paie des formateurs ou code, hors offre publique |
| `src/server/qualiopi/documents/templates/archives/devis.v4.tsx` | 2 | nom de variable dans le code; paie des formateurs ou code, hors offre publique |
| `src/server/qualiopi/documents/templates/archives/devis.v5.tsx` | 2 | nom de variable dans le code; paie des formateurs ou code, hors offre publique |
| `src/server/qualiopi/documents/templates/archives/lettre-mission-v2.v2.tsx` | 2 | commentaire de code, non lu par le public; paie des formateurs ou code, hors offre publique |
| `src/server/qualiopi/documents/templates/contrat-cadre.tsx` | 3 | paie des formateurs ou code, hors offre publique |
| `src/server/qualiopi/documents/templates/contrat-sous-traitance.tsx` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/documents/templates/contrat-travail.tsx` | 5 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/documents/templates/devis.tsx` | 2 | nom de variable dans le code; paie des formateurs ou code, hors offre publique |
| `src/server/qualiopi/documents/templates/gabarit-versions.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/documents/templates/lettre-mission-v2.tsx` | 2 | commentaire de code, non lu par le public; paie des formateurs ou code, hors offre publique |
| `src/server/qualiopi/documents/templates/lettre-mission.tsx` | 2 | commentaire de code, non lu par le public; paie des formateurs ou code, hors offre publique |
| `src/server/qualiopi/emargement/envoi-liens.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/qualiopi/financements/acompte.ts` | 6 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/financements/etat-fonds-opco-lecture.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/financements/etat-fonds-opco.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/financements/idcc-import.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/financements/plan-recurrent.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/formateurs-independants/argent/parametres.ts` | 2 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/formateurs-independants/choix-formateur-service.ts` | 3 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/formateurs-independants/conditions-figees.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/qualiopi/formateurs-independants/interrupteurs.ts` | 3 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/formateurs-independants/lettre-mission-v2-calcul.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/qualiopi/formateurs-independants/montant-mission-lecture.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/formateurs-independants/paiement-objets-sql.ts` | 14 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/formateurs-independants/paiement/apres-bascule.ts` | 13 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/formateurs-independants/paiement/corrections-mission.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/qualiopi/formateurs-independants/paiement/desaccord-mission.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/qualiopi/formateurs-independants/paiement/facture-rectifiee-envoi.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/formateurs-independants/paiement/feuilles-manquantes.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/formateurs-independants/paiement/formation-complete.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/formateurs-independants/paiement/garanties-paiement-mission.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/formateurs-independants/paiement/lecture-passage.ts` | 3 | commentaire de code, non lu par le public |
| `src/server/qualiopi/formateurs-independants/paiement/passage-mission-base.ts` | 7 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/formateurs-independants/paiement/passage-mission.ts` | 8 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/formateurs-independants/paiement/presentation-methode-base.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/formateurs-independants/paiement/rattrapage-bascule.ts` | 9 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/formateurs-independants/paiement/releve-mensuel-auto.ts` | 11 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/formateurs-independants/paiement/suivi-mission.ts` | 21 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/formateurs-independants/paiement/virement-fait-envoi.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/qualiopi/formateurs-independants/paiement/virement-mission.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/formateurs-independants/paiement/virements-a-faire-lecture.ts` | 7 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/formateurs-proches/communes-geo-passage.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/pedagogie/questionnaire-contenu.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/previsionnel/calcul.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/qualiopi/previsionnel/queries.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/qualiopi/remuneration/autofacture-emission.ts` | 4 | commentaire de code, non lu par le public |
| `src/server/qualiopi/remuneration/autofacture-rattrapage.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/remuneration/avance-recuperable.ts` | 4 | commentaire de code, non lu par le public |
| `src/server/qualiopi/remuneration/heures-animees.ts` | 3 | commentaire de code, non lu par le public |
| `src/server/qualiopi/remuneration/libelle.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/remuneration/marge.ts` | 4 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/remuneration/pilotage-formateurs.ts` | 8 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/remuneration/queries.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/remuneration/run.ts` | 4 | commentaire de code, non lu par le public |
| `src/server/qualiopi/remuneration/statements.ts` | 7 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/remuneration/verrou-emission-autofacture.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/qualiopi/remuneration/verrou-remuneration.ts` | 3 | commentaire de code, non lu par le public |
| `src/server/qualiopi/socle/lots-interrupteurs.ts` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/qualiopi/trainers/contrat-travail.ts` | 3 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/queue/lib/sentry-worker.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/queue/queues.ts` | 12 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique); désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/queue/types.ts` | 5 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/queue/worker.ts` | 4 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/queue/workers/apporteur-crons-worker.ts` | 8 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/queue/workers/content-gen-worker.ts` | 8 | commentaire de code, non lu par le public |
| `src/server/queue/workers/content-monitoring-worker.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/queue/workers/content-quality-improver-worker.ts` | 12 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/queue/workers/content-tier-lifecycle-worker.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/queue/workers/email-worker.ts` | 3 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/queue/workers/external-links-monitor-worker.ts` | 3 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/queue/workers/opco-siro-import-worker.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/queue/workers/qualiopi-formation-crons-worker.ts` | 2 | commentaire de code, non lu par le public |
| `src/server/rgpd/ecarter-au-lieu-d-effacer.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/rh/contrat-piece-en-cours.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/seo-pilotage/alertes/etat.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/seo-pilotage/donnees/types-page.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/seo-pilotage/ecran/aujourdhui.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/seo-pilotage/ecran/equipe.ts` | 7 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/seo-pilotage/ecran/lecture-manuelle-stockage.ts` | 7 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/seo-pilotage/ecran/lecture-manuelle.ts` | 9 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/seo-pilotage/equipe/dossier.ts` | 8 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/seo-pilotage/equipe/plafonds.ts` | 3 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/seo-pilotage/equipe/verrou.ts` | 1 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/seo-pilotage/inspection/priorites.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/seo-pilotage/lecture-unique/depenses.ts` | 4 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/seo-pilotage/lecture-unique/feux-sante.ts` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/seo-pilotage/lecture-unique/ia-generative.ts` | 1 | commentaire de code, non lu par le public |
| `src/server/seo-pilotage/lecture-unique/plafonds-equipe.ts` | 3 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/seo-pilotage/opportunites/garde-fous.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/seo-pilotage/volumes-mots-cles/tache.ts` | 2 | console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/seo-pilotage/volumes-mots-cles/volumes.ts` | 6 | commentaire de code, non lu par le public; console, serveur, apporteurs, formateurs ou code (hors offre publique) |
| `src/server/site-explorer/categories.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/site-explorer/indexability.ts` | 1 | désabonnement de la lettre (rien à voir avec une offre) |
| `src/server/visio/openai/cout.ts` | 1 | commentaire de code, non lu par le public |

## Tableau C — Doute

| Chemin:ligne | Extrait | Doute |
|---|---|---|
| `src/components/services/implementation/ImplementationWhyChooseUs.tsx:44` | titleFr: "Sans abonnement", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/components/services/implementation/ImplementationWhyChooseUs.tsx:93` | ? "Ce qui nous distingue d'une agence classique comme d'un assemblage no-code : du code qui vous appartient, sans abonn… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/components/services/implementation/ImplementationMethodology.tsx:48` | "La mission s'arrête à la livraison. Ensuite, vous faites évoluer à la demande — sans abonnement ni maintenance imposée… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/components/services/implementation/ImplementationFaq.tsx:52` | id: "q-abonnement", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/components/services/implementation/ImplementationFaq.tsx:53` | question: "Y a-t-il une maintenance mensuelle obligatoire ?", | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/components/services/implementation/ImplementationFaq.tsx:55` | "Non, aucune maintenance mensuelle n'est obligatoire : vous payez une fois, et ce qui est installé est à vous. Si plus … | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/components/services/implementation/ImplementationFaq.tsx:107` | id: "q-abonnement", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/components/services/sites-web/SitesWebFaq.tsx:77` | "Vous. Intégralement. Code source, bases de données, modèles IA, configurations — tout est livré dans votre infrastruct… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/components/services/sites-web/SitesWebWhyChooseUs.tsx:63` | "Hébergement UE (Hetzner Frankfurt), RGPD natif. Code source, bases et modèles livrés dans votre infra. Propriété total… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/components/services/sites-web/SitesWebWhyChooseUs.tsx:93` | "Maintenance ou abonnement mensuel imposé sans votre accord", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/components/services/sites-web/SitesWebWhy.tsx:98` | ? "Hébergement UE, propriété totale, aucun abonnement imposé." | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/server/qualiopi/documents/templates/archives/devis.v5.tsx:404` | <Text style={styles.formuleSousTitre}>Abonnement</Text> | ancienne version archivée d'un document client ; ne se réécrit sans doute pas |
| `src/server/qualiopi/documents/templates/archives/devis.v5.tsx:407` | value={'${eur(a.mensuelCatalogueHtCents)} HT'} | ancienne version archivée d'un document client ; ne se réécrit sans doute pas |
| `src/server/qualiopi/documents/templates/archives/devis.v5.tsx:415` | <Text style={styles.fNote}>{'soit ${eur(p.mensuelNetHtCents)} HT par mois'}</Text> | ancienne version archivée d'un document client ; ne se réécrit sans doute pas |
| `src/server/qualiopi/documents/templates/archives/devis.v5.tsx:442` | <FRow label="Mensualité" value={'${eur(m.mensuelHtCents)} HT'} /> | ancienne version archivée d'un document client ; ne se réécrit sans doute pas |
| `src/server/qualiopi/documents/templates/archives/devis.v5.tsx:452` | <FRow label="Mensualité" value={'${eur(f.hebergementMensuelHtCents)} HT'} /> | ancienne version archivée d'un document client ; ne se réécrit sans doute pas |
| `src/server/qualiopi/documents/templates/archives/devis.v3.tsx:326` | <Text style={styles.formuleSousTitre}>Abonnement</Text> | ancienne version archivée d'un document client ; ne se réécrit sans doute pas |
| `src/server/qualiopi/documents/templates/archives/devis.v3.tsx:329` | value={'${eur(a.mensuelCatalogueHtCents)} HT'} | ancienne version archivée d'un document client ; ne se réécrit sans doute pas |
| `src/server/qualiopi/documents/templates/archives/devis.v3.tsx:337` | <Text style={styles.fNote}>{'soit ${eur(p.mensuelNetHtCents)} HT par mois'}</Text> | ancienne version archivée d'un document client ; ne se réécrit sans doute pas |
| `src/server/qualiopi/documents/templates/archives/devis.v3.tsx:364` | <FRow label="Mensualité" value={'${eur(m.mensuelHtCents)} HT'} /> | ancienne version archivée d'un document client ; ne se réécrit sans doute pas |
| `src/server/qualiopi/documents/templates/archives/devis.v3.tsx:374` | <FRow label="Mensualité" value={'${eur(f.hebergementMensuelHtCents)} HT'} /> | ancienne version archivée d'un document client ; ne se réécrit sans doute pas |
| `src/server/qualiopi/documents/templates/archives/devis.v4.tsx:363` | <Text style={styles.formuleSousTitre}>Abonnement</Text> | ancienne version archivée d'un document client ; ne se réécrit sans doute pas |
| `src/server/qualiopi/documents/templates/archives/devis.v4.tsx:366` | value={'${eur(a.mensuelCatalogueHtCents)} HT'} | ancienne version archivée d'un document client ; ne se réécrit sans doute pas |
| `src/server/qualiopi/documents/templates/archives/devis.v4.tsx:374` | <Text style={styles.fNote}>{'soit ${eur(p.mensuelNetHtCents)} HT par mois'}</Text> | ancienne version archivée d'un document client ; ne se réécrit sans doute pas |
| `src/server/qualiopi/documents/templates/archives/devis.v4.tsx:401` | <FRow label="Mensualité" value={'${eur(m.mensuelHtCents)} HT'} /> | ancienne version archivée d'un document client ; ne se réécrit sans doute pas |
| `src/server/qualiopi/documents/templates/archives/devis.v4.tsx:411` | <FRow label="Mensualité" value={'${eur(f.hebergementMensuelHtCents)} HT'} /> | ancienne version archivée d'un document client ; ne se réécrit sans doute pas |
| `src/app/[locale]/journee-ia/_v2027/contenu-2027.ts:203` | suite: ' · devis de mise en place recommandée dans votre rapport, au moins ${eur(SEUIL_DEVIS_DEDUCTION_EUR)} HT hors ab… | parle d'abonnements en lien avec notre devis ou nos prix ; à relire |
| `src/app/[locale]/implementation/page.tsx:131` | ? "Implémentation IA opérationnelle sur-mesure : agents IA conversationnels, chatbots, automatisation des processus, in… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/app/[locale]/implementation/page.tsx:191` | ? "Recette, mise en production sur vos outils et formation des équipes. Le code et la documentation vous sont livrés ; … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/app/[locale]/implementation/page.tsx:218` | ? "Implémentation IA sur-mesure pour TPE, PME, ETI et grands groupes : agents IA, chatbots, automatisations, intégratio… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/app/[locale]/implementation/par-fonction/[slug]/page.tsx:243` | eyebrow={isFr ? "Forfait fixe · sans abonnement" : "Fixed fee · no subscription"} | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/app/[locale]/implementation/par-fonction/[slug]/page.tsx:249` | ? "Devis écrit avant de démarrer. Délai précisé au devis. Formation incluse. Pas de maintenance mensuelle imposée." | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/app/[locale]/implementation/_v2027/contenu-2027.ts:204` | condition: 'Condition : devis de mise en place d’une automatisation ou d’une intégration recommandée dans le rapport, s… | parle d'abonnements en lien avec notre devis ou nos prix ; à relire |
| `src/app/[locale]/pour/[public]/_v2027/contenu-2027.ts:186` | "La Journée IA a un prix fixe, sans abonnement imposé. Le rapport classe les usages par effort et par gain, pour commen… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/app/[locale]/comparaisons/_v2027/contenu-2027.ts:179` | "Aucun prix d’abonnement : ils changent, lisez la grille de l’éditeur.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:486` | "Règlement par virement bancaire, aucun abonnement ni engagement de durée", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:514` | titre: "Ce n’est pas un abonnement", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:1254` | "Ce gain n’est pas automatique : il vient de la prise en main sur des cas réels, pas de l’abonnement à un outil. C’est … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:1396` | "Rien n’est imposé ensuite. Le code, les workflows et la documentation vous sont livrés, tout continue de tourner sans … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:1400` | "Maintenance mensuelle facultative, sur devis", | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:1406` | legende: "abonnement obligatoire", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:1412` | titre: "Ce n’est pas un abonnement déguisé", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:3929` | "À la fin, le code et la documentation vous sont livrés, et vos équipes sont formées pour rester autonomes. Aucun abonn… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:3934` | "Code et documentation livrés, équipes formées, aucun abonnement imposé", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:3966` | titre: "Ce n’est pas un abonnement", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:4207` | titre: "Ce n’est pas un abonnement à notre plateforme", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:4209` | "Vous êtes propriétaire du code, des bases et des configurations, livrés chez vous. Aucun abonnement mensuel n’est impo… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:4240` | legende: "par mois de maintenance", | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:4269` | "Vous ne payez pas un abonnement pour accéder à votre propre outil. Code, bases et modèles sont livrés chez vous, et la… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sarreguemines.ts:87` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, s… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sarreguemines.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sarreguemines.ts:173` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, s… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sarreguemines.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/romans-sur-isere.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : votre boutique et vos don… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/romans-sur-isere.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/denain.ts:85` | "Code, bases et modèles livrés chez vous, hébergement UE possible et documentation de reprise. Vos équipes pilotent l'o… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/denain.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/denain.ts:171` | "Code, bases et modèles livrés chez vous, hébergement UE possible et documentation de reprise. Vos équipes pilotent l'o… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/denain.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/denain.ts:231` | a: "Audit sur place 4 h à {{price:audit-flash\|flat}}, intervention sur site à {{price:intervention-4h\|flat}}, impléme… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/ozoir-la-ferriere.ts:88` | "Code, bases et modèles livrés chez vous (hébergement UE possible, OVHcloud ou Scaleway). On forme vos équipes, à Ozoir… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/ozoir-la-ferriere.ts:140` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/ozoir-la-ferriere.ts:174` | "Code, bases et modèles livrés chez vous (hébergement UE possible, OVHcloud ou Scaleway). On forme vos équipes, à Ozoir… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/ozoir-la-ferriere.ts:226` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/eaubonne.ts:83` | "Code, bases et modèles livrés chez vous (hébergement UE possible), avec documentation et transfert de compétences. Vos… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/eaubonne.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/eaubonne.ts:169` | "Code, bases et modèles livrés chez vous (hébergement UE possible), avec documentation et transfert de compétences. Vos… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/eaubonne.ts:221` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/rouen.ts:874` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/rouen.ts:926` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/elancourt.ts:86` | "Code, bases, design system et modèles livrés chez vous, hébergement UE possible. On forme vos équipes pour qu'elles pi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/elancourt.ts:138` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/elancourt.ts:172` | "Code, bases, design system et modèles livrés chez vous, hébergement UE possible. On forme vos équipes pour qu'elles pi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/elancourt.ts:224` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-creusot.ts:77` | "Code, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes méthodes et qualité, formées à proximité… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-creusot.ts:129` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous validez le … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-creusot.ts:163` | "Code, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes méthodes et qualité, formées à proximité… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-creusot.ts:215` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous validez le … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chalon-sur-saone.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : tout est à vous, transfér… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chalon-sur-saone.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/maurepas.ts:87` | "Code, bases et modèles livrés dans votre infrastructure (hébergement UE possible). On forme vos équipes pour qu'elles … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/maurepas.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/maurepas.ts:173` | "Code, bases et modèles livrés dans votre infrastructure (hébergement UE possible). On forme vos équipes pour qu'elles … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/maurepas.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vannes.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible, compatible exigences SecNumCloud). Aucun abonnement … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vannes.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/nantes.ts:734` | a: "Non. Pas de lock-in, pas de contrat d'abonnement. Vous commencez par la première séance à {{price:intervention-diri… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/nantes.ts:866` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/nantes.ts:918` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/laval.ts:86` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : transférable à tout prest… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/laval.ts:138` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/laval.ts:232` | a: "À Laval (53000), l'Audit sur place 4h démarre à {{price:audit-flash\|flat}}, la Formation 4 h à {{price:interventio… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/gardanne.ts:84` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), documentation et passation inclus… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/gardanne.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous savez ce qu… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/gardanne.ts:170` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), documentation et passation inclus… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/gardanne.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous savez ce qu… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/abbeville.ts:56` | hero: "Axion-IA.com conçoit et augmente à Abbeville des sites web, boutiques en ligne, applications et plateformes SaaS… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/abbeville.ts:87` | "Code source, bases et modèles livrés chez vous (hébergement UE possible, sur infrastructure Z.I. Est ou cloud souverai… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/abbeville.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/abbeville.ts:142` | hero: "Axion-IA.com conçoit et augmente à Abbeville des sites web, boutiques en ligne, applications et plateformes SaaS… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/abbeville.ts:173` | "Code source, bases et modèles livrés chez vous (hébergement UE possible, sur infrastructure Z.I. Est ou cloud souverai… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/abbeville.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/gif-sur-yvette.ts:87` | "Code source, bases et modèles livrés dans votre infrastructure (hébergement UE possible), avec documentation et transf… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/gif-sur-yvette.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, un atout pour de… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/gif-sur-yvette.ts:173` | "Code source, bases et modèles livrés dans votre infrastructure (hébergement UE possible), avec documentation et transf… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/gif-sur-yvette.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, un atout pour de… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-pavillons-sous-bois.ts:84` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, document… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-pavillons-sous-bois.ts:136` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de rég… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-pavillons-sous-bois.ts:170` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, document… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-pavillons-sous-bois.ts:222` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de rég… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/gap.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : la propriété est à vous, … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/gap.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/millau.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentation et passation à l'appui. Vos équipes d… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/millau.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée, même… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/millau.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentation et passation à l'appui. Vos équipes d… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/millau.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée, même… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/halluin.ts:84` | "Code, bases et modèles livrés chez vous (hébergement UE possible, OVHcloud Roubaix à 15 km). Vos équipes pilotent l'ou… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/halluin.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/halluin.ts:170` | "Code, bases et modèles livrés chez vous (hébergement UE possible, OVHcloud Roubaix à 15 km). Vos équipes pilotent l'ou… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/halluin.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/orleans.ts:846` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/orleans.ts:898` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lunel.ts:86` | "Code source, bases et modèles livrés chez vous, hébergement UE possible, conformes RGPD et AI Act. Vos équipes lunello… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lunel.ts:138` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lunel.ts:172` | "Code source, bases et modèles livrés chez vous, hébergement UE possible, conformes RGPD et AI Act. Vos équipes lunello… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lunel.ts:224` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montereau-fault-yonne.ts:83` | "Code source, bases de données et modèles livrés chez vous, avec hébergement UE possible. Vos équipes du port, de l'ate… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montereau-fault-yonne.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montereau-fault-yonne.ts:169` | "Code source, bases de données et modèles livrés chez vous, avec hébergement UE possible. Vos équipes du port, de l'ate… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montereau-fault-yonne.ts:221` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/rennes.ts:727` | a: "Non. Pas de lock-in, pas de contrat d'abonnement. Vous commencez par la première séance à {{price:intervention-diri… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/rennes.ts:859` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/rennes.ts:911` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/auch.ts:83` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie de… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/auch.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/auch.ts:169` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie de… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/auch.ts:221` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/neuilly-sur-seine.ts:85` | "Formation de vos équipes (marketing, juridique, éditorial), remise de la documentation et des accès, transfert complet… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/neuilly-sur-seine.ts:133` | a: "Le devis est remis à partir de 24-48 h selon la complexité du projet. Nous livrons exclusivement du code custom (fr… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/neuilly-sur-seine.ts:231` | a: "L'Audit sur place 4h sur site à Neuilly-sur-Seine démarre à {{price:audit-flash\|flat}}. Une intervention ciblée es… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/neuilly-sur-seine.ts:251` | a: "Non. Nous livrons exclusivement du code custom (Python, Node.js, n8n self-host) — vous restez propriétaire des auto… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/livry-gargan.ts:84` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé, transférable à tout presta… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/livry-gargan.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/trappes.ts:83` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous, transférabl… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/trappes.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/rambouillet.ts:138` | "Devis détaillé établi à partir de 24-48 h selon la complexité, sans abonnement imposé. Code custom intégralement trans… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/rambouillet.ts:232` | a: "À Rambouillet (78120), l'Audit sur place 4h démarre à {{price:audit-flash\|flat}}, la Formation 4 h à {{price:inter… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chaville.ts:87` | "Code source, bases et modèles livrés chez vous, hébergement UE possible. On forme vos équipes pour qu'elles pilotent l… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chaville.ts:139` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chaville.ts:173` | "Code source, bases et modèles livrés chez vous, hébergement UE possible. On forme vos équipes pour qu'elles pilotent l… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chaville.ts:225` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-garde.ts:87` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes gardéennes pilotent l'outil en t… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-garde.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-garde.ts:173` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes gardéennes pilotent l'outil en t… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-garde.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bruges.ts:83` | "Code source, bases de données et modèles livrés dans votre infrastructure, hébergement UE possible, documentation et p… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bruges.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bruges.ts:169` | "Code source, bases de données et modèles livrés dans votre infrastructure, hébergement UE possible, documentation et p… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bruges.ts:221` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/nogent-sur-oise.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, sans ver… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/nogent-sur-oise.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/nogent-sur-oise.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, sans ver… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/nogent-sur-oise.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bethune.ts:87` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. On forme vos équipes pour qu'elles… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bethune.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie dég… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bethune.ts:173` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. On forme vos équipes pour qu'elles… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bethune.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie dég… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/melun.ts:84` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous, transférabl… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/melun.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/aurillac.ts:54` | hero: "Axion-IA.com conçoit et augmente à Aurillac des sites web, applications et plateformes SaaS avec l'IA intégrée :… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/aurillac.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentation et passation comprises. Vos équipes p… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/aurillac.ts:133` | a: "Oui. Après le cadrage sur site à Aurillac — au centre-ville ou en zone d'activité de la Tronquière —, on remet un d… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/aurillac.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de surprise … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/aurillac.ts:140` | hero: "Axion-IA.com conçoit et augmente à Aurillac des sites web, applications et plateformes SaaS avec l'IA intégrée :… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/aurillac.ts:171` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentation et passation comprises. Vos équipes p… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/aurillac.ts:219` | a: "Oui. Après le cadrage sur site à Aurillac — au centre-ville ou en zone d'activité de la Tronquière —, on remet un d… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/aurillac.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de surprise … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-madeleine.ts:85` | "Code source, bases et modèles livrés chez vous (hébergement UE possible), documentation et transfert de compétences in… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-madeleine.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-madeleine.ts:171` | "Code source, bases et modèles livrés chez vous (hébergement UE possible), documentation et transfert de compétences in… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-madeleine.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/brest.ts:855` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/brest.ts:907` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/besancon.ts:862` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/besancon.ts:914` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bretigny-sur-orge.ts:83` | "Code, bases et modèles livrés chez vous (hébergement UE possible) avec documentation. Vos équipes pilotent l'outil en … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bretigny-sur-orge.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bretigny-sur-orge.ts:169` | "Code, bases et modèles livrés chez vous (hébergement UE possible) avec documentation. Vos équipes pilotent l'outil en … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bretigny-sur-orge.ts:221` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/etampes.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie depuis Ét… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/etampes.ts:133` | a: "Oui. Après le cadrage sur site à Étampes, on remet un devis ferme en forfait fixe. Le délai dépend de la complexité… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/etampes.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/etampes.ts:171` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie depuis Ét… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/etampes.ts:219` | a: "Oui. Après le cadrage sur site à Étampes, on remet un devis ferme en forfait fixe. Le délai dépend de la complexité… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/etampes.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/stains.ts:83` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : transférable à tout prest… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/stains.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/voiron.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie depuis vo… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/voiron.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/voiron.ts:171` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie depuis vo… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/voiron.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/epernay.ts:87` | "Code, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie depuis Épe… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/epernay.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/epernay.ts:173` | "Code, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie depuis Épe… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/epernay.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-herblain.ts:14` | "Axion-IA.com se déplace à Saint-Herblain (Loire-Atlantique, Pays de la Loire) pour auditer et automatiser les processu… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-herblain.ts:16` | "Axion-IA.com se déplace à Saint-Herblain (Loire-Atlantique, Pays de la Loire) pour auditer et automatiser les processu… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-herblain.ts:231` | a: "Audit sur place 4 h à {{price:audit-flash\|flat}}, intervention sur site à {{price:intervention-4h\|flat}}, impléme… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/deuil-la-barre.ts:84` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, s… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/deuil-la-barre.ts:132` | a: "Oui. Après le cadrage sur site à Deuil-la-Barre, on remet un devis ferme en forfait fixe. Le délai dépend de la com… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/deuil-la-barre.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/deuil-la-barre.ts:170` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, s… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/deuil-la-barre.ts:218` | a: "Oui. Après le cadrage sur site à Deuil-la-Barre, on remet un devis ferme en forfait fixe. Le délai dépend de la com… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/deuil-la-barre.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chaumont.ts:87` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible à Chaumont ou dans le Grand Est). V… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chaumont.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chaumont.ts:173` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible à Chaumont ou dans le Grand Est). V… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chaumont.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-ouen-l-aumone.ts:86` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes de Saint-Ouen-l'Aumône pilotent l'outil… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-ouen-l-aumone.ts:138` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-ouen-l-aumone.ts:172` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes de Saint-Ouen-l'Aumône pilotent l'outil… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-ouen-l-aumone.ts:224` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/perpignan.ts:877` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/perpignan.ts:929` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vierzon.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible) après une passation depuis votre site vierzonnais. V… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vierzon.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vierzon.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible) après une passation depuis votre site vierzonnais. V… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vierzon.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/miramas.ts:83` | "Code source, bases et modèles livrés chez vous (hébergement UE possible), conformes RGPD et AI Act. Vos équipes pilote… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/miramas.ts:135` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cach… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/miramas.ts:169` | "Code source, bases et modèles livrés chez vous (hébergement UE possible), conformes RGPD et AI Act. Vos équipes pilote… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/miramas.ts:221` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cach… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/champigny-sur-marne.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : transférable à tout prest… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/champigny-sur-marne.ts:135` | a: "Après le cadrage sur site, on remet un devis ferme en forfait fixe, à partir de 24-48 h selon la complexité — pas d… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/champigny-sur-marne.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/biarritz.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes du BAB pilotent l'outil en autonomie ap… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/biarritz.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/biarritz.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes du BAB pilotent l'outil en autonomie ap… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/biarritz.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montbeliard.ts:12` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montbeliard.ts:14` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montbeliard.ts:87` | "Code, bases et modèles livrés chez vous, hébergement UE possible, documentation à l'appui. Vos équipes du pays de Mont… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montbeliard.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montbeliard.ts:173` | "Code, bases et modèles livrés chez vous, hébergement UE possible, documentation à l'appui. Vos équipes du pays de Mont… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montbeliard.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/velizy-villacoublay.ts:12` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/velizy-villacoublay.ts:14` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/velizy-villacoublay.ts:87` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. On forme vos équipes du sud des Yv… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/velizy-villacoublay.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie ouv… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/velizy-villacoublay.ts:173` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. On forme vos équipes du sud des Yv… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/velizy-villacoublay.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie ouv… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lens.ts:134` | a: "Non. Pour un commerçant, un artisan BTP ou un restaurateur lensois, nous démarrons par une vitrine ou une boutique … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lens.ts:232` | a: "Audit sur place dès {{price:audit-flash\|flat}} (4 heures sur site), intervention dès {{price:intervention-4h\|flat… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-roche-sur-yon.ts:86` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous, repris en i… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-roche-sur-yon.ts:138` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/arcueil.ts:87` | "Code source, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie dep… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/arcueil.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous validez le … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/arcueil.ts:173` | "Code source, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie dep… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/arcueil.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous validez le … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-mande.ts:86` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes — du cabinet de l'avenue du Géné… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-mande.ts:134` | a: "Oui. Après le cadrage sur place à Saint-Mandé, on remet un devis ferme en forfait fixe. Le délai dépend de la compl… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-mande.ts:138` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas d'abonnement… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-mande.ts:172` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes — du cabinet de l'avenue du Géné… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-mande.ts:220` | a: "Oui. Après le cadrage sur place à Saint-Mandé, on remet un devis ferme en forfait fixe. Le délai dépend de la compl… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-mande.ts:224` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas d'abonnement… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeneuve-la-garenne.ts:87` | "Code, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie, avec pass… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeneuve-la-garenne.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de surprise … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeneuve-la-garenne.ts:173` | "Code, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie, avec pass… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeneuve-la-garenne.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de surprise … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-brieuc.ts:84` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé, aucune dépendance Axion-IA… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-brieuc.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/maisons-laffitte.ts:86` | "Code source, bases et modèles livrés chez vous (hébergement UE possible), documentation et transfert de compétences in… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/maisons-laffitte.ts:138` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée, pa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/maisons-laffitte.ts:172` | "Code source, bases et modèles livrés chez vous (hébergement UE possible), documentation et transfert de compétences in… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/maisons-laffitte.ts:224` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée, pa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/reims.ts:715` | a: "Non. Pas de lock-in, pas de contrat d'abonnement. Vous commencez par la première séance à {{price:intervention-diri… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/reims.ts:847` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/reims.ts:899` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lannion.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, sans ver… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lannion.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous validez le … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lannion.ts:171` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, sans ver… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lannion.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous validez le … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/carquefou.ts:87` | "Code, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes du parc de la Fleuriaye pilotent l'outil… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/carquefou.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/carquefou.ts:173` | "Code, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes du parc de la Fleuriaye pilotent l'outil… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/carquefou.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/reze.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous, reprenable … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/reze.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/reze.ts:231` | a: "Audit sur place 4h dès {{price:audit-flash\|flat}}, intervention sur site dès {{price:intervention-4h\|flat}}, impl… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/ermont.ts:87` | "Code, bases et modèles livrés chez vous, hébergement UE/RGPD. Aucun abonnement imposé : tout est à vous, transférable … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/ermont.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/longjumeau.ts:87` | "Code, bases et modèles livrés chez vous, hébergement UE possible, documentation de reprise incluse. Le dirigeant, le p… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/longjumeau.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : périmètre clair, pas de dérive horaire cachée.… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/longjumeau.ts:173` | "Code, bases et modèles livrés chez vous, hébergement UE possible, documentation de reprise incluse. Le dirigeant, le p… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/longjumeau.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : périmètre clair, pas de dérive horaire cachée.… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-louis.ts:84` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en a… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-louis.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-louis.ts:170` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en a… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-louis.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-chapelle-sur-erdre.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie depuis La… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-chapelle-sur-erdre.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-chapelle-sur-erdre.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie depuis La… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-chapelle-sur-erdre.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/manosque.ts:56` | hero: "Axion-IA.com conçoit et augmente à Manosque des sites web, applications et plateformes SaaS avec l'IA intégrée :… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/manosque.ts:87` | "Code source, bases et modèles livrés chez vous (hébergement UE possible), documentation et transfert de compétences à … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/manosque.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/manosque.ts:142` | hero: "Axion-IA.com conçoit et augmente à Manosque des sites web, applications et plateformes SaaS avec l'IA intégrée :… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/manosque.ts:173` | "Code source, bases et modèles livrés chez vous (hébergement UE possible), documentation et transfert de compétences à … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/manosque.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/caen.ts:876` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/caen.ts:928` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/thiais.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible, conforme RGPD). Aucun abonnement imposé : transférab… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/thiais.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/tours.ts:847` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/tours.ts:899` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vernon.ts:87` | "Code, bases de données et modèles livrés chez vous, hébergement UE possible chez un infogéreur de la vallée de la Sein… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vernon.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vernon.ts:173` | "Code, bases de données et modèles livrés chez vous, hébergement UE possible chez un infogéreur de la vallée de la Sein… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vernon.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vichy.ts:87` | "Code source, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes d'accueil, de réservation et d'in… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vichy.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vichy.ts:173` | "Code source, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes d'accueil, de réservation et d'in… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vichy.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/agde.ts:87` | "Code, bases et modèles livrés dans votre infrastructure (hébergement UE possible). Aucun abonnement imposé, transférab… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/agde.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chalons-en-champagne.ts:84` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous, transférabl… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chalons-en-champagne.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-bouscat.ts:84` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie depuis Le… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-bouscat.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-bouscat.ts:170` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie depuis Le… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-bouscat.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bobigny.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible), conformes RGPD. Aucun abonnement imposé : c'est à v… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bobigny.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villejuif.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous, transférabl… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villejuif.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/olivet.ts:12` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/olivet.ts:14` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/olivet.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentés et transférables. Vos équipes pilotent l… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/olivet.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie ouv… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/olivet.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentés et transférables. Vos équipes pilotent l… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/olivet.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie ouv… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/olivet.ts:245` | a: "Oui. Axion-IA.com publie une grille tarifaire claire, sans devis opaque ni abonnement caché. Vous connaissez le coû… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/joinville-le-pont.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible) avec documentation et passation. Vos équipes piloten… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/joinville-le-pont.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre écrit.… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/joinville-le-pont.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible) avec documentation et passation. Vos équipes piloten… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/joinville-le-pont.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre écrit.… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-gratien.ts:87` | "Code, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie depuis Sai… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-gratien.ts:127` | a: "Oui. Après le cadrage sur place, dans vos locaux du centre-ville ou en visio, on remet un devis ferme en forfait fi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-gratien.ts:139` | "Devis ferme en forfait fixe, à partir de 24-48 h selon la complexité : pas de dérive horaire cachée. Mise en ligne san… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-gratien.ts:173` | "Code, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie depuis Sai… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-gratien.ts:213` | a: "Oui. Après le cadrage sur place, dans vos locaux du centre-ville ou en visio, on remet un devis ferme en forfait fi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-gratien.ts:225` | "Devis ferme en forfait fixe, à partir de 24-48 h selon la complexité : pas de dérive horaire cachée. Mise en ligne san… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lanester.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible, on-premise pour les données défense). Vos équipes pi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lanester.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous savez ce qu… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lanester.ts:171` | "Code, bases et modèles livrés chez vous (hébergement UE possible, on-premise pour les données défense). Vos équipes pi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lanester.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous savez ce qu… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-teste-de-buch.ts:83` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous, transférabl… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-teste-de-buch.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/nice.ts:845` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/nice.ts:897` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bordeaux.ts:848` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bordeaux.ts:900` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bourg-la-reine.ts:83` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, sans ver… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bourg-la-reine.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bourg-la-reine.ts:169` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, sans ver… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bourg-la-reine.ts:221` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sucy-en-brie.ts:12` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sucy-en-brie.ts:14` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sucy-en-brie.ts:135` | a: "L'hébergement est en Union européenne, conforme RGPD par défaut. Le devis est remis à partir de 24-48 h selon la co… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sucy-en-brie.ts:139` | "Engagement contractuel sur le périmètre défini à la signature. Hébergement en Union européenne, conformité RGPD par dé… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sucy-en-brie.ts:245` | a: "Oui. Axion-IA.com publie une grille tarifaire claire, sans devis opaque ni abonnement caché. Vous connaissez le coû… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/beaune.ts:87` | "Code source, bases de données et modèles livrés chez vous, avec hébergement UE possible et documentation complète. Vos… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/beaune.ts:139` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cach… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/beaune.ts:173` | "Code source, bases de données et modèles livrés chez vous, avec hébergement UE possible et documentation complète. Vos… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/beaune.ts:225` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cach… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/coudekerque-branche.ts:87` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). On forme vos équipes au pilotage … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/coudekerque-branche.ts:131` | a: "Oui. Pour un commerce de proximité fédéré par l'UNICC ou le club Coudekerque Entreprendre, on conçoit une boutique … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/coudekerque-branche.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, un périmètre ver… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/coudekerque-branche.ts:173` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). On forme vos équipes au pilotage … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/coudekerque-branche.ts:217` | a: "Oui. Pour un commerce de proximité fédéré par l'UNICC ou le club Coudekerque Entreprendre, on conçoit une boutique … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/coudekerque-branche.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, un périmètre ver… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/avignon.ts:273` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : vos équipes gèrent les ou… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/avignon.ts:325` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Axion IA intervi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montigny-les-cormeilles.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. Vos équipes pilote… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montigny-les-cormeilles.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre figé p… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montigny-les-cormeilles.ts:171` | "Code, bases et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. Vos équipes pilote… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montigny-les-cormeilles.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre figé p… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/clermont-ferrand.ts:848` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/clermont-ferrand.ts:900` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/clichy-sous-bois.ts:84` | "Code, bases et modèles livrés chez vous (hébergement UE possible), conformes RGPD. Aucun abonnement imposé : tout est … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/clichy-sous-bois.ts:132` | a: "Axion IA intervient partout en France, dans vos locaux. Vos données et votre code sont hébergeables en UE (RGPD), a… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/clichy-sous-bois.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/plaisance-du-touch.ts:57` | "Restauration et services de proximité très présents le long de la commune et de la desserte Linéo 3 : nos modules de r… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/plaisance-du-touch.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentation et transfert de compétences inclus. V… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/plaisance-du-touch.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/plaisance-du-touch.ts:143` | "Restauration et services de proximité très présents le long de la commune et de la desserte Linéo 3 : nos modules de r… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/plaisance-du-touch.ts:171` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentation et transfert de compétences inclus. V… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/plaisance-du-touch.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sevres.ts:84` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sevres.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sevres.ts:170` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sevres.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montpellier.ts:720` | a: "Non. Pas de lock-in, pas de contrat d'abonnement. Vous commencez par la première séance à {{price:intervention-diri… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montpellier.ts:852` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montpellier.ts:904` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bouguenais.ts:84` | "Code, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes du bassin aéroportuaire nantais pilotent… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bouguenais.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bouguenais.ts:170` | "Code, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes du bassin aéroportuaire nantais pilotent… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bouguenais.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-chamond.ts:133` | a: "Un devis vous est remis à partir de 24 à 48 h selon la complexité du projet. Aucune dépendance : le code est livré … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-chamond.ts:231` | a: "L'Audit sur place démarre à {{price:audit-flash\|flat}} (4 h), une intervention sur site à Saint-Chamond démarre à … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lormont.ts:86` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Formation des équipes et document… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lormont.ts:138` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lormont.ts:172` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Formation des équipes et document… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lormont.ts:224` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-etienne.ts:722` | a: "Non. Pas de lock-in, pas de contrat d'abonnement. Vous commencez par la première séance à {{price:intervention-diri… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-etienne.ts:854` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-etienne.ts:906` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mantes-la-ville.ts:83` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentés et transférables. Vos équipes du Mantois… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mantes-la-ville.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, le périmètre est… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mantes-la-ville.ts:169` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentés et transférables. Vos équipes du Mantois… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mantes-la-ville.ts:221` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, le périmètre est… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/argenteuil.ts:865` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/argenteuil.ts:917` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vertou.ts:87` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Vos équipes, du caveau de la Frém… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vertou.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vertou.ts:173` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Vos équipes, du caveau de la Frém… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vertou.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/metz.ts:849` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/metz.ts:901` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fougeres.ts:56` | hero: "Axion-IA.com conçoit et augmente à Fougères des sites web, applications et plateformes SaaS avec l'IA intégrée :… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fougeres.ts:87` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, s… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fougeres.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fougeres.ts:142` | hero: "Axion-IA.com conçoit et augmente à Fougères des sites web, applications et plateformes SaaS avec l'IA intégrée :… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fougeres.ts:173` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, s… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fougeres.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/angers.ts:855` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/angers.ts:907` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-celle-saint-cloud.ts:85` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Documentation et passation aux éq… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-celle-saint-cloud.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-celle-saint-cloud.ts:171` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Documentation et passation aux éq… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-celle-saint-cloud.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/nancy.ts:712` | a: "Oui. Vous repartez avec vos propres comptes sur les outils (ChatGPT, Claude, Mistral, etc.), vos prompts calibrés e… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/nancy.ts:848` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/nancy.ts:900` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/laon.ts:83` | "Code source, bases et modèles livrés chez vous au pied de la butte-témoin (hébergement UE possible). Vos équipes pilot… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/laon.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée ni de régie. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/laon.ts:169` | "Code source, bases et modèles livrés chez vous au pied de la butte-témoin (hébergement UE possible). Vos équipes pilot… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/laon.ts:221` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée ni de régie. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mons-en-bar-ul.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, sans ver… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mons-en-bar-ul.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie ouv… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mons-en-bar-ul.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, sans ver… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mons-en-bar-ul.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie ouv… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/boulogne-billancourt.ts:846` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/boulogne-billancourt.ts:898` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fontenay-aux-roses.ts:57` | "TPE artisanat BTP du sud-ouest 92 (plombiers, électriciens, menuisiers, peintres) très présentes sur ce territoire pav… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fontenay-aux-roses.ts:83` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), documentation et transfert de com… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fontenay-aux-roses.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fontenay-aux-roses.ts:143` | "TPE artisanat BTP du sud-ouest 92 (plombiers, électriciens, menuisiers, peintres) très présentes sur ce territoire pav… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fontenay-aux-roses.ts:169` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), documentation et transfert de com… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fontenay-aux-roses.ts:221` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-genis-laval.ts:56` | hero: "Axion-IA.com conçoit et augmente à Saint-Genis-Laval des sites web, applications et plateformes SaaS avec l'IA i… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-genis-laval.ts:87` | "Code source, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie dep… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-genis-laval.ts:139` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous valid… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-genis-laval.ts:142` | hero: "Axion-IA.com conçoit et augmente à Saint-Genis-Laval des sites web, applications et plateformes SaaS avec l'IA i… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-genis-laval.ts:173` | "Code source, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie dep… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-genis-laval.ts:225` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous valid… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-laurent-du-var.ts:83` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : la plateforme est à vous,… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-laurent-du-var.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/poissy.ts:139` | "Vous gardez la pleine maîtrise : le code, les contenus et les briques IA de votre site ou plateforme restent à vous, t… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/rochefort.ts:83` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. Vos équipes de Rochefort pilotent … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/rochefort.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/rochefort.ts:169` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. Vos équipes de Rochefort pilotent … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/rochefort.ts:221` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-malo.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : transférable à tout prest… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-malo.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montigny-les-metz.ts:84` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Documentation, transfert de compétences et f… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montigny-les-metz.ts:132` | a: "Oui. Après le cadrage sur place (cœur de ville, quartier Lizé ou vos locaux), on remet un devis ferme en forfait fi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montigny-les-metz.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montigny-les-metz.ts:170` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Documentation, transfert de compétences et f… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montigny-les-metz.ts:218` | a: "Oui. Après le cadrage sur place (cœur de ville, quartier Lizé ou vos locaux), on remet un devis ferme en forfait fi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montigny-les-metz.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-valette-du-var.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, document… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-valette-du-var.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : périmètre et prix écrits, pas de dérive horair… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-valette-du-var.ts:171` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, document… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-valette-du-var.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : périmètre et prix écrits, pas de dérive horair… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-valette-du-var.ts:231` | a: "Audit sur place 4h dès {{price:audit-flash\|flat}}, intervention terrain dès {{price:intervention-4h\|flat}}, implé… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bruay-la-buissiere.ts:53` | hero: "Axion-IA.com conçoit et augmente à Bruay-la-Buissière des sites web, applications et plateformes SaaS avec l'IA … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bruay-la-buissiere.ts:84` | "Code source, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie, sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bruay-la-buissiere.ts:136` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bruay-la-buissiere.ts:139` | hero: "Axion-IA.com conçoit et augmente à Bruay-la-Buissière des sites web, applications et plateformes SaaS avec l'IA … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bruay-la-buissiere.ts:170` | "Code source, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie, sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bruay-la-buissiere.ts:222` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/grenoble.ts:838` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/grenoble.ts:890` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/roissy-en-brie.ts:84` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en a… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/roissy-en-brie.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de surprise … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/roissy-en-brie.ts:170` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en a… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/roissy-en-brie.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de surprise … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/limoges.ts:876` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/limoges.ts:928` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/choisy-le-roi.ts:84` | "Code, bases et modèles livrés chez vous (hébergement UE possible), conformes RGPD. Aucun abonnement imposé : c'est à v… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/choisy-le-roi.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/aix-les-bains.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : transférable à tout prest… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/aix-les-bains.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cavaillon.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie depuis Ca… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cavaillon.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cavaillon.ts:171` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie depuis Ca… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cavaillon.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/amiens.ts:844` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/amiens.ts:896` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/l-isle-sur-la-sorgue.ts:87` | "Code, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie depuis L'I… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/l-isle-sur-la-sorgue.ts:139` | "Devis ferme en forfait fixe, à partir de 24-48 h selon la complexité : pas de dérive horaire cachée. Mise en ligne san… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/l-isle-sur-la-sorgue.ts:173` | "Code, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie depuis L'I… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/l-isle-sur-la-sorgue.ts:225` | "Devis ferme en forfait fixe, à partir de 24-48 h selon la complexité : pas de dérive horaire cachée. Mise en ligne san… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/paris.ts:839` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/paris.ts:883` | a: "Vous, intégralement. Code source, bases et modèles sont livrés dans votre infrastructure, avec hébergement UE possi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/paris.ts:891` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité du projet) : pas de dérive horaire cachée. Mise e… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bourges.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : repris en interne ou tran… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bourges.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montauban.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : la plateforme et les donn… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montauban.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/annecy.ts:852` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/annecy.ts:904` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montgeron.ts:84` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie depuis vo… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montgeron.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, prix et périmètr… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montgeron.ts:170` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie depuis vo… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montgeron.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, prix et périmètr… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mont-saint-aignan.ts:55` | hero: "Axion-IA.com conçoit et augmente à Mont-Saint-Aignan des sites web, applications et plateformes SaaS avec l'IA i… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mont-saint-aignan.ts:86` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), documentation et passation aux éq… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mont-saint-aignan.ts:138` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de coût de l… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mont-saint-aignan.ts:141` | hero: "Axion-IA.com conçoit et augmente à Mont-Saint-Aignan des sites web, applications et plateformes SaaS avec l'IA i… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mont-saint-aignan.ts:172` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), documentation et passation aux éq… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mont-saint-aignan.ts:224` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de coût de l… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/begles.ts:83` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : repris en interne ou tran… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/begles.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montlucon.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous, transférabl… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montlucon.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/grande-synthe.ts:54` | hero: "Axion-IA.com conçoit et augmente à Grande-Synthe des sites web, applications et plateformes SaaS avec l'IA intég… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/grande-synthe.ts:85` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie vi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/grande-synthe.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous validez le … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/grande-synthe.ts:140` | hero: "Axion-IA.com conçoit et augmente à Grande-Synthe des sites web, applications et plateformes SaaS avec l'IA intég… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/grande-synthe.ts:171` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie vi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/grande-synthe.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous validez le … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/tassin-la-demi-lune.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentation et formation comprises. Vos équipes p… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/tassin-la-demi-lune.ts:127` | a: "Oui. Après le cadrage sur place à Tassin, on remet un devis ferme en forfait fixe. Le délai dépend de la complexité… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/tassin-la-demi-lune.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/tassin-la-demi-lune.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentation et formation comprises. Vos équipes p… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/tassin-la-demi-lune.ts:213` | a: "Oui. Après le cadrage sur place à Tassin, on remet un devis ferme en forfait fixe. Le délai dépend de la complexité… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/tassin-la-demi-lune.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vitrolles.ts:12` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vitrolles.ts:14` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vitrolles.ts:245` | a: "Oui. Axion-IA.com publie une grille tarifaire claire, sans devis opaque ni abonnement caché. Vous connaissez le coû… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chelles.ts:232` | a: "À Chelles (77500), l'Audit sur place 4h démarre à {{price:audit-flash\|flat}}, la Formation 4 h à {{price:intervent… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cugnaux.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, sans ver… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cugnaux.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cugnaux.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, sans ver… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cugnaux.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-perreux-sur-marne.ts:125` | a: "Le code vous appartient et reste hébergé en UE. Pas d'abonnement par exécution ni de dépendance à un éditeur tiers … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/dole.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, sans ver… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/dole.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/dole.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, sans ver… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/dole.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-jean-de-braye.ts:84` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, s… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-jean-de-braye.ts:132` | a: "Oui. Après le cadrage sur site à Saint-Jean-de-Braye, on remet un devis ferme en forfait fixe. Le délai dépend de l… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-jean-de-braye.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-jean-de-braye.ts:170` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, s… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-jean-de-braye.ts:218` | a: "Oui. Après le cadrage sur site à Saint-Jean-de-Braye, on remet un devis ferme en forfait fixe. Le délai dépend de l… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-jean-de-braye.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fleury-les-aubrais.ts:83` | "Code source, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes des zones Dessaux ou Fleury-Saran… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fleury-les-aubrais.ts:127` | a: "Oui. Pour les TPE commerçantes de l'Herveline et des Bicharderies et les artisans BTP de Fleury-les-Aubrais, on dép… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fleury-les-aubrais.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fleury-les-aubrais.ts:169` | "Code source, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes des zones Dessaux ou Fleury-Saran… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fleury-les-aubrais.ts:213` | a: "Oui. Pour les TPE commerçantes de l'Herveline et des Bicharderies et les artisans BTP de Fleury-les-Aubrais, on dép… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fleury-les-aubrais.ts:221` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sainte-foy-les-lyon.ts:43` | fr: "L'implémentation à Sainte-Foy-lès-Lyon s'adresse aux PME du tertiaire et de la santé qui veulent un outil IA codé … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sainte-foy-les-lyon.ts:44` | en: "L'implémentation à Sainte-Foy-lès-Lyon s'adresse aux PME du tertiaire et de la santé qui veulent un outil IA codé … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sainte-foy-les-lyon.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE, ou HDS pour les acteurs de santé proches de l'Hôpital et de l… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sainte-foy-les-lyon.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sainte-foy-les-lyon.ts:171` | "Code, bases et modèles livrés chez vous (hébergement UE, ou HDS pour les acteurs de santé proches de l'Hôpital et de l… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sainte-foy-les-lyon.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sainte-foy-les-lyon.ts:251` | a: "Non. Axion-IA.com code chaque automatisation en interne (Python, Node.js, TypeScript). Vous récupérez le code sourc… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/marseille.ts:844` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/marseille.ts:896` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/charenton-le-pont.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : la stack est à vous, tran… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/charenton-le-pont.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/creil.ts:131` | a: "À vous, intégralement. Code source, contenus, modèles et briques IA vous sont remis et restent reprenables en inter… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/givors.ts:87` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Transfert de compétences à vos équipes de Gi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/givors.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/givors.ts:173` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Transfert de compétences à vos équipes de Gi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/givors.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-mans.ts:842` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-mans.ts:894` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/dammarie-les-lys.ts:87` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Vos équipes de Dammarie-les-Lys o… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/dammarie-les-lys.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/dammarie-les-lys.ts:173` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Vos équipes de Dammarie-les-Lys o… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/dammarie-les-lys.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/croix.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, sans ver… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/croix.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/croix.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, sans ver… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/croix.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeurbanne.ts:675` | "Aucun lock-in : le programme s'arrête quand vous êtes autonome. Pas d'abonnement perpétuel, pas de renouvellement auto… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeurbanne.ts:885` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeurbanne.ts:937` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-kremlin-bicetre.ts:85` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en au… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-kremlin-bicetre.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée, le p… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-kremlin-bicetre.ts:171` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en au… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-kremlin-bicetre.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée, le p… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-kremlin-bicetre.ts:231` | a: "L'Audit sur place démarre à {{price:audit-flash\|flat}} (4 h), une intervention sur site à {{price:intervention-4h\… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sceaux.ts:85` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, s… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sceaux.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre et pri… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sceaux.ts:171` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, s… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sceaux.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre et pri… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-plessis-trevise.ts:85` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, s… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-plessis-trevise.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-plessis-trevise.ts:171` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, s… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-plessis-trevise.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/strasbourg.ts:856` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/strasbourg.ts:908` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/muret.ts:85` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/muret.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/muret.ts:171` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/muret.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saintes.ts:85` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. Documentation et passation à vos é… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saintes.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saintes.ts:171` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. Documentation et passation à vos é… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saintes.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeneuve-le-roi.ts:57` | "Tissu serré de TPE artisans BTP et de commerces villeneuvois (gare RER C, 25 min de Paris-Austerlitz, bord de Seine) :… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeneuve-le-roi.ts:83` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes villeneuvoises pilotent l'outil en auto… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeneuve-le-roi.ts:127` | a: "Pour une TPE de Villeneuve-le-Roi — artisan BTP, commerce de la gare RER C, service de proximité — on monte une vit… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeneuve-le-roi.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeneuve-le-roi.ts:143` | "Tissu serré de TPE artisans BTP et de commerces villeneuvois (gare RER C, 25 min de Paris-Austerlitz, bord de Seine) :… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeneuve-le-roi.ts:169` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes villeneuvoises pilotent l'outil en auto… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeneuve-le-roi.ts:213` | a: "Pour une TPE de Villeneuve-le-Roi — artisan BTP, commerce de la gare RER C, service de proximité — on monte une vit… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeneuve-le-roi.ts:221` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/yerres.ts:87` | "Code, bases et contenus livrés chez vous (hébergement UE possible). Aucun abonnement imposé : la plateforme vous appar… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/yerres.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/orly.ts:56` | hero: "Axion-IA.com conçoit et augmente à Orly des sites web, applications et plateformes SaaS avec l'IA intégrée : UX/… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/orly.ts:87` | "Code source, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie dep… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/orly.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/orly.ts:142` | hero: "Axion-IA.com conçoit et augmente à Orly des sites web, applications et plateformes SaaS avec l'IA intégrée : UX/… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/orly.ts:173` | "Code source, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie dep… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/orly.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montigny-le-bretonneux.ts:83` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : vos équipes — et vos pres… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montigny-le-bretonneux.ts:135` | "Engagement contractuel : périmètre et jalons fixés au devis, livrés dans les délais convenus. Hébergement des données … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeneuve-sur-lot.ts:83` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. On forme vos équipes — gérants, co… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeneuve-sur-lot.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeneuve-sur-lot.ts:169` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. On forme vos équipes — gérants, co… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/villeneuve-sur-lot.ts:221` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/colombes.ts:137` | "Chaque site ou plateforme SaaS livré à Colombes est développé en code custom, versionné et documenté, et reste votre p… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/colombes.ts:231` | a: "L'Audit sur place démarre à {{price:audit-flash\|flat}} (4 h), une intervention sur site à Colombes démarre à {{pri… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lyon.ts:848` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lyon.ts:900` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/carrieres-sous-poissy.ts:85` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en au… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/carrieres-sous-poissy.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre et pri… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/carrieres-sous-poissy.ts:171` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en au… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/carrieres-sous-poissy.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre et pri… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/morsang-sur-orge.ts:84` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), documentation et passation inclus… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/morsang-sur-orge.ts:124` | a: "Oui. Après le cadrage sur site, on remet un devis ferme en forfait fixe. Le délai dépend de la complexité — à parti… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/morsang-sur-orge.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée ni de régie. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/morsang-sur-orge.ts:170` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), documentation et passation inclus… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/morsang-sur-orge.ts:210` | a: "Oui. Après le cadrage sur site, on remet un devis ferme en forfait fixe. Le délai dépend de la complexité — à parti… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/morsang-sur-orge.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée ni de régie. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/combs-la-ville.ts:85` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en au… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/combs-la-ville.ts:137` | "Devis ferme en forfait fixe, remis à partir de 24-48 h selon la complexité : pas de régie ni de dérive horaire cachée.… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/combs-la-ville.ts:171` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en au… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/combs-la-ville.ts:223` | "Devis ferme en forfait fixe, remis à partir de 24-48 h selon la complexité : pas de régie ni de dérive horaire cachée.… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/venissieux.ts:132` | a: "Non. Le code est livré et documenté (runbook), l'hébergement est à votre nom, et vos équipes ou tout intégrateur de… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/venissieux.ts:230` | a: "Audit sur place 4h à {{price:audit-flash\|flat}}, Formation 4 h à {{price:intervention-4h\|flat}}, Implémentation s… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/acheres.ts:87` | "Code source, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie, sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/acheres.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous savez ce qu… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/acheres.ts:173` | "Code source, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie, sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/acheres.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous savez ce qu… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/eysines.ts:58` | hero: "Axion-IA.com conçoit et augmente à Eysines des sites web, boutiques en ligne et plateformes SaaS avec l'IA intég… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/eysines.ts:89` | "Code, bases de données et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. Vos équ… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/eysines.ts:141` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie sur… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/eysines.ts:144` | hero: "Axion-IA.com conçoit et augmente à Eysines des sites web, boutiques en ligne et plateformes SaaS avec l'IA intég… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/eysines.ts:175` | "Code, bases de données et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. Vos équ… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/eysines.ts:227` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie sur… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-ulis.ts:87` | "Code source, bases et modèles livrés chez vous, hébergement UE possible aux Ulis ou ailleurs en Europe. Passation et d… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-ulis.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-ulis.ts:173` | "Code source, bases et modèles livrés chez vous, hébergement UE possible aux Ulis ou ailleurs en Europe. Passation et d… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-ulis.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/wasquehal.ts:87` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. Transfert de compétences et docume… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/wasquehal.ts:131` | a: "Oui, les TPE sont notre priorité : commerçants, restaurateurs, artisans BTP et professions libérales du centre-vill… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/wasquehal.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/wasquehal.ts:173` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. Transfert de compétences et docume… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/wasquehal.ts:217` | a: "Oui, les TPE sont notre priorité : commerçants, restaurateurs, artisans BTP et professions libérales du centre-vill… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/wasquehal.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-dizier.ts:56` | "Tissu serré de TPE de l'artisanat du BTP et de commerces du centre-ville bragard, du quartier de la gare à la rue Gamb… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-dizier.ts:83` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes — ouvriers de fonderie, gérants de TPE,… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-dizier.ts:127` | a: "Oui. Pour les éleveurs bovins, céréaliers et fromagers du Perthois et de la vallée de la Marne, on crée des sites d… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-dizier.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-dizier.ts:142` | "Tissu serré de TPE de l'artisanat du BTP et de commerces du centre-ville bragard, du quartier de la gare à la rue Gamb… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-dizier.ts:169` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes — ouvriers de fonderie, gérants de TPE,… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-dizier.ts:213` | a: "Oui. Pour les éleveurs bovins, céréaliers et fromagers du Perthois et de la vallée de la Marne, on crée des sites d… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-dizier.ts:221` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/ajaccio.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes ajacciennes pilotent l'outil en autonom… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/ajaccio.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montreuil.ts:867` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montreuil.ts:919` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mulhouse.ts:882` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mulhouse.ts:934` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vaulx-en-velin.ts:12` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vaulx-en-velin.ts:14` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vaulx-en-velin.ts:131` | a: "À partir de 24 à 48 h selon la complexité de votre projet. Après un premier échange sur votre activité — négoce, so… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vaulx-en-velin.ts:139` | "Hébergement en Union européenne par défaut et conformité RGPD sur l'ensemble de la plateforme. Devis clair à partir de… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/armentieres.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé, aucun verrou éditeur : tra… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/armentieres.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/rodez.ts:87` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Vos équipes aveyronnaises piloten… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/rodez.ts:143` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/rodez.ts:177` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Vos équipes aveyronnaises piloten… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/rodez.ts:233` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/concarneau.ts:43` | fr: "L'implémentation à Concarneau s'adresse aux PME de l'agroalimentaire et de l'industrie navale qui veulent un outil… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/concarneau.ts:44` | en: "L'implémentation à Concarneau s'adresse aux PME de l'agroalimentaire et de l'industrie navale qui veulent un outil… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/concarneau.ts:85` | "Code, bases et modèles livrés chez vous, hébergement UE possible (OVH, Scaleway). Documentation et passation pour que … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/concarneau.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée, un… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/concarneau.ts:171` | "Code, bases et modèles livrés chez vous, hébergement UE possible (OVH, Scaleway). Documentation et passation pour que … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/concarneau.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée, un… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/concarneau.ts:251` | a: "Non. Axion-IA.com code chaque automatisation en interne (Python, Node.js, TypeScript). Vous récupérez le code sourc… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lagny-sur-marne.ts:58` | "Réseau de TPE artisans BTP et de PME tertiaires de Marne et Gondoire, depuis Thorigny-sur-Marne et Pomponne jusqu'à Mo… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lagny-sur-marne.ts:84` | "Code source, bases de données et modèles livrés chez vous, avec hébergement UE possible et documentation. Vos équipes … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lagny-sur-marne.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lagny-sur-marne.ts:144` | "Réseau de TPE artisans BTP et de PME tertiaires de Marne et Gondoire, depuis Thorigny-sur-Marne et Pomponne jusqu'à Mo… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lagny-sur-marne.ts:170` | "Code source, bases de données et modèles livrés chez vous, avec hébergement UE possible et documentation. Vos équipes … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lagny-sur-marne.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/beaupreau-en-mauges.ts:87` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en a… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/beaupreau-en-mauges.ts:139` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de rég… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/beaupreau-en-mauges.ts:173` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en a… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/beaupreau-en-mauges.ts:225` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de rég… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/toulouse.ts:845` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/toulouse.ts:897` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montmorency.ts:87` | "Code, bases de données et modèles livrés chez vous (hébergement UE possible chez un hébergeur français ou européen). V… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montmorency.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre écrit … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montmorency.ts:173` | "Code, bases de données et modèles livrés chez vous (hébergement UE possible chez un hébergeur français ou européen). V… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montmorency.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre écrit … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sevremoine.ts:85` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie de… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sevremoine.ts:133` | a: "Oui. Après le cadrage sur site à Saint-Macaire-en-Mauges, on remet un devis ferme en forfait fixe. Le délai dépend … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sevremoine.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sevremoine.ts:171` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie de… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sevremoine.ts:219` | a: "Oui. Après le cadrage sur site à Saint-Macaire-en-Mauges, on remet un devis ferme en forfait fixe. Le délai dépend … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/sevremoine.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/neuilly-plaisance.ts:85` | "Code source, bases de données et modèles livrés dans votre infrastructure (hébergement UE possible). Documentation et … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/neuilly-plaisance.ts:137` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/neuilly-plaisance.ts:171` | "Code source, bases de données et modèles livrés dans votre infrastructure (hébergement UE possible). Documentation et … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/neuilly-plaisance.ts:223` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lingolsheim.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie depuis Li… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lingolsheim.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lingolsheim.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie depuis Li… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lingolsheim.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/challans.ts:87` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en au… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/challans.ts:139` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cach… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/challans.ts:173` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en au… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/challans.ts:225` | "Devis ferme en forfait fixe (remis à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cach… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vanves.ts:137` | "Sites et plateformes livrés en code custom dont vous êtes propriétaire, hébergés en Europe et conformes RGPD par défau… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vanves.ts:231` | a: "L'Audit sur place 4h sur site à Vanves démarre à {{price:audit-flash\|flat}}. Une intervention ciblée est facturée … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vanves.ts:251` | a: "Non. Notre cabinet livre exclusivement du code custom (Python, Node.js, n8n self-host) — vos automatisations vous a… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/nimes.ts:714` | a: "Non. Pas de lock-in, pas de contrat d'abonnement. Vous commencez par la première séance à {{price:intervention-diri… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/nimes.ts:845` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/nimes.ts:897` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-lilas.ts:85` | "Code, bases de données et modèles livrés chez vous, hébergement UE possible, documentation et passation incluses. Vos … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-lilas.ts:125` | a: "Oui. Après le cadrage sur site aux Lilas — mairie, ZAC Cœur de Ville ou vos locaux — on remet un devis ferme en for… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-lilas.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-lilas.ts:171` | "Code, bases de données et modèles livrés chez vous, hébergement UE possible, documentation et passation incluses. Vos … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-lilas.ts:211` | a: "Oui. Après le cadrage sur site aux Lilas — mairie, ZAC Cœur de Ville ou vos locaux — on remet un devis ferme en for… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-lilas.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-cloud.ts:232` | a: "Audit sur place dès {{price:audit-flash\|flat}} (4 heures sur site), intervention dès {{price:intervention-4h\|flat… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-petit-quevilly.ts:43` | fr: "L'implémentation au Petit-Quevilly s'adresse aux PME tech de Seine Innopolis et aux industriels héritiers de la ch… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-petit-quevilly.ts:44` | en: "L'implémentation au Petit-Quevilly s'adresse aux PME tech de Seine Innopolis et aux industriels héritiers de la ch… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-petit-quevilly.ts:85` | "Code, bases et modèles livrés chez vous, hébergés en France ou en UE (OVH, Scaleway), avec documentation et transfert … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-petit-quevilly.ts:121` | a: "Oui. On développe des plateformes SaaS IA-native sur mesure pour les éditeurs, start-up incubées et agences de la p… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-petit-quevilly.ts:137` | "Devis ferme en forfait fixe, remis à partir de 24-48 h selon la complexité : pas de régie ni de dérive horaire cachée.… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-petit-quevilly.ts:171` | "Code, bases et modèles livrés chez vous, hébergés en France ou en UE (OVH, Scaleway), avec documentation et transfert … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-petit-quevilly.ts:207` | a: "Oui. On développe des plateformes SaaS IA-native sur mesure pour les éditeurs, start-up incubées et agences de la p… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-petit-quevilly.ts:223` | "Devis ferme en forfait fixe, remis à partir de 24-48 h selon la complexité : pas de régie ni de dérive horaire cachée.… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-petit-quevilly.ts:251` | a: "Non. Axion-IA.com code chaque automatisation en interne (Python, Node.js, TypeScript). Vous récupérez le code sourc… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/gagny.ts:86` | "Tests sur vos vraies données, mise en production, formation de votre équipe gabinienne à l'administration du site et d… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/libourne.ts:86` | "Code source, bases et modèles livrés chez vous (hébergement UE possible), documentation et formation de vos équipes du… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/libourne.ts:132` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/libourne.ts:166` | "Code source, bases et modèles livrés chez vous (hébergement UE possible), documentation et formation de vos équipes du… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/libourne.ts:212` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/dijon.ts:849` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/dijon.ts:901` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/henin-beaumont.ts:12` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/henin-beaumont.ts:14` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/henin-beaumont.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentation et passation aux équipes. Vous pilote… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/henin-beaumont.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/henin-beaumont.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentation et passation aux équipes. Vous pilote… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/henin-beaumont.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/frontignan.ts:87` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en a… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/frontignan.ts:139` | "Devis ferme en forfait fixe, remis à partir de 24-48 h selon la complexité : pas de régie ni de dérive horaire cachée.… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/frontignan.ts:173` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en a… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/frontignan.ts:225` | "Devis ferme en forfait fixe, remis à partir de 24-48 h selon la complexité : pas de régie ni de dérive horaire cachée.… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chilly-mazarin.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible), au plus près de vos équipes du parc de la Vigne aux… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chilly-mazarin.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chilly-mazarin.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible), au plus près de vos équipes du parc de la Vigne aux… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chilly-mazarin.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/torcy.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie depuis To… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/torcy.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/torcy.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie depuis To… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/torcy.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fontaine.ts:85` | "Code source, bases et modèles livrés chez vous, hébergement UE possible, documentation et transfert de compétences inc… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fontaine.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fontaine.ts:171` | "Code source, bases et modèles livrés chez vous, hébergement UE possible, documentation et transfert de compétences inc… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fontaine.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fontenay-sous-bois.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/fontenay-sous-bois.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chatillon.ts:86` | "Recette sur vos vraies données, mise en production, formation de vos équipes à Châtillon et remise du code. Vous reste… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/forbach.ts:85` | "Code source, bases et modèles livrés chez vous (hébergement UE possible) à Forbach. Vos équipes pilotent l'outil en au… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/forbach.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre verrou… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/forbach.ts:171` | "Code source, bases et modèles livrés chez vous (hébergement UE possible) à Forbach. Vos équipes pilotent l'outil en au… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/forbach.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre verrou… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/alencon.ts:87` | "Code, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie, sans verr… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/alencon.ts:127` | a: "Oui. Après le cadrage sur site à Alençon, on remet un devis ferme en forfait fixe. Le délai dépend de la complexité… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/alencon.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas d'abonnement… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/alencon.ts:173` | "Code, bases et modèles livrés chez vous, hébergement UE possible. Vos équipes pilotent l'outil en autonomie, sans verr… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/alencon.ts:213` | a: "Oui. Après le cadrage sur site à Alençon, on remet un devis ferme en forfait fixe. Le délai dépend de la complexité… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/alencon.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas d'abonnement… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lievin.ts:14` | "Axion-IA.com se déplace à Liévin (Pas-de-Calais, Hauts-de-France) pour auditer et automatiser les processus des TPE et… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lievin.ts:16` | "Axion-IA.com se déplace à Liévin (Pas-de-Calais, Hauts-de-France) pour auditer et automatiser les processus des TPE et… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/la-ciotat.ts:130` | q: "Faut-il payer un abonnement à Axion-IA.com pour faire évoluer mon site ensuite ?", | parle d'abonnements en lien avec notre devis ou nos prix ; à relire |
| `src/content/villes/copy/la-ciotat.ts:139` | "Devis remis à partir de 24 à 48 h selon la complexité, périmètre et livrables définis avant signature. Sites et platef… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/meyzieu.ts:12` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/meyzieu.ts:14` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/meyzieu.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentés pour rester maîtrisés en interne. Aucun … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/meyzieu.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/brunoy.ts:85` | "Code source, bases et modèles livrés dans votre infrastructure (hébergement UE possible). Vos équipes pilotent l'outil… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/brunoy.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre écrit.… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/brunoy.ts:171` | "Code source, bases et modèles livrés dans votre infrastructure (hébergement UE possible). Vos équipes pilotent l'outil… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/brunoy.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre écrit.… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/oyonnax.ts:84` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/oyonnax.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/oyonnax.ts:170` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/oyonnax.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mandelieu-la-napoule.ts:87` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, s… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mandelieu-la-napoule.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous savez ce qu… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mandelieu-la-napoule.ts:173` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes pilotent l'outil en autonomie, s… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mandelieu-la-napoule.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous savez ce qu… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/epinay-sur-seine.ts:133` | a: "Devis à partir de 24-48 h selon la complexité, après un premier échange de cadrage. Le code source et la documentat… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/hazebrouck.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. Vos équipes pilote… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/hazebrouck.ts:133` | a: "Oui. Après le cadrage à Hazebrouck — sur le P.A.E. de la Creule, en centre-ville ou près de la gare —, on remet un … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/hazebrouck.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/hazebrouck.ts:171` | "Code, bases et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. Vos équipes pilote… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/hazebrouck.ts:219` | a: "Oui. Après le cadrage à Hazebrouck — sur le P.A.E. de la Creule, en centre-ville ou près de la gare —, on remet un … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/hazebrouck.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/herouville-saint-clair.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentation et formation des équipes à Hérouville… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/herouville-saint-clair.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre posé a… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/herouville-saint-clair.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentation et formation des équipes à Hérouville… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/herouville-saint-clair.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, périmètre posé a… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/poitiers.ts:12` | "Axion-IA.com est une entreprise d'intelligence artificielle qui accompagne en priorité les TPE puis les PME de Poitier… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/poitiers.ts:14` | "Axion-IA.com est une entreprise d'intelligence artificielle qui accompagne en priorité les TPE puis les PME de Poitier… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/poitiers.ts:145` | "Créneau garanti dès la confirmation de réservation. En cas de problème technique de notre fait, la session est reporté… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/poitiers.ts:237` | "Créneau garanti dès la confirmation de réservation. En cas de problème technique de notre fait, la session est reporté… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/poitiers.ts:321` | a: "Le devis est remis à partir de 24 à 48 h selon la complexité du projet. Tous nos sites et plateformes sont hébergés… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/poitiers.ts:325` | "Axion-IA.com livre des sites et plateformes SaaS dont vous gardez la pleine maîtrise : code custom, prompts et archite… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/poitiers.ts:431` | a: "Oui. Axion-IA.com publie une grille tarifaire claire, sans devis opaque ni abonnement caché. Vous connaissez le coû… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-havre.ts:845` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-havre.ts:897` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-cyr-l-ecole.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible, en France). Vos équipes pilotent l'outil en autonomi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-cyr-l-ecole.ts:133` | a: "Oui. Le tissu d'enseignement saint-cyrien — Lycée militaire, héritier de l'École spéciale militaire (1808-1940), et… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-cyr-l-ecole.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : périmètre figé par écrit, pas de dérive horair… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-cyr-l-ecole.ts:171` | "Code, bases et modèles livrés chez vous (hébergement UE possible, en France). Vos équipes pilotent l'outil en autonomi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-cyr-l-ecole.ts:219` | a: "Oui. Le tissu d'enseignement saint-cyrien — Lycée militaire, héritier de l'École spéciale militaire (1808-1940), et… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-cyr-l-ecole.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : périmètre figé par écrit, pas de dérive horair… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-pennes-mirabeau.ts:87` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Documentation, transfert de compétences et f… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-pennes-mirabeau.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : périmètre et livrables détaillés, pas de dériv… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-pennes-mirabeau.ts:173` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Documentation, transfert de compétences et f… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-pennes-mirabeau.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : périmètre et livrables détaillés, pas de dériv… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/aubervilliers.ts:84` | "Code, bases catalogue et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : la plateforme e… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/aubervilliers.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vallauris.ts:86` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous, transférabl… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/vallauris.ts:138` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saumur.ts:83` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes — vignerons, guides, restaurateu… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saumur.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, budget maîtrisé … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saumur.ts:169` | "Code source, bases et modèles livrés chez vous (hébergement UE possible). Vos équipes — vignerons, guides, restaurateu… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saumur.ts:221` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, budget maîtrisé … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-denis.ts:426` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-denis.ts:478` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/macon.ts:12` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/macon.ts:14` | "Axion-IA.com est un cabinet d'architectes seniors en intelligence artificielle qui accompagne en priorité les TPE puis… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/macon.ts:139` | "Sites et plateformes hébergés dans l'Union européenne, conformes RGPD, sans verrou éditeur ni abonnement caché : code,… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/macon.ts:245` | a: "Oui. Axion-IA.com publie une grille tarifaire claire, sans devis opaque ni abonnement caché. Vous connaissez le coû… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/loos.ts:87` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. On forme vos équipes — secrétariat… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/loos.ts:131` | a: "Oui. Après le cadrage sur site à Loos, on remet un devis ferme en forfait fixe. Le délai dépend de la complexité — … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/loos.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas d'abonnement… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/loos.ts:173` | "Code source, bases de données et modèles livrés chez vous, hébergement UE possible. On forme vos équipes — secrétariat… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/loos.ts:217` | a: "Oui. Après le cadrage sur site à Loos, on remet un devis ferme en forfait fixe. Le délai dépend de la complexité — … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/loos.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas d'abonnement… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-michel-sur-orge.ts:86` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-michel-sur-orge.ts:138` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-michel-sur-orge.ts:172` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/saint-michel-sur-orge.ts:224` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-mureaux.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/les-mureaux.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/haguenau.ts:85` | "Tests de recette, mesure des Web Vitals, mise en ligne sur hébergement UE conforme RGPD, formation de vos équipes et r… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/haguenau.ts:129` | a: "Oui. Pour les potiers de Soufflenheim, le grès de Betschdorf et les producteurs locaux, nous créons des boutiques e… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/haguenau.ts:137` | "Tous nos sites et plateformes SaaS livrés à Haguenau sont développés en code custom et vous appartiennent : pas de ver… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/haguenau.ts:231` | a: "L'Audit sur place 4h sur site à Haguenau démarre à {{price:audit-flash\|flat}}. Une intervention ciblée est facturé… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/haguenau.ts:251` | a: "Non. Notre cabinet livre exclusivement du code custom (Python, Node.js, n8n self-host) — vos automatisations vous a… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/dax.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. Vos équipes du qua… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/dax.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/dax.ts:173` | "Code, bases et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. Vos équipes du qua… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/dax.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/coueron.ts:84` | "Code source, bases et modèles livrés dans votre infrastructure (hébergement UE possible). Vos équipes pilotent l'outil… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/coueron.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/coueron.ts:170` | "Code source, bases et modèles livrés dans votre infrastructure (hébergement UE possible). Vos équipes pilotent l'outil… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/coueron.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cenon.ts:56` | "Forte densité d'artisans BTP et de travaux spécialisés sur les Hauts de Garonne, entre Cenon, Lormont et Floirac : on … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cenon.ts:84` | "Code source, bases de données et modèles livrés dans votre infrastructure (hébergement UE possible). Vos équipes pilot… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cenon.ts:124` | a: "Oui. Pour les artisans BTP et travaux spécialisés de Cenon, Lormont et Floirac, on greffe l'IA sur l'existant sans … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cenon.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cenon.ts:142` | "Forte densité d'artisans BTP et de travaux spécialisés sur les Hauts de Garonne, entre Cenon, Lormont et Floirac : on … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cenon.ts:170` | "Code source, bases de données et modèles livrés dans votre infrastructure (hébergement UE possible). Vos équipes pilot… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cenon.ts:210` | a: "Oui. Pour les artisans BTP et travaux spécialisés de Cenon, Lormont et Floirac, on greffe l'IA sur l'existant sans … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cenon.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/grigny.ts:84` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). On forme vos équipes pour piloter… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/grigny.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/grigny.ts:170` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible). On forme vos équipes pour piloter… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/grigny.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie ni de dérive horaire cachée. Mise… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/gujan-mestras.ts:56` | hero: "Axion-IA.com conçoit et augmente à Gujan-Mestras des sites web, boutiques en ligne et plateformes SaaS avec l'IA… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/gujan-mestras.ts:87` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), documentation et passation compri… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/gujan-mestras.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/gujan-mestras.ts:142` | hero: "Axion-IA.com conçoit et augmente à Gujan-Mestras des sites web, boutiques en ligne et plateformes SaaS avec l'IA… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/gujan-mestras.ts:173` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), documentation et passation compri… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/gujan-mestras.ts:225` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, pas de régie. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/allauch.ts:86` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/allauch.ts:138` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée ni de surprise à … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/allauch.ts:172` | "Code source, bases de données et modèles livrés chez vous (hébergement UE possible), avec documentation et passation. … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/allauch.ts:224` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée ni de surprise à … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chemille-en-anjou.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentation et passation incluses. Vos équipes pi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chemille-en-anjou.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chemille-en-anjou.ts:171` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentation et passation incluses. Vos équipes pi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/chemille-en-anjou.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bergerac.ts:83` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : transférable à tout prest… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bergerac.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mitry-mory.ts:83` | "Code, bases de données et modèles livrés chez vous (hébergement UE possible), documentation et passation incluses. Vos… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mitry-mory.ts:135` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous validez le … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mitry-mory.ts:169` | "Code, bases de données et modèles livrés chez vous (hébergement UE possible), documentation et passation incluses. Vos… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/mitry-mory.ts:221` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée, vous validez le … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/blois.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous, transférabl… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/blois.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/aix-en-provence.ts:847` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/aix-en-provence.ts:899` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cagnes-sur-mer.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : transférable à tout prest… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cagnes-sur-mer.ts:133` | a: "Oui. Code source, bases de données et modèles sont livrés dans votre infrastructure, hébergement UE possible (confo… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cagnes-sur-mer.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cagnes-sur-mer.ts:231` | a: "L'Audit sur place 4h sur site à Cagnes-sur-Mer démarre à {{price:audit-flash\|flat}} (cartographie processus + 3 qu… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cagnes-sur-mer.ts:251` | a: "Non. Axion-IA.com ne propose pas de no-code propriétaire. Nous livrons exclusivement du code custom (Python, Node.j… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/toulon.ts:842` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/toulon.ts:894` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/castelnau-le-lez.ts:85` | "Code source, bases et modèles livrés dans votre infrastructure (hébergement UE possible), avec documentation et passat… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/castelnau-le-lez.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/castelnau-le-lez.ts:171` | "Code source, bases et modèles livrés dans votre infrastructure (hébergement UE possible), avec documentation et passat… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/castelnau-le-lez.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lille.ts:848` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : c'est à vous.", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/lille.ts:900` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montaigu-vendee.ts:85` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentés pour audit CNIL et pour une reprise par … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montaigu-vendee.ts:137` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montaigu-vendee.ts:171` | "Code, bases et modèles livrés chez vous (hébergement UE possible), documentés pour audit CNIL et pour une reprise par … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/montaigu-vendee.ts:223` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de régie, pas de dérive horaire cachée. Mi… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cahors.ts:84` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Documentation et passation incluses ; vos équipes p… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cahors.ts:132` | a: "Oui. Après le cadrage à Cahors — sur site dans le Vieux-Cahors, aux allées Fénelon ou en zone de Regourd —, on reme… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cahors.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cahors.ts:170` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Documentation et passation incluses ; vos équipes p… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cahors.ts:218` | a: "Oui. Après le cadrage à Cahors — sur site dans le Vieux-Cahors, aux allées Fénelon ou en zone de Regourd —, on reme… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cahors.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/cahors.ts:230` | a: "Audit sur place 4h à {{price:audit-flash\|flat}}, Formation 4 h à {{price:intervention-4h\|flat}}, Implémentation s… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/rosny-sous-bois.ts:77` | "Code, bases et modèles livrés chez vous (hébergement UE possible, conforme RGPD). Aucun abonnement imposé, transférabl… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/rosny-sous-bois.ts:129` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bourgoin-jallieu.ts:87` | "Code, bases et modèles livrés chez vous (hébergement UE possible). Aucun abonnement imposé : tout est transférable à u… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bourgoin-jallieu.ts:131` | a: "Oui. Toute la chaîne est hébergeable en UE (Hetzner Frankfurt), conforme RGPD, sans transit hors UE sans DPA. Le co… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/bourgoin-jallieu.ts:139` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-grand-quevilly.ts:84` | "Code, bases et modèles livrés chez vous dans la métropole rouennaise (hébergement UE possible). Vos équipes pilotent l… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-grand-quevilly.ts:132` | a: "Oui. Après le cadrage sur site au Grand-Quevilly, on remet un devis ferme en forfait fixe. Le délai dépend de la co… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-grand-quevilly.ts:136` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-grand-quevilly.ts:170` | "Code, bases et modèles livrés chez vous dans la métropole rouennaise (hébergement UE possible). Vos équipes pilotent l… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-grand-quevilly.ts:218` | a: "Oui. Après le cadrage sur site au Grand-Quevilly, on remet un devis ferme en forfait fixe. Le délai dépend de la co… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/villes/copy/le-grand-quevilly.ts:222` | "Devis ferme en forfait fixe (à partir de 24-48 h selon la complexité) : pas de dérive horaire cachée. Mise en ligne sa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/implementation-fr-overrides.ts:103` | "Oui. Le code custom, les pipelines et les modèles fine-tunés vous sont livrés, sans abonnement imposé ni dépendance à … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/implementation-fr-overrides.ts:350` | "À vous. Le workflow — enchaînements, règles conditionnelles, seuils et connecteurs — est livré sous forme de code que … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/keywords/g-expansion-coaching-impl.ts:301` | keyword: "coaching IA Axion-IA tarif programme mensuel 1h", | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/content/keywords/g-expansion-coaching-impl.ts:319` | keyword: "abonnement coaching IA mensuel dirigeant", | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/content/keywords/g6-sectoriels-coaching.ts:858` | "IA sans abonnement complexe : solutions adaptées aux TPE bâtiment", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/keywords/g3-implementation-codage.ts:103` | "Axion-IA accompagne les PME de l'audit IA à la mise en production. Résultats chiffrés, engagement contractuel, SLA men… | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/content/keywords/g6c-coaching-clusters.ts:138` | keyword: "coach IA PME France mensuel", | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/content/keywords/g6c-coaching-clusters.ts:477` | keyword: "coaching IA Axion-IA tarif programme mensuel", | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/content/keywords/g6c-coaching-clusters.ts:575` | keyword: "coaching IA mensuel vs ponctuel avantages inconvénients", | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/content/keywords/g3g-implementation-existant-neuf.ts:209` | keyword: "implémentation IA sans abonnement", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/keywords/g-expansion-audit-web.ts:566` | keyword: "maintenance site web IA mensuel France", | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/content/keywords/g5-comparatifs-partenaires.ts:378` | keyword: "mission ponctuelle vs maintenance IA mensuelle", | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/content/keywords/g5-comparatifs-partenaires.ts:386` | h1: "Mission IA ponctuelle ou contrat de maintenance mensuel : ce que chaque modèle garantit", | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/content/keywords/g5-comparatifs-partenaires.ts:387` | metaTitle: "Mission IA ponctuelle vs maintenance mensuelle — Comparatif", | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/content/keywords/g5-comparatifs-partenaires.ts:392` | "La maintenance mensuelle : ce qu'elle couvre au-delà du projet", | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/content/sites-web.ts:2701` | "WooCommerce est auto-hébergé et open-source : vous possédez la boutique, les données et le code, sans abonnement plate… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/journee-ia-commun.ts:161` | export const DEDUCTION_JOURNEE_IA = 'Si, dans les ${DELAI_DEDUCTION_JOURS} jours après la journée, vous signez un devis… | parle d'abonnements en lien avec notre devis ou nos prix ; à relire |
| `src/content/journee-ia-commun.ts:168` | export const CONDITIONS_DEDUCTION_COURT = 'Déduction (CGV art. 47.7)\u202f: devis de mise en place d'une automatisation… | parle d'abonnements en lien avec notre devis ou nos prix ; à relire |
| `src/content/cgv-archives/cgv-2026-12-13.json:19` | "body": "• Automatisation : programme mis en place par Axion-IA qui exécute pour le Client des tâches définies au devis… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-13.json:44` | "body": "8.1 Les prix d'une prestation ponctuelle sont fermes pendant la durée prévue au devis.\n8.2 Le prix d'un abonn… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-13.json:49` | "body": "9.1 Phases. Le devis découpe le travail en phases ; à chaque phase correspond un versement et un déclencheur (… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-13.json:54` | "body": "10.1 Tout retard entraîne de plein droit, dès le lendemain de l'échéance et sans rappel : des pénalités au tau… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-13.json:99` | "body": "19.1 Le Client paie un prix, éventuellement par phases, pour la mise en place de son Automatisation. Après pai… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-13.json:102` | "title": "Article 20. Formule B : mise en service et abonnement", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-13.json:104` | "body": "20.1 L'Automatisation fonctionne sur l'infrastructure d'Axion-IA. Le Client paie des frais de mise en service … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-13.json:109` | "body": "21.1 Les données hébergées par Axion-IA sont stockées dans l'Union européenne. Le transit (réseau de distribut… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-13.json:119` | "body": "23.1 IA intégrée. L'utilisation de l'IA est fournie comme une fonction intégrée des services d'Axion-IA. Le Cl… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-13.json:124` | "body": "24.1 Grille. Le devis contient la grille complète des niveaux (volume, prix mensuel), acceptée par la signatur… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-13.json:149` | "body": "29.1 Principe. Le fonctionnement d'une Automatisation, d'un site ou d'un hébergement chez le Client peut néces… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-13.json:164` | "body": "32.1 Axion-IA reste titulaire de l'Automatisation et des Briques ; le Client en a l'usage défini à l'article 2… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-13.json:194` | "body": "38.1 Chaque partie répond des dommages directs causés par sa faute prouvée.\n38.2 Plafond. La responsabilité t… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-13.json:207` | "title": "TITRE VII – DURÉE ET FIN DU CONTRAT · Article 41. Abonnements : durée, reconduction et sortie", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-13.json:209` | "body": "41.1 Durée. Un abonnement, un hébergement ou une maintenance commence à la Mise en service (ou à la fin des mo… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-13.json:239` | "body": "47.1 Contenu. La journée comprend, à la date fixée au devis : (a) un audit sur place de (durée : valeur fixée … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-13.json:269` | "body": "53.1 Champ. Le devis indique le type de Client (professionnel commerçant, professionnel non commerçant ou pers… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-29.json:19` | "body": "• Automatisation : programme mis en place par Axion-IA qui exécute pour le Client des tâches définies au devis… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-29.json:44` | "body": "8.1 Les prix d'une prestation ponctuelle sont fermes pendant la durée prévue au devis.\n8.2 Le prix d'un abonn… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-29.json:49` | "body": "9.1 Phases. Le devis découpe le travail en phases ; à chaque phase correspond un versement et un déclencheur (… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-29.json:54` | "body": "10.1 Tout retard entraîne de plein droit, dès le lendemain de l'échéance et sans rappel : des pénalités au tau… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-29.json:99` | "body": "19.1 Le Client paie un prix, éventuellement par phases, pour la mise en place de son Automatisation. Après pai… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-29.json:102` | "title": "Article 20. Formule B : mise en service et abonnement", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-29.json:104` | "body": "20.1 L'Automatisation fonctionne sur l'infrastructure d'Axion-IA. Le Client paie des frais de mise en service … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-29.json:109` | "body": "21.1 Les données hébergées par Axion-IA sont stockées dans l'Union européenne. Le transit (réseau de distribut… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-29.json:119` | "body": "23.1 IA intégrée. L'utilisation de l'IA est fournie comme une fonction intégrée des services d'Axion-IA. Le Cl… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-29.json:124` | "body": "24.1 Grille. Le devis contient la grille complète des niveaux (volume, prix mensuel), acceptée par la signatur… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-29.json:149` | "body": "29.1 Principe. Le fonctionnement d'une Automatisation, d'un site ou d'un hébergement chez le Client peut néces… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-29.json:164` | "body": "32.1 Axion-IA reste titulaire de l'Automatisation et des Briques ; le Client en a l'usage défini à l'article 2… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-29.json:194` | "body": "38.1 Chaque partie répond des dommages directs causés par sa faute prouvée.\n38.2 Plafond. La responsabilité t… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-29.json:207` | "title": "TITRE VII – DURÉE ET FIN DU CONTRAT · Article 41. Abonnements : durée, reconduction et sortie", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-29.json:209` | "body": "41.1 Durée. Un abonnement, un hébergement ou une maintenance commence à la Mise en service (ou à la fin des mo… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-29.json:239` | "body": "47.1 Contenu. La journée comprend, à la date fixée au devis : (a) un audit sur place de (durée : valeur fixée … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-29.json:269` | "body": "53.1 Champ. Le devis indique le type de Client (professionnel commerçant, professionnel non commerçant ou pers… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-11.json:19` | "body": "• Automatisation : programme mis en place par Axion-IA qui exécute pour le Client des tâches définies au devis… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-11.json:44` | "body": "8.1 Les prix d'une prestation ponctuelle sont fermes pendant la durée prévue au devis.\n8.2 Le prix d'un abonn… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-11.json:49` | "body": "9.1 Phases. Le devis découpe le travail en phases ; à chaque phase correspond un versement et un déclencheur (… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-11.json:54` | "body": "10.1 Tout retard entraîne de plein droit, dès le lendemain de l'échéance et sans rappel : des pénalités au tau… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-11.json:99` | "body": "19.1 Le Client paie un prix, éventuellement par phases, pour la mise en place de son Automatisation. Après pai… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-11.json:102` | "title": "Article 20. Formule B : mise en service et abonnement", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-11.json:104` | "body": "20.1 L'Automatisation fonctionne sur l'infrastructure d'Axion-IA. Le Client paie des frais de mise en service … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-11.json:109` | "body": "21.1 Les données hébergées par Axion-IA sont stockées dans l'Union européenne. Le transit (réseau de distribut… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-11.json:119` | "body": "23.1 IA intégrée. L'utilisation de l'IA est fournie comme une fonction intégrée des services d'Axion-IA. Le Cl… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-11.json:124` | "body": "24.1 Grille. Le devis contient la grille complète des niveaux (volume, prix mensuel), acceptée par la signatur… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-11.json:149` | "body": "29.1 Principe. Le fonctionnement d'une Automatisation, d'un site ou d'un hébergement chez le Client peut néces… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-11.json:164` | "body": "32.1 Axion-IA reste titulaire de l'Automatisation et des Briques ; le Client en a l'usage défini à l'article 2… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-11.json:194` | "body": "38.1 Chaque partie répond des dommages directs causés par sa faute prouvée.\n38.2 Plafond. La responsabilité t… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-11.json:207` | "title": "TITRE VII – DURÉE ET FIN DU CONTRAT · Article 41. Abonnements : durée, reconduction et sortie", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-11.json:209` | "body": "41.1 Durée. Un abonnement, un hébergement ou une maintenance commence à la Mise en service (ou à la fin des mo… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-11.json:239` | "body": "47.1 Contenu. La journée comprend, à la date fixée au devis : (a) un audit sur place de (durée : valeur fixée … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-11.json:269` | "body": "53.1 Champ. Le devis indique le type de Client (professionnel commerçant, professionnel non commerçant ou pers… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:19` | "body": "• Automatisation : programme mis en place par Axion-IA qui exécute pour le Client des tâches définies au devis… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:29` | "body": "5.1 Avant de signer, le Client lit les présentes conditions et coche une case distincte « J'ai lu et j'accepte… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:44` | "body": "8.1 Le prix d'une prestation ponctuelle est ferme pour la prestation commandée ; il ne change que par avenant … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:49` | "body": "9.1 Phases. Le devis découpe le travail en phases ; à chaque phase correspond un versement et un déclencheur (… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:54` | "body": "10.1 Tout retard entraîne de plein droit, dès le lendemain de l'échéance et sans rappel : des pénalités au tau… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:99` | "body": "19.1 Le Client paie un prix, éventuellement par phases, pour la mise en place de son Automatisation. Après pai… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:102` | "title": "Article 20. Formule B : mise en service et abonnement", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:104` | "body": "20.1 L'Automatisation fonctionne sur l'infrastructure d'Axion-IA. Le Client paie des frais de mise en service … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:109` | "body": "21.1 Les données hébergées par Axion-IA sont stockées dans l'Union européenne. Le transit (réseau de distribut… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:119` | "body": "23.1 IA intégrée. L'utilisation de l'IA est fournie comme une fonction intégrée des services d'Axion-IA. Le Cl… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:124` | "body": "24.1 Grille. Le devis contient la grille complète des niveaux (volume, prix mensuel), acceptée par la signatur… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:129` | "body": "25.1 Si le prix public d'un fournisseur d'IA utilisé augmente de plus de 20 % par rapport au prix public à la … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:149` | "body": "29.1 Principe. Le fonctionnement d'une Automatisation, d'un site ou d'un hébergement chez le Client peut néces… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:164` | "body": "32.1 Axion-IA reste titulaire de l'Automatisation et des Briques ; le Client en a l'usage défini à l'article 2… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:194` | "body": "38.1 Chaque partie répond des dommages directs causés par sa faute prouvée.\n38.2 Plafond. La responsabilité t… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:199` | "body": "39.1 Aucune partie n'est responsable d'un manquement causé par un cas de force majeure au sens de l'article 12… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:207` | "title": "TITRE VII – DURÉE ET FIN DU CONTRAT · Article 41. Abonnements : durée, reconduction et sortie", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:209` | "body": "41.1 Durée. Un abonnement, un hébergement ou une maintenance commence à la Mise en service (ou à la fin des mo… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:224` | "body": "44.1 À la fin du contrat : les sommes dues deviennent exigibles ; sous réserve de l'article 43.3, le travail r… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:239` | "body": "47.1 Contenu. La journée comprend, à la date fixée au devis : (a) un audit sur place de (durée : valeur fixée … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-15.json:269` | "body": "53.1 Champ. Le devis indique le type de Client (professionnel commerçant, professionnel non commerçant, person… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:19` | "body": "• Automatisation : programme mis en place par Axion-IA qui exécute pour le Client des tâches définies au devis… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:29` | "body": "5.1 Avant de signer, le Client lit les présentes conditions et coche une case distincte « J'ai lu et j'accepte… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:44` | "body": "8.1 Le prix d'une prestation ponctuelle est ferme pour la prestation commandée ; il ne change que par avenant … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:49` | "body": "9.1 Phases. Le devis découpe le travail en phases ; à chaque phase correspond un versement et un déclencheur (… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:54` | "body": "10.1 Tout retard entraîne de plein droit, dès le lendemain de l'échéance et sans rappel : des pénalités au tau… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:99` | "body": "19.1 Le Client paie un prix, éventuellement par phases, pour la mise en place de son Automatisation. Après pai… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:102` | "title": "Article 20. Formule B : mise en service et abonnement", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:104` | "body": "20.1 L'Automatisation fonctionne sur l'infrastructure d'Axion-IA. Le Client paie des frais de mise en service … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:109` | "body": "21.1 Les données hébergées par Axion-IA sont stockées dans l'Union européenne. Le transit (réseau de distribut… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:119` | "body": "23.1 IA intégrée. L'utilisation de l'IA est fournie comme une fonction intégrée des services d'Axion-IA. Le Cl… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:124` | "body": "24.1 Grille. Le devis contient la grille complète des niveaux (volume, prix mensuel), acceptée par la signatur… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:129` | "body": "25.1 Si le prix public d'un fournisseur d'IA utilisé augmente de plus de 20 % par rapport au prix public à la … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:149` | "body": "29.1 Principe. Le fonctionnement d'une Automatisation, d'un site ou d'un hébergement chez le Client peut néces… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:164` | "body": "32.1 Axion-IA reste titulaire de l'Automatisation et des Briques ; le Client en a l'usage défini à l'article 2… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:194` | "body": "38.1 Chaque partie répond des dommages directs causés par sa faute prouvée.\n38.2 Plafond. La responsabilité t… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:199` | "body": "39.1 Aucune partie n'est responsable d'un manquement causé par un cas de force majeure au sens de l'article 12… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:207` | "title": "TITRE VII – DURÉE ET FIN DU CONTRAT · Article 41. Abonnements : durée, reconduction et sortie", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:209` | "body": "41.1 Durée. Un abonnement, un hébergement ou une maintenance commence à la Mise en service (ou à la fin des mo… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:224` | "body": "44.1 À la fin du contrat : les sommes dues deviennent exigibles ; sous réserve de l'article 43.3, le travail r… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:239` | "body": "47.1 Contenu. La journée comprend, à la date fixée au devis : (a) un audit sur place de (durée : valeur fixée … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-14.json:269` | "body": "53.1 Champ. Le devis indique le type de Client (professionnel commerçant, professionnel non commerçant, person… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-05.json:19` | "body": "• Automatisation : programme mis en place par Axion-IA qui exécute pour le Client des tâches définies au devis… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-05.json:44` | "body": "8.1 Les prix d'une prestation ponctuelle sont fermes pendant la durée prévue au devis.\n8.2 Le prix d'un abonn… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-05.json:49` | "body": "9.1 Phases. Le devis découpe le travail en phases ; à chaque phase correspond un versement et un déclencheur (… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-05.json:54` | "body": "10.1 Tout retard entraîne de plein droit, dès le lendemain de l'échéance et sans rappel : des pénalités au tau… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-05.json:99` | "body": "19.1 Le Client paie un prix, éventuellement par phases, pour la mise en place de son Automatisation. Après pai… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-05.json:102` | "title": "Article 20. Formule B : mise en service et abonnement", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-05.json:104` | "body": "20.1 L'Automatisation fonctionne sur l'infrastructure d'Axion-IA. Le Client paie des frais de mise en service … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-05.json:109` | "body": "21.1 Les données hébergées par Axion-IA sont stockées dans l'Union européenne. Le transit (réseau de distribut… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-05.json:119` | "body": "23.1 IA intégrée. L'utilisation de l'IA est fournie comme une fonction intégrée des services d'Axion-IA. Le Cl… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-05.json:124` | "body": "24.1 Grille. Le devis contient la grille complète des niveaux (volume, prix mensuel), acceptée par la signatur… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-05.json:149` | "body": "29.1 Principe. Le fonctionnement d'une Automatisation, d'un site ou d'un hébergement chez le Client peut néces… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-05.json:164` | "body": "32.1 Axion-IA reste titulaire de l'Automatisation et des Briques ; le Client en a l'usage défini à l'article 2… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-05.json:194` | "body": "38.1 Chaque partie répond des dommages directs causés par sa faute prouvée.\n38.2 Plafond. La responsabilité t… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-05.json:207` | "title": "TITRE VII – DURÉE ET FIN DU CONTRAT · Article 41. Abonnements : durée, reconduction et sortie", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-05.json:209` | "body": "41.1 Durée. Un abonnement, un hébergement ou une maintenance commence à la Mise en service (ou à la fin des mo… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-05.json:239` | "body": "47.1 Contenu. La journée comprend, à la date fixée au devis : (a) un audit sur place de (durée : valeur fixée … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-12-05.json:269` | "body": "53.1 Champ. Le devis indique le type de Client (professionnel commerçant, professionnel non commerçant ou pers… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-28.json:19` | "body": "• Automatisation : programme mis en place par Axion-IA qui exécute pour le Client des tâches définies au devis… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-28.json:44` | "body": "8.1 Les prix d'une prestation ponctuelle sont fermes pendant la durée prévue au devis.\n8.2 Le prix d'un abonn… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-28.json:49` | "body": "9.1 Phases. Le devis découpe le travail en phases ; à chaque phase correspond un versement et un déclencheur (… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-28.json:54` | "body": "10.1 Tout retard entraîne de plein droit, dès le lendemain de l'échéance et sans rappel : des pénalités au tau… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-28.json:99` | "body": "19.1 Le Client paie un prix, éventuellement par phases, pour la mise en place de son Automatisation. Après pai… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-28.json:102` | "title": "Article 20. Formule B : mise en service et abonnement", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-28.json:104` | "body": "20.1 L'Automatisation fonctionne sur l'infrastructure d'Axion-IA. Le Client paie des frais de mise en service … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-28.json:109` | "body": "21.1 Les données hébergées par Axion-IA sont stockées dans l'Union européenne. Le transit (réseau de distribut… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-28.json:119` | "body": "23.1 IA intégrée. L'utilisation de l'IA est fournie comme une fonction intégrée des services d'Axion-IA. Le Cl… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-28.json:124` | "body": "24.1 Grille. Le devis contient la grille complète des niveaux (volume, prix mensuel), acceptée par la signatur… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-28.json:149` | "body": "29.1 Principe. Le fonctionnement d'une Automatisation, d'un site ou d'un hébergement chez le Client peut néces… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-28.json:164` | "body": "32.1 Axion-IA reste titulaire de l'Automatisation et des Briques ; le Client en a l'usage défini à l'article 2… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-28.json:194` | "body": "38.1 Chaque partie répond des dommages directs causés par sa faute prouvée.\n38.2 Plafond. La responsabilité t… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-28.json:207` | "title": "TITRE VII – DURÉE ET FIN DU CONTRAT · Article 41. Abonnements : durée, reconduction et sortie", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-28.json:209` | "body": "41.1 Durée. Un abonnement, un hébergement ou une maintenance commence à la Mise en service (ou à la fin des mo… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-28.json:239` | "body": "47.1 Contenu. La journée comprend, à la date fixée au devis : (a) un audit sur place de (durée : valeur fixée … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-28.json:269` | "body": "53.1 Champ. Le devis indique le type de Client (professionnel commerçant, professionnel non commerçant ou pers… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-21.json:19` | "body": "• Automatisation : programme mis en place par Axion-IA qui exécute pour le Client des tâches définies au devis… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-21.json:44` | "body": "8.1 Les prix d'une prestation ponctuelle sont fermes pendant la durée prévue au devis.\n8.2 Le prix d'un abonn… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-21.json:49` | "body": "9.1 Phases. Le devis découpe le travail en phases ; à chaque phase correspond un versement et un déclencheur (… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-21.json:54` | "body": "10.1 Tout retard entraîne de plein droit, dès le lendemain de l'échéance et sans rappel : des pénalités au tau… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-21.json:99` | "body": "19.1 Le Client paie un prix, éventuellement par phases, pour la mise en place de son Automatisation. Après pai… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-21.json:102` | "title": "Article 20. Formule B : mise en service et abonnement", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-21.json:104` | "body": "20.1 L'Automatisation fonctionne sur l'infrastructure d'Axion-IA. Le Client paie des frais de mise en service … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-21.json:109` | "body": "21.1 Les données hébergées par Axion-IA sont stockées dans l'Union européenne. Le transit (réseau de distribut… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-21.json:119` | "body": "23.1 IA intégrée. L'utilisation de l'IA est fournie comme une fonction intégrée des services d'Axion-IA. Le Cl… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-21.json:124` | "body": "24.1 Grille. Le devis contient la grille complète des niveaux (volume, prix mensuel), acceptée par la signatur… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-21.json:149` | "body": "29.1 Principe. Le fonctionnement d'une Automatisation, d'un site ou d'un hébergement chez le Client peut néces… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-21.json:164` | "body": "32.1 Axion-IA reste titulaire de l'Automatisation et des Briques ; le Client en a l'usage défini à l'article 2… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-21.json:194` | "body": "38.1 Chaque partie répond des dommages directs causés par sa faute prouvée.\n38.2 Plafond. La responsabilité t… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-21.json:207` | "title": "TITRE VII – DURÉE ET FIN DU CONTRAT · Article 41. Abonnements : durée, reconduction et sortie", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-21.json:209` | "body": "41.1 Durée. Un abonnement, un hébergement ou une maintenance commence à la Mise en service (ou à la fin des mo… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-21.json:269` | "body": "53.1 Champ. Le devis indique le type de Client (professionnel commerçant, professionnel non commerçant ou pers… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-30.json:19` | "body": "• Automatisation : programme mis en place par Axion-IA qui exécute pour le Client des tâches définies au devis… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-30.json:44` | "body": "8.1 Les prix d'une prestation ponctuelle sont fermes pendant la durée prévue au devis.\n8.2 Le prix d'un abonn… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-30.json:49` | "body": "9.1 Phases. Le devis découpe le travail en phases ; à chaque phase correspond un versement et un déclencheur (… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-30.json:54` | "body": "10.1 Tout retard entraîne de plein droit, dès le lendemain de l'échéance et sans rappel : des pénalités au tau… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-30.json:99` | "body": "19.1 Le Client paie un prix, éventuellement par phases, pour la mise en place de son Automatisation. Après pai… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-30.json:102` | "title": "Article 20. Formule B : mise en service et abonnement", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-30.json:104` | "body": "20.1 L'Automatisation fonctionne sur l'infrastructure d'Axion-IA. Le Client paie des frais de mise en service … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-30.json:109` | "body": "21.1 Les données hébergées par Axion-IA sont stockées dans l'Union européenne. Le transit (réseau de distribut… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-30.json:119` | "body": "23.1 IA intégrée. L'utilisation de l'IA est fournie comme une fonction intégrée des services d'Axion-IA. Le Cl… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-30.json:124` | "body": "24.1 Grille. Le devis contient la grille complète des niveaux (volume, prix mensuel), acceptée par la signatur… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-30.json:149` | "body": "29.1 Principe. Le fonctionnement d'une Automatisation, d'un site ou d'un hébergement chez le Client peut néces… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-30.json:164` | "body": "32.1 Axion-IA reste titulaire de l'Automatisation et des Briques ; le Client en a l'usage défini à l'article 2… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-30.json:194` | "body": "38.1 Chaque partie répond des dommages directs causés par sa faute prouvée.\n38.2 Plafond. La responsabilité t… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-30.json:207` | "title": "TITRE VII – DURÉE ET FIN DU CONTRAT · Article 41. Abonnements : durée, reconduction et sortie", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-30.json:209` | "body": "41.1 Durée. Un abonnement, un hébergement ou une maintenance commence à la Mise en service (ou à la fin des mo… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-30.json:239` | "body": "47.1 Contenu. La journée comprend, à la date fixée au devis : (a) un audit sur place de (durée : valeur fixée … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-30.json:269` | "body": "53.1 Champ. Le devis indique le type de Client (professionnel commerçant, professionnel non commerçant ou pers… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-18.json:24` | "body": "Toute prestation fait l'objet d'un devis chiffré, valable 30 jours à compter de son émission. Le devis se sign… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-18.json:56` | "body": "Les prestations d'Axion-IA s'appuient sur des services, logiciels, modèles d'intelligence artificielle, interf… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-26.json:19` | "body": "• Automatisation : programme mis en place par Axion-IA qui exécute pour le Client des tâches définies au devis… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-26.json:44` | "body": "8.1 Les prix d'une prestation ponctuelle sont fermes pendant la durée prévue au devis.\n8.2 Le prix d'un abonn… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-26.json:49` | "body": "9.1 Phases. Le devis découpe le travail en phases ; à chaque phase correspond un versement et un déclencheur (… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-26.json:54` | "body": "10.1 Tout retard entraîne de plein droit, dès le lendemain de l'échéance et sans rappel : des pénalités au tau… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-26.json:99` | "body": "19.1 Le Client paie un prix, éventuellement par phases, pour la mise en place de son Automatisation. Après pai… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-26.json:102` | "title": "Article 20. Formule B : mise en service et abonnement", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-26.json:104` | "body": "20.1 L'Automatisation fonctionne sur l'infrastructure d'Axion-IA. Le Client paie des frais de mise en service … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-26.json:109` | "body": "21.1 Les données hébergées par Axion-IA sont stockées dans l'Union européenne. Le transit (réseau de distribut… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-26.json:119` | "body": "23.1 IA intégrée. L'utilisation de l'IA est fournie comme une fonction intégrée des services d'Axion-IA. Le Cl… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-26.json:124` | "body": "24.1 Grille. Le devis contient la grille complète des niveaux (volume, prix mensuel), acceptée par la signatur… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-26.json:149` | "body": "29.1 Principe. Le fonctionnement d'une Automatisation, d'un site ou d'un hébergement chez le Client peut néces… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-26.json:164` | "body": "32.1 Axion-IA reste titulaire de l'Automatisation et des Briques ; le Client en a l'usage défini à l'article 2… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-26.json:194` | "body": "38.1 Chaque partie répond des dommages directs causés par sa faute prouvée.\n38.2 Plafond. La responsabilité t… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-26.json:207` | "title": "TITRE VII – DURÉE ET FIN DU CONTRAT · Article 41. Abonnements : durée, reconduction et sortie", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-26.json:209` | "body": "41.1 Durée. Un abonnement, un hébergement ou une maintenance commence à la Mise en service (ou à la fin des mo… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-26.json:239` | "body": "47.1 Contenu. La journée comprend, à la date fixée au devis : (a) un audit sur place de (durée : valeur fixée … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-26.json:269` | "body": "53.1 Champ. Le devis indique le type de Client (professionnel commerçant, professionnel non commerçant ou pers… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-19.json:19` | "body": "• Automatisation : programme mis en place par Axion-IA qui exécute pour le Client des tâches définies au devis… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-19.json:44` | "body": "8.1 Les prix d'une prestation ponctuelle sont fermes pendant la durée prévue au devis.\n8.2 Le prix d'un abonn… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-19.json:49` | "body": "9.1 Phases. Le devis découpe le travail en phases ; à chaque phase correspond un versement et un déclencheur (… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-19.json:54` | "body": "10.1 Tout retard entraîne de plein droit, dès le lendemain de l'échéance et sans rappel : des pénalités au tau… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-19.json:99` | "body": "19.1 Le Client paie un prix, éventuellement par phases, pour la mise en place de son Automatisation. Après pai… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-19.json:102` | "title": "Article 20. Formule B : mise en service et abonnement", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-19.json:104` | "body": "20.1 L'Automatisation fonctionne sur l'infrastructure d'Axion-IA. Le Client paie des frais de mise en service … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-19.json:109` | "body": "21.1 Les données hébergées par Axion-IA sont stockées dans l'Union européenne. Le transit (réseau de distribut… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-19.json:119` | "body": "23.1 IA intégrée. L'utilisation de l'IA est fournie comme une fonction intégrée des services d'Axion-IA. Le Cl… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-19.json:124` | "body": "24.1 Grille. Le devis contient la grille complète des niveaux (volume, prix mensuel), acceptée par la signatur… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-19.json:149` | "body": "29.1 Principe. Le fonctionnement d'une Automatisation, d'un site ou d'un hébergement chez le Client peut néces… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-19.json:164` | "body": "32.1 Axion-IA reste titulaire de l'Automatisation et des Briques ; le Client en a l'usage défini à l'article 2… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-19.json:194` | "body": "38.1 Chaque partie répond des dommages directs causés par sa faute prouvée.\n38.2 Plafond. La responsabilité t… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-19.json:207` | "title": "TITRE VII – DURÉE ET FIN DU CONTRAT · Article 41. Abonnements : durée, reconduction et sortie", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-19.json:209` | "body": "41.1 Durée. Un abonnement, un hébergement ou une maintenance commence à la Mise en service (ou à la fin des mo… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-19.json:269` | "body": "53.1 Champ. Le devis indique le type de Client (professionnel commerçant, professionnel non commerçant ou pers… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-27.json:19` | "body": "• Automatisation : programme mis en place par Axion-IA qui exécute pour le Client des tâches définies au devis… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-27.json:44` | "body": "8.1 Les prix d'une prestation ponctuelle sont fermes pendant la durée prévue au devis.\n8.2 Le prix d'un abonn… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-27.json:49` | "body": "9.1 Phases. Le devis découpe le travail en phases ; à chaque phase correspond un versement et un déclencheur (… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-27.json:54` | "body": "10.1 Tout retard entraîne de plein droit, dès le lendemain de l'échéance et sans rappel : des pénalités au tau… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-27.json:99` | "body": "19.1 Le Client paie un prix, éventuellement par phases, pour la mise en place de son Automatisation. Après pai… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-27.json:102` | "title": "Article 20. Formule B : mise en service et abonnement", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-27.json:104` | "body": "20.1 L'Automatisation fonctionne sur l'infrastructure d'Axion-IA. Le Client paie des frais de mise en service … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-27.json:109` | "body": "21.1 Les données hébergées par Axion-IA sont stockées dans l'Union européenne. Le transit (réseau de distribut… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-27.json:119` | "body": "23.1 IA intégrée. L'utilisation de l'IA est fournie comme une fonction intégrée des services d'Axion-IA. Le Cl… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-27.json:124` | "body": "24.1 Grille. Le devis contient la grille complète des niveaux (volume, prix mensuel), acceptée par la signatur… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-27.json:149` | "body": "29.1 Principe. Le fonctionnement d'une Automatisation, d'un site ou d'un hébergement chez le Client peut néces… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-27.json:164` | "body": "32.1 Axion-IA reste titulaire de l'Automatisation et des Briques ; le Client en a l'usage défini à l'article 2… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-27.json:194` | "body": "38.1 Chaque partie répond des dommages directs causés par sa faute prouvée.\n38.2 Plafond. La responsabilité t… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-27.json:207` | "title": "TITRE VII – DURÉE ET FIN DU CONTRAT · Article 41. Abonnements : durée, reconduction et sortie", | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-27.json:209` | "body": "41.1 Durée. Un abonnement, un hébergement ou une maintenance commence à la Mise en service (ou à la fin des mo… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-27.json:239` | "body": "47.1 Contenu. La journée comprend, à la date fixée au devis : (a) un audit sur place de (durée : valeur fixée … | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/cgv-archives/cgv-2026-11-27.json:269` | "body": "53.1 Champ. Le devis indique le type de Client (professionnel commerçant, professionnel non commerçant ou pers… | version datée des CGV, conservée comme archive : à voir avec le juridique |
| `src/content/transversal.ts:375` | "Chaque mission est menée par un intervenant senior, le même du cadrage à la livraison. Devis fixe, facture, aucun abon… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/transversal.ts:576` | "Devis fixe, virement bancaire, facture : la mécanique tient en trois temps, sans abonnement ni engagement de durée. Ch… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/transversal.ts:579` | "Règlement par virement bancaire, aucun abonnement ni engagement de durée", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/transversal.ts:614` | title: "Ce n'est pas un abonnement", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/transversal.ts:1411` | answer: 'Cela dépend du poste : on ne peut pas l'annoncer sans regarder votre entreprise. C'est pourquoi la Journée IA … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/transversal.ts:1564` | "Non : Axion-IA.com ne fait aucun suivi après la livraison. L'implémentation s'arrête à la mise en production, avec le … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/transversal.ts:1567` | "Aucune maintenance mensuelle imposée : le code et la documentation sont à vous", | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/content/transversal.ts:1571` | facts: [{ figure: "0", label: "abonnement obligatoire" }], | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/transversal.ts:1574` | title: "Ce n'est pas un abonnement déguisé", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/transversal.ts:4190` | "C'est la conception et le déploiement d'une solution IA calée sur vos processus, et non sur ceux d'un logiciel du marc… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/transversal.ts:4195` | "Code et documentation livrés, équipes formées, aucun abonnement imposé", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/transversal.ts:4232` | title: "Ce n'est pas un abonnement", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/transversal.ts:4500` | title: "Ce n'est pas un abonnement à notre plateforme", | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/transversal.ts:4502` | "Vous êtes propriétaire du code, des bases et des configurations, livrés chez vous. Aucun abonnement mensuel n'est impo… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/transversal.ts:4538` | { figure: "4 h", label: "par mois de maintenance" }, | parle de maintenance mensuelle ou de programme mensuel : dit « sans », « optionnel » ou sert de mot-clé ; à trancher |
| `src/content/transversal.ts:4567` | "Vous ne payez pas un abonnement pour accéder à votre propre outil. Code, bases et modèles sont livrés chez vous, et la… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/formations/catalog-v2-meta.ts:175` | "Vos équipes créent leurs propres automatisations en code source qui appartient à l'entreprise — sans savoir coder, zér… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/automatisations.ts:62` | "Le service client est la fonction où l'IA donne le résultat le plus visible en premier : moins d'attente, plus d'avis … | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/automatisations.ts:441` | "Le back-office est l'usage IA le moins glamour mais le plus rentable : c'est là que vos équipes perdent le plus de tem… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |
| `src/content/automatisations.ts:567` | "L'IA appliquée aux RH fait gagner du temps sur le recrutement, l'onboarding et le quotidien des équipes. Tout au forfa… | dit « sans abonnement » : la refonte évite le mot, à reformuler ou garder |

## Fichiers de test (non classés)

298 fichiers de test contiennent un de ces mots. Ils ne sont pas lus par le public ; ils vérifient sans doute le texte actuel et seront à mettre à jour avec les corrections du tableau A :

- `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/__tests__/fiche-apporteur-avenant-et-regles.spec.tsx`
- `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/__tests__/fiche-apporteur-donnees-personnelles.spec.tsx`
- `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/__tests__/fiche-apporteur-raison-sans-envoi.spec.tsx`
- `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/__tests__/fiche-message-contresignature.spec.tsx`
- `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/__tests__/fiche-v10-aiguillage.spec.tsx`
- `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/__tests__/onglets-fiche-v10.spec.tsx`
- `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/__tests__/onglets-fiche.spec.tsx`
- `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/releves/__tests__/page-releves-v10.spec.tsx`
- `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/releves/__tests__/pages-releves.spec.tsx`
- `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/releves/__tests__/pdf-route.spec.ts`
- `src/app/[locale]/(admin)/[adminPrefix]/content-gen/pilotage/__tests__/Depenses.spec.tsx`
- `src/app/[locale]/(admin)/[adminPrefix]/content-gen/pilotage/__tests__/PilotageV2.spec.tsx`
- `src/app/[locale]/(admin)/[adminPrefix]/content-gen/pilotage/__tests__/Propositions.spec.tsx`
- `src/app/[locale]/(admin)/[adminPrefix]/content-gen/pilotage/__tests__/page-acces.spec.tsx`
- `src/app/[locale]/centre-aide/_v2027/__tests__/aide-2027.spec.tsx`
- `src/app/[locale]/desabonnement/__tests__/page-sans-jeton-dans-l-url.spec.tsx`
- `src/app/[locale]/espace-formateur/remuneration/__tests__/changement-iban-motif.spec.tsx`
- `src/app/[locale]/implementation/_v2027/__tests__/briques-2027.spec.tsx`
- `src/app/[locale]/implementation/_v2027/__tests__/mise-en-place-2027.spec.tsx`
- `src/app/__tests__/journee-ia-garantie-textes-publics.spec.ts`
- `src/app/__tests__/prix-pages-publiques.spec.ts`
- `src/app/_llms/llms-cible.spec.ts`
- `src/app/api/unsubscribe/__tests__/aucun-jeton-dans-l-url-de-la-page.spec.ts`
- `src/app/api/unsubscribe/route.spec.ts`
- `src/app/api/zeptomail/webhook/route.spec.ts`
- `src/app/apporteur/dossier/[id]/[jeton]/BarresMois.spec.tsx`
- `src/app/apporteur/dossier/[id]/[jeton]/_v10/__tests__/VueActiviteV10.spec.tsx`
- `src/app/apporteur/dossier/[id]/[jeton]/_v10/__tests__/VueFacturesV10.spec.tsx`
- `src/app/apporteur/dossier/[id]/[jeton]/_v10/factures/__tests__/corps-factures-v10.spec.tsx`
- `src/app/apporteur/dossier/[id]/[jeton]/_v10/graphiques/__tests__/DemoGraphiques.tsx`
- `src/app/apporteur/dossier/[id]/[jeton]/factures/page-v10.spec.tsx`
- `src/app/apporteur/dossier/[id]/[jeton]/factures/page.spec.tsx`
- `src/app/apporteur/dossier/[id]/[jeton]/mes-commissions/page-eteint-identique.spec.tsx`
- `src/app/apporteur/dossier/[id]/[jeton]/mes-commissions/page.spec.tsx`
- `src/app/apporteur/dossier/[id]/[jeton]/releves/[numero]/route.spec.ts`
- `src/components/admin/apporteurs/fiche/__tests__/lot5-actions-fin-et-releves.spec.tsx`
- `src/components/admin/apporteurs/fiche/__tests__/releves-mensuels.spec.tsx`
- `src/components/admin/apporteurs/releves/__tests__/actions-releves.spec.tsx`
- `src/components/admin/apporteurs/releves/__tests__/ecrans-releves.spec.tsx`
- `src/components/admin/apporteurs/v10/__tests__/fiche-v10.rendu.spec.tsx`
- `src/components/admin/collaborateurs/__tests__/bloc-amelioration-textes.spec.tsx`
- `src/components/admin/content-gen/__tests__/ProviderFormClient.test.tsx`
- `src/components/admin/dossier-client/__tests__/le-suivi-du-questionnaire-se-voit.spec.tsx`
- `src/components/admin/qualiopi/ResumeFormulesDevis.spec.tsx`
- `src/components/admin/qualiopi/__tests__/choix-client-signe.spec.tsx`
- `src/components/admin/qualiopi/__tests__/questionnaires-section-lit-le-positionnement.spec.tsx`
- `src/components/admin/qualiopi/__tests__/un-devis-a-formules-ouvert-depuis-un-projet-le-lie.spec.tsx`
- `src/components/admin/qualiopi/assistant-devis/calculs.spec.ts`
- `src/components/admin/qualiopi/assistant-devis/etapes/__tests__/RefonteVisuelle.etapes.spec.tsx`
- `src/components/admin/qualiopi/assistant-devis/etapes/formules/__tests__/FormulesA.spec.tsx`
- `src/components/admin/qualiopi/assistant-devis/etapes/formules/__tests__/FormulesB.spec.tsx`
- `src/components/admin/qualiopi/assistant-devis/etapes/paiement/__tests__/Paiement.spec.tsx`
- `src/components/admin/qualiopi/assistant-devis/etapes/phases/__tests__/EtapePhases.spec.tsx`
- `src/components/admin/qualiopi/assistant-devis/etat.spec.ts`
- `src/components/admin/qualiopi/assistant-devis/vers-offre.spec.ts`
- `src/components/admin/qualiopi/assistant-devis/vers-payload.spec.ts`
- `src/components/admin/qualiopi/assistant-devis/vers-vue-apercu.spec.ts`
- `src/components/admin/qualiopi/devis-formules/saisie.spec.ts`
- `src/components/booking/__tests__/CalendlySlotPicker.spec.tsx`
- `src/components/forms/__tests__/le-consentement-precede-le-bouton.spec.ts`
- `src/components/portail/__tests__/PieceSignatureForm.formules.spec.tsx`
- `src/components/portail/__tests__/PieceSignatureForm.renforcee.spec.tsx`
- `src/content/__tests__/decision-4-plus-de-mensuel.spec.ts`
- `src/content/__tests__/guide-ia-formulaire.spec.ts`
- `src/content/__tests__/guide-ia-page.spec.ts`
- `src/content/__tests__/remuneration-indicative.spec.ts`
- `src/content/formations/__tests__/l16-concordance-du-site.spec.ts`
- `src/content/pricing-tokens.test.ts`
- `src/content/roi/__tests__/calcul-complet.spec.ts`
- `src/features/admin-job-applications/__tests__/les-reponses-des-candidats-sont-branchees.spec.ts`
- `src/features/admin-newsletter/__tests__/desabonnement-et-effacement-console.spec.ts`
- `src/features/admin-planning/hub-queries.spec.ts`
- `src/features/admin-tunnels/__tests__/aggregate.spec.ts`
- `src/features/apporteurs-reseau/__tests__/annexe-1-commissions-scenarios.spec.ts`
- `src/features/apporteurs-reseau/__tests__/avoir-client.spec.ts`
- `src/features/apporteurs-reseau/__tests__/challenge-annonce-jour.spec.ts`
- `src/features/apporteurs-reseau/__tests__/challenge-regles.spec.ts`
- `src/features/apporteurs-reseau/__tests__/contrat-2-8-reservation-validation-argent.spec.ts`
- `src/features/apporteurs-reseau/__tests__/lignes-recurrentes-par-produit.spec.ts`
- `src/features/apporteurs-reseau/__tests__/parite-contrat-code.spec.ts`
- `src/features/apporteurs-reseau/__tests__/passage-commissions.spec.ts`
- `src/features/apporteurs-reseau/__tests__/pieces-annoncees-sont-jointes.spec.ts`
- `src/features/apporteurs-reseau/__tests__/prime-challenge-lecteurs.spec.ts`
- `src/features/apporteurs-reseau/__tests__/prime-validee-entre-dans-l-autofacture-et-le-releve.spec.ts`
- `src/features/apporteurs-reseau/__tests__/purge-rgpd-faux-prisma.ts`
- `src/features/apporteurs-reseau/__tests__/purge-rgpd-ne-supprime-aucune-personne.spec.ts`
- `src/features/apporteurs-reseau/__tests__/purge-rgpd-pieces-comptables-intactes.spec.ts`
- `src/features/apporteurs-reseau/__tests__/regle-figee-au-calcul.spec.ts`
- `src/features/apporteurs-reseau/design-v10/__tests__/douze-derniers-mois.spec.ts`
- `src/features/apporteurs-reseau/releve-mensuel/__tests__/aucun-envoi-automatique.spec.ts`
- `src/features/apporteurs-reseau/releve-mensuel/__tests__/envoi-noms-chiffres-et-ecarts.spec.ts`
- `src/features/apporteurs-reseau/releve-mensuel/__tests__/espace.spec.ts`
- `src/features/apporteurs-reseau/releve-mensuel/__tests__/idempotence-envoi.spec.ts`
- `src/features/apporteurs-reseau/releve-mensuel/__tests__/job-releve-mensuel.spec.ts`
- `src/features/apporteurs-reseau/releve-mensuel/__tests__/migration-additive.spec.ts`
- `src/features/apporteurs-reseau/releve-mensuel/__tests__/n-est-pas-une-facture.spec.tsx`
- `src/features/apporteurs-reseau/releve-mensuel/__tests__/numerotation-concurrence.spec.ts`
- `src/features/apporteurs-reseau/releve-mensuel/__tests__/preparation-complete.spec.ts`
- `src/features/apporteurs-reseau/releve-mensuel/__tests__/rectificatif.spec.ts`
- `src/features/apporteurs-reseau/releve-mensuel/__tests__/reprise-envoi-en-cours.spec.ts`
- `src/features/apporteurs-reseau/releve-mensuel/__tests__/statistiques.spec.ts`
- `src/features/apporteurs-reseau/releve-mensuel/__tests__/trigger-figement.spec.ts`
- `src/features/apporteurs-reseau/supports/__tests__/affiche-journee-ia-cgv.spec.ts`
- `src/features/console-contenus/calendrier/__tests__/mois.spec.tsx`
- `src/features/newsletter/__tests__/desabonnement-lien-public.spec.ts`
- `src/features/questionnaire-preaudit/__tests__/charges-schema-4.fixture.ts`
- `src/features/questionnaire-preaudit/__tests__/libelles.spec.ts`
- `src/features/questionnaire-preaudit/__tests__/suivi.spec.ts`
- `src/lib/__tests__/__fixtures__/admin-nav-avant-ds20.json`
- `src/lib/__tests__/admin-nav-apporteurs-v10.spec.ts`
- `src/lib/__tests__/meta-titres-descriptions-bornes.spec.ts`
- `src/lib/admin-nav.test.ts`
- `src/lib/analytics/funnel-beacon.test.ts`
- `src/lib/contenu/__tests__/interdits-publication.cas.ts`
- `src/lib/email/templates/__tests__/apporteur-releve-mensuel.spec.tsx`
- `src/lib/email/templates/__tests__/cliquets/g7.ts`
- `src/lib/email/templates/autofacture-transmission-mission.spec.tsx`
- `src/lib/email/templates/convention-envoi.spec.tsx`
- `src/lib/email/templates/devis-commande-confirmation.spec.tsx`
- `src/lib/email/templates/familles-email.spec.tsx`
- `src/lib/email/v2027/__tests__/alertes.spec.tsx`
- `src/lib/email/v2027/__tests__/chassis-2027.spec.tsx`
- `src/lib/email/v2027/__tests__/delivrabilite-2027.spec.tsx`
- `src/lib/email/v2027/__tests__/facturation.spec.tsx`
- `src/lib/email/v2027/__tests__/informatif.spec.tsx`
- `src/lib/email/v2027/__tests__/regles-delivrabilite.ts`
- `src/lib/email/v2027/__tests__/transactionnel.spec.tsx`
- `src/lib/knowledge/pack-journee-ia.test.ts`
- `src/server/actions/content-gen/__tests__/pilotage-ecriture-refus-lecture-seule.spec.ts`
- `src/server/actions/content-gen/__tests__/review-lot-f2.spec.ts`
- `src/server/actions/qualiopi/__tests__/choix-formateur-action.spec.ts`
- `src/server/actions/qualiopi/__tests__/modifier-la-fiche-champs-complets.spec.ts`
- `src/server/actions/qualiopi/devis-accepte-fait-client.spec.ts`
- `src/server/actions/qualiopi/devis-assistant-finaliser.spec.ts`
- `src/server/actions/qualiopi/devis-envoi-formules.spec.ts`
- `src/server/actions/qualiopi/devis-envoi-rien-ne-part.spec.ts`
- `src/server/actions/qualiopi/devis-formules-creation.spec.ts`
- `src/server/actions/qualiopi/devis-formules.spec.ts`
- `src/server/actions/qualiopi/facturation-hub-formules.spec.ts`
- `src/server/actions/qualiopi/piece-signature-formules.spec.ts`
- `src/server/actions/qualiopi/piece-signature-mentions-devis.spec.ts`
- `src/server/actions/qualiopi/rattrapage-bascule.spec.ts`
- `src/server/actions/qualiopi/trainer-contrat.spec.ts`
- `src/server/actions/qualiopi/trainer-remuneration-annulation-mission.spec.ts`
- `src/server/actions/qualiopi/trainer-remuneration-avoir.spec.ts`
- `src/server/actions/qualiopi/trainer-remuneration-habilitation.spec.ts`
- `src/server/actions/qualiopi/trainer-remuneration-iban-mensuel.spec.ts`
- `src/server/actions/qualiopi/trainer-remuneration-lot-d.spec.ts`
- `src/server/actions/qualiopi/trainer-remuneration-s3.spec.ts`
- `src/server/actions/qualiopi/trainer-remuneration.spec.ts`
- `src/server/actions/qualiopi/virements-a-faire.spec.ts`
- `src/server/audit-terrain/__tests__/vue.test.ts`
- `src/server/chatbot/cost/cost-guard.test.ts`
- `src/server/chatbot/security/output-guard.test.ts`
- `src/server/content-gen/__tests__/prix-dits-par-l-ia.spec.ts`
- `src/server/content-gen/__tests__/quality-loop-spend.spec.ts`
- `src/server/content-gen/chaine/orchestrateur-c37e.test.ts`
- `src/server/content-gen/chaine/orchestrateur.test.ts`
- `src/server/content-gen/chaine/plafond-forme-separe.test.ts`
- `src/server/content-gen/chaine/roles/rejeu-echecs-c37b.test.ts`
- `src/server/content-gen/equipe/conformite.spec.ts`
- `src/server/content-gen/kb/aucune-promesse-de-suivi.test.ts`
- `src/server/content-gen/lib/__tests__/cost-tracker.spec.ts`
- `src/server/content-gen/pages-collaborateurs/analyse-locale/__tests__/analyser.spec.ts`
- `src/server/content-gen/plan-365/__tests__/reprise-io.spec.ts`
- `src/server/content-gen/plan-365/__tests__/reprise.spec.ts`
- `src/server/content-gen/porte-qualite/__tests__/criteres.spec.ts`
- `src/server/content-gen/porte-qualite/__tests__/preparer-sortie.spec.ts`
- `src/server/content-gen/providers/__tests__/blog-claude-ledger-pilotage.spec.ts`
- `src/server/content-gen/providers/__tests__/blog-claude-plafonds-pilotage.spec.ts`
- `src/server/content-gen/providers/__tests__/blog-claude-plafonds.spec.ts`
- `src/server/content-gen/providers/__tests__/quota-guard.spec.ts`
- `src/server/content-gen/quality/__tests__/demande-humaine.spec.ts`
- `src/server/content-gen/quality/__tests__/faits-avant-publication.spec.ts`
- `src/server/content-gen/quality/__tests__/stats-boucle-qualite.spec.ts`
- `src/server/content-gen/quality/price-gate.test.ts`
- `src/server/content-gen/retrait-financement/corrections-relecture-essai-2-v2.spec.ts`
- `src/server/content-gen/retrait-financement/regles.spec.ts`
- `src/server/crm-sync/__tests__/lettre-et-guide-l4s.spec.ts`
- `src/server/editorial/import/linkedin-q4.spec.ts`
- `src/server/editorial/plan-production.spec.ts`
- `src/server/email/__tests__/le-battement-distingue-les-deux-pannes.spec.ts`
- `src/server/email/apercu/payloads-exemple.spec.ts`
- `src/server/email/suppression.spec.ts`
- `src/server/email/verdict-envoi.spec.ts`
- `src/server/equipe/textes/__tests__/plafonds.spec.ts`
- `src/server/guide-ia/__tests__/email-guide-page-desinscription.spec.ts`
- `src/server/guide-ia/__tests__/email-guide-reseau-sans-autres-envois.spec.ts`
- `src/server/guide-ia/__tests__/envoi-console.spec.ts`
- `src/server/guide-ia/__tests__/ip-en-clair-et-gabarit.spec.ts`
- `src/server/guide-ia/__tests__/lettre-et-demande.spec.ts`
- `src/server/guides-reseau/__tests__/cibles-reseau-validation.spec.ts`
- `src/server/guides-reseau/__tests__/fabrique-contenu.spec.ts`
- `src/server/guides-reseau/__tests__/fixtures/guide-livre-v2.json`
- `src/server/guides-reseau/__tests__/fixtures/mots-interdits-guide.json`
- `src/server/image-bank/reecriture/__tests__/controles-fiche.spec.ts`
- `src/server/image-bank/services/__tests__/forbidden-claims.spec.ts`
- `src/server/image-bank/services/__tests__/regles-cjs-synchro.spec.ts`
- `src/server/methode/__tests__/aucun-extrait-prive.spec.ts`
- `src/server/methode/__tests__/couche-methode.spec.ts`
- `src/server/methode/__tests__/filtre-sortie.spec.ts`
- `src/server/newsletter/__tests__/confirmer.spec.ts`
- `src/server/newsletter/__tests__/exports.spec.ts`
- `src/server/newsletter/__tests__/rebonds-et-statistiques.spec.ts`
- `src/server/qualiopi/alertes/catalogue.spec.ts`
- `src/server/qualiopi/alertes/evaluateur.spec.ts`
- `src/server/qualiopi/devis/acceptation-formules.spec.ts`
- `src/server/qualiopi/devis/assistant/__tests__/aller-retour-au-centime.spec.ts`
- `src/server/qualiopi/devis/assistant/__tests__/apercu.spec.ts`
- `src/server/qualiopi/devis/assistant/__tests__/charger.spec.ts`
- `src/server/qualiopi/devis/assistant/__tests__/conversion.spec.ts`
- `src/server/qualiopi/devis/assistant/__tests__/modeles.spec.ts`
- `src/server/qualiopi/devis/assistant/__tests__/payload.spec.ts`
- `src/server/qualiopi/devis/assistant/__tests__/validation-etapes.spec.ts`
- `src/server/qualiopi/devis/choix-affichage.spec.ts`
- `src/server/qualiopi/devis/choix-exemplaire.spec.ts`
- `src/server/qualiopi/devis/choix-signature.spec.ts`
- `src/server/qualiopi/devis/commande-signee.spec.ts`
- `src/server/qualiopi/devis/confirmation-commande.spec.ts`
- `src/server/qualiopi/devis/devis-formules-envoi-signature-coherents.spec.ts`
- `src/server/qualiopi/devis/email-devis-envoi.spec.ts`
- `src/server/qualiopi/devis/montants-devis.spec.ts`
- `src/server/qualiopi/devis/offre-calculs.spec.ts`
- `src/server/qualiopi/devis/offre-devis.spec.ts`
- `src/server/qualiopi/devis/palier-suivant.spec.ts`
- `src/server/qualiopi/devis/plan-recurrent-devis.spec.ts`
- `src/server/qualiopi/devis/proposer-plans.spec.ts`
- `src/server/qualiopi/devis/regles-commerciales.spec.ts`
- `src/server/qualiopi/devis/vue-formules.spec.ts`
- `src/server/qualiopi/documents/signature/document-signature-hash.spec.ts`
- `src/server/qualiopi/documents/signature/document-signature-service-formules.spec.ts`
- `src/server/qualiopi/documents/signature/document-signature-service-mentions-devis.spec.ts`
- `src/server/qualiopi/documents/signature/exemplaire-signe-choix.spec.ts`
- `src/server/qualiopi/documents/signature/lien-a-l-envoi.spec.ts`
- `src/server/qualiopi/documents/templates/__tests__/devis-formules-pdf.spec.tsx`
- `src/server/qualiopi/documents/templates/__tests__/devis-v5-reproductible.spec.tsx`
- `src/server/qualiopi/documents/templates/__tests__/devis-v6-charte.spec.tsx`
- `src/server/qualiopi/documents/templates/__tests__/exemplaire-signe-devis-formules-rendu.spec.tsx`
- `src/server/qualiopi/documents/templates/devis.spec.tsx`
- `src/server/qualiopi/documents/templates/preuves-rendues.spec.tsx`
- `src/server/qualiopi/essai/__tests__/le-mode-essai-reste-cable.spec.ts`
- `src/server/qualiopi/financements/acompte.spec.ts`
- `src/server/qualiopi/financements/etat-fonds-opco.spec.ts`
- `src/server/qualiopi/financements/plan-recurrent.spec.ts`
- `src/server/qualiopi/formateurs-independants/__tests__/choix-formateur-service.spec.ts`
- `src/server/qualiopi/formateurs-independants/__tests__/controle-registre.spec.ts`
- `src/server/qualiopi/formateurs-independants/__tests__/le-sql-brut-du-paiement-est-declare.spec.ts`
- `src/server/qualiopi/formateurs-independants/__tests__/lettre-egale-paiement.spec.ts`
- `src/server/qualiopi/formateurs-independants/__tests__/lettre-mission-v2-calcul.spec.ts`
- `src/server/qualiopi/formateurs-independants/__tests__/lettre-mission-v2-donnees.spec.ts`
- `src/server/qualiopi/formateurs-independants/paiement/__tests__/a-cheval-prix-fige-v1-c-2.spec.ts`
- `src/server/qualiopi/formateurs-independants/paiement/__tests__/desaccord-mission.spec.ts`
- `src/server/qualiopi/formateurs-independants/paiement/__tests__/facture-rectifiee-envoi.spec.ts`
- `src/server/qualiopi/formateurs-independants/paiement/__tests__/garde-changement-iban.spec.ts`
- `src/server/qualiopi/formateurs-independants/paiement/__tests__/mois-oublie-v2-a-8.spec.ts`
- `src/server/qualiopi/formateurs-independants/paiement/__tests__/passage-mission.spec.ts`
- `src/server/qualiopi/formateurs-independants/paiement/__tests__/petits-defauts-l12.spec.ts`
- `src/server/qualiopi/formateurs-independants/paiement/__tests__/rattrapage-bascule.spec.ts`
- `src/server/qualiopi/formateurs-independants/paiement/__tests__/regles-l12.spec.ts`
- `src/server/qualiopi/formateurs-independants/paiement/__tests__/releve-non-lance-v1-c-3.spec.ts`
- `src/server/qualiopi/formateurs-independants/paiement/__tests__/suivi-mission.spec.ts`
- `src/server/qualiopi/formateurs-independants/paiement/__tests__/virement-fait-envoi.spec.ts`
- `src/server/qualiopi/formateurs-independants/paiement/__tests__/virements-mensuels-changement-iban.spec.ts`
- `src/server/qualiopi/formateurs-proches/__tests__/communes-geo.spec.ts`
- `src/server/qualiopi/positionnement/lecture-positionnement.spec.ts`
- `src/server/qualiopi/previsionnel/calcul.spec.ts`
- `src/server/qualiopi/remuneration/autofacture-avoir-mission.spec.ts`
- `src/server/qualiopi/remuneration/autofacture-echeance-mission.spec.ts`
- `src/server/qualiopi/remuneration/avance-recuperable.spec.ts`
- `src/server/qualiopi/remuneration/marge.spec.ts`
- `src/server/qualiopi/remuneration/pilotage-formateurs.spec.ts`
- `src/server/qualiopi/remuneration/run.spec.ts`
- `src/server/qualiopi/remuneration/statements-a-cheval.spec.ts`
- `src/server/qualiopi/remuneration/statements.spec.ts`
- `src/server/qualiopi/remuneration/verrou-remuneration.spec.ts`
- `src/server/qualiopi/trainers/contrat-travail.spec.ts`
- `src/server/queue/workers/__tests__/apporteur-crons-nom-inconnu.spec.ts`
- `src/server/queue/workers/__tests__/content-rss-fetch-worker.spec.ts`
- `src/server/queue/workers/__tests__/email-worker-journal-et-objet.spec.ts`
- `src/server/queue/workers/__tests__/email-worker.ecarte-effacement.spec.ts`
- `src/server/queue/workers/__tests__/garde-humaine-boucle.spec.ts`
- `src/server/queue/workers/__tests__/opco-siro-import-worker.spec.ts`
- `src/server/rh/contrat-piece-en-cours.spec.ts`
- `src/server/seo-pilotage/ecran/__tests__/lecture-manuelle-stockage.spec.ts`
- `src/server/seo-pilotage/ecran/__tests__/lecture-manuelle.spec.ts`
- `src/server/seo-pilotage/equipe/__tests__/dossier-complet.spec.ts`
- `src/server/seo-pilotage/equipe/depense/__tests__/decider.spec.ts`
- `src/server/seo-pilotage/inspection/__tests__/priorites.spec.ts`
- `src/server/seo-pilotage/lecture-unique/__tests__/depenses-equipe.spec.ts`
- `src/server/seo-pilotage/lecture-unique/__tests__/feu-depenses-equipe.spec.ts`
- `src/server/seo-pilotage/lecture-unique/__tests__/feux-sante.spec.ts`
- `src/server/seo-pilotage/lecture-unique/__tests__/plafonds-equipe-sans-montant.spec.ts`
- `src/server/seo-pilotage/lecture-unique/__tests__/plafonds-equipe.spec.ts`
- `src/server/seo-pilotage/lecture-unique/__tests__/source-unique-des-chiffres.spec.ts`
- `src/server/seo-pilotage/opportunites/__tests__/garde-fous.spec.ts`
- `src/server/seo-pilotage/volumes-mots-cles/__tests__/volumes.spec.ts`
- `src/server/visio/__tests__/un-sigterm-pendant-une-tranche-laisse-une-depense-au-registre.spec.ts`
- `src/server/visio/questionnaire-en-ligne/__tests__/la-regle-des-puces-decoupe-la-ligne-de-will.spec.ts`
