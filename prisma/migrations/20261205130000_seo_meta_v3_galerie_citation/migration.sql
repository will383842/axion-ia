-- SEO méta V3 : fiche galerie « citation intelligence artificielle » (FR seulement).
-- Titre (= H1 et <title> absolu), méta-description, légende et aperçu réseaux.
-- Source : seo-meta/F-V3.md §1.4. Portée : image_asset_translations, langue 'fr', UNE fiche.
-- Idempotente (UPDATE gardé par le slug). Aucun DELETE, aucune autre colonne touchée.
-- La scène « concession automobile » du corps (description) n'est pas dans cette migration :
-- elle appartient à la campagne G9-11 (entrée retirée de fiches-validees.json dans la même PR).
--
-- RETOUR ARRIÈRE : réécrire les anciennes valeurs relevées avant l'application (non versionnées ici).
UPDATE image_asset_translations
SET title = 'Citation IA en entreprise : la valeur, c’est l’impact',
    meta_title = 'Citation IA en entreprise : la valeur, c’est l’impact',
    og_title = 'Citation IA en entreprise : la valeur, c’est l’impact',
    meta_description = '« L’intelligence artificielle n’a de valeur que par l’impact qu’elle crée. » Une image-citation d’Axion-IA, à réutiliser avec crédit sous licence CC BY 4.0.',
    og_description = '« L’intelligence artificielle n’a de valeur que par l’impact qu’elle crée. » Une image-citation d’Axion-IA, à réutiliser avec crédit sous licence CC BY 4.0.',
    caption = 'Cette image publiée par Axion-IA reprend une phrase : l’intelligence artificielle n’a de valeur que par l’impact qu’elle crée. Elle sert à lancer la discussion sur ce que les outils d’IA changent vraiment au travail dans une entreprise. Réutilisable avec crédit, sous licence CC BY 4.0.',
    updated_at = now()
WHERE language_code = 'fr'
  AND slug = 'axion-ia-citation-intelligence-artificielle-valeur-impact-editorial';
