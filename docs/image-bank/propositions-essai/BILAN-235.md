# Bilan G9-11 : les 235 fiches d'images

Branche `galerie/g9-11-235`. Aucune écriture en base, aucun appel d'API payant. `fiches-validees.json` est prêt pour l'étape appliquer ; il n'a pas été exécuté.

## 1. Rassemblement

- 10 fiches L0 (`origin/galerie/g9-11-propositions-max`) + paquets 01 à 12 (20 fiches chacun, 5 pour le paquet 12) = **235 fiches, 235 slugs distincts**.
- Les 235 fiches portent `statut: validee`. Les `apercu.md` de chaque dossier sont conservés.
- 12 slugs (11 du paquet 02, 1 du paquet 04) ont été renommés par la migration G9-3 : leur fichier image garde l'ancien slug (`RENOMMAGES_SLUG`, `src/lib/galerie/redirections-g9-3.ts`).

## 2. Contrôle sur l'ensemble

- `controlerFiche` (version de `main`, avec les niveaux de défaut L0d) sur les 235 : **0 manquement bloquant**, avant et après les corrections.
- `controlerUnicite` de chaque fiche contre les 234 autres : **22 manquements au départ** (ouvertures de gabarit entre paquets, 4 questions de FAQ en double), **0 à la fin**.
- Questions de FAQ quasi identiques sur plus de 2 fiches : 4 groupes trouvés (« Que reçoit-on à la fin ? », « Que préparer dans une agence avant cette journée ? », « Faut-il changer de logiciel d'agence ? », « Faut-il changer le logiciel de caisse ? »), réécrits ; **0 restant** (similarité de mots ≥ 0,6).
- Doublons exacts de titre, metaTitle, metaDescription, ogTitle, ogDescription, aiSummary, caption, alt : **0**. Deux `keywordsPrimary` et deux `embedTitle` en double ont été différenciés.
- Aucun montant en euros, « généré par IA » ni « cabinet » ; Grenoble n'apparaît que dans sa fiche. Les mots « prix » et « tarif » restent là où l'image parle de demandes de prix ou de vérifier ses tarifs (aucun prix d'Axion-IA).
- Les fiches sont réécrites sans changer de fond : seuls les textes qui se répétaient ont été touchés (23 fiches).

## 3. Relecture indépendante (images ouvertes)

34 fiches (au lieu de 30), tirées au sort dans les 15 lots (L0 et paquets 01 à 12), relues par quatre juges qui n'avaient pas rédigé les fiches.

| Verdict | Fiches |
| --- | --- |
| OK | 14 |
| Défaut mineur | 20 |
| **Défaut grave** | **0** |

- **Taux de défauts graves : 0 sur 34 (0 %)**, sous le seuil de 3 sur 30 : les autres fiches des paquets n'ont pas été relues une à une.
- Taux de défauts mineurs : 20 sur 34 (59 %). Natures : animation qui nomme un détail absent de l'image (« même bureau », « heptagone », « sablier en pierre »), promesse implicite dans une meta (« en y passant moins de soirées »), réponse de FAQ trop absolue (« Rien de confidentiel n'est exposé »), service non visible dans l'image (Journée IA), texte gravé de l'image passé sous silence.
- Corrigés dans les fiches : 16 champs entiers (alt, caption, metaDescription, réponses de FAQ) sur 13 fiches. **Non corrigés** : les reproches qui visaient une phrase de description précise ; ces textes sont jugés fidèles mais à relire à l'étape appliquer : `dirigeant-1to1-moins-stress-clarte-performance-photo-banniere`, `formation-ia-groupe-collaborateurs-salle-aprentissage-carre`, `hero-ville-toulon`, `paris-formation-ia-haussmann`, `reunion-1-heure-compte-rendu-4-minutes`, `cas-concret-emails-80-pourcent`, `cas-concret-veille-concurrentielle-digest`, `hero-ville-poitiers` (description), `hero-ville-saint-chamond` (description) et `automatisation-ia-triangle` (FAQ).
- Les fiches ne reprennent aucune promesse de l'image ; elles nomment parfois un texte qu'elles n'ont pas à répéter.

## 4. Images à défaut GRAVE

Définition de la PR 2775 : `promesse-garantie`, `chiffres-sans-source`, `marque-tiers`, `image-coupee`, plus `fausse-equipe` demandé ici. Les 207 images qui ne sont pas dans la liste noindex ont été relues par six juges ; les 28 déjà dans la liste ont été relues en passant pour 7 d'entre elles (motifs confirmés).

- Absentes de la liste noindex de la PR 2775 : **81** ci-dessous.
- Déjà dans la liste noindex (28 des 235) : voir le point 5.
- Cas douteux, indiqués « (douteux) » : à trancher par Will.

### 4.1 Absentes de la liste noindex (à ajouter)

| Slug | Motif | Texte gravé ou constat |
| --- | --- | --- |
| `axion-ia-5-heures-saisie-supprimees-gain-temps-entreprise-ia-banniere` | chiffres-sans-source (douteux) | « 5 heures de saisie. Supprimées. » |
| `axion-ia-analyse-contrat-clauses-risque-68-pages-2-minutes-ia-banniere` | image-coupee + chiffres-sans-source | bas coupé (bouton tronqué sous « En 2 minutes. ») ; « 68 pages. Les 3 clauses à risque. En 2 minutes. » |
| `axion-ia-audit-ia-une-journee-mois-gagnes-switch-on-carre` | promesse-garantie (douteux) | « 1 JOURNÉE DES MOIS GAGNÉS », « Des résultats visibles dès le premier jour » |
| `axion-ia-audit-ia-votre-avance-concurrents-benchmark-carre` | promesse-garantie | « AUCUN RISQUE. QUE DES GAINS. », « PERFORMANCE MAXIMISÉE » |
| `axion-ia-cas-concret-80-pourcent-flux-sans-intervention-carre` | chiffres-sans-source | « Vous — 20% », « Auto — 80% » |
| `axion-ia-cas-concret-classement-automatique-documents-carre` | marque-tiers + chiffres-sans-source | logos Google Drive, WhatsApp, Word ; « Recherche: 23 min », « Trouvé — 3 secondes » |
| `axion-ia-cas-concret-comptes-rendus-reunions-automatiques-sans-effort-carre` | chiffres-sans-source (douteux) | « Généré en 4 minutes après la fin » |
| `axion-ia-cas-concret-impayes-relance-clients-automatique-argent-recupere-carre` | chiffres-sans-source | « Après: délai paiement -40% » |
| `axion-ia-cas-concret-onboarding-client-automatique-post-signature-carre` | chiffres-sans-source (douteux) | « Avec: 8 secondes · confiance immédiate » |
| `axion-ia-cas-concret-rapport-hebdomadaire-automatique-carre` | chiffres-sans-source | faux rapport : « CA 1,25 M€ +12,4% vs S20 », « Marge 18,7% » |
| `axion-ia-cas-concret-score-sante-client-alerte-retention-carre` | chiffres-sans-source | « Client perdu · 8 400€/an », « Commandes: -67% » |
| `axion-ia-cas-concret-soirees-admin-devis-factures-automatiques-pme-carre` | chiffres-sans-source (douteux) | « Devis 30 sec » |
| `axion-ia-cas-concret-tresorerie-previsionnelle-automatique-carre` | chiffres-sans-source + promesse-garantie (douteux) | « Solde estimé : -12 400 € », « Zéro saisie. Zéro surprise. » |
| `axion-ia-cas-concret-veille-concurrentielle-digest-quotidien-alertes-marche-carre` | chiffres-sans-source + marque-tiers | 847 sources, « 0 heure passée », 15 %, total incohérent (234+89+45+12+3+1 = 384), logo LinkedIn |
| `axion-ia-cerveau-ia-analyse-donnees-60-min-a-4-min-carre` | chiffres-sans-source | « 60 min → 4 min » |
| `axion-ia-commande-fournisseur-45min-a-0min-automatique-boulangerie-carre` | chiffres-sans-source | « 45 min » → « 0 min la commande part toute seule » |
| `axion-ia-commande-fournisseur-5-etapes-ventes-stock-boulangerie-carre` | chiffres-sans-source | « Avant : 45 min… Après : 0 min » |
| `axion-ia-crm-scoring-contacts-action-automatique-bon-moment-banniere` | image-coupee | bas de l'image tronqué (« PROCHAINE ACTION RECOMMANDÉE ») ; chiffres de maquette « 12,847 contacts » |
| `axion-ia-devis-automatise-30-secondes-envoi-gain-temps-banniere` | chiffres-sans-source | « 30 minutes » puis « 30 secondes. Le devis est parti. » présenté comme réel |
| `axion-ia-devis-envoye-28-secondes-avant-raccrochage-client-affiche` | chiffres-sans-source | « Devis envoyé — 0:28 secondes » |
| `axion-ia-dirigeant-1to1-15h-liberees-35-efficacite-25-productivite-infographie` | chiffres-sans-source + fausse-equipe | « +15H », « +35% », « -20% de coûts » sourcés « ÉTUDES INTERNES & CAS CLIENTS AXION-IA » ; « VOTRE EXPERT AXION-IA » sur une photo |
| `axion-ia-dirigeant-1to1-moins-stress-clarte-performance-photo-banniere` | promesse-garantie (modéré) | « Résultats durables », « 1 journée pour changer votre quotidien » |
| `axion-ia-dirigeant-1to1-ouvrir-ralentit-entreprise-12h-semaine-photo-banniere` | chiffres-sans-source | « + 12h /semaine », « ERREURS RÉDUITES -92% » |
| `axion-ia-dirigeant-1to1-reprendre-controle-journee-avant-apres-photo-banniere` | promesse-garantie (modéré) + image-coupee | « UN AVANT / APRÈS QUI CHANGE TOUT », « PERFORMANCE DURABLE » ; mot coupé au bord gauche ; compteurs « 342 mails » fantaisistes |
| `axion-ia-dispatch-interventions-carte-technicien-bon-endroit-ia-banniere` | image-coupee | cartes techniciens coupées, bandeau « JOURNAL AUTO-DISPATCH » tronqué |
| `axion-ia-equipe-ia-service-humain-12-personnes-photo-groupe` | fausse-equipe | photo de 12 personnes devant le logo Axion-IA, équipe inventée présentée comme réelle |
| `axion-ia-flux-facturation-ia-zero-saisie-manuelle-infographie` | promesse-garantie (douteux) | « Zéro saisie manuelle », contredit par « Validation 1 clic dirigeant » |
| `axion-ia-formation-ia-benefices-premier-jour-formateur-photo-carre` | promesse-garantie | « impact mesurable dès le premier jour », « transformez vos résultats dès demain » |
| `axion-ia-generation-contenu-6-formats-4-minutes-brief-ia-infographie` | chiffres-sans-source + marque-tiers | « TEMPS TOTAL 4 min 12 sec » ; logos WordPress, LinkedIn, X, YouTube, Canva |
| `axion-ia-gestion-factures-comptabilite-capture-extraction-validation-ia-banniere` | image-coupee + chiffres-sans-source | logo Axion-IA rogné (seul « .com » visible) ; faux écran « Acme Corporation », « Total Amount $2,45M » |
| `axion-ia-gestion-stocks-prevision-j45-commandes-automatiques-ia-infographie` | chiffres-sans-source (douteux) | « Valeur totale stock 2,48 M€ », « Confiance de la prévision : 87% », fournisseurs inventés |
| `axion-ia-graphique-adoption-ia-72-pourcent-2024-mckinsey-dataviz` | chiffres-sans-source + marque-tiers | « McKinsey – The State of AI 2024 », PwC 2024, BCG 2023 ; série 2017-2023 et projections (« ≈ 80 % en 2025 », « ROI en 1 à 2 ans ») présentées comme réelles ; courbe incohérente avec l'étiquette 72 % |
| `axion-ia-graphique-ia-imperatif-performance-fosse-concurrentiel-dataviz` | marque-tiers + chiffres-sans-source | sources McKinsey, PwC, BCG ; « 72% », « ROI rapide 1 à 2 ans » |
| `axion-ia-hero-ville-lille-consultant-ia-formation-pme` | promesse-garantie | « 100% GAGNANT » |
| `axion-ia-hero-ville-lyon-consultant-ia-formation-pme` | promesse-garantie | « 100% GAGNANT » |
| `axion-ia-hero-ville-marseille-consultant-ia-formation-pme` | promesse-garantie | « 100% GAGNANT » |
| `axion-ia-hero-ville-montpellier-consultant-ia-formation-pme` | promesse-garantie | « 100% GAGNANT » |
| `axion-ia-hero-ville-nantes-consultant-ia-formation-pme` | promesse-garantie | « 100% GAGNANT » |
| `axion-ia-hero-ville-nice-consultant-ia-formation-pme` | promesse-garantie | « 100% GAGNANT » |
| `axion-ia-hero-ville-paris-consultant-ia-formation-pme` | promesse-garantie | « 100% GAGNANT » |
| `axion-ia-hero-ville-reims-consultant-ia-formation-pme` | promesse-garantie | « 100% GAGNANT » |
| `axion-ia-hero-ville-rennes-consultant-ia-formation-pme` | promesse-garantie | « 100% GAGNANT » |
| `axion-ia-hero-ville-romans-sur-isere-consultant-ia-pme` | promesse-garantie | « 100% GAGNANT » |
| `axion-ia-hero-ville-saint-etienne-consultant-ia-formation-pme` | promesse-garantie | « 100% GAGNANT » |
| `axion-ia-hero-ville-saint-marcellin-consultant-ia-pme` | promesse-garantie | « 100% GAGNANT » |
| `axion-ia-hero-ville-strasbourg-consultant-ia-formation-pme` | promesse-garantie | « 100% GAGNANT » |
| `axion-ia-hero-ville-toulon-consultant-ia-formation-pme` | promesse-garantie | « 100% GAGNANT » |
| `axion-ia-hero-ville-villeurbanne-consultant-ia-formation-pme` | promesse-garantie | « 100% GAGNANT » |
| `axion-ia-marches-publics-score-opportunites-dossier-prepare-ia-banniere` | chiffres-sans-source + fausse-equipe | « 47,000 sources », « ROI moyen 380% », « Taux de succès +43% » ; clients cités (Mairie de Lyon, CHU de Bordeaux, Région PACA) ; « Aucun appel d'offres manqué » |
| `axion-ia-meilleur-candidat-etoile-or-parmi-200-cv-3-min-banniere` | chiffres-sans-source (douteux) | « Parmi 200. En 3 minutes. » |
| `axion-ia-methode-intervention-sur-mesure-objectifs-mesurables-banniere` | image-coupee | texte tronqué aux bords gauche et droit, logo coupé |
| `axion-ia-onboarding-rh-j-5-j90-90-pourcent-automatise-collaborateur-banniere` | chiffres-sans-source | « 90% automatisé » |
| `axion-ia-optimisation-vente-viande-boucherie-flux-ia-carre` | chiffres-sans-source | « Avant: 300€ de pertes/semaine », « Après: moins de 50€ » |
| `axion-ia-paris-consultante-tour-eiffel-performance-28-pourcent-banniere` | chiffres-sans-source | « Performance commerciale +28% », « Satisfaction client 4,8/5 » |
| `axion-ia-paris-ia-reussite-entreprise-sacre-coeur-banniere` | chiffres-sans-source | « Des cas concrets à Paris : E-commerce +27% de conversion… » |
| `axion-ia-personnalisation-temps-reel-2847-visiteurs-experience-unique-ia-banniere` | chiffres-sans-source + image-coupee | « TAUX CONVERSION +34% », « € 1,287,643 » ; haut et bas coupés |
| `axion-ia-photo-atelier-ia-groupe-collaborateurs-ordinateurs-ecrans` | marque-tiers | écran projeté « Découvrir Claude : l'IA d'Anthropic », logo Claude |
| `axion-ia-photo-celebration-formation-ia-reussie-equipe-satisfaite` | chiffres-sans-source | « GAIN CONCRET : -65% de temps de traitement, +40 %… » |
| `axion-ia-photo-formateur-ia-presentation-tableau-equipe-entreprise` | chiffres-sans-source | « GAIN DE TEMPS : JUSQU'À 80% » |
| `axion-ia-pipeline-lead-ia-zero-intervention-humaine-7-etapes-banniere` | chiffres-sans-source + promesse-garantie | « Avant : 45 min/lead… Après : 0 min/lead », « Zéro intervention humaine » |
| `axion-ia-pipeline-marketing-lead-qualifie-scoring-crm-ia-banniere` | chiffres-sans-source | « Avant : 45 min/lead… Après : 0 min » |
| `axion-ia-prevision-tresorerie-90-jours-zero-saisie-zero-surprise-banniere` | chiffres-sans-source (douteux) | « TRÉSORERIE ACTUELLE 52 430 € », « CONFIANCE DU MODÈLE 78 % » (maquette datée) |
| `axion-ia-proposition-globe-4-services-formations-audit-implementations-carre` | chiffres-sans-source (douteux) | « GAIN DE PRODUCTIVITÉ +45% » sur l'écran |
| `axion-ia-rapport-performance-hebdomadaire-automatique-lundi-matin-banniere` | chiffres-sans-source (douteux) | « 2,43 M€ +12,7% », « Objectifs atteints 92% » sur une maquette non signalée comme illustration |
| `axion-ia-recrutement-ia-8-semaines-a-3-semaines-80-pourcent-automatise-banniere` | image-coupee | cadre du bas tronqué ; « 8 semaines → 3 semaines », « 80 % » annoncés par le slug |
| `axion-ia-reduction-dechets-viande-300-a-47-euros-reassort-ia-carre` | chiffres-sans-source | « 300 € de viande jetée chaque semaine » / « 47 € après automatisation du réassort » |
| `axion-ia-relance-clients-nuit-virement-3200-euros-ia-carre` | chiffres-sans-source | « Virement reçu 3 200 € », « Vous dormiez. L'IA relançait. » |
| `axion-ia-relance-clients-zero-manuel-100-pourcent-automatique-carre` | promesse-garantie (douteux) | « 100% de vos clients relancés automatiquement », « 0 relances faites cette année » |
| `axion-ia-reporting-executif-ca-1248000-euros-marge-leads-ia-banniere` | chiffres-sans-source | « CA SEMAINE 1,248,000 € », « Marge brute 32,6% », « Satisfaction 4,6 / 5 » |
| `axion-ia-reunion-1-heure-compte-rendu-4-minutes-ia-sablier-banniere` | chiffres-sans-source | « 4 minutes de compte-rendu » délai promis sans source |
| `axion-ia-selection-cv-200-candidatures-3-minutes-entonnoir-ia-banniere` | chiffres-sans-source | « 200 CVs → 3 min » |
| `axion-ia-support-client-reclamation-reponse-ia-34-secondes-affiche` | chiffres-sans-source | « Temps total sur écran 34 secondes » |
| `axion-ia-tableau-bord-boucherie-zero-invendu-zero-rupture-zero-calcul-carre` | promesse-garantie + marque-tiers | « Zéro invendu. Zéro rupture. Zéro calcul. » ; balance « BIZERBA » |
| `axion-ia-tampon-validation-encre-terracotta-automatisation-documents-banniere` | image-coupee | logo coupé en haut à gauche (seul « .com » lisible) |
| `axion-ia-traitement-courrier-intelligent-ia-3h-a-20min-affiche` | chiffres-sans-source | « 3h → 20 min » |
| `axion-ia-traitement-reclamations-312-semaine-4-minutes-ia-banniere` | chiffres-sans-source | « 312 réclamations/semaine. Traitées en moyenne en 4 minutes. » |
| `axion-ia-transcription-reunion-microphone-60min-a-5min-ia-banniere` | chiffres-sans-source | « 60 min → 5 min » |
| `axion-ia-tri-emails-847-recus-1-compte-ia-carre` | chiffres-sans-source (douteux) | « 847 reçus. 1 compte. » |
| `axion-ia-tri-emails-inbox-3h-a-20min-entonnoir-ia-banniere` | chiffres-sans-source | « 3h → 20 min » |
| `axion-ia-veille-concurrentielle-847-sources-12-signaux-ia-banniere` | image-coupee + chiffres-sans-source | image rognée en haut et en bas ; concurrents inventés (TechNova, DataSphere…), « Levée de fonds de 15M€ » |
| `axion-ia-veille-marches-publics-47000-sources-opportunites-ia-banniere` | chiffres-sans-source + promesse-garantie | « 47,000 sources », « Estimation de succès 94% », « Aucun appel d'offres manqué » ; sigle BOAMP |

### 4.2 Confirmées, déjà dans la liste noindex (7)

| Slug | Motif | Texte gravé ou constat |
| --- | --- | --- |
| `axion-ia-architecture-groupe-international-consolidation-financiere-rh-banniere` | image-coupee + chiffres-sans-source | image coupée en haut et en bas ; « Paie 34 salariés », « 278 salariés / 4 pays », « TVA FR déclarée automatiquement » ; organismes tiers (Finanzamt, eSocial) |
| `axion-ia-audit-entreprise-metro-gagner-temps-reduire-couts-affiche` | promesse-garantie | « GAINS MESURABLES ASSURÉS » |
| `axion-ia-audit-ia-plus-valeur-moins-perte-performances-decuplees-carre` | promesse-garantie | « 100% GAGNANT », « ZÉRO RISQUE. QUE DES GAINS. », « RENTABILITÉ ASSURÉE » |
| `axion-ia-audit-ia-vous-gagnez-temps-argent-zero-perte-100-gain-carre` | promesse-garantie | « UN ROI GARANTI, À CHAQUE ACTION », « ZÉRO PERTE. 100% GAIN » |
| `axion-ia-automatisation-ia-triangle-temps-couts-resultats-100-gagnant-carre` | promesse-garantie | « 100% GAGNANT », « Maximisez vos résultats » |
| `axion-ia-cas-concret-emails-80-pourcent-traites-auto-carre` | chiffres-sans-source | « 80% traités auto », « Réponse en 2 minutes », « 2h récupérées/jour », « 0 question sans réponse » |
| `axion-ia-cas-concret-leads-reponse-4-minutes-conversion-carre` | chiffres-sans-source | « Réponse 4 min », conversion 12 % contre 34 %, « Sans IA / Avec Axion-IA » |

## 5. Liste noindex de la PR 2775 : les 28 slugs présents dans les 235

- `axion-ia-architecture-groupe-international-consolidation-financiere-rh-banniere` (image-coupee)
- `axion-ia-audit-entreprise-metro-gagner-temps-reduire-couts-affiche` (promesse-garantie)
- `axion-ia-audit-ia-analyse-processus-entreprise-consultant-banniere` (image-coupee)
- `axion-ia-audit-ia-choix-rentable-benefices-immediats-roi-garanti-carre` (promesse-garantie)
- `axion-ia-audit-ia-evaluation-maturite-digitale-entreprise-banniere` (image-coupee)
- `axion-ia-audit-ia-plus-valeur-moins-perte-performances-decuplees-carre` (promesse-garantie)
- `axion-ia-audit-ia-vous-gagnez-temps-argent-zero-perte-100-gain-carre` (promesse-garantie)
- `axion-ia-automatisation-ia-avant-apres-tableau-bord-45-pourcent-photo-carre` (chiffres-sans-source)
- `axion-ia-automatisation-ia-performance-86-pourcent-gain-temps-couts-carre` (chiffres-sans-source)
- `axion-ia-automatisation-ia-triangle-temps-couts-resultats-100-gagnant-carre` (promesse-garantie)
- `axion-ia-boite-mail-liberte-automatisation-emails-ia-affiche` (marque-tiers)
- `axion-ia-cas-concret-appel-offres-2h-au-lieu-2-semaines-carre` (chiffres-sans-source)
- `axion-ia-cas-concret-chatbot-service-client-24h-carre` (chiffres-sans-source)
- `axion-ia-cas-concret-contenu-1-idee-5-posts-carre` (chiffres-sans-source)
- `axion-ia-cas-concret-emails-80-pourcent-traites-auto-carre` (chiffres-sans-source)
- `axion-ia-cas-concret-leads-reponse-4-minutes-conversion-carre` (chiffres-sans-source)
- `axion-ia-cas-concret-saisie-commandes-unique-zero-erreur-carre` (promesse-garantie)
- `axion-ia-catalogue-services-ia-b2b-consulting-formation-france-banniere` (image-coupee)
- `axion-ia-crm-boutique-12-clients-absents-34-pourcent-retour-relance-carre` (chiffres-sans-source)
- `axion-ia-equipe-experts-ia-accompagnement-360-transformation-digitale-carre` (chiffres-sans-source)
- `axion-ia-formation-equipe-ia-40-pourcent-productivite-100-mesure-carre` (chiffres-sans-source)
- `axion-ia-gain-productivite-45-pourcent-bureau-implementation-ia-banniere` (chiffres-sans-source)
- `axion-ia-gestion-stocks-boucherie-zero-rupture-zero-surstock-ia-carre` (promesse-garantie)
- `axion-ia-graphique-performance-ia-kpi-20-60-pourcent-dataviz` (chiffres-sans-source)
- `axion-ia-hero-ville-bordeaux-consultant-ia-formation-pme` (promesse-garantie)
- `axion-ia-hero-ville-cannes-consultant-ia-formation-pme` (promesse-garantie)
- `axion-ia-hero-ville-grenoble-consultant-ia-formation-pme` (promesse-garantie)
- `axion-ia-hero-ville-le-havre-consultant-ia-formation-pme` (promesse-garantie)

Six slugs de la liste n'appartiennent pas aux 235.

## 6. Anomalies relevées en passant

- Plusieurs images sont quasi identiques et ne correspondent pas à leur slug : `audit-ia-synthese-executive-roi-priorites-implementation` et `audit-ia-methode-5-etapes-analyse-roi-recommandations-infographie` ; `audit-ia-tableau-bord-kpi-avant-apres-transformation-carre` (loupe du « chaos-ordre ») ; `audit-ia-schema-bilan-forces-faiblesses-opportunites-carre` et `audit-processus-automatiser-temps-couts-productivite-infographie` ; `audit-ia-levier-croissance-mesurable-cartographie-roi-banniere` et `audit-ia-identification-gains-potentiels-automatisation-banniere` ; `graphique-roi-implementation-ia-pme-courbe-croissance` et `graphique-processus-5-etapes-timeline-infographie` ; `resultats-clients-temoignages-cas-concrets-pme-carre` (sans témoignage) ; `formation-ia-entreprises-vue-isometrique-participants-carre`. Une fiche écrite sur une image qui n'est pas celle du slug décrit ce qu'on voit, pas ce que le slug annonce.
- Faute de rendu : `formation-ia-vous-gagnez-concretement-5-benefices-banniere` affiche « gardez₇ » (caractère parasite).
- `hero-ville-le-mans-consultant-ia-formation-pme` : livrées de sponsors floues sur une voiture de course, à trancher.

## 7. Étape appliquer

`fiches-validees.json` (235 entrées, triées par slug, champs `slug`, `lot`, `module`, `villeSlug`, `texteImage`, `fiche`) suit le format de `tableau.mjs` et de `appliquer.cjs`. Rien n'a été appliqué. Avant d'appliquer : les 12 slugs renommés (point 1) doivent exister sous leur nouveau nom en base (migration G9-3 appliquée), et les images du point 4.1 sont à masquer ou à régénérer.
