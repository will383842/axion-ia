# Recette à l'écran : pages publiques (24/12/2026)

> **ATTENTION : le site EN LIGNE n'a pas pu être contrôlé.** Le réseau de cette session refuse l'accès à `axion-ia.com` (403, hôte non autorisé). Tout ce qui suit a été mesuré sur **le même code compilé en local** (`origin/main`, commit `29ab81cb2`), comme pour les recettes « avis » et « divers » du matin.

## Ce que ce contrôle prouve, et ce qu'il ne prouve pas

- **Prouvé** : la mise en page et les textes écrits dans le code, à ce commit.
- **Non prouvé** : ce que sert la production. Je ne sais pas quel commit est en ligne, ni si les codes HTTP y sont les mêmes (cache, Cloudflare, réglages).
- **Contenus de la base** : les offres d'emploi et les communiqués viennent des fichiers du dépôt, et la production peut avoir été corrigée depuis la console. Les avis, l'actualité, le rendez-vous et les créneaux sont **fictifs**. La galerie est vide ici.
- Requêtes du navigateur vers l'extérieur bloquées : aucune n'a été tentée sur ces pages. Aucun formulaire envoyé, aucune connexion.
- Pendant la compilation, l'outil Sentry du dépôt a annoncé l'envoi de sa télémétrie d'outillage. Je ne sais pas si cet envoi a abouti.

Méthode : Chromium, 390x844 et 1440x900, attente `load` puis 2500 ms, « Refuser » cliqué quand le bandeau est là. Mots cherchés dans le texte affiché, puis une seconde fois avec les volets dépliés : rien de plus. Le menu mobile n'a pas été ouvert. Les barres fixes visibles au milieu de certaines captures sont un effet de la capture en pleine page.

## Défauts réels

### Bloquant

Aucun trouvé sur le code contrôlé. Le site en ligne reste à vérifier.

### Mineur

1. **`/fr/avis/charte`, mobile et ordinateur : titres collés au texte.** « Relu à la mainChaque avis est relu par notre équipe avant publication. », et de même « Négatifs publiésUne note basse… », « Du plus récent au plus ancienAucun tri… », « Aucune contrepartieNi remise… ». Captures `avis-charte--mobile.jpg`, `avis-charte--ordinateur.jpg`.
2. **`/fr/journee-ia`, mobile : phrase coupée.** « Un premier échange gratuit, » finit sur une virgule : la suite (« en visio ou par téléphone, sans engagement. ») ne s'affiche que sur ordinateur. Capture `journee-ia--mobile.jpg`.
3. **`/fr/presse`, mobile et ordinateur : vignette mal cadrée.** « Journée IA en santé : visuel de présentation » montre un morceau de texte coupé en haut, puis une bande vide au-dessus de la photo. Captures `presse--mobile.jpg`, `presse--ordinateur.jpg`.
4. **`/fr/presse`, formulaire, mobile et ordinateur : case de consentement presque invisible** (contour très clair sur fond ivoire). Captures `presse--mobile.jpg`, `presse--ordinateur.jpg`.
5. **`/fr/mentions-legales` : « Axion-IA » sans « .com ».** Neuf fois dans le texte (liste plus bas), et dans le titre de l'onglet : « Mentions légales : éditeur et hébergeur · Axion-IA ». Capture `mentions-legales--ordinateur.jpg`. À trancher : certaines mentions peuvent être voulues (nom de la marque).
6. **`/fr/faq`, mobile et ordinateur : deux noms pour le même sujet.** « Mise en place de l'IA » dans « Choisissez votre sujet », « Implémentation » dans « Toutes les questions ». Captures `faq--mobile.jpg`, `faq--ordinateur.jpg`.
7. **`/fr/carrieres/widget` : titre d'onglet générique** (« Axion-IA.com — L'IA chez vous, partout en France »). Sans effet sur Google (page en noindex).

### À vérifier en ligne ou à trancher

- **`/fr/ils-parlent-de-nous` répond 404** aux deux largeurs. Le code la garde fermée exprès, et aucune page contrôlée n'y mène. Capture `ils-parlent-de-nous--mobile.jpg`.
- **`/fr/appel/annuler` et `/fr/appel/reporter` répondent 404 sans lien personnel.** C'est écrit ainsi dans le code. Avec un lien d'essai, les deux pages s'affichent bien (captures `…-lien-essai…`).
- **`/fr/carrieres` : accents manquants** dans les textes du dépôt : « Responsable marketing / Growth — SEO, SEA et generation de leads », « notre visibilite en rendez-vous qualifies », « vie d'equipe. Le poste cle qui fluidifie… ». La production a pu être corrigée en console. Capture `carrieres--mobile.jpg`.
- **« Grenoble » hors légende « Siège »** : lieu de la plupart des offres, et « Siège à Grenoble, missions partout en France. » sur `/fr/carrieres` ; « Sur site · Grenoble » et « Ce poste est en présentiel à Grenoble. » sur `/fr/carrieres/directeur-commercial` ; lieu des offres dans le widget.

## Contrôles précis

| Contrôle                                                         | Résultat (code en local)                                                                                                                                                                                      |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (a) `/fr` : « Notre offre phare » visible                        | Oui, mobile et ordinateur                                                                                                                                                                                     |
| (a) `/fr` : « Chaque offre se prend seule, ou avec les autres. » | Oui, mobile et ordinateur                                                                                                                                                                                     |
| (b) `/fr/appel/annuler` : « Choisir un autre créneau »           | Existe (lien, pas bouton) avec un lien personnel valide ; pointe vers `/fr/appel/reporter?t=<jeton>`. Absent sans lien personnel (404)                                                                        |
| (c) `/fr/a-propos` : année de création                           | Aucune                                                                                                                                                                                                        |
| (d) `/fr/apporteur-affaires` : robots                            | `index, follow`                                                                                                                                                                                               |
| (d) montants visibles                                            | 500 € HT par Journée IA ; primes : 600 € HT au plus (150 € HT par Journée, jusqu'à 4) ; paliers 150 €, 600 € et 2 000 € HT à 2, 6 et 10 Journées. Les images d'écran montrent aussi 2 000 € HT et 500,00 € HT |
| (e) `/fr/carrieres/directeur-commercial` : « startup tech IA »   | Absent (texte du dépôt, à confirmer en ligne)                                                                                                                                                                 |
| (f) cibles de moins de 44 px, en-tête et pied du site, mobile    | Aucune. Seul cas relevé : le lien d'auteur « Williams Jullin » (101x22) dans l'en-tête d'une actualité                                                                                                        |

## Mots interdits

Aucune trouvaille pour : Diagnostic IA, garanti, Qualiopi, certifié, interlocuteur unique, un seul interlocuteur, Aucun gain garanti, boîte 53, Tour France IA, ETI, grands groupes, start-up, startup, année de création, durée d'échange de 15 ou 45 minutes. Une image d'exemple de `/fr/apporteur-affaires` porte « Dans l'équipe depuis décembre 2026 » : c'est l'arrivée d'une personne, pas la création de l'entreprise.

« Axion-IA » sans « .com » : uniquement dans `/fr/mentions-legales`, extraits exacts :

- « … Le site axion-ia.com est conçu, développé et maintenu en interne par Axion-IA. … »
- « … bases de données) est protégé par le droit de la propriété intellectuelle et demeure la propriété exclusive d'Axion-IA ou de ses partenaires. Sous réserve de la section « Licence des images » ci-dessous et de … »
- « … contrefaçon sanctionnée par les articles L335-2 et L335-3 du Code de la propriété intellectuelle. La marque « Axion-IA » et son logo ne peuvent être utilisés sans accord exprès, sauf usage de presse et de cit … »
- « … droits réservés, usage de presse et de citation autorisé. Les images où apparaît Williams Jullin, dirigeant d'Axion-IA, sont soumises à tous droits réservés : leur reproduction demande notre accord écrit préa … »
- « … Axion-IA s'engage à rendre son site accessible au plus grand nombre, conformément à la directive ( … »
- « … on-ia.com est libre pour un usage loyal et non commercial, sous réserve de ne pas porter atteinte à l'image d'Axion-IA et de ne pas créer de confusion sur l'origine du contenu. Axion-IA n'exerce aucun contrôl … »
- « … erve de ne pas porter atteinte à l'image d'Axion-IA et de ne pas créer de confusion sur l'origine du contenu. Axion-IA n'exerce aucun contrôle sur les sites tiers accessibles depuis ses pages et décline toute … »
- « … Les prestations d'Axion-IA sont commercialisées auprès d'une clientèle professionnelle, dans le cadre de l'activité … »
- « … e, dans le cadre de l'activité de ses clients. En l'absence de relation contractuelle avec des consommateurs, Axion-IA n'a pas adhéré à ce jour à un dispositif de médiation de la consommation au sens des arti … »

## Mesures page par page

### `/fr`

| Mesure             | Mobile 390                                           | Ordinateur 1440                                      |
| ------------------ | ---------------------------------------------------- | ---------------------------------------------------- |
| HTTP               | 200                                                  | 200                                                  |
| h1                 | 1                                                    | 1                                                    |
| Débordement        | 0 px                                                 | 0 px                                                 |
| Images cassées     | 0 sur 23                                             | 0 sur 23                                             |
| Erreurs de console | 0                                                    | 0                                                    |
| Robots             | index, follow                                        | index, follow                                        |
| Titre              | L’IA au travail dans votre entreprise · Axion-IA.com | L’IA au travail dans votre entreprise · Axion-IA.com |
| Mots à signaler    | aucun                                                | aucun                                                |
| Bandeau cookies    | refusé                                               | refusé                                               |
| Capture            | [accueil--mobile.jpg](accueil--mobile.jpg)           | [accueil--ordinateur.jpg](accueil--ordinateur.jpg)   |

### `/fr/a-propos`

| Mesure             | Mobile 390                                   | Ordinateur 1440                                      |
| ------------------ | -------------------------------------------- | ---------------------------------------------------- |
| HTTP               | 200                                          | 200                                                  |
| h1                 | 1                                            | 1                                                    |
| Débordement        | 0 px                                         | 0 px                                                 |
| Images cassées     | 0 sur 5                                      | 0 sur 5                                              |
| Erreurs de console | 0                                            | 0                                                    |
| Robots             | index, follow                                | index, follow                                        |
| Titre              | Entreprise française de l’IA · Axion-IA.com  | Entreprise française de l’IA · Axion-IA.com          |
| Mots à signaler    | aucun                                        | aucun                                                |
| Bandeau cookies    | refusé                                       | refusé                                               |
| Capture            | [a-propos--mobile.jpg](a-propos--mobile.jpg) | [a-propos--ordinateur.jpg](a-propos--ordinateur.jpg) |

### `/fr/apporteur-affaires`

| Mesure             | Mobile 390                                                       | Ordinateur 1440                                                          |
| ------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------ |
| HTTP               | 200                                                              | 200                                                                      |
| h1                 | 1                                                                | 1                                                                        |
| Débordement        | 0 px                                                             | 0 px                                                                     |
| Images cassées     | 0 sur 8                                                          | 0 sur 8                                                                  |
| Erreurs de console | 0                                                                | 0                                                                        |
| Robots             | index, follow                                                    | index, follow                                                            |
| Titre              | Présentez la Journée IA aux dirigeants que vous connaissez       | Présentez la Journée IA aux dirigeants que vous connaissez               |
| Mots à signaler    | aucun                                                            | aucun                                                                    |
| Bandeau cookies    | refusé                                                           | refusé                                                                   |
| Capture            | [apporteur-affaires--mobile.jpg](apporteur-affaires--mobile.jpg) | [apporteur-affaires--ordinateur.jpg](apporteur-affaires--ordinateur.jpg) |

### `/fr/journee-ia`

| Mesure             | Mobile 390                                                  | Ordinateur 1440                                             |
| ------------------ | ----------------------------------------------------------- | ----------------------------------------------------------- |
| HTTP               | 200                                                         | 200                                                         |
| h1                 | 1                                                           | 1                                                           |
| Débordement        | 0 px                                                        | 0 px                                                        |
| Images cassées     | 0 sur 17                                                    | 0 sur 17                                                    |
| Erreurs de console | 0                                                           | 0                                                           |
| Robots             | index, follow                                               | index, follow                                               |
| Titre              | Journée IA : audit et formation IA chez vous · Axion-IA.com | Journée IA : audit et formation IA chez vous · Axion-IA.com |
| Mots à signaler    | aucun                                                       | aucun                                                       |
| Bandeau cookies    | refusé                                                      | refusé                                                      |
| Capture            | [journee-ia--mobile.jpg](journee-ia--mobile.jpg)            | [journee-ia--ordinateur.jpg](journee-ia--ordinateur.jpg)    |

### `/fr/appel`

| Mesure             | Mobile 390                                                | Ordinateur 1440                                           |
| ------------------ | --------------------------------------------------------- | --------------------------------------------------------- |
| HTTP               | 200                                                       | 200                                                       |
| h1                 | 1                                                         | 1                                                         |
| Débordement        | 0 px                                                      | 0 px                                                      |
| Images cassées     | 0 sur 2                                                   | 0 sur 2                                                   |
| Erreurs de console | 0                                                         | 0                                                         |
| Robots             | index, follow                                             | index, follow                                             |
| Titre              | Appel gratuit : par où commencer avec l’IA · Axion-IA.com | Appel gratuit : par où commencer avec l’IA · Axion-IA.com |
| Mots à signaler    | aucun                                                     | aucun                                                     |
| Bandeau cookies    | refusé                                                    | refusé                                                    |
| Capture            | [appel--mobile.jpg](appel--mobile.jpg)                    | [appel--ordinateur.jpg](appel--ordinateur.jpg)            |

### `/fr/appel/annuler`

| Mesure             | Mobile 390                                             | Ordinateur 1440                                                |
| ------------------ | ------------------------------------------------------ | -------------------------------------------------------------- |
| HTTP               | 404                                                    | 404                                                            |
| h1                 | 1                                                      | 1                                                              |
| Débordement        | 0 px                                                   | 0 px                                                           |
| Images cassées     | 0 sur 2                                                | 0 sur 2                                                        |
| Erreurs de console | 1 (la 404 elle-même)                                   | 1 (la 404 elle-même)                                           |
| Robots             | noindex, nofollow + noindex                            | noindex, nofollow + noindex                                    |
| Titre              | Annuler votre rendez-vous · Axion-IA.com               | Annuler votre rendez-vous · Axion-IA.com                       |
| Mots à signaler    | aucun                                                  | aucun                                                          |
| Bandeau cookies    | absent                                                 | absent                                                         |
| Capture            | [appel-annuler--mobile.jpg](appel-annuler--mobile.jpg) | [appel-annuler--ordinateur.jpg](appel-annuler--ordinateur.jpg) |

### `/fr/appel/annuler` (avec un lien personnel d’essai)

| Mesure             | Mobile 390                                                                   | Ordinateur 1440                                                                      |
| ------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| HTTP               | 200                                                                          | 200                                                                                  |
| h1                 | 1                                                                            | 1                                                                                    |
| Débordement        | 0 px                                                                         | 0 px                                                                                 |
| Images cassées     | 0 sur 2                                                                      | 0 sur 2                                                                              |
| Erreurs de console | 0                                                                            | 0                                                                                    |
| Robots             | noindex, nofollow                                                            | noindex, nofollow                                                                    |
| Titre              | Annuler votre rendez-vous · Axion-IA.com                                     | Annuler votre rendez-vous · Axion-IA.com                                             |
| Mots à signaler    | aucun                                                                        | aucun                                                                                |
| Bandeau cookies    | absent                                                                       | absent                                                                               |
| Capture            | [appel-annuler-lien-essai--mobile.jpg](appel-annuler-lien-essai--mobile.jpg) | [appel-annuler-lien-essai--ordinateur.jpg](appel-annuler-lien-essai--ordinateur.jpg) |

### `/fr/appel/reporter`

| Mesure             | Mobile 390                                               | Ordinateur 1440                                                  |
| ------------------ | -------------------------------------------------------- | ---------------------------------------------------------------- |
| HTTP               | 404                                                      | 404                                                              |
| h1                 | 1                                                        | 1                                                                |
| Débordement        | 0 px                                                     | 0 px                                                             |
| Images cassées     | 0 sur 2                                                  | 0 sur 2                                                          |
| Erreurs de console | 1 (la 404 elle-même)                                     | 1 (la 404 elle-même)                                             |
| Robots             | noindex, nofollow + noindex                              | noindex, nofollow + noindex                                      |
| Titre              | Déplacer votre rendez-vous · Axion-IA.com                | Déplacer votre rendez-vous · Axion-IA.com                        |
| Mots à signaler    | aucun                                                    | aucun                                                            |
| Bandeau cookies    | absent                                                   | absent                                                           |
| Capture            | [appel-reporter--mobile.jpg](appel-reporter--mobile.jpg) | [appel-reporter--ordinateur.jpg](appel-reporter--ordinateur.jpg) |

### `/fr/appel/reporter` (avec un lien personnel d’essai)

| Mesure             | Mobile 390                                                                     | Ordinateur 1440                                                                        |
| ------------------ | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| HTTP               | 200                                                                            | 200                                                                                    |
| h1                 | 1                                                                              | 1                                                                                      |
| Débordement        | 0 px                                                                           | 0 px                                                                                   |
| Images cassées     | 0 sur 2                                                                        | 0 sur 2                                                                                |
| Erreurs de console | 0                                                                              | 0                                                                                      |
| Robots             | noindex, nofollow                                                              | noindex, nofollow                                                                      |
| Titre              | Déplacer votre rendez-vous · Axion-IA.com                                      | Déplacer votre rendez-vous · Axion-IA.com                                              |
| Mots à signaler    | aucun                                                                          | aucun                                                                                  |
| Bandeau cookies    | absent                                                                         | absent                                                                                 |
| Capture            | [appel-reporter-lien-essai--mobile.jpg](appel-reporter-lien-essai--mobile.jpg) | [appel-reporter-lien-essai--ordinateur.jpg](appel-reporter-lien-essai--ordinateur.jpg) |

### `/fr/avis`

| Mesure             | Mobile 390                                                                   | Ordinateur 1440                                                              |
| ------------------ | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| HTTP               | 200                                                                          | 200                                                                          |
| h1                 | 1                                                                            | 1                                                                            |
| Débordement        | 0 px                                                                         | 0 px                                                                         |
| Images cassées     | 0 sur 3                                                                      | 0 sur 3                                                                      |
| Erreurs de console | 0                                                                            | 0                                                                            |
| Robots             | index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1 | index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1 |
| Titre              | Avis clients Axion-IA.com · Retours d’expérience                             | Avis clients Axion-IA.com · Retours d’expérience                             |
| Mots à signaler    | aucun                                                                        | aucun                                                                        |
| Bandeau cookies    | refusé                                                                       | refusé                                                                       |
| Capture            | [avis--mobile.jpg](avis--mobile.jpg)                                         | [avis--ordinateur.jpg](avis--ordinateur.jpg)                                 |

### `/fr/avis/charte`

| Mesure             | Mobile 390                                                                   | Ordinateur 1440                                                              |
| ------------------ | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| HTTP               | 200                                                                          | 200                                                                          |
| h1                 | 1                                                                            | 1                                                                            |
| Débordement        | 0 px                                                                         | 0 px                                                                         |
| Images cassées     | 0 sur 3                                                                      | 0 sur 3                                                                      |
| Erreurs de console | 0                                                                            | 0                                                                            |
| Robots             | index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1 | index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1 |
| Titre              | Comment nous contrôlons les avis · Axion-IA.com                              | Comment nous contrôlons les avis · Axion-IA.com                              |
| Mots à signaler    | aucun                                                                        | aucun                                                                        |
| Bandeau cookies    | refusé                                                                       | refusé                                                                       |
| Capture            | [avis-charte--mobile.jpg](avis-charte--mobile.jpg)                           | [avis-charte--ordinateur.jpg](avis-charte--ordinateur.jpg)                   |

### `/fr/avis/deposer`

| Mesure             | Mobile 390                                                                   | Ordinateur 1440                                                              |
| ------------------ | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| HTTP               | 200                                                                          | 200                                                                          |
| h1                 | 1                                                                            | 1                                                                            |
| Débordement        | 0 px                                                                         | 0 px                                                                         |
| Images cassées     | 0 sur 3                                                                      | 0 sur 3                                                                      |
| Erreurs de console | 0                                                                            | 0                                                                            |
| Robots             | index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1 | index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1 |
| Titre              | Déposer un avis client · Axion-IA.com                                        | Déposer un avis client · Axion-IA.com                                        |
| Mots à signaler    | aucun                                                                        | aucun                                                                        |
| Bandeau cookies    | refusé                                                                       | refusé                                                                       |
| Capture            | [avis-deposer--mobile.jpg](avis-deposer--mobile.jpg)                         | [avis-deposer--ordinateur.jpg](avis-deposer--ordinateur.jpg)                 |

### `/fr/avis/departement/69`

| Mesure             | Mobile 390                                                                   | Ordinateur 1440                                                              |
| ------------------ | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| HTTP               | 200                                                                          | 200                                                                          |
| h1                 | 1                                                                            | 1                                                                            |
| Débordement        | 0 px                                                                         | 0 px                                                                         |
| Images cassées     | 0 sur 2                                                                      | 0 sur 2                                                                      |
| Erreurs de console | 0                                                                            | 0                                                                            |
| Robots             | index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1 | index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1 |
| Titre              | Avis clients, département 69 · Axion-IA.com                                  | Avis clients, département 69 · Axion-IA.com                                  |
| Mots à signaler    | aucun                                                                        | aucun                                                                        |
| Bandeau cookies    | refusé                                                                       | refusé                                                                       |
| Capture            | [avis-departement--mobile.jpg](avis-departement--mobile.jpg)                 | [avis-departement--ordinateur.jpg](avis-departement--ordinateur.jpg)         |

### `/fr/avis/recette-avis-1`

| Mesure             | Mobile 390                                                                   | Ordinateur 1440                                                              |
| ------------------ | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| HTTP               | 200                                                                          | 200                                                                          |
| h1                 | 1                                                                            | 1                                                                            |
| Débordement        | 0 px                                                                         | 0 px                                                                         |
| Images cassées     | 0 sur 2                                                                      | 0 sur 2                                                                      |
| Erreurs de console | 0                                                                            | 0                                                                            |
| Robots             | index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1 | index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1 |
| Titre              | Une journée concrète, du début à la fin · Axion-IA.com                       | Une journée concrète, du début à la fin · Axion-IA.com                       |
| Mots à signaler    | aucun                                                                        | aucun                                                                        |
| Bandeau cookies    | refusé                                                                       | refusé                                                                       |
| Capture            | [avis-fiche--mobile.jpg](avis-fiche--mobile.jpg)                             | [avis-fiche--ordinateur.jpg](avis-fiche--ordinateur.jpg)                     |

### `/fr/avis/secteur/artisanat_services`

| Mesure             | Mobile 390                                                                   | Ordinateur 1440                                                              |
| ------------------ | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| HTTP               | 200                                                                          | 200                                                                          |
| h1                 | 1                                                                            | 1                                                                            |
| Débordement        | 0 px                                                                         | 0 px                                                                         |
| Images cassées     | 0 sur 2                                                                      | 0 sur 2                                                                      |
| Erreurs de console | 0                                                                            | 0                                                                            |
| Robots             | index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1 | index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1 |
| Titre              | Avis clients, secteur Artisanat & services · Axion-IA.com                    | Avis clients, secteur Artisanat & services · Axion-IA.com                    |
| Mots à signaler    | aucun                                                                        | aucun                                                                        |
| Bandeau cookies    | refusé                                                                       | refusé                                                                       |
| Capture            | [avis-secteur--mobile.jpg](avis-secteur--mobile.jpg)                         | [avis-secteur--ordinateur.jpg](avis-secteur--ordinateur.jpg)                 |

### `/fr/avis/service/journee-ia`

| Mesure             | Mobile 390                                                                   | Ordinateur 1440                                                              |
| ------------------ | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| HTTP               | 200                                                                          | 200                                                                          |
| h1                 | 1                                                                            | 1                                                                            |
| Débordement        | 0 px                                                                         | 0 px                                                                         |
| Images cassées     | 0 sur 2                                                                      | 0 sur 2                                                                      |
| Erreurs de console | 0                                                                            | 0                                                                            |
| Robots             | index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1 | index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1 |
| Titre              | Avis clients Journée IA · Axion-IA.com                                       | Avis clients Journée IA · Axion-IA.com                                       |
| Mots à signaler    | aucun                                                                        | aucun                                                                        |
| Bandeau cookies    | refusé                                                                       | refusé                                                                       |
| Capture            | [avis-service--mobile.jpg](avis-service--mobile.jpg)                         | [avis-service--ordinateur.jpg](avis-service--ordinateur.jpg)                 |

### `/fr/avis/ville/lyon`

| Mesure             | Mobile 390                                                                   | Ordinateur 1440                                                              |
| ------------------ | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| HTTP               | 200                                                                          | 200                                                                          |
| h1                 | 1                                                                            | 1                                                                            |
| Débordement        | 0 px                                                                         | 0 px                                                                         |
| Images cassées     | 0 sur 2                                                                      | 0 sur 2                                                                      |
| Erreurs de console | 0                                                                            | 0                                                                            |
| Robots             | index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1 | index, follow, max-video-preview:-1, max-image-preview:large, max-snippet:-1 |
| Titre              | Avis clients à Lyon · Axion-IA.com                                           | Avis clients à Lyon · Axion-IA.com                                           |
| Mots à signaler    | aucun                                                                        | aucun                                                                        |
| Bandeau cookies    | refusé                                                                       | refusé                                                                       |
| Capture            | [avis-ville--mobile.jpg](avis-ville--mobile.jpg)                             | [avis-ville--ordinateur.jpg](avis-ville--ordinateur.jpg)                     |

### `/fr/presse`

| Mesure             | Mobile 390                                                 | Ordinateur 1440                                            |
| ------------------ | ---------------------------------------------------------- | ---------------------------------------------------------- |
| HTTP               | 200                                                        | 200                                                        |
| h1                 | 1                                                          | 1                                                          |
| Débordement        | 0 px                                                       | 0 px                                                       |
| Images cassées     | 0 sur 19                                                   | 0 sur 19                                                   |
| Erreurs de console | 0                                                          | 0                                                          |
| Robots             | index, follow                                              | index, follow                                              |
| Titre              | Salle de presse Axion-IA.com : faits, communiqués, contact | Salle de presse Axion-IA.com : faits, communiqués, contact |
| Mots à signaler    | aucun                                                      | aucun                                                      |
| Bandeau cookies    | refusé                                                     | refusé                                                     |
| Capture            | [presse--mobile.jpg](presse--mobile.jpg)                   | [presse--ordinateur.jpg](presse--ordinateur.jpg)           |

### `/fr/presse/lancement-plateforme-axion-ia-2026`

| Mesure             | Mobile 390                                                     | Ordinateur 1440                                                        |
| ------------------ | -------------------------------------------------------------- | ---------------------------------------------------------------------- |
| HTTP               | 200                                                            | 200                                                                    |
| h1                 | 1                                                              | 1                                                                      |
| Débordement        | 0 px                                                           | 0 px                                                                   |
| Images cassées     | 0 sur 3                                                        | 0 sur 3                                                                |
| Erreurs de console | 0                                                              | 0                                                                      |
| Robots             | index, follow                                                  | index, follow                                                          |
| Titre              | Axion-IA.com lance sa plateforme axion-ia.com · Communiqué     | Axion-IA.com lance sa plateforme axion-ia.com · Communiqué             |
| Mots à signaler    | aucun                                                          | aucun                                                                  |
| Bandeau cookies    | refusé                                                         | refusé                                                                 |
| Capture            | [presse-communique--mobile.jpg](presse-communique--mobile.jpg) | [presse-communique--ordinateur.jpg](presse-communique--ordinateur.jpg) |

### `/fr/carrieres`

| Mesure             | Mobile 390                                     | Ordinateur 1440                                        |
| ------------------ | ---------------------------------------------- | ------------------------------------------------------ |
| HTTP               | 200                                            | 200                                                    |
| h1                 | 1                                              | 1                                                      |
| Débordement        | 0 px                                           | 0 px                                                   |
| Images cassées     | 0 sur 2                                        | 0 sur 2                                                |
| Erreurs de console | 0                                              | 0                                                      |
| Robots             | index, follow                                  | index, follow                                          |
| Titre              | Emploi IA : nos offres ouvertes · Axion-IA.com | Emploi IA : nos offres ouvertes · Axion-IA.com         |
| Mots à signaler    | Grenoble (34)                                  | Grenoble (34)                                          |
| Bandeau cookies    | refusé                                         | refusé                                                 |
| Capture            | [carrieres--mobile.jpg](carrieres--mobile.jpg) | [carrieres--ordinateur.jpg](carrieres--ordinateur.jpg) |

### `/fr/carrieres/directeur-commercial`

| Mesure             | Mobile 390                                                                               | Ordinateur 1440                                                                                  |
| ------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| HTTP               | 200                                                                                      | 200                                                                                              |
| h1                 | 1                                                                                        | 1                                                                                                |
| Débordement        | 0 px                                                                                     | 0 px                                                                                             |
| Images cassées     | 0 sur 2                                                                                  | 0 sur 2                                                                                          |
| Erreurs de console | 0                                                                                        | 0                                                                                                |
| Robots             | index, follow                                                                            | index, follow                                                                                    |
| Titre              | Directeur commercial (h/f) — Axion-IA.com                                                | Directeur commercial (h/f) — Axion-IA.com                                                        |
| Mots à signaler    | Grenoble (7)                                                                             | Grenoble (7)                                                                                     |
| Bandeau cookies    | refusé                                                                                   | refusé                                                                                           |
| Capture            | [carrieres-directeur-commercial--mobile.jpg](carrieres-directeur-commercial--mobile.jpg) | [carrieres-directeur-commercial--ordinateur.jpg](carrieres-directeur-commercial--ordinateur.jpg) |

### `/fr/carrieres/widget`

| Mesure             | Mobile 390                                                   | Ordinateur 1440                                                      |
| ------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------- |
| HTTP               | 200                                                          | 200                                                                  |
| h1                 | 1 (masqué à l’œil)                                           | 1 (masqué à l’œil)                                                   |
| Débordement        | 0 px                                                         | 0 px                                                                 |
| Images cassées     | 0 sur 3                                                      | 0 sur 3                                                              |
| Erreurs de console | 0                                                            | 0                                                                    |
| Robots             | noindex, nofollow                                            | noindex, nofollow                                                    |
| Titre              | Axion-IA.com — L’IA chez vous, partout en France             | Axion-IA.com — L’IA chez vous, partout en France                     |
| Mots à signaler    | Grenoble (3)                                                 | Grenoble (3)                                                         |
| Bandeau cookies    | absent                                                       | absent                                                               |
| Capture            | [carrieres-widget--mobile.jpg](carrieres-widget--mobile.jpg) | [carrieres-widget--ordinateur.jpg](carrieres-widget--ordinateur.jpg) |

### `/fr/actualites`

| Mesure             | Mobile 390                                                 | Ordinateur 1440                                            |
| ------------------ | ---------------------------------------------------------- | ---------------------------------------------------------- |
| HTTP               | 200                                                        | 200                                                        |
| h1                 | 1                                                          | 1                                                          |
| Débordement        | 0 px                                                       | 0 px                                                       |
| Images cassées     | 0 sur 4                                                    | 0 sur 4                                                    |
| Erreurs de console | 0                                                          | 0                                                          |
| Robots             | index, follow                                              | index, follow                                              |
| Titre              | Actualités IA pour dirigeants : l’essentiel · Axion-IA.com | Actualités IA pour dirigeants : l’essentiel · Axion-IA.com |
| Mots à signaler    | aucun                                                      | aucun                                                      |
| Bandeau cookies    | refusé                                                     | refusé                                                     |
| Capture            | [actualites--mobile.jpg](actualites--mobile.jpg)           | [actualites--ordinateur.jpg](actualites--ordinateur.jpg)   |

### `/fr/actualites/actualite-fictive-complete`

| Mesure             | Mobile 390                                                     | Ordinateur 1440                                                |
| ------------------ | -------------------------------------------------------------- | -------------------------------------------------------------- |
| HTTP               | 200                                                            | 200                                                            |
| h1                 | 1                                                              | 1                                                              |
| Débordement        | 0 px                                                           | 0 px                                                           |
| Images cassées     | 0 sur 3                                                        | 0 sur 3                                                        |
| Erreurs de console | 0                                                              | 0                                                              |
| Robots             | index, follow                                                  | index, follow                                                  |
| Titre              | Brève fictive : un outil d’essai relit les devis avant l’envoi | Brève fictive : un outil d’essai relit les devis avant l’envoi |
| Mots à signaler    | aucun                                                          | aucun                                                          |
| Bandeau cookies    | refusé                                                         | refusé                                                         |
| Capture            | [actualite--mobile.jpg](actualite--mobile.jpg)                 | [actualite--ordinateur.jpg](actualite--ordinateur.jpg)         |

### `/fr/galerie`

| Mesure             | Mobile 390                                                  | Ordinateur 1440                                             |
| ------------------ | ----------------------------------------------------------- | ----------------------------------------------------------- |
| HTTP               | 200                                                         | 200                                                         |
| h1                 | 1                                                           | 1                                                           |
| Débordement        | 0 px                                                        | 0 px                                                        |
| Images cassées     | 0 sur 4                                                     | 0 sur 4                                                     |
| Erreurs de console | 0                                                           | 0                                                           |
| Robots             | index, follow, max-image-preview:large, max-snippet:-1      | index, follow, max-image-preview:large, max-snippet:-1      |
| Titre              | Banque d’images IA, CC BY 4.0 sauf réservées · Axion-IA.com | Banque d’images IA, CC BY 4.0 sauf réservées · Axion-IA.com |
| Mots à signaler    | aucun                                                       | aucun                                                       |
| Bandeau cookies    | refusé                                                      | refusé                                                      |
| Capture            | [galerie--mobile.jpg](galerie--mobile.jpg)                  | [galerie--ordinateur.jpg](galerie--ordinateur.jpg)          |

### `/fr/ils-parlent-de-nous`

| Mesure             | Mobile 390                                                         | Ordinateur 1440                                                            |
| ------------------ | ------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| HTTP               | 404                                                                | 404                                                                        |
| h1                 | 1                                                                  | 1                                                                          |
| Débordement        | 0 px                                                               | 0 px                                                                       |
| Images cassées     | 0 sur 2                                                            | 0 sur 2                                                                    |
| Erreurs de console | 1 (la 404 elle-même)                                               | 1 (la 404 elle-même)                                                       |
| Robots             | noindex, nofollow + noindex                                        | noindex, nofollow + noindex                                                |
| Titre              | Axion-IA.com — L’IA chez vous, partout en France                   | Axion-IA.com — L’IA chez vous, partout en France                           |
| Mots à signaler    | aucun                                                              | aucun                                                                      |
| Bandeau cookies    | refusé                                                             | refusé                                                                     |
| Capture            | [ils-parlent-de-nous--mobile.jpg](ils-parlent-de-nous--mobile.jpg) | [ils-parlent-de-nous--ordinateur.jpg](ils-parlent-de-nous--ordinateur.jpg) |

### `/fr/contact`

| Mesure             | Mobile 390                                        | Ordinateur 1440                                    |
| ------------------ | ------------------------------------------------- | -------------------------------------------------- |
| HTTP               | 200                                               | 200                                                |
| h1                 | 1                                                 | 1                                                  |
| Débordement        | 0 px                                              | 0 px                                               |
| Images cassées     | 0 sur 2                                           | 0 sur 2                                            |
| Erreurs de console | 0                                                 | 0                                                  |
| Robots             | index, follow                                     | index, follow                                      |
| Titre              | Nous contacter : écrire à l’équipe · Axion-IA.com | Nous contacter : écrire à l’équipe · Axion-IA.com  |
| Mots à signaler    | aucun                                             | aucun                                              |
| Bandeau cookies    | refusé                                            | refusé                                             |
| Capture            | [contact--mobile.jpg](contact--mobile.jpg)        | [contact--ordinateur.jpg](contact--ordinateur.jpg) |

### `/fr/faq`

| Mesure             | Mobile 390                                                 | Ordinateur 1440                                            |
| ------------------ | ---------------------------------------------------------- | ---------------------------------------------------------- |
| HTTP               | 200                                                        | 200                                                        |
| h1                 | 1                                                          | 1                                                          |
| Débordement        | 0 px                                                       | 0 px                                                       |
| Images cassées     | 0 sur 3                                                    | 0 sur 3                                                    |
| Erreurs de console | 0                                                          | 0                                                          |
| Robots             | index, follow                                              | index, follow                                              |
| Titre              | Questions fréquentes sur l’IA en entreprise · Axion-IA.com | Questions fréquentes sur l’IA en entreprise · Axion-IA.com |
| Mots à signaler    | aucun                                                      | aucun                                                      |
| Bandeau cookies    | refusé                                                     | refusé                                                     |
| Capture            | [faq--mobile.jpg](faq--mobile.jpg)                         | [faq--ordinateur.jpg](faq--ordinateur.jpg)                 |

### `/fr/mentions-legales`

| Mesure             | Mobile 390                                                   | Ordinateur 1440                                                      |
| ------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------- |
| HTTP               | 200                                                          | 200                                                                  |
| h1                 | 1                                                            | 1                                                                    |
| Débordement        | 0 px                                                         | 0 px                                                                 |
| Images cassées     | 0 sur 2                                                      | 0 sur 2                                                              |
| Erreurs de console | 0                                                            | 0                                                                    |
| Robots             | index, follow                                                | index, follow                                                        |
| Titre              | Mentions légales : éditeur et hébergeur · Axion-IA           | Mentions légales : éditeur et hébergeur · Axion-IA                   |
| Mots à signaler    | aucun                                                        | Axion-IA sans .com (9)                                               |
| Bandeau cookies    | refusé                                                       | refusé                                                               |
| Capture            | [mentions-legales--mobile.jpg](mentions-legales--mobile.jpg) | [mentions-legales--ordinateur.jpg](mentions-legales--ordinateur.jpg) |
