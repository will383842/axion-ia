# Audit GEO et SEO des pages d'offres (25/12/2026)

Périmètre : accueil, Journée IA, audit, formations, mise en place, coaching, sites web, interventions, tarifs, prix d'un audit IA, simulateurs, pages « pour », visibilité (hors pages par ville). 83 pages, **rendues une à une** par leur `page.tsx`, puis mesurées avant et après les correctifs. Tests : `tests/unit/refonte/geo-seo-offres/`.

## Méthode

1. Titre **servi** (suffixe « · Axion-IA.com » compris) de 45 à 62 caractères, description de 130 à 160, tous uniques.
2. Un seul h1.
3. « En bref » visible (`data-en-bref`), de 2 à 4 phrases tirées de la page.
4. JSON-LD : page avec `dateModified` et `speakable`, fil d'Ariane, Service ou Course, FAQPage identique au texte visible (chaque question et réponse du JSON-LD a été cherchée dans le texte rendu : aucun écart).
5. Images : alt utile, ou vide si l'image est un décor.
6. Liens vers les offres liées.

## Corrigé

- **Titres trop courts (4)** : fiches « équipes » et « automatisation », « tâches RH » (mise en place), visibilité entreprise.
- **Descriptions trop courtes (3)** : hub des formations, fiche « en pratique, après la Journée IA », marketing (mise en place).
- **« En bref » des fiches de formation (20)** : il collait l'accroche du catalogue à une phrase commune (« … ou à distance : Et si vos équipes… »), et deux fiches n'avaient que la phrase commune. Chaque fiche dit maintenant ce que l'équipe apprend, d'après ses propres situations. RH et séminaire, déjà propres, sont inchangés.
- **« En bref » d'une seule phrase (15)** : hub des formations, hub des sites web et ses 13 pages ; coupé en deux phrases, sans fait nouveau (limite existante de 20 mots tenue pour les sites web).
- **`speakable` (7 pages)** : listes par métier et par secteur, quatre pages de coaching, demande d'intervention. Les sélecteurs par défaut ne visaient pas « En bref » ; ils visent le titre et « En bref ».
- **Liens** : 8 fonctions (Journée IA, audit, formations), 9 briques (Journée IA, formations ; l'audit y était déjà), 2 listes de formations (Journée IA), 5 pages « pour » (formations, mise en place).
- **Date de mise à jour** portée au 25/12/2026 seulement là où « En bref » a été réécrit (hub et fiches de formation, sites web). RH et séminaire partagent cette date commune sans avoir changé.
- **Précision ajoutée après relecture** : `dateModified` n'a pas été avancée sur les pages où seul `speakable` a changé. Les champs « Toutes tailles » de la mise en place, que cet audit n'avait pas relevés, sont corrigés par la PR « public TPE et PME, bouton mobile des apporteurs, restes de relecture ».

## Non corrigé, et pourquoi

- **N1. /fr/formations/entreprise et /fr/formations/tarifs** : pas de dossier `_v2027`, donc hors périmètre. Titre de 73 caractères et description coupée pour la première ; description de 104 caractères, ni « En bref » ni JSON-LD repéré pour la seconde.
- **N2. /fr/simulateur** : tunnel en `noindex`. Description de 129 caractères écrite dans `page.tsx` (interdit) ; ni « En bref » ni JSON-LD, sans effet puisque la page n'est pas indexée.
- **N3. Descriptions coupées par « … »** (dans les bornes, mais phrase inachevée) : par technologie, coaching découverte, vision stratégique, dirigeants. Des tests existants (`tests/unit/refonte/prestations/interventions.spec.tsx` et `implementation-index.spec.tsx`) exigent les textes exacts de l'ancienne page : à réécrire avec ces tests.
- **N4. Design UX/UI** : la description annonce un délai de devis (« 48 h ») ; elle est dans `page.tsx`. À retirer.
- **N5. Trois pages « page blanche » des sites web** : leur Service s'appelle « Assistant IA : … » alors qu'elles décrivent une plateforme, un produit ou du design. Le nom vient du gabarit commun ; le bon type de service est à décider.
- **N6. Pas de nœud Service** sur les pages de coaching (seul /fr/un-a-un l'émet) ni sur /fr/tarifs (le Service de la Journée IA est émis par sa page) : règles existantes, gardées. Les listes par métier et par secteur émettent un Course par formation.
- **N7. /fr/audit/tpe-1-jour** : redirection permanente vers /fr/journee-ia, rien à contrôler.
- **N8. Ville du siège** : la carte de France partagée l'affiche (accueil, Journée IA, audit, coaching, sites web). Composant hors périmètre.
- **N10. Accueil** : pas de fil d'Ariane, normal pour la page racine.
- **N9. Bandeau final de la liste par secteur** : fond clair au-dessus de la scène de nuit, sombre sur la liste par métier. Défaut antérieur, dans la feuille de style (`public/refonte`), hors périmètre.

## Images

Aucune image sans attribut `alt`. Les images à contenu (scènes de l'accueil et de la Journée IA, portrait, pages « pour », devanture, site avec assistant) ont une description. Les autres sont des décors (scène de nuit, cartes illustrées), avec un `alt` vide voulu.

## Relevé page par page

« Corrigé » dit ce qui a changé ; « conforme » : rien à changer dans le périmètre autorisé. L'accueil et la Journée IA n'ont pas été touchés.

| Page                                                    | Titre | Description | h1  | En bref (phrases) | JSON-LD                            | Corrigé              | Non corrigé                                         |
| ------------------------------------------------------- | ----- | ----------- | --- | ----------------- | ---------------------------------- | -------------------- | --------------------------------------------------- |
| /fr                                                     | 52    | 139         | 1   | 4                 | WebPage, Service, FAQ              | conforme             | rien                                                |
| /fr/audit                                               | 58    | 150         | 1   | 2                 | WebPage, Fil, Service, FAQ         | conforme             | rien                                                |
| /fr/audit/cible                                         | 59    | 147         | 1   | 3                 | WebPage, Fil, Service, FAQ         | conforme             | rien                                                |
| /fr/audit/demande                                       | 51    | 148         | 1   | 3                 | WebPage, Fil, FAQ                  | conforme             | rien                                                |
| /fr/audit/strategique-pme                               | 58    | 157         | 1   | 3                 | WebPage, Fil, Service, FAQ         | conforme             | rien                                                |
| /fr/formations                                          | 59    | 146         | 1   | 2                 | WebPage, Fil, Service, Course, FAQ | description, En bref | rien                                                |
| /fr/formations/entreprise                               | 73    | 155         | 1   | absent            | WebPage, Fil, Service, FAQ         | rien                 | page hors `_v2027` (N1)                             |
| /fr/formations/ia-pour-bien-commencer                   | 47    | 149         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | En bref              | rien                                                |
| /fr/formations/ia-pour-bien-commencer-journee           | 60    | 147         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | description, En bref | rien                                                |
| /fr/formations/ia-pour-l-automatisation                 | 60    | 144         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | titre, En bref       | rien                                                |
| /fr/formations/ia-pour-l-hotellerie-restauration        | 49    | 141         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | En bref              | rien                                                |
| /fr/formations/ia-pour-l-immobilier                     | 59    | 142         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | En bref              | rien                                                |
| /fr/formations/ia-pour-l-industrie                      | 57    | 133         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | En bref              | rien                                                |
| /fr/formations/ia-pour-l-it                             | 49    | 132         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | En bref              | rien                                                |
| /fr/formations/ia-pour-la-banque-assurance              | 47    | 137         | 1   | 4                 | WebPage, Fil, Service, Course, FAQ | En bref              | rien                                                |
| /fr/formations/ia-pour-la-finance                       | 56    | 142         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | En bref              | rien                                                |
| /fr/formations/ia-pour-la-production                    | 59    | 147         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | En bref              | rien                                                |
| /fr/formations/ia-pour-la-relation-client               | 59    | 147         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | En bref              | rien                                                |
| /fr/formations/ia-pour-la-sante                         | 54    | 132         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | En bref              | rien                                                |
| /fr/formations/ia-pour-le-btp                           | 60    | 141         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | En bref              | rien                                                |
| /fr/formations/ia-pour-le-commerce                      | 53    | 144         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | En bref              | rien                                                |
| /fr/formations/ia-pour-le-juridique                     | 58    | 142         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | En bref              | rien                                                |
| /fr/formations/ia-pour-le-marketing                     | 58    | 140         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | En bref              | rien                                                |
| /fr/formations/ia-pour-le-transport-logistique          | 51    | 141         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | En bref              | rien                                                |
| /fr/formations/ia-pour-les-achats                       | 50    | 144         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | En bref              | rien                                                |
| /fr/formations/ia-pour-les-commerciaux                  | 56    | 146         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | En bref              | rien                                                |
| /fr/formations/ia-pour-les-equipes                      | 57    | 150         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | titre, En bref       | rien                                                |
| /fr/formations/ia-pour-les-rh                           | 60    | 149         | 1   | 3                 | WebPage, Fil, Service, Course, FAQ | conforme             | rien                                                |
| /fr/formations/metiers                                  | 54    | 154         | 1   | 3                 | WebPage, Fil, Course, FAQ          | speakable, liens     | rien                                                |
| /fr/formations/secteurs                                 | 53    | 144         | 1   | 3                 | WebPage, Fil, Course, FAQ          | speakable, liens     | rien                                                |
| /fr/formations/seminaire-ia-toute-l-entreprise-1j       | 58    | 137         | 1   | 2                 | WebPage, Fil, Service, Course, FAQ | conforme             | rien                                                |
| /fr/formations/tarifs                                   | 53    | 104         | 1   | absent            | aucun                              | rien                 | page hors `_v2027` (N1)                             |
| /fr/implementation                                      | 54    | 149         | 1   | 2                 | WebPage, Fil, Service, FAQ         | conforme             | rien                                                |
| /fr/implementation/agents                               | 60    | 156         | 1   | 2                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/implementation/chatbot                              | 56    | 148         | 1   | 2                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/implementation/crm-erp                              | 58    | 152         | 1   | 2                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/implementation/documents                            | 59    | 154         | 1   | 2                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/implementation/ia-custom                            | 59    | 146         | 1   | 2                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/implementation/integrations                         | 60    | 154         | 1   | 2                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/implementation/no-code                              | 58    | 143         | 1   | 2                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/implementation/par-fonction                         | 56    | 147         | 1   | 2                 | WebPage, Fil                       | conforme             | rien                                                |
| /fr/implementation/par-fonction/administratif           | 52    | 152         | 1   | 2                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/implementation/par-fonction/communication-interne   | 51    | 140         | 1   | 2                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/implementation/par-fonction/donnees-pilotage        | 51    | 130         | 1   | 2                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/implementation/par-fonction/marketing-communication | 52    | 145         | 1   | 2                 | WebPage, Fil, Service, FAQ         | description, liens   | rien                                                |
| /fr/implementation/par-fonction/metier-production       | 49    | 131         | 1   | 2                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/implementation/par-fonction/ressources-humaines     | 50    | 143         | 1   | 2                 | WebPage, Fil, Service, FAQ         | titre, liens         | rien                                                |
| /fr/implementation/par-fonction/service-client          | 50    | 141         | 1   | 2                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/implementation/par-fonction/ventes-prospection      | 47    | 134         | 1   | 2                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/implementation/par-techno                           | 59    | 156         | 1   | 2                 | WebPage, Fil, FAQ                  | rien                 | description coupée (N3)                             |
| /fr/implementation/processus                            | 54    | 157         | 1   | 2                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/implementation/structuration                        | 55    | 141         | 1   | 2                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/interventions/coaching-decouverte                   | 60    | 157         | 1   | 3                 | WebPage, Fil, FAQ                  | speakable            | description coupée (N3), Service absent, voulu (N6) |
| /fr/interventions/demande                               | 57    | 145         | 1   | 3                 | WebPage, Fil, FAQ                  | speakable            | rien                                                |
| /fr/interventions/dirigeant-vision-strategique          | 52    | 155         | 1   | 4                 | WebPage, Fil, FAQ                  | speakable            | description coupée (N3), Service absent, voulu (N6) |
| /fr/interventions/dirigeants                            | 60    | 155         | 1   | 3                 | WebPage, Fil, FAQ                  | speakable            | description coupée (N3), Service absent, voulu (N6) |
| /fr/interventions/individuel                            | 58    | 145         | 1   | 3                 | WebPage, Fil, FAQ                  | speakable            | Service absent, voulu (N6)                          |
| /fr/journee-ia                                          | 59    | 155         | 1   | 3                 | WebPage, Fil, Service, FAQ         | conforme             | rien                                                |
| /fr/pour/administrations                                | 59    | 146         | 1   | 3                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/pour/associations                                   | 57    | 153         | 1   | 2                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/pour/federations                                    | 50    | 146         | 1   | 3                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/pour/pme                                            | 60    | 142         | 1   | 3                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/pour/tpe                                            | 53    | 151         | 1   | 2                 | WebPage, Fil, Service, FAQ         | liens                | rien                                                |
| /fr/prix-audit-ia                                       | 47    | 150         | 1   | 2                 | WebPage, Fil, Service, FAQ         | conforme             | rien                                                |
| /fr/roi                                                 | 59    | 147         | 1   | 2                 | WebPage, Fil, FAQ                  | conforme             | rien                                                |
| /fr/simulateur                                          | 54    | 129         | 1   | absent            | aucun                              | rien                 | N2                                                  |
| /fr/sites-web-augmentes                                 | 57    | 155         | 1   | 2                 | WebPage, Fil, Service, FAQ         | En bref              | rien                                                |
| /fr/sites-web-augmentes/chatbot-rag                     | 57    | 149         | 1   | 2                 | WebPage, Fil, Service, FAQ         | En bref              | rien                                                |
| /fr/sites-web-augmentes/creer-saas-ia                   | 54    | 154         | 1   | 2                 | WebPage, Fil, Service, FAQ         | En bref              | N5                                                  |
| /fr/sites-web-augmentes/magento                         | 54    | 145         | 1   | 2                 | WebPage, Fil, Service, FAQ         | En bref              | rien                                                |
| /fr/sites-web-augmentes/personnalisation                | 60    | 149         | 1   | 2                 | WebPage, Fil, Service, FAQ         | En bref              | rien                                                |
| /fr/sites-web-augmentes/plateforme-native               | 58    | 157         | 1   | 2                 | WebPage, Fil, Service, FAQ         | En bref              | N5                                                  |
| /fr/sites-web-augmentes/prestashop                      | 52    | 151         | 1   | 2                 | WebPage, Fil, Service, FAQ         | En bref              | rien                                                |
| /fr/sites-web-augmentes/recherche-semantique            | 58    | 149         | 1   | 2                 | WebPage, Fil, Service, FAQ         | En bref              | rien                                                |
| /fr/sites-web-augmentes/recommandation                  | 50    | 156         | 1   | 2                 | WebPage, Fil, Service, FAQ         | En bref              | rien                                                |
| /fr/sites-web-augmentes/sans-refonte                    | 51    | 150         | 1   | 2                 | WebPage, Fil, Service, FAQ         | En bref              | rien                                                |
| /fr/sites-web-augmentes/shopify                         | 53    | 152         | 1   | 2                 | WebPage, Fil, Service, FAQ         | En bref              | rien                                                |
| /fr/sites-web-augmentes/ux-ui-product-design            | 55    | 152         | 1   | 2                 | WebPage, Fil, Service, FAQ         | En bref              | N4, N5                                              |
| /fr/sites-web-augmentes/woocommerce                     | 54    | 157         | 1   | 2                 | WebPage, Fil, Service, FAQ         | En bref              | rien                                                |
| /fr/sites-web-augmentes/wordpress                       | 57    | 150         | 1   | 2                 | WebPage, Fil, Service, FAQ         | En bref              | rien                                                |
| /fr/tarifs                                              | 60    | 146         | 1   | 2                 | WebPage, Fil, FAQ                  | conforme             | Service absent, voulu (N6)                          |
| /fr/un-a-un                                             | 58    | 152         | 1   | 3                 | WebPage, Fil, Service, FAQ         | conforme             | rien                                                |
| /fr/visibilite-entreprise                               | 57    | 130         | 1   | 3                 | WebPage, Fil, FAQ                  | titre                | rien                                                |
