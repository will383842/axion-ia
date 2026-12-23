# L27 : images chiffrées sans source et images faites par IA (IMAGES-120)

Inventaire et plan du 23/12/2026, sur `main` à `1993fdf34`. Aucun code ni aucune image modifiés. Détail ligne par ligne : [`L27-INVENTAIRE.csv`](./L27-INVENTAIRE.csv) (388 lignes, une par image). Les slugs ci-dessous sont écrits sans `axion-ia-`.

## 1. En bref

- **388 images** dans `public/images/axion-ia-*` : 386 regardées (63 planches de 4 à 12 images, puis en grand les cas à trancher). Les 2 logos vectoriels n'ont pas été ouverts.
- Elles donnent **279 fiches affichables** et **39 fiches déjà cachées**. S'y ajoutent 53 anciens doublons redirigés et 17 fichiers sans fiche.
- **148 images portent un nombre**, dont 78 un pourcentage.
- **20 fiches à retirer maintenant**, plus 1 en même temps que #4555. Il resterait **259 fiches affichables** (258 après #4555).
- **Origine IA prouvée pour 20 fichiers**, soit 10 fiches, dont 3 déjà cachées.
- **15 fichiers principaux coupés par leur bord avec du texte ou un logo touché**, plus 2 dont seul le cadre est coupé. #4555 les répare tous.

Trois points à connaître avant de coder :

1. **Le champ `isAiGenerated` de la base n'est pas fiable.** Le semis le met à `true` pour toutes les fiches des lots, y compris les 7 photos de Williams Jullin (`depuisFiche`, `scripts/seed-images.cjs`, l. 1656). S'en servir pour afficher la mention étiquetterait de vraies photos.
2. **« 100% GAGNANT » est encore sur 19 pages de villes.** Elles affichent `/villes-hero/<ville>.avif`, un autre fichier que celui de la galerie. Cacher la fiche n'y change rien.
3. **La charte interdit aujourd'hui toute mention « générée par IA »** (§ 2, l. 109, et § 10). Deux tests l'interdisent aussi. La décision (b) demande donc de modifier d'abord la charte (§ 17).

## 2. Règle de tri

- **À retirer** : le pourcentage mesure un effet de l'IA ou du service (gain, baisse, conversion, part automatisée), sans source, même s'il est dessiné dans un écran.
- **À garder** : le pourcentage décrit une entreprise fictive dans un écran d'exemple (marge, répartition, avancement).
- **Autres nombres** (minutes, jours, euros) : hors de la décision, donc gardés. Voir la décision D3.

| Groupe, parmi les 78 images à pourcentage          | Images |
| -------------------------------------------------- | ------ |
| À retirer                                          | 20     |
| Déjà cachées                                       | 25     |
| À garder                                           | 13     |
| Douteuses                                          | 2      |
| Anciens doublons redirigés, qui suivent leur cible | 14     |
| Fichiers sans fiche                                | 4      |

La 21e image à retirer (`recrutement-ia-8-semaines-…`) n'est pas dans ce tableau : son pourcentage est coupé dans le fichier actuel.

## 3. Images à retirer

| #   | Slug                                                                       | Rubrique        | Texte exact                                                                                                                                                                                | Corrigeable en effaçant le chiffre, sans IA ?                                                      |
| --- | -------------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| 1   | `automatisation-ia-avant-apres-tableau-bord-45-pourcent-photo-carre`       | implementations | Gain de temps +45% ; Économies +32% ; Précision 98% (écran d'ordinateur)                                                                                                                   | Oui : trois chiffres sur un écran blanc.                                                           |
| 2   | `automatisation-ia-performance-86-pourcent-gain-temps-couts-carre`         | implementations | Performance +86%                                                                                                                                                                           | Oui : « +86% » seul, carte beige unie.                                                             |
| 3   | `cas-concret-leads-reponse-4-minutes-conversion-carre`                     | implementations | Conversion 12% (sans IA) VS Conversion 34% (avec Axion-IA) ; Réponse 4 min                                                                                                                 | Non : la comparaison 12 % / 34 % est tout le message.                                              |
| 4   | `cas-concret-emails-80-pourcent-traites-auto-carre`                        | implementations | 80% répondus automatiquement ; 20% pour vous ; 80% traités auto ; 2h récupérées/jour ; 0 question sans réponse                                                                             | Non : le partage 80 / 20 structure le dessin.                                                      |
| 5   | `cas-concret-impayes-relance-clients-automatique-argent-recupere-carre`    | implementations | Après : délai paiement -40%                                                                                                                                                                | Oui, en effaçant toute la ligne « délai paiement −40% ». Il faut alors réécrire « Après : ».       |
| 6   | `cas-concret-appel-offres-2h-au-lieu-2-semaines-carre`                     | implementations | 80% fait automatiquement. Vous finalisez. Vous gagnez. ; Mémoire technique rédigée 80% ; 47 000 sources ; Sans IA : 2 semaines, Avec IA : 2h                                               | Oui, avec réserve : effacer « 80% » deux fois. Restent « 2 semaines / 2 h » et « 47 000 sources ». |
| 7   | `cas-concret-80-pourcent-flux-sans-intervention-carre`                     | implementations | Vous — 20% ; Auto — 80%                                                                                                                                                                    | Oui : effacer « — 20% » et « — 80% », il reste « Vous » et « Auto ».                               |
| 8   | `crm-boutique-12-clients-absents-34-pourcent-retour-relance-carre`         | implementations | Taux retour : 34% des clients relancés sont revenus ; 12 clients absents depuis 45 jours ; 3 anniversaires (écran de tablette)                                                             | Oui : effacer la ligne « Taux retour » de la tablette.                                             |
| 9   | `dirigeant-1to1-ouvrir-ralentit-entreprise-12h-semaine-photo-banniere`     | un-a-un         | Temps gagné +12h/semaine ; Tâches automatisées 87% ; Erreurs réduites -92% (écran)                                                                                                         | Oui : trois valeurs sur cartes blanches.                                                           |
| 10  | `equipe-experts-ia-accompagnement-360-transformation-digitale-carre`       | proposition     | Gain de productivité +45% (petit écran d'ordinateur)                                                                                                                                       | Oui : petit anneau « +45% » sur écran blanc.                                                       |
| 11  | `formation-equipe-ia-40-pourcent-productivite-100-mesure-carre`            | interventions   | +40% PRODUCTIVITÉ ; 2 j DÉLAI MOYEN ; 100% SUR MESURE                                                                                                                                      | Oui : effacer la rangée de trois chiffres.                                                         |
| 12  | `gain-productivite-45-pourcent-bureau-implementation-ia-banniere`          | implementations | Gain de productivité +45% (écran d'ordinateur portable)                                                                                                                                    | Oui : « +45% » au centre d’un anneau, écran blanc.                                                 |
| 13  | `graphique-performance-ia-kpi-20-60-pourcent-dataviz`                      | graphique       | Gain de temps +20% ; Réduction des coûts +25% ; Productivité +30% ; Décision +40% ; Satisfaction client +50% ; Innovation +60%                                                             | Non : sans les chiffres, les barres promettent encore des gains.                                   |
| 14  | `onboarding-rh-j-5-j90-90-pourcent-automatise-collaborateur-banniere`      | implementations | De la signature au collaborateur opérationnel. 90% automatisé. (légende : 100% automatisé) ; J-5, J1, J+30, J+90                                                                           | Oui : « 90% automatisé. » en bout de ligne, fond uni.                                              |
| 15  | `paris-consultante-tour-eiffel-performance-28-pourcent-banniere`           | ville           | Performance commerciale +28% ; Satisfaction client 4,8/5 ; Temps d'intervention -35%                                                                                                       | Oui : cartes blanches (« +28% », « −35% », et la note « 4,8/5 »).                                  |
| 16  | `paris-ia-reussite-entreprise-sacre-coeur-banniere`                        | ville           | Des cas concrets à Paris : +27% de conversion ; -30% de coût d'acquisition ; +35% de satisfaction client ; -40% de temps de traitement                                                     | Oui : quatre petites lignes sur un cadre bleu nuit uni.                                            |
| 17  | `personnalisation-temps-reel-2847-visiteurs-experience-unique-ia-banniere` | implementations | 2,847 visiteurs actifs ; Taux conversion +34% vs version standard ; Panier moyen +28% ; Taux rebond -41% ; Chiffre d'affaires généré en temps réel € 1,287,643 ; +23% vs hier ; Offre -10% | Non : le panneau « Impact en temps réel » n’est fait que de ces chiffres.                          |
| 18  | `photo-celebration-formation-ia-reussie-equipe-satisfaite`                 | interventions   | Gain concret : -65% de temps de traitement ; +40% de demandes résolues sans intervention humaine ; +25% de satisfaction client (écran projeté)                                             | Non : diapositive en biais dans une photo.                                                         |
| 19  | `photo-formateur-ia-presentation-tableau-equipe-entreprise`                | interventions   | GAIN DE TEMPS : JUSQU'À 80% ; avant 15 à 20 minutes, après 1 à 2 minutes (écran projeté)                                                                                                   | Non : diapositive en biais dans une photo.                                                         |
| 20  | `proposition-globe-4-services-formations-audit-implementations-carre`      | proposition     | Gain de productivité +45% (petit écran d'ordinateur)                                                                                                                                       | Oui : même visuel que l’accompagnement 360.                                                        |

**21e image, avec #4555** : `recrutement-ia-8-semaines-a-3-semaines-80-pourcent-automatise-banniere`. Le fichier actuel est coupé juste au-dessus de « 8 semaines → 3 semaines. 80% des tâches automatisées. » #4555 rend ce texte visible. À cacher dans le même lot. Corrigeable : oui, pour le pourcentage.

**Bilan de l'autre voie** : 14 des 20 images sont corrigeables, 15 sur 21 avec la dernière. Ne le sont pas : les lignes marquées « Non » (6). La méthode a déjà servi sur 4 villes (#2787). Deux réserves : 8 slugs corrigeables contiennent eux-mêmes le chiffre (`45-pourcent`, `86-pourcent`…), et les textes des fiches en base n'ont pas été relus. Une correction complète demande donc aussi un nouveau slug et une redirection.

### Restent affichables, par rubrique

| Rubrique                              | Aujourd'hui | À retirer | Restent             | Déjà cachées |
| ------------------------------------- | ----------- | --------- | ------------------- | ------------ |
| Mise en place (`implementations`)     | 68          | 11        | 57                  | 8            |
| Propositions                          | 53          | 2         | 51                  | 3            |
| Villes                                | 44          | 2         | 42                  | 18           |
| Formations (`interventions`)          | 31          | 3         | 28                  | 2            |
| Audits                                | 30          | 0         | 30 (29 après #4555) | 5            |
| Infographies (`graphique`)            | 25          | 1         | 24                  | 2            |
| Logos                                 | 15          | 0         | 15                  | 0            |
| Accompagnement individuel (`un-a-un`) | 13          | 1         | 12                  | 1            |
| **Total**                             | **279**     | **20**    | **259**             | **39**       |

« Affichable » = une fiche existe dans le dépôt, ni cachée, ni redirigée. Google en voit moins : 6 fiches de villes non indexées (Créteil, Nanterre, Roubaix, Rueil-Malmaison, Versailles, Vitry-sur-Seine) sont comptées ici. La base de production n'a pas été lue. Les 7 fiches `williams-jullin-…` sans fichier dans `public/images` ne sont pas comptées.

## 4. Images gardées, douteuses ou déjà cachées

### Douteuses (2)

- `relance-clients-zero-manuel-100-pourcent-automatique-carre` : « 100% de vos clients relancés automatiquement ». Description du fonctionnement, ou promesse. **Conseil : garder.**
- `veille-marches-publics-47000-sources-opportunites-ia-banniere` : écran d'exemple, mais « Estimation de succès 94% », « Aucun appel d'offres manqué » et de vrais acheteurs publics cités (Mairie de Lyon, Centre Hospitalier de Bordeaux). **Conseil : retirer**, pour les acheteurs cités plus que pour le chiffre.

### Gardées : pourcentage dans un écran d'exemple (13)

| Slug                                                                      | Texte                                                                                                                                                                          |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `cas-concret-rapport-hebdomadaire-automatique-carre`                      | Rapport Semaine 21 : CA 1,25 M€ +12,4% ; Marge 18,7% ; +15,6% ; -11,1% (écran d'exemple)                                                                                       |
| `cas-concret-score-sante-client-alerte-retention-carre`                   | Client D score 38 ; Commandes : -67% ; Client perdu 8 400€/an (écran d'exemple)                                                                                                |
| `dispatch-interventions-carte-technicien-bon-endroit-ia-banniere`         | Dispo. 100%, 80%, 100% ; SLA 2h, 4h, 48h (écran d'exemple)                                                                                                                     |
| `gestion-factures-comptabilite-capture-extraction-validation-ia-banniere` | Total Invoices 1,250 ; $2,45M ; Software 40%, Services 30%, Hardware 20%, Other 10% (écran d'exemple)                                                                          |
| `gestion-stocks-prevision-j45-commandes-automatiques-ia-infographie`      | Valeur totale stock 2,48 M€ (-2,1% vs J-7) ; pic saisonnier +38%, +22%, +18% ; Confiance de la prévision : 87% (tableau d'exemple)                                             |
| `pipeline-lead-ia-zero-intervention-humaine-7-etapes-banniere`            | Avant : 45 min/lead vs Après : 0 min/lead ; camembert 45% chaud, 35% tiède, 20% froid ; score 78/100 ; Zéro intervention humaine                                               |
| `pipeline-marketing-lead-qualifie-scoring-crm-ia-banniere`                | Avant : 45 min/lead manuel vs Après : 0 min ; camembert 45% chaud, 35% tiède, 20% froid ; score 78/100 ; Sans intervention humaine                                             |
| `planning-chantier-gantt-ia-conflits-detectes-temps-reel-banniere`        | Progression globale 32% ; Durée totale 65 jours ; 4 / 15 tâches (planning d'exemple)                                                                                           |
| `prevision-tresorerie-90-jours-zero-saisie-zero-surprise-banniere`        | Confiance du modèle 78 % ; Variation 90 jours +14 200 €, soit +27% ; Trésorerie actuelle 52 430 € (écran d'exemple)                                                            |
| `rapport-performance-hebdomadaire-automatique-lundi-matin-banniere`       | Rapport Hebdomadaire : 2,43 M€, +12,7% ; 38,6% ; 24,3% ; 92% ; 87% ; 4,8/5 (écran d'exemple)                                                                                   |
| `reporting-executif-ca-1248000-euros-marge-leads-ia-banniere`             | CA semaine 1,248,000 € +12,4% ; Marge brute 32,6% ; Leads +18,7% ; tableau d'équipe 58% à 115% ; Le segment PME surperforme de +23% ; 0 heure de préparation (écran d'exemple) |
| `support-client-reclamation-reponse-ia-34-secondes-affiche`               | 34 sec. ; bon de réduction de 10% dans l'e-mail d'exemple                                                                                                                      |
| `veille-concurrentielle-847-sources-12-signaux-ia-banniere`               | Baisse de prix de 7% sur la suite Business de OptiSoft ; 142, 198, 263, 76, 93 ; impacts 92/100 à 38/100 (écran d'exemple)                                                     |

### Déjà cachées et qui le restent, hors villes

| Slug                                                                       | Motif actuel      | Texte                                                                                                                                                                                                    |
| -------------------------------------------------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `audit-ia-plus-valeur-moins-perte-performances-decuplees-carre`            | promesse-garantie | AUDIT IA = 100% GAGNANT. ; Zéro risque. Que des gains.                                                                                                                                                   |
| `audit-ia-vous-gagnez-temps-argent-zero-perte-100-gain-carre`              | promesse-garantie | ZÉRO PERTE. 100% GAIN. ; Un ROI garanti                                                                                                                                                                  |
| `automatisation-ia-triangle-temps-couts-resultats-100-gagnant-carre`       | promesse-garantie | 100% GAGNANT                                                                                                                                                                                             |
| `cas-concret-chatbot-service-client-24h-carre`                             | marque-tiers      | 80% — Réponse connue ; 20% — Limite atteinte ; 80% résolus instantanément ; 0 demande perdue ; Envoyée en 4 sec                                                                                          |
| `cas-concret-contenu-1-idee-5-posts-carre`                                 | marque-tiers      | 73 % des décideurs préfèrent les contenus courts et chiffrés ; Une idée. Cinq posts. Deux minutes.                                                                                                       |
| `cas-concret-veille-concurrentielle-digest-quotidien-alertes-marche-carre` | marque-tiers      | Concurrent A baisse prix 15% ; 847 sources ; 0 heure passée ; 5 min de lecture (écran d'exemple)                                                                                                         |
| `dirigeant-1to1-15h-liberees-35-efficacite-25-productivite-infographie`    | fausse-equipe     | +15H de temps libérées par semaine* ; +35% d'efficacité opérationnelle* ; -20% de coûts indirects* ; +25% de productivité globale* (* études internes & cas clients Axion-IA) ; 100% dédiée à vos enjeux |
| `graphique-adoption-ia-72-pourcent-2024-mckinsey-dataviz`                  | marque-tiers      | 72% d'entreprises (courbe 20, 20, 25, 30, 35, 50, 55, 72%) ; projection 2025 ≈ 80% ; +20% à +60% de gains de productivité ; -10% à -30% de coûts ; +35% ; ROI en 1 à 2 ans                               |
| `graphique-ia-imperatif-performance-fosse-concurrentiel-dataviz`           | marque-tiers      | 72% des entreprises utilisent déjà l'IA (courbe 47, 58, 50, 56, 50, 55, 72%) ; Gains de productivité +20% à +40% ; Réduction des coûts -10% à -30% ; +35% de qualité des décisions ; ROI 1 à 2 ans       |
| `marches-publics-score-opportunites-dossier-prepare-ia-banniere`           | fausse-equipe     | 47,000 sources ; 312 appels d'offres détectés / jour ; 100% veille active 24/7 ; +18% vs mois dernier ; Gain de temps 95% ; Taux de succès +43% ; ROI moyen 380% ; Aucun appel d'offres manqué.          |

S'y ajoutent 15 villes « 100% GAGNANT » : Lille, Lyon, Marseille, Montpellier, Nantes, Nice, Paris, Reims, Rennes, Romans-sur-Isère, Saint-Étienne, Saint-Marcellin, Strasbourg, Toulon, Villeurbanne.

**Les deux graphiques qui citent une source se contredisent.** Tous deux citent « McKinsey, The State of AI 2024 », mais donnent des courbes différentes : 20 % en 2018 pour l'un, 47 % pour l'autre. Au moins une est donc fausse. Ils sont cachés de la galerie, mais la page `/presse` (ancienne version) les emploie encore. Les chiffres n'ont pas été comparés à l'étude.

**Cachées à tort : Bordeaux, Cannes et Le Havre.** Leur fichier de galerie ne porte plus « 100% GAGNANT » depuis #2787. Le motif inscrit est périmé (décision D5).

## 5. Pages du site qui montrent ces images

| Où                                                                                 | Ce qu'on y voit                                                                                                         | À faire                                                          |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Pages de villes, `/villes-hero/<ville>.avif`                                       | « 100% GAGNANT » sur 19 villes : les 15 ci-dessus, plus Bordeaux, Cannes, Le Havre et Grenoble                          | Effacer la ligne sur les 19 fichiers (fond uni)                  |
| `/sites-web-augmentes`, ancienne version (`SitesWebRealisations.tsx`)              | `onboarding-rh-…-90-pourcent-…` et `personnalisation-temps-reel-2847-…`                                                 | Remplacer les deux images                                        |
| `/formations` (`page.tsx`, l. 755 et 761), `catalog-v2-facts.ts`, `page-images.ts` | Copies dans `/illustrations/formations/` des deux photos à diapositive : « jusqu'à 80% » ; « -65% », « +40% », « +25% » | Remplacer, y compris dans le plan du site des images de services |
| `/presse`, ancienne version                                                        | Les deux graphiques McKinsey                                                                                            | Remplacer                                                        |

Ces remplacements touchent des pages publiques : ils dépassent « cacher la fiche » (décision D2). Dans le code, aucune des 20 fiches n'est l'image principale d'une autre page que celles du tableau. Les images choisies en base (articles) n'ont pas pu être vérifiées. Je n'ai pas vérifié quelle version de ces pages est en ligne.

## 6. Origine IA

### Prouvé : 20 fichiers

Preuve : une étiquette C2PA d'OpenAI (`gpt-image`, action `c2pa.created`, `trainedAlgorithmicMedia`), présente dans l'historique git et retirée le 16/12/2026 par #3783. L'étiquette a été lue, sa signature n'a pas été vérifiée.

**Étiquette sur le PNG de même nom (7)** :

- `architecture-groupe-international-consolidation-financiere-rh-banniere`
- `pipeline-lead-ia-zero-intervention-humaine-7-etapes-banniere`
- `planning-chantier-gantt-ia-conflits-detectes-temps-reel-banniere`
- `recrutement-ia-8-semaines-a-3-semaines-80-pourcent-automatise-banniere`
- `implantations-bandeau-contact-architectes`, `implantations-france-hero-architectes`, `ville-hero-triangle-3-piliers-temps-couts-resultats-carre` (sans fiche)

**Même visuel qu'un PNG étiqueté, comparé pixel à pixel (13), écart moyen de 2 sur 255 au plus** :

- `photo-celebration-formation-ia-reussie-equipe-satisfaite` et `bilan-formation-ia-equipe-autonome`
- `photo-formateur-ia-presentation-tableau-equipe-entreprise` et `equipe-pme-formation-ia-atelier-pratique`
- `photo-formation-ia-equipe-mixte-exercices-pratiques-resultat` et `salle-formation-ia-entreprise-sur-site`
- `photo-atelier-ia-groupe-collaborateurs-ordinateurs-ecrans` (cachée)
- `equipe-ia-service-humain-12-personnes-photo-groupe` (cachée), `home-hero-equipe`, `next-step-demarrer-projet-ia-entreprise-etapes-simples`
- `automatisation-ia-triangle-temps-couts-resultats-100-gagnant-carre` (cachée), `connexion-outils-crm-erp-ia-automatisation-donnees`
- `home-bandeau-team`

Fiches affichables concernées aujourd'hui : **7**. Après le retrait des 20 : **5**, puis 4 après #4555 (architecture, pipeline, planning, formation équipe mixte).

⚠️ Trois de ces fiches s'appellent « photo-… » et montrent des personnes. La charte (§ 10) interdit les visages réalistes fabriqués.

### Probable, indice faible : 76 fiches

Les 76 fiches des cinq lots `banque-*-2026-12`. Seul indice : `isAiGenerated: true`, posé en bloc par le semis. Il couvre aussi des logos et des bannières, et il est contredit pour les photos de Williams Jullin. Le propriétaire peut trancher lot par lot (décision D4).

### Inconnu : 284 fichiers

Aucune preuve ni dans le fichier, ni dans l'historique. `sourceType` y vaut `imported` ou `original`. Aucune image du dépôt ne porte `ai_generated`. Aucune n'est accusée sur son aspect.

### Photos de Williams Jullin : 8 fichiers

De vraies photos, sur déclaration du propriétaire. Aucune étiquette C2PA sur ces 8 fichiers. **Elles ne doivent jamais recevoir la mention.**

Hors banque, l'étiquette existait aussi sur d'autres fichiers de `public/illustrations` et `public/auteurs` (liste dans #3783). Ils ne sont pas couverts par ce plan.

## 7. Plan de code

Partir de `revue/images-115`, qui contient `assemblage/images-droits`, ou de `main` une fois ces branches fusionnées. Aucune des deux ne modifie `images-masquees.ts` : pas de conflit attendu sur la partie A.

### A. Cacher les images (à livrer seule, en premier)

**`src/content/galerie/images-masquees.ts`**

- Remettre `"chiffres-sans-source"` dans `MotifMasquage`.
- Réécrire l'en-tête : la phrase « les images chiffrées restent indexées » est remplacée par la décision du 23/12/2026.
- Ajouter **24 entrées** : les 20 slugs et les 4 anciens noms des fiches renommées. Un test exige que les deux noms soient cachés ensemble. `detail` = le texte exact du § 3.

```ts
{ slug: `${A}automatisation-ia-performance-86-pourcent-gain-temps-couts-carre`,
  motif: "chiffres-sans-source", detail: "« Performance +86% »" },
```

Les 24 slugs :

```text
axion-ia-automatisation-ia-avant-apres-tableau-bord-45-pourcent-photo-carre
axion-ia-automatisation-ia-performance-86-pourcent-gain-temps-couts-carre
axion-ia-cas-concret-80-pourcent-flux-sans-intervention-carre
axion-ia-cas-concret-appel-offres-2h-au-lieu-2-semaines-carre
axion-ia-cas-concret-emails-80-pourcent-traites-auto-carre
axion-ia-cas-concret-emails-inbox-zero-tri-automatique-priorites-ia-carre
axion-ia-cas-concret-facturation-automatique-zero-saisie-manuelle-carre
axion-ia-cas-concret-impayes-relance-clients-automatique-argent-recupere-carre
axion-ia-cas-concret-leads-reponse-4-minutes-conversion-carre
axion-ia-cas-concret-pipeline-commercial-leads-qualifies-crm-ia-carre
axion-ia-cas-concret-support-client-reponses-automatiques-ia-carre
axion-ia-crm-boutique-12-clients-absents-34-pourcent-retour-relance-carre
axion-ia-dirigeant-1to1-ouvrir-ralentit-entreprise-12h-semaine-photo-banniere
axion-ia-equipe-experts-ia-accompagnement-360-transformation-digitale-carre
axion-ia-formation-equipe-ia-40-pourcent-productivite-100-mesure-carre
axion-ia-gain-productivite-45-pourcent-bureau-implementation-ia-banniere
axion-ia-graphique-performance-ia-kpi-20-60-pourcent-dataviz
axion-ia-onboarding-rh-j-5-j90-90-pourcent-automatise-collaborateur-banniere
axion-ia-paris-consultante-tour-eiffel-performance-28-pourcent-banniere
axion-ia-paris-ia-reussite-entreprise-sacre-coeur-banniere
axion-ia-personnalisation-temps-reel-2847-visiteurs-experience-unique-ia-banniere
axion-ia-photo-celebration-formation-ia-reussie-equipe-satisfaite
axion-ia-photo-formateur-ia-presentation-tableau-equipe-entreprise
axion-ia-proposition-globe-4-services-formations-audit-implementations-carre
```

Rien d'autre à brancher. La liste commande déjà :

- le `noindex` et les plans du site (`isGalleryPageIndexable`) ;
- le hub, ses vues, ses compteurs et son JSON-LD (`SANS_IMAGES_MASQUEES`) ;
- les renvois entre fiches (`findRelatedImages`) ;
- les fiches proposées sur les pages de service (`choisirFichesService`) et de villes (`choisirFicheVille`) ;
- les rubriques de `llms.txt`.

Les compteurs du hub viennent de la base : ils baissent seuls, au prochain rafraîchissement. Aucun total n'est écrit en dur dans le hub.

**`src/content/galerie/classement.ts`** : retirer trois vitrines qui deviennent cachées.

| Vitrine               | Slug à retirer                                                                                                            | Reste                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `formations-ateliers` | `photo-formateur-ia-presentation-tableau-equipe-entreprise` et `photo-celebration-formation-ia-reussie-equipe-satisfaite` | 4, le minimum permis |
| `propositions`        | `proposition-globe-4-services-formations-audit-implementations-carre`                                                     | 5                    |

Laisser les 20 images dans `THEME_DES_IMAGES` : les images cachées y restent classées. Retirer aussi `proposition-globe-…` de `MODULE_DES_VITRINES_HORS_GRAINE`.

**Limite** : le `noindex` porte sur la page, pas sur le fichier. `/images/….webp` reste accessible et Google Images peut le garder. Pour aller plus loin : un en-tête `X-Robots-Tag: noindex` sur ces fichiers dans `next.config.ts`. À faire seulement après avoir remplacé les images du § 5.

### B. Dire qu'une image est faite par IA

**1. La charte d'abord** : `docs/charte/CHARTE-AXION-IA-COM.md`, § 2 (mots interdits), § 10 et le journal du § 17, plus la copie HTML. Texte proposé :

> Sur une fiche de la galerie, quand l'origine est prouvée, on écrit « Image créée avec une intelligence artificielle ». Jamais ailleurs, jamais dans l'image, jamais sur une photo du fondateur.

**2. Nouveau fichier `src/content/galerie/images-ia.ts`**, liste fermée, sans import, sur le modèle de `images-masquees.ts` :

```ts
export type PreuveIa = "c2pa" | "meme-visuel-c2pa" | "declaration-proprietaire";
export interface ImageIa {
  slug: string;
  preuve: PreuveIa;
  detail: string;
}
export const IMAGES_FAITES_PAR_IA: ReadonlyArray<ImageIa> = [/* fiches prouvées du § 6 */];
export function imageFaiteParIa(slug?: string | null): boolean;
```

Ne lire ni `isAiGenerated` ni `sourceType`. `imageFaiteParIa` rend toujours `false` pour une photo du fondateur (`estPhotoDuFondateur`, `photos-fondateur.ts`).

**3. Affichage**, dans `src/app/[locale]/galerie/[slug]/page.tsx` :

| Emplacement                                                                           | Texte exact                                       |
| ------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Tableau `details` (gabarit 2027) et `DetailRow` (ancien gabarit), libellé « Origine » | `Image créée avec une intelligence artificielle`  |
| Sous l'image, après le crédit                                                         | `Image créée avec une intelligence artificielle.` |
| Origine inconnue ou probable                                                          | rien du tout                                      |

Rien sur les cartes du hub, ni dans les titres, `alt` ou descriptions.

**4. Données structurées** : `generateImageObjectJsonLd` dans `image-seo.service.ts`, à la place du commentaire « Règle de fer ».

```ts
if (imageFaiteParIa(translation.slug) || imageFaiteParIa(image.slug))
  schema.digitalSourceType =
    "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia";
```

- `creator` et `creditText` ne changent pas.
- Si un visuel a ensuite été retouché ou composé à la main, le bon code IPTC est `compositeWithTrainedAlgorithmicMedia`.
- La propriété et l'URL sont à valider sur schema.org et dans la documentation de Google au moment de coder : non vérifié ici.

**5. Fichiers** : écrire `Iptc4xmpExt:DigitalSourceType` dans le XMP est la voie que lisent les moteurs d'images, mais deux tests l'interdisent. À décider (D4). La partie B fonctionne sans.

**6. Semis** : dans `depuisFiche`, remplacer `isAiGenerated: true` par une lecture de `images-ia` ou d'un champ de la fiche. Effet sur les nouvelles lignes seulement, pas sur la base existante. Attention : `assign-hero-image.ts` exclut `isAiGenerated = true` des images d'articles. Passer ce drapeau à `false` rendrait des images de nouveau éligibles.

### C. Tests

**Rougissent avec la partie A, à mettre à jour**

| Fichier                                                   | Pourquoi                                                                                       |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `src/server/image-bank/__tests__/images-masquees.spec.ts` | `MOTIFS` ne connaît pas le nouveau motif                                                       |
| idem, bloc « images chiffrées »                           | Deux tests verrouillent l'ancienne décision : à inverser                                       |
| idem, « remise en ligne du 22/12 »                        | `personnalisation-temps-reel-2847-…` y est (et `recrutement-…` avec #4555) : 22 slugs, puis 21 |
| `src/content/galerie/__tests__/classement.spec.ts`        | Trois vitrines cachées, si `VITRINES` n'est pas corrigé                                        |

La branche `fix/galerie-images-jumelles` (#4541) rougira aussi : elle interdit une jumelle cachée, et relie `equipe-experts-…-360-…` à `proposition-globe-…`, toutes deux retirées. Enlever cette paire.

**Rougissent avec la partie B**

- `galerie/[slug]/__tests__/aucune-mention-ia.spec.tsx` : à réécrire. Une image de la liste porte la mention et `digitalSourceType`. Une image hors liste ne porte rien, même si la base dit `isAiGenerated: true`.
- Seulement si on écrit dans les fichiers : `tests/unit/ci/aucune-provenance-ia-dans-public.spec.ts` et `xmp-banque.spec.ts`.

**À ajouter**

- Les 24 slugs sont cachés avec le bon motif, absents de `images-fr.xml`, du hub et des images voisines.
- Aucune photo de Williams Jullin n'est dans `images-ia.ts`, et `imageFaiteParIa` la refuse.
- Chaque entrée de `images-ia.ts` a une preuve et un fichier existant.

Aucun test n'a été lancé : la liste vient de la lecture du code.

### D. À demander à la session qui tient `src/app/_llms`

- Rien à modifier pour la partie A. Aucune des 7 images de `IMAGES_PHARES` n'est retirée, et les rubriques suivent la liste.
- Vérifier après fusion que chaque rubrique est encore annoncée : toutes gardent au moins 12 images.
- Confirmer le sort de `photo-formation-ia-equipe-mixte-exercices-pratiques-resultat`. Elle est dans `IMAGES_PHARES` et son origine IA est prouvée. Soit la remplacer, soit accepter qu'elle porte la mention sur sa fiche.

## 8. Images coupées par le bord du fichier

Les 17 fichiers principaux ci-dessous sont coupés sur `main`. **#4555 (ouverte) les remplace tous les 17 par une version entière** ; je les ai regardées. Les branches `assemblage/images-droits` et `revue/images-115` ne contiennent pas ces réparations.

| Slug                                                                       | Bord coupé                   | Original entier                                                                 |
| -------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------- |
| `architecture-groupe-international-consolidation-financiere-rh-banniere`   | haut, bas                    | dans `main` : PNG de même nom                                                   |
| `recrutement-ia-8-semaines-a-3-semaines-80-pourcent-automatise-banniere`   | haut, bas                    | dans `main` : PNG de même nom                                                   |
| `analyse-contrat-clauses-risque-68-pages-2-minutes-ia-banniere`            | bas                          | `depot/originaux-galerie`                                                       |
| `crm-scoring-contacts-action-automatique-bon-moment-banniere`              | haut, bas                    | `depot/originaux-galerie`                                                       |
| `dispatch-interventions-carte-technicien-bon-endroit-ia-banniere`          | haut, bas                    | `depot/originaux-galerie`                                                       |
| `gestion-factures-comptabilite-capture-extraction-validation-ia-banniere`  | haut                         | `depot/originaux-galerie`                                                       |
| `personnalisation-temps-reel-2847-visiteurs-experience-unique-ia-banniere` | haut, bas                    | `depot/originaux-galerie`                                                       |
| `prevision-tresorerie-90-jours-zero-saisie-zero-surprise-banniere`         | haut, bas                    | `depot/originaux-galerie`                                                       |
| `rapport-performance-hebdomadaire-automatique-lundi-matin-banniere`        | haut, bas                    | `depot/originaux-galerie`                                                       |
| `tampon-validation-encre-terracotta-automatisation-documents-banniere`     | haut, bas                    | `depot/originaux-galerie`                                                       |
| `veille-concurrentielle-847-sources-12-signaux-ia-banniere`                | haut, bas                    | `depot/originaux-galerie`                                                       |
| `audit-ia-analyse-processus-entreprise-consultant-banniere`                | gauche, droite               | dans `main` : `audit-ia-entreprise-prete-intelligence-artificielle-banniere`    |
| `audit-ia-evaluation-maturite-digitale-entreprise-banniere`                | gauche, droite               | dans `main` : `audit-ia-solutions-artisans-commercants-tpe-pme-eti-banniere`    |
| `catalogue-services-ia-b2b-consulting-formation-france-banniere` (cachée)  | gauche, droite               | dans `main` : `proposition-ia-pour-tous-artisans-tpe-pme-banniere`              |
| `methode-intervention-sur-mesure-objectifs-mesurables-banniere` (cachée)   | gauche, droite               | dans `main` : `proposition-solutions-ia-chaque-realite-5-secteurs-banniere`     |
| `audit-ia-cartographie-outils-existants-systeme-information-banniere`      | cadre seul, gauche et droite | dans `main` : `audit-ia-transformer-defis-opportunites-leviers-valeur-banniere` |
| `audit-ia-identification-gains-potentiels-automatisation-banniere`         | cadre seul, gauche et droite | dans `main` : `audit-ia-levier-croissance-mesurable-cartographie-roi-banniere`  |

L'ancien fichier redirigé `personnalisation-temps-reel-visiteurs-experience-unique-ia-banniere` est coupé aussi et n'est pas réparé. Il n'a plus de page.

⚠️ Les versions entières révèlent d'autres chiffres, à relire à la fusion de #4555 : « 80% des tâches automatisées » (recrutement), « ROI estimé : 34% » (CRM), « 98% des SLA respectés » (dispatch), « 78% objectif » (architecture). Seul le premier passe en « à retirer ».

## 9. Décisions pour le propriétaire

| #   | Question                                                                                                                                                                                       | Conseil                                                                            |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| D1  | Cacher les 20 images, ou d'abord corriger les 14 corrigeables ?                                                                                                                                | Cacher tout de suite, corriger ensuite, remettre en ligne au cas par cas           |
| D2  | Retirer aussi ces chiffres des pages de villes (19), Formations, Sites web et Presse ?                                                                                                         | Oui, sinon les mêmes promesses restent en ligne                                    |
| D3  | Étendre la règle aux gains de temps sans source (« 3 h → 20 min », « 30 secondes », « 60 min → 4 min ») ?                                                                                      | Même défaut, autre unité : à trancher. Ils sont dans le CSV, type « autre nombre » |
| D4  | Accepter la phrase « Image créée avec une intelligence artificielle », changer la charte, et dire pour chaque lot `banque-*` s'il est fait par IA ? Écrire aussi l'origine dans les fichiers ? | Oui pour la phrase et la charte ; les fichiers dans un second temps                |
| D5  | Remettre Bordeaux, Cannes et Le Havre dans la galerie ?                                                                                                                                        | Oui, leur image est corrigée                                                       |
| D6  | Les 2 images douteuses ?                                                                                                                                                                       | Garder « 100% relancés », retirer la veille des marchés publics                    |

La décision du 23/12 change le sort de 2 images remises en ligne la veille : `personnalisation-temps-reel-2847-…` et `recrutement-ia-8-semaines-…`.

## 10. Non vérifié

- Le site en ligne et la base de production : tout vient du dépôt.
- Les textes des fiches (titres, descriptions, `alt`) des images à retirer.
- L'exactitude des études McKinsey, PwC et BCG citées.
- La signature des étiquettes C2PA et la prise en compte de `digitalSourceType` par Google.
- Aucun test, build ni essai d'effacement lancé : « corrigeable » est un avis à l'œil.
- Les images refaites sur `revue/images-111` et `revue/images-115` n'ont pas été rouvertes.
