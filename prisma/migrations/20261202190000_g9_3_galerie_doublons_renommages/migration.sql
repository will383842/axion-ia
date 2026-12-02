-- G9-3 (PR-2a) : galerie, dépublication des 53 doublons et correction de 12 slugs.
-- Contexte : 53 images de la galerie existent en double (même fichier, deux fiches). Les 301 vers la
-- fiche juste sont déjà en ligne (PR-1, #2711, src/lib/galerie/redirections-g9-3.ts). Cette migration
-- retire les doublons du sitemap et de la galerie, et corrige 12 slugs qui ne décrivaient pas l'image.
-- Décision de Will (02/12/2026) : 301 vers la fiche juste, AUCUNE URL en 404, rien supprimé.
-- Portée : table image_asset_translations, langue 'fr' seulement. Aucun DELETE, aucun deleted_at,
-- aucun is_active, aucune modification de image_assets (slug, file_path), aucun fichier touché.
-- Idempotente : bloc A gardé par is_published = true, bloc B par l'ancien slug et NOT EXISTS.
--
-- RETOUR ARRIÈRE (à la main, si besoin) :
--   A) UPDATE image_asset_translations SET is_published = true
--        WHERE language_code = 'fr' AND slug IN (<les 53 slugs source ci-dessous>);
--   B) pour chacune des 12 paires (ancien, nouveau) :
--        UPDATE image_asset_translations SET slug = '<ancien>'
--          WHERE language_code = 'fr' AND slug = '<nouveau>';
--   puis retirer les entrées de redirections-g9-3.ts (sinon les 301 contredisent le retour arrière).

-- Bloc A : dépublier les 53 traductions FR sources (doublons).
UPDATE image_asset_translations
SET is_published = false
WHERE language_code = 'fr'
  AND is_published = true
  AND slug IN (
  'axion-ia-accompagnement-personnalise-dirigeant-decisions-ia',
  'axion-ia-atelier-ia-equipe-commerciale-crm-automatisation-leads',
  'axion-ia-atelier-pratique-ia-equipe-exercices-mains-dans-la-masse',
  'axion-ia-audit-ia-entretien-dirigeant-recueil-besoins-analyse',
  'axion-ia-audit-ia-analyse-donnees-historiques-performance-entreprise',
  'axion-ia-audit-ia-diagnostic-numerique-pme-bilan-competences',
  'axion-ia-audit-ia-benchmark-secteur-positionnement-concurrentiel',
  'axion-ia-audit-ia-diagnostic-workflow-taches-repetitives-detection',
  'axion-ia-audit-ia-feuille-de-route-implementation-phases-etapes',
  'axion-ia-audit-ia-identification-risques-conformite-rgpd-ia',
  'axion-ia-audit-ia-paris-pme-startups-grands-comptes-diagnostic',
  'axion-ia-audit-ia-rapport-restitution-dirigeant-plan-action',
  'axion-ia-audit-ia-scoring-priorites-quick-wins-long-terme',
  'axion-ia-deploiement-ia-processus-metier-integration-systeme-existant',
  'axion-ia-implementation-automatisation-workflow-entreprise-schema',
  'axion-ia-automatisation-taches-repetitives-gain-productivite-pme',
  'axion-ia-connexion-outils-crm-erp-ia-automatisation-donnees',
  'axion-ia-bilan-coaching-dirigeant-ia-transformation-reussie-portrait',
  'axion-ia-formation-ia-cas-pratiques-metiers-secteurs-specifiques',
  'axion-ia-intervention-ia-formateur-tableau-blanc-schema-pedagogique',
  'axion-ia-coaching-1to1-ceo-vision-ia-feuille-route-individuelle',
  'axion-ia-coaching-1to1-collaborateur-formation-ia-individuelle',
  'axion-ia-conference-ia-dirigeants-pme-transformation-numerique',
  'axion-ia-consultant-ia-lyon-rhone-alpes-pme-formation-accompagnement',
  'axion-ia-consultant-ia-paris-ile-de-france-pme-transformation-digitale',
  'axion-ia-courbe-adoption-ia-collaborateurs-montee-competences',
  'axion-ia-courbe-productivite-avant-apres-automatisation-ia-entreprise',
  'axion-ia-formation-1to1-dirigeant-prompt-engineering-chatgpt',
  'axion-ia-seance-coaching-ia-dirigeant-objectifs-mesurables-resultats',
  'axion-ia-session-individuelle-dirigeant-prise-en-main-outils-ia',
  'axion-ia-session-individuelle-employe-maitrise-outils-ia-quotidien',
  'axion-ia-next-step-demarrer-projet-ia-entreprise-etapes-simples',
  'axion-ia-expertise-sectorielle-ia-industrie-commerce-services-france',
  'axion-ia-formation-une-journee-intelligence-artificielle-entreprises-pme',
  'axion-ia-formation-ia-entreprises-programme-catalogue-offre',
  'axion-ia-intervention-une-journee-ia-sur-site-entreprise-equipe',
  'axion-ia-formation-ia-certification-collaborateurs-validation-competences',
  'axion-ia-intervention-ia-entreprise-demi-journee-mise-en-pratique-immediate',
  'axion-ia-formation-ia-paris-equipe-entreprise-conseil-sur-mesure',
  'axion-ia-formation-prompt-engineering-equipe-pme-salle-informatique',
  'axion-ia-graphique-gain-temps-heures-economisees-semaine-ia',
  'axion-ia-graphique-reduction-couts-operationnels-ia-12-mois',
  'axion-ia-logo-icone-carre-sans-fond-500px-reseaux-sociaux',
  'axion-ia-logo-icone-carre-sans-fond-haute-definition',
  'axion-ia-logo-full-transparent-toutes-couleurs-fond-versatile',
  'axion-ia-implementation-ia-paris-business-district-bureaux-entreprise',
  'axion-ia-logo-blanc-transparent-500px-email-web-compact',
  'axion-ia-logo-plat-full-transparent-fond-neutre-presentation',
  'axion-ia-offre-complete-audit-formation-implementation-coaching-ia',
  'axion-ia-parcours-client-diagnostic-deploiement-suivi-ia-etapes',
  'axion-ia-personnalisation-temps-reel-visiteurs-experience-unique-ia-banniere',
  'axion-ia-prise-de-contact-decouverte-gratuite-30-min-visio',
  'axion-ia-proposition-valeur-5-piliers-services-ia-pme-entreprises'
  );

-- Bloc B : 12 renommages de slug (garde : le nouveau slug ne doit pas déjà exister en FR).
UPDATE image_asset_translations
SET slug = 'axion-ia-formation-ia-1-journee-gains-mesurables-carre'
WHERE language_code = 'fr'
  AND slug = 'axion-ia-audit-ia-restitution-equipe-plan-transformation-digitale-carre'
  AND NOT EXISTS (
    SELECT 1 FROM image_asset_translations t2
    WHERE t2.language_code = 'fr' AND t2.slug = 'axion-ia-formation-ia-1-journee-gains-mesurables-carre'
  );

UPDATE image_asset_translations
SET slug = 'axion-ia-cas-concret-chatbot-service-client-24h-carre'
WHERE language_code = 'fr'
  AND slug = 'axion-ia-cas-concret-approvisionnements-fournisseurs-ia-zero-rupture-carre'
  AND NOT EXISTS (
    SELECT 1 FROM image_asset_translations t2
    WHERE t2.language_code = 'fr' AND t2.slug = 'axion-ia-cas-concret-chatbot-service-client-24h-carre'
  );

UPDATE image_asset_translations
SET slug = 'axion-ia-cas-concret-leads-reponse-4-minutes-conversion-carre'
WHERE language_code = 'fr'
  AND slug = 'axion-ia-cas-concret-emails-inbox-zero-tri-automatique-priorites-ia-carre'
  AND NOT EXISTS (
    SELECT 1 FROM image_asset_translations t2
    WHERE t2.language_code = 'fr' AND t2.slug = 'axion-ia-cas-concret-leads-reponse-4-minutes-conversion-carre'
  );

UPDATE image_asset_translations
SET slug = 'axion-ia-cas-concret-tresorerie-previsionnelle-automatique-carre'
WHERE language_code = 'fr'
  AND slug = 'axion-ia-cas-concret-recrutement-cv-tri-automatique-candidats-ia-carre'
  AND NOT EXISTS (
    SELECT 1 FROM image_asset_translations t2
    WHERE t2.language_code = 'fr' AND t2.slug = 'axion-ia-cas-concret-tresorerie-previsionnelle-automatique-carre'
  );

UPDATE image_asset_translations
SET slug = 'axion-ia-cas-concret-saisie-commandes-unique-zero-erreur-carre'
WHERE language_code = 'fr'
  AND slug = 'axion-ia-cas-concret-traitement-reclamations-clients-ia-rapid-resolution-carre'
  AND NOT EXISTS (
    SELECT 1 FROM image_asset_translations t2
    WHERE t2.language_code = 'fr' AND t2.slug = 'axion-ia-cas-concret-saisie-commandes-unique-zero-erreur-carre'
  );

UPDATE image_asset_translations
SET slug = 'axion-ia-cas-concret-score-sante-client-alerte-retention-carre'
WHERE language_code = 'fr'
  AND slug = 'axion-ia-cas-concret-veille-concurrentielle-ia-signaux-marche-carre'
  AND NOT EXISTS (
    SELECT 1 FROM image_asset_translations t2
    WHERE t2.language_code = 'fr' AND t2.slug = 'axion-ia-cas-concret-score-sante-client-alerte-retention-carre'
  );

UPDATE image_asset_translations
SET slug = 'axion-ia-cas-concret-appel-offres-2h-au-lieu-2-semaines-carre'
WHERE language_code = 'fr'
  AND slug = 'axion-ia-cas-concret-pipeline-commercial-leads-qualifies-crm-ia-carre'
  AND NOT EXISTS (
    SELECT 1 FROM image_asset_translations t2
    WHERE t2.language_code = 'fr' AND t2.slug = 'axion-ia-cas-concret-appel-offres-2h-au-lieu-2-semaines-carre'
  );

UPDATE image_asset_translations
SET slug = 'axion-ia-cas-concret-emails-80-pourcent-traites-auto-carre'
WHERE language_code = 'fr'
  AND slug = 'axion-ia-cas-concret-facturation-automatique-zero-saisie-manuelle-carre'
  AND NOT EXISTS (
    SELECT 1 FROM image_asset_translations t2
    WHERE t2.language_code = 'fr' AND t2.slug = 'axion-ia-cas-concret-emails-80-pourcent-traites-auto-carre'
  );

UPDATE image_asset_translations
SET slug = 'axion-ia-cas-concret-contenu-1-idee-5-posts-carre'
WHERE language_code = 'fr'
  AND slug = 'axion-ia-cas-concret-reporting-performance-hebdomadaire-automatique-carre'
  AND NOT EXISTS (
    SELECT 1 FROM image_asset_translations t2
    WHERE t2.language_code = 'fr' AND t2.slug = 'axion-ia-cas-concret-contenu-1-idee-5-posts-carre'
  );

UPDATE image_asset_translations
SET slug = 'axion-ia-cas-concret-80-pourcent-flux-sans-intervention-carre'
WHERE language_code = 'fr'
  AND slug = 'axion-ia-cas-concret-support-client-reponses-automatiques-ia-carre'
  AND NOT EXISTS (
    SELECT 1 FROM image_asset_translations t2
    WHERE t2.language_code = 'fr' AND t2.slug = 'axion-ia-cas-concret-80-pourcent-flux-sans-intervention-carre'
  );

UPDATE image_asset_translations
SET slug = 'axion-ia-cas-concret-rapport-hebdomadaire-automatique-carre'
WHERE language_code = 'fr'
  AND slug = 'axion-ia-cas-concret-onboarding-rh-collaborateur-parcours-automatise-carre'
  AND NOT EXISTS (
    SELECT 1 FROM image_asset_translations t2
    WHERE t2.language_code = 'fr' AND t2.slug = 'axion-ia-cas-concret-rapport-hebdomadaire-automatique-carre'
  );

UPDATE image_asset_translations
SET slug = 'axion-ia-cas-concret-classement-automatique-documents-carre'
WHERE language_code = 'fr'
  AND slug = 'axion-ia-cas-concret-gestion-stocks-prevision-commandes-automatiques-carre'
  AND NOT EXISTS (
    SELECT 1 FROM image_asset_translations t2
    WHERE t2.language_code = 'fr' AND t2.slug = 'axion-ia-cas-concret-classement-automatique-documents-carre'
  );

