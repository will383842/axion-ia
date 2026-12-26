# Audit des héros et du code couleur : pages 2027 d’Axion-IA.com

Audit du 22/12/2026, sans aucune modification du code des pages. Référentiel : brief qualité de Will du 22/12 (`refonte-2027/BRIEF-QUALITE-FABLE.md`, section « Priorité 1 : le code couleur et le héros de chaque page ») et charte `docs/charte/CHARTE-AXION-IA-COM.md`. Commit audité : `a977055f` (`main`).

## 1. Ce qu’il faut retenir

- **103 pages ou gabarits audités** (les 87 dossiers `_v2027`, plus les gabarits qui partagent un dossier), chacun en 1440 × 900 et en 390 × 844 : 206 captures regardées une par une, plus l’étalon.
- **Aucune page n’atteint 9/10 sur les quatre notes.** Le code couleur est proche du but (moyenne 9,1 à l’ordinateur, 9,2 au mobile ; 87 pages à 9 ou plus). **Le héros est le vrai chantier** : moyenne 5,0 à l’ordinateur et 4,7 au mobile ; 0 page à 9 ou plus dans les deux tailles.
- Titre, visuel et bouton principal visibles ensemble sans défiler : **55 pages sur 103 à l’ordinateur, 30 au mobile.**
- Le titre énonce un gain net pour le dirigeant sur **23 pages** ; le gain est flou sur 54 et absent sur 26.
- Visuel fort et propre à la page : **30 pages** ; visuel faible, générique ou partagé avec une voisine : 46 ; héros de texte seul : 27.
- Mobile composé à part : oui sur 30 pages, en partie sur 41, non sur 32.
- L’image du héros est l’élément LCP sur 35 pages à l’ordinateur et 28 au mobile ; ailleurs le LCP est un texte (héros sans image, ou visuel en SVG en ligne).
- Couleurs : **une seule teinte bleue rendue hors charte dans les pages auditées** (liens `text-primary` de `/fr/sites-web-augmentes/chatbot-rag`, plus un halo bleu à 6 % sur la fiche guide) ; **6 pages ont un contraste sous AA confirmé au pixel**, dont le tunnel du simulateur, illisible en l’état (titre ivoire sur fond ivoire).
- Trois corrections de socle règlent à elles seules une grande part des écarts : le gabarit de héros à aplat pêche plein cadre (10 pages), le gabarit de héros de texte seul des pages de formulaire et de texte (25 pages), et les illustrations partagées par famille (6 familles, 19 pages). Détail au § 8.

## 2. Méthode et limites

- **Où** : `https://axion-ia.com` est refusé par le réseau de cette session (réponse 403 du relais). Tout a donc été rendu en local (`next dev`, base Postgres jetable avec les migrations et le semis du dépôt), avec le mécanisme d’aperçu (`/api/refonte/apercu?on=1`, `src/lib/refonte/apercu.ts`) pour les pages éteintes. `src/lib/refonte/pages.ts` n’a pas été touché. La colonne « État » dit si la page est en ligne ou seulement en aperçu.
- **Captures** : Playwright (Chromium), premier écran seul, 1440 × 900 et 390 × 844 (mobile tactile), bandeau de cookies refusé au préalable. Chaque capture a été regardée ; les notes de héros viennent de ce regard, avec un barème unique (départ à 10 ; titre, visuel ou bouton absent du premier écran : −2 chacun, −3 pour un héros de texte seul ; titre sans gain : −2, gain flou : −1 ; visuel faible ou partagé : −1 à −2 ; paragraphe, boutons en trop, largeur mal occupée, mobile « ordinateur écrasé », défaut visible : −1 à −2 chacun), puis −1 si l’image du héros n’est pas l’élément LCP, n’a pas `fetchpriority="high"`, est en `lazy` ou n’a pas de dimensions.
- **Couleurs rendues** : un script lit, sur toute la page (zone `<main>`), `color`, `background-color`, `border-color`, `fill`, `stroke` et les couleurs des dégradés de chaque élément visible, puis rattache chaque valeur à un jeton de `src/app/globals.css` (137 jetons `--color-*`). Une valeur est dite : **jeton** (égalité exacte), **jeton + transparence**, **mélange `color-mix`** (teinte fabriquée dans la feuille à partir de deux jetons, retrouvée avec son fichier et sa ligne), ou **hors jeton**. Les couleurs de l’en-tête et du pied (socle `nav-2027.css`) sont relevées à part : elles sont identiques sur toutes les pages.
- **Note couleur** (départ à 10) : bleu rendu −3 ; teintes hors jeton −1 (−2 à partir de trois ; −0,5 si c’est seulement un noir pur `#000000` de tracé SVG) ; trois teintes `color-mix` ou plus −0,5 ; contraste sous AA confirmé −1 par cas (−1 de plus s’il est au premier écran) ; code écrit en dur dans les fichiers de la page −1 (−0,5 pour une simple valeur de repli) ; tenue du premier écran éloignée de l’étalon (aplat plein cadre, plusieurs accents forts, bouton principal qui n’est pas brique) −1 ; teinte étrangère vue sur la capture (émojis bleus, mauve) −1.
- **Contrastes** : calcul WCAG 2 sur chaque texte (4,5:1 ; 3:1 à partir de 24 px ou 18,66 px gras), au pire point d’un dégradé. Chaque alerte a ensuite été **vérifiée au pixel** sur une capture de l’élément : 19 alertes sur 25 étaient des faux positifs (fond porté par un pseudo-élément, tache de dégradé hors du texte) et ont été écartées ; les 6 pages restantes sont confirmées.
- **Codes en dur** : balayage de 516 fichiers (`public/refonte/**/*.css`, tous les `_v2027`, `src/components/pages-2027`) à la recherche de `#hex`, `rgb()`, `hsl()`, `oklch()` et de noms de couleur.
- **Limites** : (1) rendu de développement : les durées de LCP et le CLS ne sont pas ceux de la production et ne sont pas notés ; seuls l’élément LCP et les attributs de l’image le sont. (2) Les pages qui lisent la base montrent le contenu du semis : `/fr/avis`, `/fr/galerie`, `/fr/ils-parlent-de-nous`, `/fr/mes-ressources` sont dans leur état vide ; l’exemple d’actualité et l’exemple de guide sont deux articles du semis reclassés dans la base locale. (3) `/fr/appel` affiche « Les créneaux ne s’affichent pas » (pas d’agenda en local). (4) Pages à jeton : `/fr/verifier-attestation/<jeton>` répond 404 sans jeton valide et n’est pas notée ; `/fr/espace-ressources` renvoie à sa page de connexion (notée) ; `/fr/vivier-opposition`, `/fr/confirmation/newsletter`, `/fr/desabonnement` et `/fr/mes-donnees/export` sont vues dans leur état « lien invalide ». (5) Le survol et le focus n’ont pas été mesurés page par page. (6) Les titres proposés ne contiennent aucun chiffre qui ne soit déjà affiché sur la page (contrôle automatique) ; ils restent des propositions à valider par Will.

## 3. Les jetons de couleur et leur rôle

Source : charte § 4, 4 bis, 5.2 et 6 ; valeurs lues dans `src/app/globals.css`. Les feuilles du socle (`public/refonte/socle-2027.css`, `public/refonte/nav-2027.css`) n’emploient que des `var(--color-*)` : aucun code en dur n’y a été trouvé, hors masques SVG.

| Rôle                                                                        | Jeton                         | Code      |
| --------------------------------------------------------------------------- | ----------------------------- | --------- |
| Fond de page (ivoire)                                                       | `--color-bg`                  | `#faf8f3` |
| Cartes posées sur ivoire ou sable                                           | `--color-paper`               | `#ffffff` |
| Section intermédiaire (sable)                                               | `--color-sand`                | `#f0e9da` |
| Bordures, badges                                                            | `--color-sand-deep`           | `#e6dcc4` |
| Bordure courante                                                            | `--color-border`              | `#e5ddc8` |
| Pastilles, fond doux brique (pêche)                                         | `--color-terracotta-soft`     | `#f5e3d8` |
| Section forte (mocha, pas du noir)                                          | `--color-mocha`               | `#2a2520` |
| Dégradés sur mocha                                                          | `--color-mocha-soft`          | `#3d362f` |
| Section la plus sombre (encre)                                              | `--color-ink`                 | `#14100e` |
| **Couleur de marque, bouton principal, mot d’accent, lien** (orange brique) | `--color-terracotta`          | `#b23f16` |
| Survol du bouton ; texte sur bouton ivoire ; aplat `.p27-sec--brique`       | `--color-terracotta-deep`     | `#8c3010` |
| Orange brique sur fond sombre (corail)                                      | `--color-terracotta-on-mocha` | `#eb8560` |
| Texte principal                                                             | `--color-fg`                  | `#1a1815` |
| Texte secondaire                                                            | `--color-fg-soft`             | `#524b41` |
| Texte tertiaire, légendes                                                   | `--color-fg-muted`            | `#5a4f44` |
| Texte clair sur sombre                                                      | `--color-mocha-fg`            | `#f7f3ea` |
| Texte secondaire sur sombre                                                 | `--color-mocha-fg-muted`      | `#b5aa9c` |
| Bordure sur mocha                                                           | `--color-border-on-mocha`     | `#4a4239` |
| Appoint : safran (décor, cachets ; texte encre dessus)                      | `--color-pep-safran`          | `#ffb000` |
| Appoint : braise (décor seulement)                                          | `--color-pep-braise`          | `#ff5a1f` |
| Appoint : pêche vive (aplat `.p27-sec--peche`, cartes douces)               | `--color-pep-peche`           | `#ffcfb0` |
| Appoint : mandarine vive                                                    | `--color-pep-mandarine`       | `#ff8a4c` |
| Appoint : jaune clair (mot d’accent sur aplat brique)                       | `--color-pep-jaune-clair`     | `#ffd27a` |
| Appoint : framboise                                                         | `--color-pep-framboise`       | `#b0174a` |
| Appoint : vert profond                                                      | `--color-pep-vert`            | `#1c5b38` |
| Appoint : vert doux                                                         | `--color-pep-vert-soft`       | `#d9ecdf` |
| Appoint : or doux                                                           | `--color-pep-or-soft`         | `#fbeccb` |
| Appoint : lime                                                              | `--color-pep-lime`            | `#d4efb4` |

Règles qui servent de grille : bouton principal brique à texte blanc (ivoire à texte brique foncé sur aplat brique ; encre sur safran) ; liens et texte courant jamais aux couleurs d’appoint ; 60 % de fonds du socle, 25 % de brique et de texte, 15 % d’appoint au plus ; orange brique visible sur chaque écran ; aucun bleu (teinte de 170° à 260°) ; ancien orange `#c24a1b` permis seulement en bout de dégradé « vedette » ; focus : `3px solid var(--color-terracotta)` (socle, `.p27 :focus-visible`). Les jetons `--color-primary*`, `--color-info`, `--color-accent-*` et `--color-gray-*` existent encore dans `globals.css` mais sont interdits aux pages (bleu hérité).

## 4. L’étalon : /fr/devenir-commercial-ia

Code : `src/app/[locale]/devenir-commercial-ia/_v2027`, `public/refonte/pages/landing-apporteurs.css`. État : aperçu (clé `landing-apporteurs`).

- **Ordinateur (1440 × 900)** : deux zones. À gauche, fil d’Ariane, pastille « Apporteurs d’affaires », titre de 3 mots sur 2 lignes (« Présentez. Soyez payé. », 80 px, le second en italique brique), chiffre géant « 500 € HT » en brique, une ligne d’appui, une ligne de réserve, bouton brique et bouton secondaire en contour. À droite, une illustration propre à la page (480 × 400). Tout tient dans l’écran ; le héros finit à 846 px. 49 mots au premier écran.
- **Mobile (390 × 844)** : recomposé. Titre à 36 px, ligne d’appui raccourcie (« Sur chaque Journée IA payée. »), bouton pleine largeur à 555 px du haut (au pouce), barre d’appel collante en bas de page ; l’illustration vient après le bouton et n’est visible qu’à 58 %.
- **Couleurs rendues** (zone page, ordinateur) : 20 jetons exacts, dont ivoire, blanc papier, brique, brique foncé, texte, mocha, safran, pêche vive ; 2 teintes `color-mix` dans l’illustration (`#f1b594` ← `landing-apporteurs.css:483`, `#e09572` ← `landing-apporteurs.css:486`) ; un halo pêche à 70 % dans le dégradé du héros ; un dégradé « vedette » dans l’appel final. Aucun code en dur, aucun bleu, aucun contraste sous AA.
- **Proportions du premier écran** : fond ivoire dominant, un seul accent fort (brique : mot d’accent, chiffre, bouton), safran en touche dans l’illustration, pêche en aplat doux de l’illustration.
- **Technique** : élément LCP = le chiffre « 500 € HT » (texte), puisque le visuel est un SVG en ligne ; aucune image à charger.
- **Notes** : couleur 10 / 10 ; héros 9 à l’ordinateur, 8 au mobile (illustration coupée). Seul écart à l’exigence du brief : au mobile, le visuel n’est pas entièrement visible avec le titre et le bouton.
- **Constat fait sur l’étalon, valable pour tout le site** : à la première visite, le bandeau de cookies (environ 155 px de haut à l’ordinateur) recouvre les deux boutons du héros. Voir § 8.

## 5. Tableau de synthèse

Notes sur 10. C = couleur, H = héros ; O = ordinateur (1440 × 900), M = mobile (390 × 844). « Ensemble » = titre, visuel et bouton principal visibles sans défiler. Pages dans l’ordre du dossier.

| Page                                                  | État     | C·O | C·M | H·O | H·M | Ensemble O / M | Gain dans le titre | Visuel fort | Mobile composé |
| ----------------------------------------------------- | -------- | --- | --- | --- | --- | -------------- | ------------------ | ----------- | -------------- |
| `/fr/devenir-commercial-ia` (étalon)                  | aperçu   | 10  | 10  | 9   | 8   | oui / non      | oui                | oui         | oui            |
| `/fr`                                                 | en ligne | 9,5 | 9,5 | 8   | 7   | oui / non      | flou               | oui         | oui            |
| `/fr/a-propos`                                        | en ligne | 9   | 9   | 5   | 4   | oui / oui      | non                | faible      | partiel        |
| `/fr/accessibilite`                                   | en ligne | 9   | 9   | 3   | 4   | non / non      | flou               | non         | partiel        |
| `/fr/actualites`                                      | aperçu   | 9   | 9   | 1   | 2   | non / non      | flou               | non         | non            |
| `/fr/actualites/3-quick-wins-2026`                    | aperçu   | 9   | 9   | 3   | 2   | non / non      | flou               | faible      | partiel        |
| `/fr/appel`                                           | en ligne | 9   | 9   | 7   | 4   | non / non      | flou               | oui         | partiel        |
| `/fr/appel/reserver`                                  | en ligne | 9   | 9   | 5   | 4   | non / non      | flou               | faible      | partiel        |
| `/fr/audit`                                           | en ligne | 9,5 | 9,5 | 8   | 8   | oui / oui      | oui                | oui         | oui            |
| `/fr/audit/strategique-pme`                           | aperçu   | 10  | 10  | 6   | 5   | oui / non      | flou               | faible      | partiel        |
| `/fr/audit/demande`                                   | aperçu   | 10  | 10  | 5   | 5   | non / non      | flou               | non         | partiel        |
| `/fr/avis`                                            | en ligne | 7   | 7   | 3   | 4   | non / non      | non                | non         | partiel        |
| `/fr/avis/charte`                                     | en ligne | 9   | 9   | 4   | 4   | non / non      | flou               | non         | partiel        |
| `/fr/avis/deposer`                                    | aperçu   | 9   | 9   | 4   | 2   | non / non      | flou               | non         | non            |
| `/fr/blog`                                            | en ligne | 10  | 10  | 4   | 3   | oui / non      | non                | faible      | partiel        |
| `/fr/blog/automatisation-comptable-roi`               | en ligne | 10  | 10  | 4   | 6   | non / oui      | oui                | faible      | oui            |
| `/fr/blog/categorie/blog-audits-ia`                   | aperçu   | 9   | 9   | 3   | 3   | oui / oui      | non                | faible      | partiel        |
| `/fr/cartographie`                                    | en ligne | 9   | 9   | 5   | 3   | non / non      | oui                | faible      | non            |
| `/fr/ce-que-l-ia-fait`                                | aperçu   | 10  | 10  | 6   | 6   | oui / oui      | flou               | oui         | oui            |
| `/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel`    | aperçu   | 9   | 9   | 8   | 8   | oui / non      | oui                | oui         | oui            |
| `/fr/ce-que-l-ia-fait/trier-les-e-mails`              | aperçu   | 9   | 9   | 7   | 7   | oui / non      | flou               | oui         | oui            |
| `/fr/ce-que-l-ia-fait/veille-appels-d-offres`         | aperçu   | 8   | 8   | 7   | 6   | oui / non      | oui                | oui         | oui            |
| `/fr/centre-aide`                                     | en ligne | 9   | 9   | 6   | 6   | non / non      | flou               | faible      | partiel        |
| `/fr/centre-aide/perimetre-audit-ia`                  | en ligne | 9   | 9   | 3   | 2   | non / non      | non                | non         | non            |
| `/fr/charte-editoriale`                               | en ligne | 9   | 9   | 6   | 5   | non / non      | non                | oui         | partiel        |
| `/fr/comparaisons`                                    | aperçu   | 9,5 | 9,5 | 8   | 7   | oui / oui      | flou               | oui         | oui            |
| `/fr/comparaisons/internalisation-vs-externalisation` | aperçu   | 9   | 9   | 7   | 7   | oui / oui      | flou               | faible      | oui            |
| `/fr/confirmation`                                    | en ligne | 10  | 10  | 6   | 7   | non / oui      | oui                | faible      | oui            |
| `/fr/confirmation/newsletter`                         | aperçu   | 10  | 10  | 3   | 3   | oui / oui      | non                | non         | partiel        |
| `/fr/connaissances`                                   | aperçu   | 9   | 9   | 5   | 4   | oui / non      | flou               | faible      | non            |
| `/fr/connaissances/kb-fact-form-081-fr`               | aperçu   | 9   | 9   | 1   | 1   | non / non      | non                | non         | non            |
| `/fr/contact`                                         | en ligne | 10  | 10  | 7   | 6   | oui / non      | flou               | faible      | oui            |
| `/fr/corrections`                                     | en ligne | 9   | 9   | 7   | 5   | oui / non      | flou               | oui         | partiel        |
| `/fr/demande-devis`                                   | aperçu   | 9   | 9   | 4   | 4   | non / non      | flou               | non         | partiel        |
| `/fr/desabonnement`                                   | en ligne | 10  | 10  | 6   | 5   | non / non      | flou               | faible      | partiel        |
| `/fr/diagnostic`                                      | aperçu   | 10  | 10  | 3   | 3   | non / non      | flou               | non         | partiel        |
| `/fr/equipe`                                          | aperçu   | 8   | 8   | 3   | 4   | non / non      | non                | non         | partiel        |
| `/fr/equipe/williams`                                 | aperçu   | 6   | 7   | 6   | 4   | oui / non      | non                | oui         | oui            |
| `/fr/espace-formateur/connexion`                      | aperçu   | 9   | 9   | 4   | 5   | non / non      | flou               | non         | partiel        |
| `/fr/espace-ressources/connexion`                     | en ligne | 9   | 9   | 5   | 6   | non / non      | oui                | non         | partiel        |
| `/fr/faq`                                             | en ligne | 8   | 8   | 4   | 5   | oui / oui      | non                | faible      | oui            |
| `/fr/faq/par-thematique/general`                      | en ligne | 9   | 9   | 3   | 3   | non / oui      | non                | faible      | partiel        |
| `/fr/faq/comment-commencer`                           | en ligne | 10  | 10  | 5   | 4   | non / non      | flou               | faible      | partiel        |
| `/fr/faq/ai-act-2026`                                 | en ligne | 9   | 9   | 6   | 6   | oui / oui      | flou               | oui         | oui            |
| `/fr/formations`                                      | en ligne | 10  | 10  | 6   | 7   | oui / oui      | oui                | oui         | oui            |
| `/fr/formations/ia-pour-les-equipes`                  | en ligne | 9   | 9   | 3   | 4   | oui / oui      | oui                | faible      | oui            |
| `/fr/formations/metiers`                              | aperçu   | 10  | 10  | 6   | 5   | oui / non      | oui                | faible      | partiel        |
| `/fr/formations/secteurs`                             | aperçu   | 10  | 10  | 4   | 5   | non / non      | oui                | faible      | partiel        |
| `/fr/galerie`                                         | en ligne | 9   | 9   | 3   | 2   | non / non      | flou               | faible      | non            |
| `/fr/glossaire`                                       | en ligne | 9   | 9   | 5   | 4   | oui / oui      | non                | faible      | partiel        |
| `/fr/glossaire/ia-generative`                         | en ligne | 9   | 9   | 3   | 2   | non / non      | flou               | non         | non            |
| `/fr/guide-ia`                                        | en ligne | 10  | 10  | 5   | 5   | oui / oui      | flou               | oui         | oui            |
| `/fr/guides`                                          | en ligne | 9   | 9   | 5   | 3   | non / non      | flou               | faible      | non            |
| `/fr/guides/pourquoi-auditer-avant-implementer`       | en ligne | 6   | 6   | 4   | 3   | non / non      | flou               | faible      | partiel        |
| `/fr/ils-parlent-de-nous`                             | aperçu   | 7   | 7   | 1   | 2   | non / non      | non                | non         | non            |
| `/fr/implantations`                                   | aperçu   | 10  | 10  | 6   | 5   | oui / non      | non                | oui         | oui            |
| `/fr/implantations/auvergne-rhone-alpes`              | aperçu   | 9   | 9   | 2   | 2   | non / non      | non                | non         | non            |
| `/fr/implantations/auvergne-rhone-alpes/lyon`         | aperçu   | 9   | 9   | 1   | 2   | non / non      | non                | non         | non            |
| `/fr/implementation`                                  | en ligne | 10  | 10  | 8   | 8   | oui / oui      | oui                | oui         | oui            |
| `/fr/implementation/agents`                           | aperçu   | 10  | 10  | 7   | 7   | oui / oui      | flou               | faible      | oui            |
| `/fr/implementation/par-fonction/service-client`      | en ligne | 9   | 9   | 8   | 8   | oui / oui      | oui                | faible      | oui            |
| `/fr/implementation/par-fonction`                     | en ligne | 10  | 10  | 5   | 6   | oui / oui      | non                | faible      | oui            |
| `/fr/indeed`                                          | aperçu   | 8   | 8   | 3   | 5   | non / non      | flou               | non         | partiel        |
| `/fr/interventions/coaching-decouverte`               | aperçu   | 10  | 10  | 6   | 6   | oui / non      | oui                | oui         | non            |
| `/fr/interventions/demande`                           | aperçu   | 9   | 9   | 5   | 5   | non / non      | flou               | faible      | partiel        |
| `/fr/interventions/dirigeant-vision-strategique`      | aperçu   | 10  | 10  | 5   | 5   | oui / non      | oui                | faible      | non            |
| `/fr/interventions/dirigeants`                        | aperçu   | 10  | 10  | 4   | 4   | oui / non      | flou               | faible      | non            |
| `/fr/interventions/individuel`                        | aperçu   | 10  | 10  | 5   | 6   | non / non      | oui                | faible      | non            |
| `/fr/journee-ia`                                      | en ligne | 8,5 | 8,5 | 6   | 7   | oui / oui      | oui                | faible      | oui            |
| `/fr/memo-isere`                                      | aperçu   | 8   | 8   | 6   | 4   | oui / non      | flou               | faible      | non            |
| `/fr/mentions-legales`                                | en ligne | 10  | 10  | 4   | 2   | non / non      | non                | faible      | non            |
| `/fr/mes-donnees`                                     | en ligne | 10  | 10  | 7   | 6   | oui / oui      | flou               | faible      | oui            |
| `/fr/mes-donnees/export`                              | en ligne | 9   | 9   | 4   | 4   | non / non      | flou               | faible      | partiel        |
| `/fr/mes-ressources`                                  | en ligne | 10  | 10  | 2   | 2   | non / non      | non                | non         | non            |
| `/fr/methodologie`                                    | en ligne | 10  | 10  | 6   | 4   | oui / non      | flou               | faible      | non            |
| `/fr/observatoire-ia`                                 | aperçu   | 8,5 | 8,5 | 6   | 5   | oui / non      | non                | faible      | partiel        |
| `/fr/plan-du-site`                                    | en ligne | 9   | 9   | 7   | 4   | oui / non      | flou               | oui         | non            |
| `/fr/podcast`                                         | aperçu   | 9   | 9   | 4   | 4   | non / non      | flou               | non         | partiel        |
| `/fr/portail/demander-acces`                          | aperçu   | 8   | 8   | 4   | 5   | non / non      | flou               | non         | partiel        |
| `/fr/pour/tpe`                                        | en ligne | 9,5 | 10  | 7   | 6   | oui / non      | oui                | oui         | partiel        |
| `/fr/pour/grands-groupes`                             | en ligne | 9,5 | 10  | 7   | 5   | oui / non      | flou               | oui         | partiel        |
| `/fr/preferences-cookies`                             | en ligne | 10  | 10  | 7   | 4   | non / non      | flou               | oui         | non            |
| `/fr/presse`                                          | en ligne | 9   | 9   | 4   | 4   | oui / non      | flou               | oui         | non            |
| `/fr/presse/kit-media`                                | en ligne | 9   | 9   | 4   | 4   | oui / oui      | flou               | faible      | partiel        |
| `/fr/prix-audit-ia`                                   | en ligne | 10  | 10  | 8   | 8   | oui / oui      | flou               | oui         | oui            |
| `/fr/questionnaire-barometre-ia-2027`                 | aperçu   | 9   | 9   | 1   | 1   | non / non      | non                | non         | non            |
| `/fr/recherche`                                       | en ligne | 10  | 10  | 5   | 6   | non / non      | flou               | non         | oui            |
| `/fr/ressources`                                      | en ligne | 8   | 8   | 7   | 6   | oui / oui      | flou               | faible      | partiel        |
| `/fr/ressources/barometre-ia-tpe-pme-2027`            | aperçu   | 9   | 9   | 5   | 4   | non / non      | non                | oui         | non            |
| `/fr/retrouvez`                                       | aperçu   | 10  | 10  | 7   | 6   | oui / non      | non                | oui         | partiel        |
| `/fr/roi`                                             | aperçu   | 8   | 8   | 7   | 6   | oui / oui      | flou               | oui         | partiel        |
| `/fr/secteurs`                                        | aperçu   | 9   | 9   | 6   | 4   | oui / non      | oui                | oui         | non            |
| `/fr/secteurs/btp_immobilier`                         | en ligne | 9,5 | 10  | 7   | 6   | oui / non      | oui                | oui         | non            |
| `/fr/simulateur`                                      | aperçu   | 6   | 6   | 3   | 3   | non / non      | flou               | non         | non            |
| `/fr/sites-web-augmentes`                             | en ligne | 10  | 10  | 8   | 8   | oui / oui      | oui                | oui         | oui            |
| `/fr/sites-web-augmentes/chatbot-rag`                 | en ligne | 7   | 7   | 8   | 8   | oui / oui      | flou               | faible      | oui            |
| `/fr/sous-processeurs`                                | en ligne | 10  | 10  | 2   | 3   | non / non      | flou               | non         | non            |
| `/fr/stack-ia`                                        | en ligne | 9   | 9   | 4   | 3   | non / non      | oui                | faible      | non            |
| `/fr/stack-ia/claude`                                 | en ligne | 9   | 9   | 2   | 1   | non / non      | non                | non         | non            |
| `/fr/tarifs`                                          | en ligne | 10  | 10  | 7   | 8   | oui / oui      | flou               | faible      | oui            |
| `/fr/transparence`                                    | en ligne | 9   | 9   | 6   | 5   | oui / non      | flou               | faible      | partiel        |
| `/fr/un-a-un`                                         | en ligne | 9   | 9   | 7   | 8   | oui / oui      | oui                | oui         | oui            |
| `/fr/visibilite-entreprise`                           | aperçu   | 10  | 10  | 6   | 5   | oui / non      | flou               | faible      | non            |
| `/fr/vivier-opposition`                               | en ligne | 10  | 10  | 5   | 4   | oui / non      | non                | faible      | partiel        |

## 6. Fiche de chaque page et plan de reprise

Chaque fiche donne le constat mesuré puis, puisque aucune page n’est à 9 partout, le plan de reprise. « Titre proposé » : proposition à valider ; aucun chiffre qui ne soit déjà sur la page.

### /fr

Dossier `src/app/[locale]/_v2027` · clé `accueil` (en ligne) · feuilles : `accueil.css`.

**Notes** : couleur 9,5 (ordinateur) et 9,5 (mobile) ; héros 8 (ordinateur) et 7 (mobile).

**Héros, constat**

- Titre actuel : « Mettez l’IA au travail chez vous . » (7 mots ; 3 ligne(s) à 116 px à l’ordinateur, 3 lignes à 66 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, illustration d'une maison-entreprise en coupe, six pièces où l'IA travaille ; mobile, même maison recadrée en quatre pièces, coupée en bas d'écran. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (56 mots, boutons : « Réserver un appel ») ; mobile : non (45 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, trois niveaux d'appui empilés (encart « Pour commencer », ligne « Ensuite », mention sous le bouton) ; pastille de publics en plus ; mobile, illustration coupée par le bas de l'écran (toit et étage visibles, le reste dessous) ; trois niveaux d'appui avant le bouton.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 25 jetons (sand-deep, terracotta, fg, paper, ink, fg-soft, pep-safran, mocha-soft, mocha-fg, terracotta-soft, terracotta-on-mocha, pep-vert-light, pep-or-light, pep-prune-light…) ; 1 valeur(s) hors jeton.
- Vu sur la capture : Tenue de charte ; l'illustration porte beaucoup de vert (plantes, pelouse) qui concurrence la brique.
- À corriger :
  - `#000000`, fill, 1 élément(s), ex. `path` → `fill="currentColor"` ou `var(--color-ink)`

**Plan de reprise**

- Titre proposé : « Mettez l'IA au travail : du temps et de la marge ».
- Ligne d’appui : « On commence par la Journée IA, dans vos locaux. »
- Visuel : Garder la maison en coupe, en remplaçant les verts par safran, pêche et brique.
- Ordinateur : Deux zones conservées : titre, une seule ligne d'appui, bouton brique ; l'encart « Pour commencer » devient le bouton secondaire contour. (héros : `public/refonte/pages/accueil.css:44 (.hero)`)
- Mobile : Titre un cran plus petit, une ligne d'appui, bouton pleine largeur, puis la maison entière visible au-dessus du bas d'écran.
- Couleurs : 1 teinte(s) hors jeton (−0.5). Appliquer les remplacements listés ci-dessus.

### /fr/a-propos

Dossier `src/app/[locale]/a-propos/_v2027` · clé `a-propos` (en ligne) · feuilles : `a-propos.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 5 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Axion-IA.com, start-up française de l’IA en entreprise » (7 mots ; 4 ligne(s) à 80 px à l’ordinateur, 3 lignes à 36 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, schéma abstrait : pastille Axion-IA.com reliée à cinq formes géométriques ; mobile, même schéma, entier, sous un intitulé « En bref » orphelin. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (59 mots, boutons : « Réserver un appel ») ; mobile : oui (61 mots, boutons : « Réserver un appel »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, titre de présentation, pas de gain ; paragraphe « en bref » sous le bouton ; schéma abstrait qui ne dit rien de l'équipe ; mobile, césure « start- / up » dans le titre ; intitulé « En bref » sans contenu au-dessus du schéma.
- LCP : ordinateur, image du héros sans fetchpriority="high" ; mobile, image du héros sans fetchpriority="high".

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 18 jetons (fg, border, paper, mocha-fg, terracotta-deep, fg-muted, bg, terracotta, pep-safran, pep-peche, sand, pep-jaune-clair, mocha, terracotta-on-mocha…) ; aucune valeur hors jeton.
- Vu sur la capture : Carré prune (violet) et triangle vert kaki dans le schéma : teintes étrangères à la charte. Bouton brique conforme.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Une équipe française met l’IA au service de vos résultats » (titre actuel : `src/app/[locale]/a-propos/_v2027/contenu-2027.ts:37`).
- Ligne d’appui : « Axion-IA.com intervient partout en France, dans vos locaux. »
- Visuel : Portrait d'équipe illustré (direction, spécialistes IA, développeurs) autour d'une table de travail, aux couleurs de la charte.
- Ordinateur : Deux zones : titre de gain, une ligne d'appui, bouton brique à gauche ; portrait d'équipe à droite ; le paragraphe « en bref » descend sous le héros.
- Mobile : Titre sans césure sur trois lignes, appui, bouton pleine largeur, portrait d'équipe recadré en bandeau visible dans l'écran.
- Technique : image du héros sans fetchpriority="high" → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.
- Couleurs : teinte étrangère vue sur la capture (−1). Appliquer les remplacements listés ci-dessus.

### /fr/accessibilite

Dossier `src/app/[locale]/accessibilite/_v2027` · clé `accessibilite` (en ligne) · feuilles : `legal.css`, `texte.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 3 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Déclaration d'accessibilité » (2 mots ; 1 ligne(s) à 80 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, aucun ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (119 mots, boutons : aucun bouton) ; mobile : non (218 mots, boutons : aucun bouton). Mobile composé à part : partiel.
- Défauts vus : ordinateur, page utilitaire : héros de texte seul, aucun bouton, toute la moitié droite vide ; appui en sigles (WCAG, RGAA) incompréhensible pour le lecteur ; mobile, héros de texte seul, aucun bouton principal ; les rubriques repliées arrivent vite, ce qui est bien.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 9 jetons (terracotta, fg, terracotta-deep, terracotta-soft, sand-deep, bg, paper, fg-soft, sand) ; aucune valeur hors jeton.
- Vu sur la capture : Tenue de charte (ivoire, brique, filet brique sous le héros). Rien d'étranger.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Un site utilisable par tous : notre déclaration d'accessibilité ».
- Ligne d’appui : « Ce qui est accessible, ce qui ne l'est pas encore, et comment nous le signaler. »
- Visuel : Schéma d'un écran lu de trois façons (clavier, lecteur d'écran, zoom) en pictogrammes brique et safran.
- Ordinateur : Deux zones : titre, une ligne d'appui en clair et bouton « Signaler un problème » à gauche ; schéma des trois accès à droite. (héros : `public/refonte/pages/legal.css:6 (.l-hero)`)
- Mobile : Titre, appui d'une ligne, bouton pleine largeur « Signaler un problème », schéma réduit en bandeau, puis les rubriques repliées.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : teinte étrangère vue sur la capture (−1). Appliquer les remplacements listés ci-dessus.

### /fr/actualites

Dossier `src/app/[locale]/actualites/_v2027` · clé `actualites` (aperçu) · feuilles : `actualites-connaissances.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 1 (ordinateur) et 2 (mobile).

**Héros, constat**

- Titre actuel : « Actualités IA pour dirigeants : ce qui sert vos résultats » (10 mots ; 4 ligne(s) à 80 px à l’ordinateur, 3 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, aucun ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (61 mots, boutons : aucun bouton) ; mobile : non (66 mots, boutons : aucun bouton). Mobile composé à part : non.
- Défauts vus : ordinateur, héros de texte seul sur aplat pêche, moitié droite entièrement vide ; aucun bouton (seul un lien RSS) ; deux-points rejeté en début de troisième ligne ; paragraphe « en bref » ; mobile, texte seul, aucun bouton ; double retour (fil d'Ariane puis « ‹ Accueil ») ; paragraphe de sept lignes.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 14 jetons (fg, border, paper, terracotta, terracotta-deep, mocha-fg, terracotta-soft, bg, ink, pep-peche, pep-safran, sand, mocha, terracotta-on-mocha) ; aucune valeur hors jeton.
- Vu sur la capture : Aplat pêche plein cadre au lieu du fond ivoire de l'étalon ; pastille safran en plus de l'accent brique, aucun bouton brique.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « L'actualité de l'IA triée pour vos résultats de dirigeant » (titre actuel : `src/app/[locale]/actualites/_v2027/contenu-2027.ts:5`).
- Ligne d’appui : « Chaque brève est sourcée, datée et expliquée sans jargon. »
- Visuel : Pile de trois brèves illustrées (titre, source, date) dont celle du dessus est la dernière parue, traitée comme une une de journal.
- Ordinateur : Deux zones : titre, appui, bouton brique « Lire la dernière brève » et lien RSS discret à gauche ; la pile de brèves à droite.
- Mobile : Titre sur trois lignes, appui, bouton pleine largeur, puis la brève du dessus en carte visible dans l'écran ; un seul fil d'Ariane.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/actualites/3-quick-wins-2026

Dossier `src/app/[locale]/actualites/[slug]/_v2027` · clé `actualite` (aperçu) · feuilles : `actualites-connaissances.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 3 (ordinateur) et 2 (mobile).

**Héros, constat**

- Titre actuel : « 3 quick-wins IA opérationnels en 2026 » (6 mots ; 2 ligne(s) à 80 px à l’ordinateur, 3 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, vignette générique « L'IA expliquée aux dirigeants », coupée en bas d'écran ; mobile, même vignette générique, entière, en bas d'écran. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (49 mots, boutons : aucun bouton) ; mobile : non (51 mots, boutons : aucun bouton). Mobile composé à part : partiel.
- Défauts vus : ordinateur, vignette générique sans rapport avec le sujet et rognée à 70 % ; aucun bouton ; pastille « reglementation » sans accent et hors sujet ; anglicisme « quick-wins » ; mobile, fil d'Ariane sur deux lignes puis « ‹ Actualités » collé à la pastille ; méta sur trois lignes ; aucun bouton ; vignette générique.
- LCP : ordinateur, image du héros sans width/height ; mobile, image du héros sans width/height.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 12 jetons (fg, mocha-fg, bg, terracotta-deep, sand, paper, terracotta, pep-peche, terracotta-soft, mocha, terracotta-on-mocha, mocha-fg-muted) ; aucune valeur hors jeton.
- Vu sur la capture : Aplat pêche plein cadre ; la vignette apporte un noir à halo orangé et un dégradé orange vif qui ne sont pas la tenue de l'étalon.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Trois tâches que l'IA prend en charge dès maintenant ».
- Ligne d’appui : « Factures, comptes rendus de réunion, tri des demandes entrantes. »
- Visuel : Triptyque illustré propre à la brève : une facture lue, un compte rendu rédigé, une demande triée, chacun avec sa coche brique.
- Ordinateur : Deux zones : pastille, titre, une ligne d'appui, méta sur une ligne et bouton brique « Réserver un appel » à gauche ; triptyque à droite, entier.
- Mobile : Un seul fil d'Ariane, titre, appui d'une ligne, méta sur une ligne, triptyque en bandeau, bouton pleine largeur au pouce.
- Technique : image du héros sans width/height → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/appel

Dossier `src/app/[locale]/appel/_v2027` · clé `appel` (en ligne) · feuilles : `appel.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 7 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Réserver un appel » (3 mots ; 1 ligne(s) à 68 px à l’ordinateur, 1 lignes à 37 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, illustration calendrier coché, écran de visio et bulle, sous une arche ; mobile, aucun. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (114 mots, boutons : aucun bouton) ; mobile : non (80 mots, boutons : « Nous écrire » (coupé)). Mobile composé à part : partiel.
- Défauts vus : ordinateur, page utilitaire (réservation) : pas de bouton dans le héros, l'action est la carte sous le filet ; appui de deux lignes plus un encart plus quatre liens d'aiguillage ; mobile, illustration, étapes et ligne d'appui supprimées : titre nu ; bouton « Nous écrire » coupé par le bas de l'écran ; message « créneaux indisponibles » à la place du calendrier (à vérifier hors capture locale).
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<p>), aucune image à charger en priorité ; mobile, aucune image de héros : l’élément LCP est un texte (<div>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 15 jetons (sand-deep, fg, terracotta, fg-soft, paper, terracotta-deep, fg-muted, bg, terracotta-soft, mocha, sand, rdv-halo, pep-safran, rdv-brique-pale…) ; aucune valeur hors jeton.
- Vu sur la capture : Tenue de charte ; safran et brique bien dosés. Bouton mobile en dégradé brique, proche de l'étalon.
- À corriger :
  - 122 code(s) en dur dans `src/app/[locale]/appel/_v2027/sprite-2027.ts` : l. 7 `#f5e3d8` → `var(--color-terracotta-soft)` ; l. 7 `#fff` → `var(--color-paper)` ; l. 7 `#2a2520` → `var(--color-mocha)` ; l. 7 `#b23f16` → `var(--color-terracotta)` ; l. 7 `#ffb000` → `var(--color-pep-safran)` ; l. 7 `#2a2520` → `var(--color-mocha)` ; … (liste complète au § 8)

**Plan de reprise**

- Titre proposé : « Un appel pour voir où gagner temps et marge » (titre actuel : `src/app/[locale]/appel/_v2027/contenu-2027.ts:52`).
- Ligne d’appui : « En visio ou par téléphone, sans engagement. »
- Visuel : Garder l'illustration calendrier et visio, propre à cette page.
- Ordinateur : Deux zones conservées ; les quatre liens d'aiguillage passent sous le choix du créneau, et le premier créneau disponible remonte dans le premier écran. (héros : `public/refonte/pages/appel.css:19 (.hero)`)
- Mobile : Titre de gain, une ligne d'appui, illustration réduite en vignette à droite du titre, puis le sélecteur de créneau directement sous le héros.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : codes écrits en dur dans les fichiers de la page (−1). Appliquer les remplacements listés ci-dessus.

### /fr/appel/reserver

Dossier `src/app/[locale]/appel/_v2027` · clé `appel` (en ligne) · feuilles : `appel.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 5 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Réserver un appel » (3 mots ; 1 ligne(s) à 68 px à l’ordinateur, 1 lignes à 37 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, même illustration calendrier et visio que la page /appel ; mobile, aucun. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (114 mots, boutons : aucun bouton) ; mobile : non (80 mots, boutons : « Nous écrire » (coupé)). Mobile composé à part : partiel.
- Défauts vus : ordinateur, écran strictement identique à /appel (même titre, même visuel, mêmes liens) : aucune différence visible ; pas de bouton dans le héros ; appui chargé ; mobile, identique à /appel mobile : pas de visuel, pas d'appui, bouton « Nous écrire » coupé, message « créneaux indisponibles ».
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<p>), aucune image à charger en priorité ; mobile, aucune image de héros : l’élément LCP est un texte (<div>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 15 jetons (sand-deep, fg, terracotta, fg-soft, paper, terracotta-deep, fg-muted, bg, terracotta-soft, mocha, sand, rdv-halo, pep-safran, rdv-brique-pale…) ; aucune valeur hors jeton.
- Vu sur la capture : Tenue de charte, identique à /appel.
- À corriger :
  - 122 code(s) en dur dans `src/app/[locale]/appel/_v2027/sprite-2027.ts` : l. 7 `#f5e3d8` → `var(--color-terracotta-soft)` ; l. 7 `#fff` → `var(--color-paper)` ; l. 7 `#2a2520` → `var(--color-mocha)` ; l. 7 `#b23f16` → `var(--color-terracotta)` ; l. 7 `#ffb000` → `var(--color-pep-safran)` ; l. 7 `#2a2520` → `var(--color-mocha)` ; … (liste complète au § 8)

**Plan de reprise**

- Titre proposé : « Choisissez votre créneau : un échange utile pour votre entreprise » (titre actuel : `src/app/[locale]/appel/_v2027/contenu-2027.ts:52`).
- Ligne d’appui : « En visio ou par téléphone, sans engagement. »
- Visuel : Le calendrier des créneaux lui-même mis en scène comme visuel (semaine en cours, créneaux libres en brique).
- Ordinateur : Héros réduit à une bande (étapes, titre, appui) et calendrier des créneaux visible entier dans le premier écran, en zone droite. (héros : `public/refonte/pages/appel.css:19 (.hero)`)
- Mobile : Étapes en ligne compacte, titre court, puis le calendrier des créneaux immédiatement, bouton de validation au pouce.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : codes écrits en dur dans les fichiers de la page (−1). Appliquer les remplacements listés ci-dessus.

### /fr/audit

Dossier `src/app/[locale]/audit/_v2027` · clé `audit` (en ligne) · feuilles : `audit.css`.

**Notes** : couleur 9,5 (ordinateur) et 9,5 (mobile) ; héros 8 (ordinateur) et 8 (mobile).

**Héros, constat**

- Titre actuel : « Audit IA en entreprise : où gagner du temps. » (9 mots ; 3 ligne(s) à 76 px à l’ordinateur, 3 lignes à 40 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, scène bureau : loupe sur liste, sablier, graphique, fiche d'opportunité superposée ; mobile, même scène recadrée sans la fiche, entière dans l'écran. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (99 mots, boutons : « Réserver un appel ») ; mobile : oui (33 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, encart « L'audit en bref » (paragraphe de quatre lignes) dans le premier écran ; titre coupé « en / entreprise : où / gagner » ; mobile, titre coupé avec « où » isolé en fin de ligne ; mention sous le bouton sur deux lignes.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 23 jetons (fg, terracotta, paper, pep-safran, mocha, ink, terracotta-soft, fg-soft, border, border-on-mocha, hm-sable-clair, terracotta-deep, mocha-fg, hm-ivoire-doux…) ; 1 valeur(s) hors jeton.
- Vu sur la capture : Tenue de charte ; un peu de vert dans l'illustration (cactus, flèche du graphique, étiquette « vérifié »).
- À corriger :
  - `#000000`, fill, 1 élément(s), ex. `path` → `fill="currentColor"` ou `var(--color-ink)`

**Plan de reprise**

- Titre proposé : « Sachez où l'IA vous fait gagner du temps » (titre actuel : `src/app/[locale]/audit/_v2027/contenu-2027.ts:35`).
- Ligne d’appui : « Les tâches que l'IA peut prendre, chiffrées. »
- Visuel : Garder la scène à la loupe avec la fiche d'opportunité, en la réservant à cette seule page.
- Ordinateur : Deux zones conservées ; l'encart « en bref » descend sous le filet pour que le héros respire comme l'étalon. (héros : `public/refonte/pages/audit.css:106 (.fm-hero)`)
- Mobile : Composition actuelle conservée, titre sur trois lignes sans mot isolé, mention sous le bouton sur une ligne.
- Couleurs : 1 teinte(s) hors jeton (−0.5). Appliquer les remplacements listés ci-dessus.

### /fr/audit/strategique-pme

Dossier `src/app/[locale]/audit/_v2027` · clé `audit-niveau` (aperçu) · feuilles : `audit.css`, `maillage.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 6 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « Audit stratégique IA : un plan chiffré pour la direction. » (10 mots ; 3 ligne(s) à 76 px à l’ordinateur, 3 lignes à 40 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, même scène loupe, sablier et graphique que la page Audit ; mobile, même scène, coupée aux trois quarts par le bas d'écran. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (81 mots, boutons : « Réserver un appel ») ; mobile : non (47 mots, boutons : « Réserver un appel »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, visuel identique à la page Audit voisine ; trois pastilles noires plus un encart « En bref » en paragraphe ; appui sur trois lignes ; mobile, visuel rejeté en bas et rogné ; pastilles sur deux rangées qui repoussent le bouton ; même visuel que la page Audit.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 22 jetons (border, paper, fg, terracotta, mocha, terracotta-deep, pep-safran, border-on-mocha, ink, terracotta-soft, fg-soft, mocha-fg, sand, bg…) ; aucune valeur hors jeton.
- Vu sur la capture : Pastilles mocha très foncées qui pèsent plus que le bouton brique ; même vert d'illustration que la page Audit.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Un plan chiffré pour décider où l'IA rapporte le plus » (titre actuel : `src/app/[locale]/audit/_v2027/contenu-2027.ts:322`).
- Ligne d’appui : « Plusieurs services regardés ensemble, une feuille de route commune. »
- Visuel : Feuille de route illustrée en trois phases, service par service, posée sur la table de direction.
- Ordinateur : Deux zones : titre, une ligne d'appui, bouton brique et bouton contour « Voir les niveaux d'audit » à gauche ; feuille de route à droite ; pastilles et encart sous le héros. (héros : `public/refonte/pages/audit.css:131 (.fm-fiche)`)
- Mobile : Titre, appui d'une ligne, bouton pleine largeur, feuille de route en bandeau entière dans l'écran ; pastilles reléguées dessous.

### /fr/audit/demande

Dossier `src/app/[locale]/audit/demande/_v2027` · clé `audit-demande` (aperçu) · feuilles : `audit.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 5 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « Votre audit IA : dites-nous ce que vous voulez gagner » (10 mots ; 4 ligne(s) à 76 px à l’ordinateur, 3 lignes à 40 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, aucun (le formulaire occupe la zone droite) ; mobile, aucun (début du formulaire). Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (142 mots, boutons : aucun bouton) ; mobile : non (42 mots, boutons : aucun bouton). Mobile composé à part : partiel.
- Défauts vus : ordinateur, page formulaire : titre de quatre lignes dont trois en italique brique, très lourd ; paragraphe « En bref » ; bouton d'envoi hors écran ; aucun visuel ; mobile, aucun visuel ; bouton d'envoi très loin sous l'écran ; le formulaire démarre bien dans l'écran, ce qui est le bon réflexe.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<em>) ; mobile, aucune image de héros : l’élément LCP est un texte (<em>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 18 jetons (border-strong, fg, paper, border, fg-soft, terracotta-deep, terracotta, terracotta-soft, bg, fg-muted, hm-ivoire-doux, mocha-fg, pep-mandarine, pep-braise…) ; aucune valeur hors jeton.
- Vu sur la capture : Tenue de charte ; l'italique brique couvre les trois quarts du titre au lieu d'un mot d'accent.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Dites-nous ce que vous voulez gagner avec l'IA » (titre actuel : `src/app/[locale]/audit/demande/_v2027/Corps.tsx:29`).
- Ligne d’appui : « Six questions, et un spécialiste vous répond. »
- Visuel : Petite frise illustrée des trois temps (vous répondez, un spécialiste lit, vous recevez un devis écrit) au-dessus du formulaire.
- Ordinateur : Deux zones : à gauche titre sur deux lignes, appui et frise des trois temps ; à droite le formulaire, raccourci en étapes pour que le bouton brique soit visible. (héros : `public/refonte/pages/audit.css:131 (.fm-fiche)`)
- Mobile : Titre sur deux lignes, appui, frise compacte en une rangée, puis formulaire par étapes avec bouton « Continuer » au pouce.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/avis

Dossier `src/app/[locale]/avis/_v2027` · clé `avis` (en ligne) · feuilles : `avis.css`.

**Notes** : couleur 7 (ordinateur) et 7 (mobile) ; héros 3 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Avis clients Axion-IA.com » (3 mots ; 1 ligne(s) à 80 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, aucun ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (90 mots, boutons : « Déposer un avis ») ; mobile : non (35 mots, boutons : « Déposer un avis »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, héros de texte seul sur aplat brun-rouge, moitié droite vide ; titre-étiquette sans gain ; bouton brique presque fondu dans le fond ; mobile, texte seul ; bouton peu détaché du fond ; grand vide sous le bouton avant la section suivante.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<h2>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 11 jetons (border, fg, paper, terracotta-deep, terracotta, bg, pep-jaune-clair, sand, ink, pep-safran, hm-ivoire-doux) ; aucune valeur hors jeton.
- Vu sur la capture : Aplat brun-rouge plus sombre que la brique de marque, accent du titre en safran et non en brique ; bouton brique sur fond brique foncé, contraste de forme insuffisant.
- À corriger :
  - **contraste 1,00:1** (seuil 4,5), au premier écran : lien « Comment nous contrôlons les avis » (a.av-lien) : texte #8c3010 sur aplat #8c3010 → couleur du lien → var(--color-mocha-fg) (#f7f3ea, 8,9:1 sur brique foncé) dans public/refonte/pages/avis.css (.av-lien)

**Plan de reprise**

- Titre proposé : « Ce que nos clients disent de leurs résultats avec l'IA » (titre actuel : `src/app/[locale]/avis/_v2027/CorpsHub.tsx:59`).
- Ligne d’appui : « Chaque avis est relu à la main, positif comme négatif. »
- Visuel : Carte d'avis illustrée (étoiles, citation courte, mention « relu à la main ») inclinée comme une fiche posée, propre à cette page.
- Ordinateur : Deux zones sur fond ivoire : titre, appui, bouton brique « Lire les avis » et bouton contour « Déposer un avis » à gauche ; carte d'avis à droite. (héros : `public/refonte/pages/avis.css:51 (.p27-sec)`)
- Mobile : Titre sur trois lignes, appui, bouton pleine largeur, carte d'avis en dessous visible dans l'écran.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : contraste sous AA confirmé (−2) ; tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/avis/charte

Dossier `src/app/[locale]/avis/_v2027` · clé `avis-charte` (en ligne) · feuilles : `avis.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 4 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Comment nous contrôlons les avis » (5 mots ; 1 ligne(s) à 80 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, aucun ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (95 mots, boutons : « Déposer un avis ») ; mobile : non (37 mots, boutons : « Déposer un avis »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, page utilitaire : héros de texte seul, même gabarit que la page Avis (seul le titre change) ; droite vide sous le titre ; bouton fondu dans le fond ; mobile, fil d'Ariane sur deux lignes ; texte seul ; bouton peu détaché du fond.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 11 jetons (fg, border, paper, terracotta-deep, terracotta, bg, pep-jaune-clair, sand, ink, pep-safran, hm-ivoire-doux) ; aucune valeur hors jeton.
- Vu sur la capture : Même aplat brun-rouge et même accent safran que la page Avis : tenue différente de l'étalon, bouton brique peu visible.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Des avis que vous pouvez croire : nos règles de contrôle » (titre actuel : `src/app/[locale]/avis/_v2027/contenu-2027.ts:7`).
- Ligne d’appui : « Qui peut déposer, comment c'est relu, ce qui est publié. »
- Visuel : Schéma du parcours d'un avis en quatre étapes (dépôt, relecture, publication, réponse) avec une coche brique à chaque étape.
- Ordinateur : Deux zones sur fond ivoire : titre, appui, bouton brique « Lire les règles » à gauche ; schéma du parcours à droite. (héros : `public/refonte/pages/avis.css:51 (.p27-sec)`)
- Mobile : Fil d'Ariane sur une ligne, titre, appui, bouton pleine largeur, schéma en frise verticale compacte visible dans l'écran.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/avis/deposer

Dossier `src/app/[locale]/avis/deposer/_v2027` · clé `avis-deposer` (aperçu) · feuilles : `avis.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 4 (ordinateur) et 2 (mobile).

**Héros, constat**

- Titre actuel : « Déposer un avis » (3 mots ; 1 ligne(s) à 80 px à l’ordinateur, 1 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, aucun (formulaire à étoiles sous le héros) ; mobile, code QR « Scannez pour laisser un avis ». Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (113 mots, boutons : aucun bouton) ; mobile : non (54 mots, boutons : aucun bouton). Mobile composé à part : non.
- Défauts vus : ordinateur, page formulaire : héros de texte seul, droite vide ; pas de bouton ; appui en phrase longue ; le formulaire commence heureusement dans l'écran ; mobile, un code QR à scanner est affiché sur le téléphone lui-même, à la place du formulaire : contresens d'usage ; aucun bouton ; texte seul.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, image du héros sans fetchpriority="high".

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 12 jetons (border-strong, fg, paper, terracotta, terracotta-deep, border, fg-muted, bg, pep-jaune-clair, fg-soft, terracotta-soft, sand) ; aucune valeur hors jeton.
- Vu sur la capture : Même aplat brun-rouge et accent safran que les pages Avis ; étoiles grises beiges peu engageantes avant sélection.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Votre retour compte : dites ce que l’IA vous a apporté » (titre actuel : `src/app/[locale]/avis/deposer/_v2027/CorpsDeposer.tsx:34`).
- Ligne d’appui : « Relu avant publication, positif ou critique. »
- Visuel : Les cinq étoiles en grand, mises en scène comme visuel cliquable (safran au survol), qui ouvrent directement le formulaire.
- Ordinateur : Deux zones sur fond ivoire : titre, appui et les trois étapes en frise à gauche ; grandes étoiles et début du formulaire à droite. (héros : `public/refonte/pages/avis.css:51 (.p27-sec)`)
- Mobile : Titre, appui, grandes étoiles au pouce dans le premier écran ; code QR retiré du mobile ; étapes sous le formulaire.
- Technique : image du héros sans fetchpriority="high" → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/blog

Dossier `src/app/[locale]/blog/_v2027` · clé `blog` (en ligne) · feuilles : `blog.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 4 (ordinateur) et 3 (mobile).

**Héros, constat**

- Titre actuel : « Le blog de l’IA en entreprise » (6 mots ; 2 ligne(s) à 72 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, illustration de trois engrenages au-dessus d'une route, vignette de l'article à la une ; mobile, mêmes engrenages, en bas d'écran, masqués par la barre fixe. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (106 mots, boutons : « Chercher », « Audit », « Formations ») ; mobile : non (72 mots, boutons : « Chercher », « Audit », « Formations »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, grand vide sous la navigation ; titre-étiquette ; paragraphe de cinq lignes ; le seul bouton brique est « Chercher », plus cinq pastilles ; « Mis à jour » rogné en bas ; visuel partagé avec les articles ; mobile, rangée de pastilles qui déborde (« Mise en p » coupé) ; visuel rejeté en bas et recouvert par la barre fixe « Réserver un appel » ; paragraphe de cinq lignes.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 16 jetons (mocha, fg, terracotta, paper, fg-soft, sand-deep, sand, terracotta-soft, terracotta-deep, pep-safran, bg, ink, pep-peche, mocha-fg…) ; 1 teinte(s) `color-mix` ; aucune valeur hors jeton.
- Vu sur la capture : Étiquette safran inclinée à ombre noire, engrenage gris froid dans le visuel ; le bouton brique principal est un bouton de recherche.
- À corriger :
  - teinte `#fadc8f` fabriquée par `color-mix(in srgb,var(--color-pep-creme-lin) 60%,var(--color-pep-safran)` (`public/refonte/pages/blog.css:782`) → la remplacer par un jeton exact ou créer le jeton dans la charte (§ 17)

**Plan de reprise**

- Titre proposé : « Des idées concrètes pour gagner du temps avec l'IA » (titre actuel : `src/app/[locale]/blog/_v2027/Corps.tsx:148`).
- Ligne d’appui : « Guides, analyses et définitions pour les dirigeants. »
- Visuel : L'article à la une en grande carte éditoriale avec une illustration propre au sujet du moment, jamais les engrenages communs.
- Ordinateur : Deux zones remontées sous la navigation : titre, une ligne d'appui, recherche et bouton brique « Lire l'article à la une » à gauche ; carte à la une à droite ; pastilles sous le héros. (héros : `public/refonte/pages/blog.css:744 (.band)`)
- Mobile : Titre, appui d'une ligne, carte à la une visible entière, recherche repliée en icône ; pastilles en rangée défilante avec amorce nette.

### /fr/blog/automatisation-comptable-roi

Dossier `src/app/[locale]/blog/_v2027` · clé `blog-article` (en ligne) · feuilles : `blog.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 4 (ordinateur) et 6 (mobile).

**Héros, constat**

- Titre actuel : « Automatisation comptable : calcul du ROI sur 12 mois » (9 mots ; 2 ligne(s) à 62 px à l’ordinateur, 3 lignes à 32 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, mêmes engrenages génériques que le blog, coupés à mi-hauteur ; mobile, mêmes engrenages en bandeau pleine largeur, entiers. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (55 mots, boutons : aucun bouton) ; mobile : oui (62 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, visuel identique à celui du hub du blog et rogné à moitié ; aucun bouton ; deux-points rejeté en début de deuxième ligne ; tiers droit vide à côté du titre ; mobile, visuel identique au hub ; méta sur trois lignes ; la barre fixe recouvre la légende de l'illustration.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 15 jetons (fg, fg-soft, terracotta-deep, sand-deep, paper, bg, sand, border, terracotta, mocha-fg, terracotta-soft, ink, pep-safran, pep-or-light…) ; 1 teinte(s) `color-mix` ; aucune valeur hors jeton.
- Vu sur la capture : Tenue de charte ; engrenage gris froid dans l'illustration ; pas de mot d'accent brique dans le titre.
- À corriger :
  - teinte `#fadc8f` fabriquée par `color-mix(in srgb,var(--color-pep-creme-lin) 60%,var(--color-pep-safran)` (`public/refonte/pages/blog.css:782`) → la remplacer par un jeton exact ou créer le jeton dans la charte (§ 17)

**Plan de reprise**

- Titre proposé : « Automatiser la comptabilité : ce que cela rapporte sur 12 mois ».
- Ligne d’appui : « Le calcul détaillé, poste par poste. »
- Visuel : Courbe illustrée coût puis gain sur douze mois, avec le point de bascule marqué en brique, propre à cet article.
- Ordinateur : Deux zones : rubrique, titre, appui, auteur et bouton brique « Réserver un appel » à gauche ; la courbe sur douze mois à droite, entière. (héros : `public/refonte/pages/blog.css:744 (.band)`)
- Mobile : Titre, appui d'une ligne, méta sur une ligne, courbe en bandeau, bouton fixe au pouce sans recouvrir la légende.

### /fr/blog/categorie/blog-audits-ia

Dossier `src/app/[locale]/blog/_v2027` · clé `blog-rubrique` (aperçu) · feuilles : `blog.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 3 (ordinateur) et 3 (mobile).

**Héros, constat**

- Titre actuel : « Audit IA : les articles » (5 mots ; 2 ligne(s) à 80 px à l’ordinateur, 1 lignes à 36 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, vignette sombre « Audit : le blog » avec bulles orange vif ; mobile, même vignette, entière, sous le bouton. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (58 mots, boutons : « Voir la prestation ») ; mobile : oui (51 mots, boutons : « Voir la prestation »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, vignette qui répète le titre en texte au lieu d'illustrer ; titre-étiquette ; paragraphe « en bref » ; bouton blanc à double flèche (deux flèches côte à côte) ; mobile, double retour (fil d'Ariane puis « ‹ Le blog ») ; paragraphe de six lignes ; double flèche dans le bouton ; vignette redondante.
- LCP : ordinateur, image du héros sans fetchpriority="high" ; mobile, image du héros sans fetchpriority="high".

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 15 jetons (border-strong, paper, ink, fg, bg, terracotta, sand, terracotta-deep, mocha-fg, mocha, pep-jaune-clair, pep-peche, pep-safran, terracotta-on-mocha…) ; aucune valeur hors jeton.
- Vu sur la capture : Aplat brun-rouge, bouton principal blanc et non brique, orange vif presque fluo et noir dans la vignette : trois écarts à la tenue de l'étalon.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Audit IA : les articles pour décider où gagner du temps ».
- Ligne d’appui : « Ce qu'il faut vérifier avant de se lancer. »
- Visuel : Pile de trois couvertures d'articles de la rubrique, surmontée d'une loupe brique, sans texte répété.
- Ordinateur : Deux zones sur fond ivoire : titre, appui, bouton brique « Lire le dernier article » et bouton contour « Voir la prestation » à gauche ; pile de couvertures à droite.
- Mobile : Un seul fil d'Ariane, titre, appui d'une ligne, bouton pleine largeur, pile de couvertures en bandeau visible dans l'écran.
- Technique : image du héros sans fetchpriority="high" → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/cartographie

Dossier `src/app/[locale]/cartographie/_v2027` · clé `cartographie` (en ligne) · feuilles : `actualites-connaissances.css`, `galerie-guides-stack.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 5 (ordinateur) et 3 (mobile).

**Héros, constat**

- Titre actuel : « Cartographie IA de l’entreprise : où gagner temps et marge » (10 mots ; 4 ligne(s) à 80 px à l’ordinateur, 3 lignes à 36 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, illustration d'une carte de points reliés sous une loupe ; mobile, même carte, coupée par le bas de l'écran. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (63 mots, boutons : aucun bouton) ; mobile : non (65 mots, boutons : aucun bouton). Mobile composé à part : non.
- Défauts vus : ordinateur, aucun bouton dans le héros ; paragraphe « en bref » de trois lignes ; titre sur quatre lignes ; visuel assez générique (repris des ressources) ; mobile, double retour (fil d'Ariane puis « ‹ Accueil ») ; paragraphe de six lignes ; aucun bouton ; visuel rejeté en bas et rogné.
- LCP : ordinateur, l’élément LCP est un texte (<h1>), pas l’image du héros ; mobile, l’élément LCP est un texte (<p>), pas l’image du héros.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 25 jetons (fg, border, paper, mocha, terracotta, fg-soft, ink, terracotta-deep, sand, bg, terracotta-soft, pep-mandarine, pep-safran, mocha-fg…) ; aucune valeur hors jeton.
- Vu sur la capture : Aplat pêche plein cadre, pastille safran et aucun bouton brique ; point vert et gris froids dans l'illustration.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Voyez, service par service, où gagner temps et marge » (titre actuel : `src/app/[locale]/cartographie/_v2027/contenu-2027.ts:12`).
- Ligne d’appui : « Une revue de vos tâches, dans vos locaux. »
- Visuel : Plan illustré de l'entreprise vue de dessus, service par service, avec les zones de gain surlignées en brique et safran.
- Ordinateur : Deux zones : titre sur trois lignes, une ligne d'appui, bouton brique « Réserver un appel » à gauche ; plan de l'entreprise à droite ; « en bref » sous le héros.
- Mobile : Un seul fil d'Ariane, titre, appui d'une ligne, bouton pleine largeur, plan recadré sur deux services visible dans l'écran.
- Technique : l’élément LCP est un texte (<h1>), pas l’image du héros ; l’élément LCP est un texte (<p>), pas l’image du héros → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/ce-que-l-ia-fait

Dossier `src/app/[locale]/ce-que-l-ia-fait/_v2027` · clé `cas-usage-hub` (aperçu) · feuilles : `cas-usage-hub.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 6 (ordinateur) et 6 (mobile).

**Héros, constat**

- Titre actuel : « Ce que l’IA fait pour vous, et ce que vous validez » (11 mots ; 3 ligne(s) à 68 px à l’ordinateur, 3 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, maquette de carte « L'IA prépare » : trois tâches à valider ; mobile, frise de trois pictogrammes : e-mail, éclair, coche. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (79 mots, boutons : « Réserver un appel ») ; mobile : oui (67 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, paragraphe de quatre lignes en encart sous le titre ; titre de onze mots ; la carte blanche a peu de poids face au titre ; mobile, paragraphe de sept lignes centré avant le bouton ; frise de pictogrammes petite et moins parlante que la carte ordinateur.
- LCP : ordinateur, image du héros sans fetchpriority="high" ; mobile, l’élément LCP est un texte (<p>), pas l’image du héros ; image du héros sans fetchpriority="high".

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 16 jetons (sand-deep, border-on-mocha, pep-safran, terracotta, paper, fg, mocha-fg, fg-soft, mocha, mocha-soft, bg, terracotta-soft, ink, terracotta-deep…) ; aucune valeur hors jeton.
- Vu sur la capture : Tenue de charte, bouton brique conforme ; visuel presque monochrome (blanc et pêche), sans touche safran.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « L'IA prépare vos tâches, vous validez et gagnez du temps » (titre actuel : `src/app/[locale]/ce-que-l-ia-fait/_v2027/contenu-2027.ts:10`).
- Ligne d’appui : « Trois exemples à lire, tâche par tâche. »
- Visuel : Garder la carte « L'IA prépare » en lui donnant du relief : une ligne passée en « Validé » avec coche brique et touche safran.
- Ordinateur : Deux zones conservées : titre, une ligne d'appui, bouton brique à gauche ; carte agrandie à droite ; l'encart explicatif descend sous le filet. (héros : `public/refonte/pages/cas-usage-hub.css:11 (.hb-hero)`)
- Mobile : Titre, appui d'une ligne, bouton pleine largeur, puis la carte « L'IA prépare » à deux lignes à la place de la frise de pictogrammes.
- Technique : image du héros sans fetchpriority="high" ; l’élément LCP est un texte (<p>), pas l’image du héros → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.

### /fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel

Dossier `src/app/[locale]/ce-que-l-ia-fait/tableaux-de-bord-sans-excel/_v2027` · clé `cas-usage` (aperçu) · feuilles : `cas-usage-tableau.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 8 (ordinateur) et 8 (mobile).

**Héros, constat**

- Titre actuel : « Vos chiffres à jour, sans recopier Excel » (7 mots ; 2 ligne(s) à 60 px à l’ordinateur, 2 lignes à 34 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, schéma : trois tableurs reliés par pointillés à un tableau de bord ; mobile, même schéma recomposé en vertical, tableurs en haut, tableau dessous. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (89 mots, boutons : « Réserver un appel ») ; mobile : non (71 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, paragraphe de cinq lignes sous le titre ; illustration pâle et un peu petite pour sa zone ; mobile, paragraphe de cinq lignes ; le bas du tableau de bord est coupé par le bas de l'écran.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 19 jetons (border, terracotta, fg, paper, mocha-fg, sand-deep, terracotta-soft, fg-soft, pep-safran, terracotta-deep, ink, bg, sand, mocha…) ; 2 teinte(s) `color-mix` ; 2 valeur(s) hors jeton.
- Vu sur la capture : Tenue conforme : brique, safran, ivoire, un seul bouton brique.
- À corriger :
  - `#458d62`, fond/bordure/stroke, 6 élément(s), ex. `span.cu-action__n` → `--color-rdv-ok` (`#1f6b3a`) ou `--color-pep-vert` (`#1c5b38`)
  - `#e2f1e7`, fond, 4 élément(s), ex. `li.cu-tb-ok` → `--color-rdv-ok-fond` (`#e8f4ec`)
  - teinte `#bee2cb` fabriquée par `color-mix(in srgb, var(--color-pep-vert-light) 45%, var(--color-paper)` (`public/refonte/pages/cas-usage-tableau.css:128`) → la remplacer par un jeton exact ou créer le jeton dans la charte (§ 17)
  - teinte `#193d27` fabriquée par `color-mix(in srgb, var(--color-pep-vert) 60%, var(--color-ink)` (`public/refonte/pages/cas-usage-tableau.css:240`) → la remplacer par un jeton exact ou créer le jeton dans la charte (§ 17)

**Plan de reprise**

- Titre : garder (`src/app/[locale]/ce-que-l-ia-fait/tableaux-de-bord-sans-excel/_v2027/contenu-2027.ts:14`).
- Ligne d’appui : « Vos fichiers Excel reliés, une seule page toujours à jour. »
- Visuel : Garder le schéma tableurs vers tableau de bord, en plus contrasté et agrandi, avec une courbe brique bien lisible.
- Ordinateur : Deux zones : titre, une ligne d'appui et bouton à gauche ; schéma agrandi à droite sur toute la hauteur du héros. (héros : `public/refonte/pages/cas-usage-tableau.css:77 (.cu-hero)`)
- Mobile : Titre, une ligne, bouton pleine largeur, puis schéma vertical réduit pour tenir entier dans l'écran.
- Couleurs : 2 teinte(s) hors jeton (−1). Appliquer les remplacements listés ci-dessus.

### /fr/ce-que-l-ia-fait/trier-les-e-mails

Dossier `src/app/[locale]/ce-que-l-ia-fait/trier-les-e-mails/_v2027` · clé `cas-usage` (aperçu) · feuilles : `cas-usage-emails.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 7 (ordinateur) et 7 (mobile).

**Héros, constat**

- Titre actuel : « Vos e-mails triés par l’IA, vos réponses préparées » (8 mots ; 3 ligne(s) à 60 px à l’ordinateur, 3 lignes à 34 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, schéma : enveloppes en vrac, étoile IA, trois piles classées ; mobile, même schéma en vertical, enveloppes puis piles, coupé en bas. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (78 mots, boutons : « Réserver un appel ») ; mobile : non (65 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, paragraphe de quatre lignes ; le titre décrit le mécanisme, pas le temps gagné ; mobile, paragraphe de cinq lignes ; la troisième pile du schéma sort de l'écran.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 19 jetons (border, fg, terracotta, paper, fg-soft, mocha-fg, terracotta-soft, sand-deep, pep-vert, pep-safran, terracotta-deep, ink, bg, mocha…) ; 1 teinte(s) `color-mix` ; 2 valeur(s) hors jeton.
- Vu sur la capture : Tenue conforme : brique et safran sur ivoire.
- À corriger :
  - `#e2f1e7`, fond, 5 élément(s), ex. `li.cu-em-ok` → `--color-rdv-ok-fond` (`#e8f4ec`)
  - `#458d62`, fond/bordure, 5 élément(s), ex. `span.cu-action__n` → `--color-rdv-ok` (`#1f6b3a`) ou `--color-pep-vert` (`#1c5b38`)
  - teinte `#bee2cb` fabriquée par `color-mix(in srgb, var(--color-pep-vert-light) 45%, var(--color-paper)` (`public/refonte/pages/cas-usage-emails.css:124`) → la remplacer par un jeton exact ou créer le jeton dans la charte (§ 17)

**Plan de reprise**

- Titre proposé : « Moins de temps dans vos e-mails, plus pour vos clients » (titre actuel : `src/app/[locale]/ce-que-l-ia-fait/trier-les-e-mails/_v2027/contenu-2027.ts:14`).
- Ligne d’appui : « L'IA trie et prépare les réponses ; rien ne part sans vous. »
- Visuel : Garder le schéma des enveloppes triées en trois piles, avec la pile « à répondre » mise en avant.
- Ordinateur : Deux zones : titre court, une ligne, bouton à gauche ; schéma de tri agrandi à droite. (héros : `public/refonte/pages/cas-usage-emails.css:77 (.cu-hero)`)
- Mobile : Titre, une ligne, bouton pleine largeur, puis schéma vertical resserré visible en entier.
- Couleurs : 2 teinte(s) hors jeton (−1). Appliquer les remplacements listés ci-dessus.

### /fr/ce-que-l-ia-fait/veille-appels-d-offres

Dossier `src/app/[locale]/ce-que-l-ia-fait/veille-appels-d-offres/_v2027` · clé `cas-usage` (aperçu) · feuilles : `cas-usage-veille.css`.

**Notes** : couleur 8 (ordinateur) et 8 (mobile) ; héros 7 (ordinateur) et 6 (mobile).

**Héros, constat**

- Titre actuel : « Votre veille d’appels d’offres faite par l’IA, les bons marchés repérés à temps » (13 mots ; 4 ligne(s) à 60 px à l’ordinateur, 4 lignes à 34 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, schéma entonnoir : avis publiés filtrés en « à regarder » ou « à écarter » ; mobile, schéma redessiné : avis, loupe ronde, pastilles de note, coupé en bas. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (89 mots, boutons : « Réserver un appel ») ; mobile : non (69 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, titre de treize mots sur quatre lignes ; paragraphe de quatre lignes ; petits libellés peu lisibles dans le schéma ; mobile, titre sur cinq lignes et paragraphe de six lignes ; schéma coupé ; le retour affiche « Exemples » au lieu du nom de la rubrique.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 17 jetons (mocha-fg, terracotta, fg, paper, border, fg-soft, mocha, bg, pep-vert, ink, mocha-soft, terracotta-deep, terracotta-soft, sand-deep…) ; 2 valeur(s) hors jeton.
- Vu sur la capture : Pastilles « À regarder » en vert : teinte étrangère à la charte.
- À corriger :
  - `#c57a58`, bordure, 4 élément(s), ex. `div.cu-demo__l` → `--color-terracotta-on-mocha` (`#eb8560`)
  - `#e2f1e7`, fond, 2 élément(s), ex. `span.cu-demo__t` → `--color-rdv-ok-fond` (`#e8f4ec`)

**Plan de reprise**

- Titre proposé : « Ne ratez plus un appel d'offres fait pour vous » (titre actuel : `src/app/[locale]/ce-que-l-ia-fait/veille-appels-d-offres/_v2027/contenu-2027.ts:14`).
- Ligne d’appui : « Chaque matin, les avis de votre activité, déjà triés. »
- Visuel : Garder l'entonnoir avis vers note du matin, pastilles en safran et brique à la place du vert.
- Ordinateur : Deux zones : titre sur deux lignes, une ligne d'appui, bouton à gauche ; entonnoir agrandi à droite. (héros : `public/refonte/pages/cas-usage-veille.css:78 (.cu-hero)`)
- Mobile : Titre sur trois lignes, une ligne, bouton pleine largeur, puis schéma mobile ramené à deux avis pour tenir dans l'écran.
- Couleurs : 2 teinte(s) hors jeton (−1) ; teinte étrangère vue sur la capture (−1). Appliquer les remplacements listés ci-dessus.

### /fr/centre-aide

Dossier `src/app/[locale]/centre-aide/_v2027` · clé `aide` (en ligne) · feuilles : `aide.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 6 (ordinateur) et 6 (mobile).

**Héros, constat**

- Titre actuel : « Centre d’aide : trouver une réponse rapide » (7 mots ; 2 ligne(s) à 68 px à l’ordinateur, 2 lignes à 34 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, pictogramme : bulle point d'interrogation et carte safran cochée ; mobile, même pictogramme, très petit, sous le champ de recherche. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (57 mots, boutons : « Avant l'intervention 1 article » (coupé), « Comprendre un audit IA 1 article » (coupé), « Mise en place de l’IA 1 article » (coupé)) ; mobile : non (57 mots, boutons : aucun bouton). Mobile composé à part : partiel.
- Défauts vus : ordinateur, pas de bouton principal (seul un champ de recherche) ; paragraphe de trois lignes ; pictogramme générique perdu dans une zone droite vide ; mobile, pas de bouton ; paragraphe de cinq lignes ; pictogramme réduit à une vignette en bas d'écran.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité ; mobile, visuel en SVG en ligne : l’élément LCP est un texte (<p>), aucune image à charger en priorité.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 16 jetons (sand-deep, terracotta-deep, fg, paper, mocha-fg, fg-soft, mocha, pep-safran, ink, bg, terracotta, terracotta-soft, sand, pep-peche…) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme ; aucun aplat brique de bouton dans le héros, le champ de recherche à contour mocha porte seul l'action.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Trouvez votre réponse tout de suite, sans nous attendre » (titre actuel : `src/app/[locale]/centre-aide/_v2027/contenu-2027.ts:47`).
- Ligne d’appui : « Six thèmes, des réponses courtes. »
- Visuel : Une pile de fiches-questions réelles du centre d'aide (journée, audit, facturation) dont une s'ouvre sur sa réponse.
- Ordinateur : Deux zones : titre, une ligne, champ de recherche avec bouton brique « Chercher » à gauche ; pile de fiches à droite. (héros : `public/refonte/pages/aide.css:6 (.ai-hero)`)
- Mobile : Titre, champ de recherche et bouton brique au pouce, puis fiches-questions en bande horizontale.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/centre-aide/perimetre-audit-ia

Dossier `src/app/[locale]/centre-aide/_v2027` · clé `aide-article` (en ligne) · feuilles : `aide.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 3 (ordinateur) et 2 (mobile).

**Héros, constat**

- Titre actuel : « Quel est le périmètre d'un audit IA Axion-IA.com ? » (9 mots ; 3 ligne(s) à 80 px à l’ordinateur, 3 lignes à 36 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, carré mocha avec une loupe, simple pictogramme ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (88 mots, boutons : aucun bouton) ; mobile : non (77 mots, boutons : aucun bouton). Mobile composé à part : non.
- Défauts vus : ordinateur, aucun bouton ; titre en question sans gain ; « de lecturemise à jour » collé sans espace ; pictogramme générique en guise de visuel ; mobile, aucun visuel, aucun bouton ; fil d'Ariane sur trois lignes qui mange le haut ; « de lecturemise à jour » collé.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 16 jetons (sand-deep, terracotta-deep, fg, fg-soft, paper, pep-safran, ink, mocha-fg, bg, terracotta-soft, terracotta, mocha, pep-peche, sand…) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme (mocha, safran, brique) ; rien d'étranger.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « L'audit IA vous montre où gagner et par où commencer » (titre actuel : `src/app/[locale]/centre-aide/_v2027/structure-2027.ts:122`).
- Ligne d’appui : « Page d'aide : le gain est une réponse nette. État des lieux, gains classés, plan par priorité. »
- Visuel : Un schéma en trois cartes numérotées (état des lieux, gains classés, plan) repris du contenu de l'article.
- Ordinateur : Deux zones : titre court, la phrase « En bref » en appui, bouton brique « Réserver un appel » à gauche ; les trois cartes à droite. (héros : `public/refonte/pages/aide.css:6 (.ai-hero)`)
- Mobile : Fil d'Ariane réduit à un retour, titre, une ligne, bouton pleine largeur, puis les trois cartes empilées en petit.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : teinte étrangère vue sur la capture (−1). Appliquer les remplacements listés ci-dessus.

### /fr/charte-editoriale

Dossier `src/app/[locale]/charte-editoriale/_v2027` · clé `charte-editoriale` (en ligne) · feuilles : `methodo-transparence.css`, `charte-corrections.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 6 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « Charte éditoriale : comment nous écrivons » (6 mots ; 2 ligne(s) à 49 px à l’ordinateur, 2 lignes à 33 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, illustration : feuille « Charte » cochée, crayon safran, sceau bouclier, euro barré ; mobile, même illustration, à moitié hors écran, sous la pastille safran. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (75 mots, boutons : « Transparence IA », « Corrections ») ; mobile : non (64 mots, boutons : « Transparence IA », « Corrections »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, pas de bouton principal brique : trois onglets dont un mocha ; paragraphe de quatre lignes ; titre descriptif ; mobile, paragraphe de six lignes ; trois onglets sur deux rangs ; illustration coupée à moitié ; pastille « Charte publique » qui déborde à droite.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<p>), aucune image à charger en priorité ; mobile, visuel en SVG en ligne : l’élément LCP est un texte (<p>), aucune image à charger en priorité.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 18 jetons (sand-deep, fg, ink, terracotta, paper, pep-safran, fg-soft, mocha-fg, bg, sand, mocha, pep-peche, border-on-mocha, terracotta-deep…) ; aucune valeur hors jeton.
- Vu sur la capture : Onglet actif mocha au lieu d'un bouton brique ; le reste conforme.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Des contenus sourcés et datés, pour décider sans vous tromper ».
- Ligne d’appui : « Aucun contenu sponsorisé, aucune citation payée. »
- Visuel : Garder l'illustration de la charte cochée avec crayon et sceau, propre à cette page.
- Ordinateur : Deux zones : titre, une ligne, bouton brique « Lire la charte » et les onglets en liens discrets ; illustration à droite. (héros : `public/refonte/pages/methodo-transparence.css:10 (.mt-hero)`)
- Mobile : Titre, une ligne, bouton pleine largeur, illustration recadrée sur la feuille cochée, onglets renvoyés dessous.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/comparaisons

Dossier `src/app/[locale]/comparaisons/_v2027` · clé `comparatifs` (aperçu) · feuilles : `comparatifs-observatoire.css`.

**Notes** : couleur 9,5 (ordinateur) et 9,5 (mobile) ; héros 8 (ordinateur) et 7 (mobile).

**Héros, constat**

- Titre actuel : « Comparatifs IA : que choisir pour votre entreprise ? » (9 mots ; 3 ligne(s) à 80 px à l’ordinateur, 3 lignes à 38 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, schéma : point d'interrogation relié par pointillés à trois cartes d'options ; mobile, même schéma resserré, visible presque en entier. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (84 mots, boutons : « Voir les comparatifs ») ; mobile : oui (41 mots, boutons : « Voir les comparatifs »). Mobile composé à part : oui.
- Défauts vus : ordinateur, titre en question, le gain reste implicite ; pictogrammes des trois cartes un peu génériques ; mobile, pastille de critères sur deux lignes ; le bas de la troisième carte frôle le bord de l'écran.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité ; mobile, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 14 jetons (terracotta, ink, sand-deep, paper, pep-safran, terracotta-deep, fg, fg-soft, bg, terracotta-soft, mocha-fg, sand, pep-jaune-clair, hm-ivoire-doux) ; 1 valeur(s) hors jeton.
- Vu sur la capture : Conforme : brique, safran, mocha, ivoire.
- À corriger :
  - `#000000`, fill, 1 élément(s), ex. `rect` → `fill="currentColor"` ou `var(--color-ink)`

**Plan de reprise**

- Titre proposé : « Logiciel, prestataire ou équipe interne : choisissez sans vous tromper » (titre actuel : `src/app/[locale]/comparaisons/_v2027/contenu-2027.ts:17`).
- Ligne d’appui : « Critères publiés, sources citées, intérêt déclaré. »
- Visuel : Garder le schéma à trois branches en écrivant le nom de chaque option (logiciel, prestataire, équipe) sur sa carte.
- Ordinateur : Deux zones conservées : titre sur deux lignes, une ligne, bouton à gauche ; schéma légendé à droite. (héros : `public/refonte/pages/comparatifs-observatoire.css:55 (.p27-sec)`)
- Mobile : Titre, une ligne, bouton pleine largeur, schéma à trois cartes légendées, pastille de critères sur une seule ligne.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : 1 teinte(s) hors jeton (−0.5). Appliquer les remplacements listés ci-dessus.

### /fr/comparaisons/internalisation-vs-externalisation

Dossier `src/app/[locale]/comparaisons/[slug]/_v2027` · clé `comparatif-fiche` (aperçu) · feuilles : `comparatifs-observatoire.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 7 (ordinateur) et 7 (mobile).

**Héros, constat**

- Titre actuel : « Internaliser ou externaliser l’IA : que choisir ? » (8 mots ; 3 ligne(s) à 80 px à l’ordinateur, 3 lignes à 38 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, deux cartes face à face, blanche et safran, séparées par « ou » ; mobile, mêmes deux cartes côte à côte, entières sous le bouton. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (78 mots, boutons : « Voir le tableau ») ; mobile : oui (38 mots, boutons : « Voir le tableau »). Mobile composé à part : oui.
- Défauts vus : ordinateur, visuel parent de celui de la page Comparatifs (même pictogramme de carte) ; bandeau noir à texte safran qui concurrence le bouton ; mobile, fil d'Ariane sur deux lignes ; bandeau noir lourd entre titre et bouton.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité ; mobile, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 15 jetons (sand-deep, ink, terracotta, fg, paper, pep-safran, terracotta-deep, fg-soft, bg, terracotta-soft, mocha-fg, pep-creme-abricot, sand, pep-jaune-clair…) ; aucune valeur hors jeton.
- Vu sur la capture : Bandeau noir à texte safran : second accent fort à côté du bouton brique.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Internaliser ou externaliser l'IA : décidez selon votre budget ».
- Ligne d’appui : « Notre intérêt : Axion-IA.com est un prestataire. Lisez avec cette réserve. »
- Visuel : Une balance ou deux colonnes nommées « équipe interne » et « prestataire » avec deux ou trois critères du tableau de la page.
- Ordinateur : Deux zones : titre sur deux lignes, réserve d'intérêt en ligne d'appui sobre, bouton à gauche ; les deux colonnes nommées à droite. (héros : `public/refonte/pages/comparatifs-observatoire.css:55 (.p27-sec)`)
- Mobile : Retour court, titre, réserve en une ligne discrète, bouton pleine largeur, deux colonnes nommées dessous.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/confirmation

Dossier `src/app/[locale]/confirmation/_v2027` · clé `confirmation` (en ligne) · feuilles : `contact-recherche.css`, `confirmation.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 6 (ordinateur) et 7 (mobile).

**Héros, constat**

- Titre actuel : « Merci, votre demande est bien arrivée. » (6 mots ; 2 ligne(s) à 92 px à l’ordinateur, 3 lignes à 46 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, coche brique dans un rond et frise de trois étapes ; mobile, même coche et frise de trois étapes, compactes. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (33 mots, boutons : « Réserver un appel » (coupé)) ; mobile : oui (31 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, bouton principal coupé par le bas de l'écran ; titre énorme qui pousse tout vers le bas ; visuel réduit à une coche ; mobile, deux flèches dans le bouton « Réserver un appel » ; visuel réduit à une coche.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 11 jetons (border, fg, terracotta-deep, paper, terracotta, sand-deep, fg-soft, bg, terracotta-soft, pep-peche, fg-muted) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme ; dégradé pêche plus soutenu en bas que sur l'étalon.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre : garder (`src/app/[locale]/confirmation/_v2027/contenu-2027.ts:30`).
- Ligne d’appui : « Un spécialiste de l'équipe Axion-IA.com vous répond par e-mail. »
- Visuel : Une enveloppe qui arrive dans une boîte de réception avec la frise reçu, lu, réponse intégrée au dessin.
- Ordinateur : Deux zones : titre réduit, une ligne, bouton à gauche ; illustration de l'enveloppe et frise à droite, le tout dans l'écran. (héros : `public/refonte/pages/confirmation.css:6 (.cr-hero)`)
- Mobile : Garder l'ordre actuel, remplacer la coche par l'illustration compacte et corriger la double flèche du bouton.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/confirmation/newsletter

Dossier `src/app/[locale]/confirmation/newsletter/_v2027` · clé `confirmation-newsletter` (aperçu) · feuilles : `contact-recherche.css`, `confirmation.css`, `formulaires.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 3 (ordinateur) et 3 (mobile).

**Héros, constat**

- Titre actuel : « Cette inscription n’a pas pu être confirmée. » (7 mots ; 2 ligne(s) à 92 px à l’ordinateur, 3 lignes à 46 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, coche brique de réussite au-dessus d'un message d'échec ; mobile, même coche de réussite au-dessus d'un message d'échec. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (57 mots, boutons : « Réserver un appel ») ; mobile : oui (48 mots, boutons : « Réserver un appel », « La Journée IA »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, coche de réussite sur un message d'échec (état « lien invalide » capturé) ; paragraphe de trois lignes ; le bouton « Réserver un appel » ne résout pas le problème ; mobile, même contradiction coche et échec ; paragraphe de trois lignes ; le bouton ne mène pas au guide demandé.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 10 jetons (border, fg, paper, terracotta-deep, fg-soft, bg, terracotta, terracotta-soft, pep-peche, fg-muted) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme ; dégradé pêche soutenu en bas.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Ce lien ne marche plus : redemandez votre guide ici » (titre actuel : `src/app/[locale]/confirmation/newsletter/_v2027/contenu-2027.ts:38`).
- Ligne d’appui : « Il vous est envoyé par e-mail. »
- Visuel : Une enveloppe avec un maillon de lien cassé, en safran et mocha, sans coche de réussite.
- Ordinateur : Deux zones : titre court, une ligne, bouton brique « Recevoir le guide » à gauche ; illustration du lien cassé à droite. (héros : `public/refonte/pages/confirmation.css:6 (.cr-hero)`)
- Mobile : Illustration petite en tête, titre, une ligne, bouton pleine largeur « Recevoir le guide » au pouce.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/connaissances

Dossier `src/app/[locale]/connaissances/_v2027` · clé `connaissances` (aperçu) · feuilles : `actualites-connaissances.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 5 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Base de connaissances IA : des repères pour décider » (9 mots ; 4 ligne(s) à 80 px à l’ordinateur, 4 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, carte blanche « 8 pts » avec légende Insee, seule à droite ; mobile, aucun. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (80 mots, boutons : « Chercher ») ; mobile : non (55 mots, boutons : « Chercher » (coupé)). Mobile composé à part : non.
- Défauts vus : ordinateur, titre sur quatre lignes ; bloc « En bref » en paragraphe ; carte chiffre perdue dans un grand vide ; ligne « Mis à jour » rognée en bas ; mobile, aucun visuel dans l'écran ; bouton « Chercher » coupé en bas ; double fil de retour (« Accueil > Connaissances » puis « < Accueil ») ; paragraphe de sept lignes.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 16 jetons (border, ink, paper, terracotta-deep, fg-muted, fg, terracotta, border-strong, mocha-fg, bg, sand, pep-peche, pep-safran, mocha…) ; aucune valeur hors jeton.
- Vu sur la capture : Fond entièrement pêche soutenu au lieu de l'ivoire de l'étalon ; pastille safran en plus du bouton brique.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Des chiffres sourcés pour décider de l'IA sans vous tromper » (titre actuel : `src/app/[locale]/connaissances/_v2027/contenu-2027.ts:5`).
- Ligne d’appui : « Une fiche, un chiffre, une source. »
- Visuel : Le chiffre « 8 pts » déjà affiché mis en scène en très grand, avec sa source Insee et deux fiches empilées derrière.
- Ordinateur : Deux zones sur fond ivoire : titre sur deux lignes, une ligne, recherche avec bouton brique à gauche ; grand chiffre mis en scène à droite.
- Mobile : Un seul retour, titre, une ligne, champ et bouton « Chercher » sur un rang au pouce, puis le chiffre en carte compacte.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/connaissances/kb-fact-form-081-fr

Dossier `src/app/[locale]/connaissances/[slug]/_v2027` · clé `connaissances` (aperçu) · feuilles : `actualites-connaissances.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 1 (ordinateur) et 1 (mobile).

**Héros, constat**

- Titre actuel : « La Journée IA d'Axion-IA, pour les organisations de toute taille, des TPE aux administrations et services de l'État : un… » (20 mots ; 5 ligne(s) à 80 px à l’ordinateur, 7 lignes à 36 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, aucun ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (206 mots, boutons : aucun bouton) ; mobile : non (208 mots, boutons : aucun bouton). Mobile composé à part : non.
- Défauts vus : ordinateur, héros de texte seul : titre de vingt mots tronqué par « … » sur cinq lignes géantes, aucun visuel, aucun bouton ; « Axion-IA » écrit sans « .com » ; mobile, titre tronqué sur sept lignes, fil d'Ariane de trois lignes, aucun visuel ni bouton ; pastille collée au lien de retour.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 14 jetons (border, fg, ink, terracotta-deep, paper, mocha-fg, bg, terracotta, sand, pep-peche, terracotta-soft, mocha, terracotta-on-mocha, mocha-fg-muted) ; aucune valeur hors jeton.
- Vu sur la capture : Fond entièrement pêche soutenu, différent de l'ivoire de l'étalon ; aucun bouton brique.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Une journée dans vos locaux pour mettre l'IA au travail ».
- Ligne d’appui : « Pour toute organisation, de la TPE à l'administration, partout en France. »
- Visuel : Une illustration d'une salle de réunion avec un écran et une frise d'une journée (matin, midi, fin de journée).
- Ordinateur : Deux zones sur fond ivoire : pastille, titre court, une ligne, bouton brique « Voir la Journée IA » à gauche ; illustration de la journée à droite.
- Mobile : Retour court, titre sur trois lignes, une ligne, bouton pleine largeur, illustration en bande sous le bouton.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/contact

Dossier `src/app/[locale]/contact/_v2027` · clé `contact` (en ligne) · feuilles : `contact-recherche.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 7 (ordinateur) et 6 (mobile).

**Héros, constat**

- Titre actuel : « Écrivez à l’équipe Axion-IA.com » (4 mots ; 2 ligne(s) à 68 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, aucune illustration ; le formulaire blanc occupe la zone droite ; mobile, aucun ; début du formulaire sous le titre. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (102 mots, boutons : « Envoyer ma demande ») ; mobile : non (65 mots, boutons : aucun bouton). Mobile composé à part : oui.
- Défauts vus : ordinateur, bloc « En bref » en paragraphe de quatre lignes ; vide sous ce bloc avant la frise ; le formulaire continue sous l'écran ; mobile, bouton d'envoi hors du premier écran ; aucun visuel ; pastille « Nous écrire » redondante avec le fil d'Ariane.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 12 jetons (fg, terracotta-deep, border, paper, terracotta, fg-soft, terracotta-soft, bg, pep-mandarine, fg-muted, pep-peche, sand) ; 1 teinte(s) `color-mix` ; aucune valeur hors jeton.
- Vu sur la capture : Conforme ; filet orange vif en tête de carte et dégradé pêche soutenu en bas.
- À corriger :
  - teinte `#837b73` fabriquée par `color-mix(in srgb, var(--color-fg-muted) 75%, var(--color-paper)` (`public/refonte/pages/contact-recherche.css:559`) → la remplacer par un jeton exact ou créer le jeton dans la charte (§ 17)

**Plan de reprise**

- Titre proposé : « Écrivez-nous : une personne de l'équipe vous répond » (titre actuel : `src/app/[locale]/contact/_v2027/contenu-2027.ts:15`).
- Ligne d’appui : « Page formulaire : le gain est une réponse humaine. Trois champs, réponse par e-mail. »
- Visuel : La frise « vous écrivez, une personne lit, réponse par e-mail » dessinée en grand comme petite illustration sous le titre.
- Ordinateur : Deux zones conservées : titre, une ligne et frise illustrée à gauche sans bloc « En bref » ; formulaire entier avec son bouton à droite. (héros : `public/refonte/pages/contact-recherche.css:17 (.p27-sec)`)
- Mobile : Titre, une ligne, formulaire à trois champs resserrés pour que « Envoyer ma demande » apparaisse dès le premier écran.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/corrections

Dossier `src/app/[locale]/corrections/_v2027` · clé `corrections` (en ligne) · feuilles : `methodo-transparence.css`, `charte-corrections.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 7 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « Corrections : signalez-nous une erreur » (5 mots ; 1 ligne(s) à 63 px à l’ordinateur, 2 lignes à 33 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, carte « Modèle de message » à trois champs, pastille safran « Message prérempli » ; mobile, même carte, presque entièrement sous l'écran, pastille safran visible. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (95 mots, boutons : « Signaler une erreur », « Charte éditoriale », « Transparence IA ») ; mobile : non (73 mots, boutons : « Signaler une erreur », « Charte éditoriale », « Transparence IA »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, quatre boutons (un brique, trois onglets) ; paragraphe de trois lignes ; titre étiré sur toute la largeur au-dessus du visuel, vide en bas à gauche ; mobile, paragraphe de six lignes ; quatre boutons sur trois rangs ; carte du modèle rejetée en bas d'écran.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 15 jetons (terracotta, fg, paper, sand-deep, terracotta-deep, ink, fg-soft, sand, pep-safran, bg, mocha-fg, mocha, terracotta-soft, fg-muted…) ; aucune valeur hors jeton.
- Vu sur la capture : Onglet actif mocha à côté du bouton brique et pastille safran : trois accents dans le même écran.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Une erreur sur le site ? Signalez-la, nous corrigeons ».
- Ligne d’appui : « Trois champs, correction datée. »
- Visuel : Garder la carte « Modèle de message » à trois champs, propre à cette page.
- Ordinateur : Deux zones : titre sur deux lignes, une ligne, bouton brique et onglets en liens discrets à gauche ; carte du modèle alignée à droite. (héros : `public/refonte/pages/methodo-transparence.css:10 (.mt-hero)`)
- Mobile : Titre, une ligne, bouton pleine largeur, carte du modèle réduite à ses trois libellés, onglets renvoyés sous le héros.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/demande-devis

Dossier `src/app/[locale]/demande-devis/_v2027` · clé `demande-devis` (aperçu) · feuilles : `contact-recherche.css`, `formulaires.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 4 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Votre projet sur mesure, chiffré pour vous » (7 mots ; 3 ligne(s) à 68 px à l’ordinateur, 3 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, aucune illustration ; formulaire long à droite, colonne gauche vide ; mobile, aucun ; pastilles de sujet du formulaire sous le titre. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (83 mots, boutons : aucun bouton) ; mobile : non (52 mots, boutons : aucun bouton). Mobile composé à part : partiel.
- Défauts vus : ordinateur, aucun bouton principal dans l'écran ; colonne gauche vide sur les deux tiers ; soulignement du titre en deux morceaux ; aide du téléphone rognée en bas ; mobile, aucun bouton ni visuel dans l'écran ; six pastilles de sujet sur quatre rangs avant le premier champ.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 18 jetons (border-strong, border, fg, paper, terracotta-deep, terracotta, fg-soft, fg-muted, terracotta-soft, plum, bg, pep-mandarine, plum-deep, plum-soft…) ; aucune valeur hors jeton.
- Vu sur la capture : Pastille « Devis » et bandeau « cahier des charges » en mauve, émoticônes bleues (calendrier, engrenage) : teintes étrangères à la charte.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Un prix clair pour votre projet IA, avant de décider ».
- Ligne d’appui : « Page formulaire : le gain est un chiffrage sans engagement. Décrivez-le, un spécialiste vous répond. »
- Visuel : Une illustration d'un devis posé sur un bureau, avec trois lignes et un total laissé en blanc, en brique et safran.
- Ordinateur : Deux zones : titre, une ligne et illustration du devis à gauche ; formulaire raccourci (première étape) avec bouton brique visible à droite. (héros : `public/refonte/pages/contact-recherche.css:17 (.p27-sec)`)
- Mobile : Titre, une ligne, choix du sujet en liste déroulante, premiers champs et bouton « Continuer » au pouce dès le premier écran.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : teinte étrangère vue sur la capture (−1). Appliquer les remplacements listés ci-dessus.

### /fr/desabonnement

Dossier `src/app/[locale]/desabonnement/_v2027` · clé `desabonnement` (en ligne) · feuilles : `legal.css`, `donnees-privees.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 6 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « Confirmer le désabonnement » (3 mots ; 2 ligne(s) à 80 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, bouclier au trait avec coche safran, pictogramme ; mobile, même bouclier, petit, centré sous les deux chiffres. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (74 mots, boutons : « Retour à l’accueil » (coupé)) ; mobile : non (65 mots, boutons : aucun bouton). Mobile composé à part : partiel.
- Défauts vus : ordinateur, bouton brique « Retour à l'accueil » rogné en bas et hors du héros ; titre « Confirmer » sans rien à confirmer dans cet état ; appui en jargon (RFC 8058) ; mobile, aucun bouton dans l'écran ; deux paragraphes ; bouclier générique réduit à une vignette.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité ; mobile, visuel en SVG en ligne : l’élément LCP est un texte (<p>), aucune image à charger en priorité.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 11 jetons (sand-deep, fg, paper, mocha, terracotta-deep, fg-soft, bg, terracotta, terracotta-soft, pep-safran, sand) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme : brique, safran, ivoire, contours mocha.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Désabonnez-vous en un clic, sans rien justifier » (titre actuel : `src/app/[locale]/desabonnement/_v2027/Desabonnement2027.tsx:67`).
- Ligne d’appui : « »
- Visuel : Une enveloppe qui sort d'une boîte de réception avec une coche safran, à la place du bouclier générique.
- Ordinateur : Deux zones : titre, une ligne, bouton brique de confirmation (ou le message « lien requis ») à gauche ; enveloppe illustrée à droite. (héros : `public/refonte/pages/legal.css:6 (.l-hero)`)
- Mobile : Titre, une ligne, bouton pleine largeur au pouce, puis l'enveloppe en petit et les deux repères « 1 clic » et « 0 ».
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/diagnostic

Dossier `src/app/[locale]/diagnostic/_v2027` · clé `diagnostic` (aperçu) · feuilles : `contact-recherche.css`, `formulaires.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 3 (ordinateur) et 3 (mobile).

**Héros, constat**

- Titre actuel : « Score IA TPE-PME : Où en est votre entreprise avec l’IA ? » (12 mots ; 2 ligne(s) à 68 px à l’ordinateur, 4 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, aucun ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (89 mots, boutons : « Commencer », « Commencer » (coupé)) ; mobile : non (71 mots, boutons : « Commencer »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, pastille « Score IA TPE-PME » écrasée, lettres qui se chevauchent, collée au titre ; moitié droite vide ; ligne d'appui plus paragraphe décalé plus trois pastilles ; mobile, même pastille écrasée dans la première ligne du titre ; héros de texte seul ; paragraphe de cinq lignes.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 17 jetons (border, fg, paper, terracotta-deep, terracotta, bg, pep-mandarine, fg-soft, fg-muted, terracotta-soft, sand, mocha-fg, pep-peche, ink…) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme ; dégradé pêche soutenu en bas de héros, plus chaud que l'étalon.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Sachez où en est votre entreprise et où l'IA rapporte » (titre actuel : `src/app/[locale]/diagnostic/_v2027/contenu-2027.ts:7`).
- Ligne d’appui : « 15 questions. Un score sur 100. Sans e-mail. »
- Visuel : Une jauge en demi-cercle graduée de 0 à 100, aiguille brique, avec sept petits repères pour les sept critères.
- Ordinateur : Deux zones : pastille au-dessus du titre, titre, une ligne, bouton « Commencer » à gauche ; grande jauge sur 100 à droite. (héros : `public/refonte/pages/contact-recherche.css:17 (.p27-sec)`)
- Mobile : Pastille sur sa propre ligne, titre sur trois lignes, une ligne, jauge compacte, bouton « Commencer » pleine largeur au pouce.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/equipe

Dossier `src/app/[locale]/equipe/_v2027` · clé `equipe-hub` (aperçu) · feuilles : `equipe.css`.

**Notes** : couleur 8 (ordinateur) et 8 (mobile) ; héros 3 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « L’équipe d’Axion-IA.com » (2 mots ; 1 ligne(s) à 80 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, aucun ; mobile, aucun (le portrait commence tout en bas, hors du héros). Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (88 mots, boutons : « Réserver un appel ») ; mobile : non (46 mots, boutons : « Réserver un appel »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, héros de texte seul sur aplat pêche : tout le tiers droit est vide, paragraphe de six lignes ; mobile, aucun visage dans le premier écran alors que la pastille annonce « Des visages » ; le portrait n'apparaît qu'au ras du bas.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<p>) ; mobile, l’élément LCP est un texte (<p>), pas l’image du héros ; image du héros en loading="lazy" ; image du héros sans fetchpriority="high".

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 12 jetons (fg, paper, sand-deep, terracotta, terracotta-deep, bg, pep-peche, fg-soft, fg-muted, sand, pep-or, pep-jaune-clair) ; aucune valeur hors jeton.
- Vu sur la capture : Aplat pêche plein au lieu du fond ivoire dégradé de l'étalon ; bouton brique correct, aucun accent étranger.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Un seul interlocuteur pour gagner du temps avec l'IA ».
- Ligne d’appui : « La même personne vous suit, du premier échange à la mise en place. »
- Visuel : Une mosaïque des vrais portraits de l'équipe posés sur une carte de France stylisée, avec les villes en pastilles.
- Ordinateur : Deux zones : à gauche pastille, titre, une ligne d'appui et bouton brique ; à droite la mosaïque de portraits sur la carte. (héros : `public/refonte/pages/equipe.css:14 (.eq-hero)`)
- Mobile : Titre sur deux lignes, appui d'une ligne, bouton pleine largeur, puis une bande de trois portraits ronds visible avant le pli.
- Technique : l’élément LCP est un texte (<p>), pas l’image du héros ; image du héros en loading="lazy" ; image du héros sans fetchpriority="high" → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.
- Couleurs : tenue du premier écran éloignée de l’étalon (−1) ; teinte étrangère vue sur la capture (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/equipe/williams

Dossier `src/app/[locale]/equipe/[slug]/_v2027` · clé `equipe-williams` (aperçu) · feuilles : `williams.css`.

**Notes** : couleur 6 (ordinateur) et 7 (mobile) ; héros 6 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Williams Jullin » (2 mots ; 2 ligne(s) à 128 px à l’ordinateur, 2 lignes à 42 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, portrait photo de Williams Jullin en arche, sur fond mocha ; mobile, même portrait en arche, placé en tête. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (94 mots, boutons : « Réserver mon Audit IA », « Écrire à Axion-IA.com ») ; mobile : non (80 mots, boutons : aucun bouton). Mobile composé à part : oui.
- Défauts vus : ordinateur, le titre est un nom, le gain est relégué en sous-titre ; sous-titre plus paragraphe de cinq lignes plus date ; le bouton blanc plein pèse autant que le bouton brique ; mobile, aucun bouton dans le premier écran : le paragraphe de six lignes le repousse sous le pli.
- LCP : ordinateur, image du héros sans fetchpriority="high" ; mobile, image du héros sans fetchpriority="high".

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 21 jetons (fg, border-strong, paper, bg, terracotta-deep, border, pep-fondateur-or, terracotta, fg-muted, fg-soft, terracotta-soft, mocha-fg, carte-creme, ink…) ; 2 valeur(s) hors jeton.
- Vu sur la capture : Héros foncé mocha à halos brique, tenue différente de l'étalon ivoire ; pastille « Jullin » d'un ocre moutarde plus terne que le safran ; le libellé du bouton (« Réserver mon Audit IA ») diffère du reste du site.
- À corriger :
  - `#512a1b`, fill, 1 élément(s), ex. `path` → `--color-rdv-mocha-brique` (`#4a2414`)
  - `#000000`, fill, 1 élément(s), ex. `path` → `fill="currentColor"` ou `var(--color-ink)`
  - **contraste 2,31:1** (seuil 4,5), au premier écran : étiquette « Direction » : #b23f16 sur fond sombre du héros → texte → var(--color-terracotta-on-mocha) (#eb8560, 5,8:1 sur mocha)
  - **contraste 1,38:1** (seuil 4,5) : libellé du bouton « Réserver mon échange gratuit » (a.btn.b1) : #8c3010 sur #b23f16 → texte du bouton → var(--color-paper) (5,81:1 sur brique) dans public/refonte/pages/williams.css (.btn.b1)

**Plan de reprise**

- Titre proposé : « Williams Jullin : rendre votre entreprise plus rentable grâce à l'IA ».
- Ligne d’appui : « Fondateur d'Axion-IA.com, au service des dirigeants de TPE et de PME. »
- Visuel : Garder le portrait en arche, avec une étiquette safran « Fondateur d'Axion-IA.com » accrochée au bord du cadre.
- Ordinateur : Deux zones conservées : nom en pastille au-dessus d'un titre de gain, une seule ligne d'appui, bouton brique et bouton contour discret ; portrait à droite.
- Mobile : Portrait réduit d'un tiers, titre de gain, une ligne d'appui et bouton pleine largeur visibles avant le pli ; le texte de présentation passe dessous.
- Technique : image du héros sans fetchpriority="high" → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.
- Couleurs : 2 teinte(s) hors jeton (−1) ; contraste sous AA confirmé (−3). Appliquer les remplacements listés ci-dessus.

### /fr/espace-formateur/connexion

Dossier `src/app/[locale]/espace-formateur/connexion/_v2027` · clé `porte-formateur` (aperçu) · feuilles : `landings-portes.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 4 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « Connexion à votre espace » (4 mots ; 3 ligne(s) à 80 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, aucun ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (52 mots, boutons : « Recevoir mon lien de connexion ») ; mobile : non (52 mots, boutons : « Recevoir mon lien de connexion »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, page utilitaire (connexion) : carte étroite de texte seul, titre énorme sur trois lignes qui pousse le formulaire en bas, ligne d'aide coupée par le pli, deux marges latérales vides ; mobile, texte seul ; deux blocs d'explication avant le champ, mais tout le formulaire tient dans l'écran.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 9 jetons (border, border-field, paper, fg-muted, bg, terracotta, fg, terracotta-deep, mocha) ; aucune valeur hors jeton.
- Vu sur la capture : Tenue conforme : ivoire, bouton brique à texte blanc, aucun accent étranger.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Votre espace formateur en un clic, sans mot de passe » (titre actuel : `src/app/[locale]/espace-formateur/connexion/_v2027/contenu-2027.ts:8`).
- Ligne d’appui : « Un lien sécurisé arrive sur l'adresse de votre candidature. »
- Visuel : Une illustration à plat d'une enveloppe d'où sort une clé brique, sur un fond pêche arrondi.
- Ordinateur : Deux zones : à gauche titre court, une ligne d'appui, champ et bouton brique ; à droite l'illustration de l'enveloppe et de la clé.
- Mobile : Petite illustration en bandeau au-dessus du titre, titre sur deux lignes, champ et bouton pleine largeur dans la moitié basse de l'écran.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : teinte étrangère vue sur la capture (−1). Appliquer les remplacements listés ci-dessus.

### /fr/espace-ressources/connexion

Dossier `src/app/[locale]/espace-ressources/connexion/_v2027` · clé `espace-ressources` (en ligne) · feuilles : `espaces-connectes.css`, `ressources-attestation.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 5 (ordinateur) et 6 (mobile).

**Héros, constat**

- Titre actuel : « Accéder à mes ressources » (4 mots ; 1 ligne(s) à 40 px à l’ordinateur, 1 lignes à 28 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, aucun ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (48 mots, boutons : « Recevoir mon lien ») ; mobile : non (48 mots, boutons : « Recevoir mon lien »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, page utilitaire (connexion) : texte seul ; double bandeau avec le logo répété deux fois ; le titre n'est pas aligné sur la carte du formulaire ; larges marges vides ; mobile, logo affiché deux fois de suite (bandeau du site puis bandeau de l'espace) ; aucun visuel.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 10 jetons (sand-deep, paper, terracotta, fg-soft, mocha, chart-6, bg, terracotta-deep, fg-muted, sand) ; aucune valeur hors jeton.
- Vu sur la capture : Tenue conforme : ivoire, bouton brique, aucun accent étranger.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Tous vos supports et livrables, sans mot de passe ».
- Ligne d’appui : « Un lien reçu par e-mail suffit. »
- Visuel : Une pile de documents illustrés (support, programme, livrable) qui sortent d'un classeur brique, sur fond pêche.
- Ordinateur : Un seul bandeau, puis deux zones : à gauche titre, appui, champ et bouton alignés sur le même bord ; à droite la pile de documents. (héros : `public/refonte/pages/espaces-connectes.css:26 (.hd)`)
- Mobile : Supprimer le second bandeau à logo ; titre, champ et bouton pleine largeur, puis une vignette de la pile de documents sous le bouton.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : teinte étrangère vue sur la capture (−1). Appliquer les remplacements listés ci-dessus.

### /fr/faq

Dossier `src/app/[locale]/faq/_v2027` · clé `faq` (en ligne) · feuilles : `faq.css`.

**Notes** : couleur 8 (ordinateur) et 8 (mobile) ; héros 4 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « Questions fréquentes sur l’IA en entreprise » (6 mots ; 3 ligne(s) à 76 px à l’ordinateur, 3 lignes à 39 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, point d'interrogation safran sur disque noir entouré de quatre bulles ; mobile, même pictogramme réduit à une vignette centrée. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (50 mots, boutons : aucun bouton) ; mobile : oui (27 mots, boutons : « Général 26 questions » (coupé), « Formations IA 10 questions » (coupé)). Mobile composé à part : oui.
- Défauts vus : ordinateur, pas de bouton principal (le champ de recherche en tient lieu) ; bloc « En bref » de trois lignes ; grand vide entre la barre et le fil d'Ariane ; le héros dépasse l'écran ; mobile, visuel réduit à une petite vignette ; sous le héros, les grands chiffres des cartes apparaissent doublés (« 2626 », « 1010 »), à vérifier.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité ; mobile, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 20 jetons (terracotta, ink, mocha-fg, pep-safran, paper, fg, border-on-mocha, fg-soft, pep-jaune-clair, hm-ivoire-doux, pep-prune-light, mocha, bg, terracotta-soft…) ; aucune valeur hors jeton.
- Vu sur la capture : Aplat brique plein écran, à l'opposé de l'étalon ivoire ; bulles verte et rose mauve étrangères à la charte ; trois accents forts ensemble (brique, safran, noir).
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « L'IA en entreprise : les réponses pour investir sans vous tromper » (titre actuel : `src/app/[locale]/faq/_v2027/contenu-2027.ts:34`).
- Ligne d’appui : « 87 réponses courtes, classées en 8 sujets. »
- Visuel : Trois vraies questions de dirigeants en cartes inclinées (coût, données, mise en place) autour d'un grand « 87 » safran.
- Ordinateur : Deux zones sur fond ivoire : à gauche titre de gain, une ligne d'appui et champ de recherche avec bouton brique ; à droite les trois cartes-questions. (héros : `public/refonte/pages/faq.css:67 (.fq-hero)`)
- Mobile : Titre sur trois lignes, champ de recherche pleine largeur avec bouton brique, puis les trois cartes-questions empilées en léger éventail.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1) ; teinte étrangère vue sur la capture (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/faq/par-thematique/general

Dossier `src/app/[locale]/faq/_v2027` · clé `faq-thematique` (en ligne) · feuilles : `faq.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 3 (ordinateur) et 3 (mobile).

**Héros, constat**

- Titre actuel : « Questions générales : qui est Axion-IA.com, comment ça marche » (9 mots ; 5 ligne(s) à 76 px à l’ordinateur, 4 lignes à 39 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, disque noir « 26 questions » et trois cartes-questions inclinées ; mobile, disque « 26 questions » seul, déformé en ovale. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (90 mots, boutons : « Toutes les questions ») ; mobile : oui (39 mots, boutons : « Toutes les questions »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, titre sur cinq lignes avec « Axion- / IA.com » coupé ; les deux boutons sont au ras du pli, celui de gauche est rogné ; paragraphe de cinq lignes ; grand vide en haut ; mobile, titre collé sous la barre sans marge ni fil d'Ariane ; deux-points orphelins en début de ligne et « Axion- / IA.com » coupé ; le disque est écrasé en ovale.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 16 jetons (terracotta, ink, fg, terracotta-soft, terracotta-deep, paper, mocha-fg, pep-peche, pep-safran, pep-jaune-clair, bg, sand, mocha, sand-deep…) ; aucune valeur hors jeton.
- Vu sur la capture : Aplat brique plein écran ; aucun bouton brique (contour blanc à l'ordinateur, blanc plein au mobile) ; safran et noir en accents.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Comment Axion-IA.com vous fait gagner du temps, partout en France » (titre actuel : `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:41`).
- Ligne d’appui : « 26 réponses courtes sur notre façon de travailler. »
- Visuel : Une carte de France stylisée semée de pastilles de villes, avec une bulle « 26 réponses » accrochée dessus.
- Ordinateur : Deux zones sur fond ivoire : titre de trois lignes, une ligne d'appui et bouton brique « Voir les réponses » ; à droite la carte de France. (héros : `public/refonte/pages/faq.css:67 (.fq-hero)`)
- Mobile : Fil d'Ariane puis titre sur trois lignes sans coupure du nom, bouton brique pleine largeur, carte de France en bandeau sous le bouton.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/faq/comment-commencer

Dossier `src/app/[locale]/faq/_v2027` · clé `faq-fiche` (en ligne) · feuilles : `faq.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 5 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Par où commencer avec l’IA dans mon entreprise ? » (9 mots ; 3 ligne(s) à 76 px à l’ordinateur, 3 lignes à 39 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, cercle pointillé noir avec point d'interrogation et mot « Réponse » ; mobile, aucun. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (94 mots, boutons : « Général ») ; mobile : non (56 mots, boutons : « Général »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, aucun bouton dans le héros ; visuel générique et à moitié vide, repris des autres pages de la FAQ ; la réponse commence seulement sous le pli ; mobile, héros de texte seul, sans bouton ; point positif, la réponse est lisible dès le premier écran.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 17 jetons (fg, mocha-fg, border-on-mocha, sand-deep, pep-safran, terracotta, ink, paper, border, mocha, terracotta-deep, bg, pep-jaune-clair, sand…) ; aucune valeur hors jeton.
- Vu sur la capture : Aplat mocha avec safran, lisible et dans la charte, mais sans bouton brique ; tenue différente de l'étalon.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Par où commencer avec l'IA pour gagner du temps ? » (titre actuel : `src/app/[locale]/faq/_v2027/contenu-faq-2027.ts:534`).
- Ligne d’appui : « Par un cas réel, pas par un plan stratégique. »
- Visuel : Un schéma en trois marches : une tâche réelle, un essai, un résultat mesuré, la première marche en safran.
- Ordinateur : Deux zones : à gauche pastille, question, réponse courte en une ligne et bouton brique « Réserver un appel » ; à droite le schéma des trois marches. (héros : `public/refonte/pages/faq.css:67 (.fq-hero)`)
- Mobile : Question sur trois lignes, réponse courte, bouton pleine largeur, puis le schéma des marches à l'horizontale juste avant le pli.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/faq/ai-act-2026

Dossier `src/app/[locale]/faq/_v2027` · clé `ai-act` (en ligne) · feuilles : `faq.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 6 (ordinateur) et 6 (mobile).

**Héros, constat**

- Titre actuel : « AI Act : quelles obligations pour une entreprise ? » (9 mots ; 3 ligne(s) à 72 px à l’ordinateur, 3 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, schéma : votre entreprise, votre rôle, article 4 et article 50 ; mobile, même schéma aplati en quatre pastilles empilées. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (81 mots, boutons : « Questions fréquentes », « Voir les dates ») ; mobile : oui (81 mots, boutons : « Questions fréquentes », « Voir les dates »). Mobile composé à part : oui.
- Défauts vus : ordinateur, paragraphe de quatre lignes plus une date ; grand vide entre la barre et le fil d'Ariane ; le bouton est ivoire et non brique ; mobile, paragraphe de cinq lignes ; le schéma devient une liste de pastilles sans flèches et les deux premières sont du même safran, la hiérarchie se perd.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 17 jetons (terracotta, fg, ink, sand-deep, mocha-fg, pep-safran, mocha, fg-soft, border-on-mocha, paper, bg, terracotta-soft, hm-ivoire-doux, pep-braise…) ; aucune valeur hors jeton.
- Vu sur la capture : Aplat mocha et safran, dans la charte ; bouton principal ivoire à texte brique au lieu de brique à texte blanc.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « AI Act : votre entreprise en règle, sans perdre de temps » (titre actuel : `src/app/[locale]/faq/_v2027/contenu-2027.ts:79`).
- Ligne d’appui : « Deux articles vous concernent, selon votre rôle. »
- Visuel : Garder le schéma en trois niveaux, en y ajoutant une frise des dates d'application sous les deux articles.
- Ordinateur : Deux zones conservées en remontant le bloc de cent pixels : titre, une seule ligne d'appui, bouton brique « Voir les dates » ; schéma à droite. (héros : `public/refonte/pages/faq.css:1830 (.fq-band)`)
- Mobile : Titre, une ligne d'appui, bouton brique pleine largeur, puis le schéma vertical avec ses flèches et des niveaux de teinte distincts.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/formations

Dossier `src/app/[locale]/formations/_v2027` · clé `formations` (en ligne) · feuilles : `formations.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 6 (ordinateur) et 7 (mobile).

**Héros, constat**

- Titre actuel : « Formation IA en entreprise : des équipes plus productives . » (10 mots ; 4 ligne(s) à 76 px à l’ordinateur, 4 lignes à 40 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, illustration d'une salle de formation, trois cartes chiffrées posées dessus ; mobile, même illustration de salle de formation, sans les cartes. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (76 mots, boutons : « Réserver un appel », « 4 Générales », « 9 Métiers ») ; mobile : oui (31 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, ligne d'appui suivie d'un paragraphe de trois lignes ; les trois cartes 4, 9 et 8 masquent le bas de l'illustration ; espace parasite avant le point final du titre ; mobile, espace parasite avant le point final ; sinon titre, bouton et illustration tiennent ensemble.
- LCP : ordinateur, image du héros sans fetchpriority="high" ; mobile, image du héros sans fetchpriority="high".

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 18 jetons (pep-safran, paper, mocha-fg, border, fg, ink, terracotta, terracotta-soft, fg-soft, mocha-soft, hm-ivoire-doux, bg, terracotta-deep, pep-mandarine…) ; aucune valeur hors jeton.
- Vu sur la capture : Tenue proche de l'étalon : ivoire, bouton brique ; l'illustration porte un pull violet et des touches vertes hors charte ; trois cartes brique, mocha et safran qui concurrencent le bouton.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre : garder (`src/app/[locale]/formations/_v2027/contenu-2027.ts:31`).
- Ligne d’appui : « Sur leurs propres dossiers, par métier ou par secteur. »
- Visuel : Garder cette illustration pour cette seule page et la retirer des trois pages voisines qui la reprennent.
- Ordinateur : Supprimer le paragraphe et ranger les trois cartes chiffrées sous l'illustration, sans la recouvrir. (héros : `public/refonte/pages/formations.css:6 (.fm-hero)`)
- Mobile : Garder, en retirant l'espace avant le point et en remontant l'illustration de vingt pixels.
- Technique : image du héros sans fetchpriority="high" → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.

### /fr/formations/ia-pour-les-equipes

Dossier `src/app/[locale]/formations/_v2027` · clé `formation-fiche` (en ligne) · feuilles : `formations.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 3 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Formation IA pour les équipes : gagner du temps » (9 mots ; 3 ligne(s) à 76 px à l’ordinateur, 3 lignes à 40 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, illustration de salle de formation, identique à la page Formations ; mobile, même illustration, identique à la page Formations. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (87 mots, boutons : « Réserver un appel ») ; mobile : oui (42 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, le trait de soulignement barre « gagner du temps » comme un texte rayé ; deux-points orphelins en début de ligne ; paragraphe confus qui répète trois fois « gagner du temps » ; trois pastilles de trois couleurs ; mobile, même trait qui raye « gagner du temps » ; deux-points orphelins en début de ligne ; trois pastilles colorées avant le bouton.
- LCP : ordinateur, image du héros sans fetchpriority="high" ; mobile, image du héros sans fetchpriority="high".

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 22 jetons (mocha-fg, border, terracotta, fg, border-on-mocha, paper, pep-safran, mocha, ink, fg-soft, terracotta-soft, bg, terracotta-deep, mocha-soft…) ; aucune valeur hors jeton.
- Vu sur la capture : Pastilles noire, brique et safran côte à côte : trois accents forts qui concurrencent le bouton brique ; violet et vert dans l'illustration.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Formation IA pour vos équipes : du temps gagné chaque jour » (titre actuel : `src/app/[locale]/formations/_v2027/contenu-2027.ts:194`).
- Ligne d’appui : « De 2 à 15 personnes, sur leurs propres dossiers. »
- Visuel : Une équipe de quatre personnes autour d'une table, chacune avec son dossier, et une horloge safran dont un quart est rendu.
- Ordinateur : Deux zones : titre sur trois lignes avec soulignement sous le texte, une ligne d'appui, bouton brique ; à droite la nouvelle illustration ; les pastilles passent sous le héros. (héros : `public/refonte/pages/formations.css:7 (.fm-fiche)`)
- Mobile : Titre sans deux-points orphelins, une ligne d'appui, bouton pleine largeur, illustration entière avant le pli.
- Technique : image du héros sans fetchpriority="high" → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/formations/metiers

Dossier `src/app/[locale]/formations/metiers/_v2027` · clé `formations-metiers` (aperçu) · feuilles : `formations.css`, `formations-listes.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 6 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « Formation IA par métier : des équipes plus productives » (9 mots ; 3 ligne(s) à 76 px à l’ordinateur, 3 lignes à 40 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, illustration de salle de formation, identique à la page Formations ; mobile, même illustration, coupée par le bas de l'écran. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (90 mots, boutons : « Réserver un appel ») ; mobile : non (83 mots, boutons : « Réserver un appel »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, six étages empilés (pastille, titre, appui, encadré, deux étiquettes, bouton, mention) : le bouton arrive au ras du pli ; mobile, encadré « En bref » vide, sans contenu ni signe d'ouverture ; l'illustration est coupée à mi-hauteur.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’élément LCP est un texte (<h1>), pas l’image du héros.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 11 jetons (terracotta-deep, border, paper, fg, terracotta-soft, fg-soft, terracotta, bg, pep-mandarine, sand, ink) ; aucune valeur hors jeton.
- Vu sur la capture : Ivoire et bouton brique conformes ; pastille noire en tête ; violet et vert dans l'illustration.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre : garder (`src/app/[locale]/formations/metiers/_v2027/contenu-2027.ts:20`).
- Ligne d’appui : « Chaque fonction gagne du temps sur ses propres tâches. »
- Visuel : Une rosace de neuf pictogrammes de métiers (RH, vente, comptabilité, informatique…) reliés à un centre brique.
- Ordinateur : Deux zones : pastille, titre, une ligne d'appui et bouton brique ; à droite la rosace des neuf métiers ; l'encadré et les étiquettes passent sous le héros. (héros : `public/refonte/pages/formations.css:6 (.fm-hero)`)
- Mobile : Titre, une ligne d'appui, bouton pleine largeur, puis la rosace entière ; supprimer l'encadré « En bref » vide.
- Technique : l’élément LCP est un texte (<h1>), pas l’image du héros → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.

### /fr/formations/secteurs

Dossier `src/app/[locale]/formations/secteurs/_v2027` · clé `formations-secteurs` (aperçu) · feuilles : `formations.css`, `formations-listes.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 4 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « Formation IA par secteur : vos dossiers traités plus vite » (10 mots ; 4 ligne(s) à 76 px à l’ordinateur, 4 lignes à 40 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, illustration de salle de formation, identique à la page Formations ; mobile, même illustration, à peine visible en bas d'écran. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (84 mots, boutons : aucun bouton) ; mobile : non (88 mots, boutons : « Réserver un appel »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, le bouton principal est sous le pli : titre de quatre lignes, appui de trois lignes et encadré de quatre lignes occupent tout l'écran ; mobile, encadré « En bref » vide ; l'illustration ne montre que son tiers supérieur.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 11 jetons (terracotta-deep, border, fg, paper, terracotta-soft, fg-soft, terracotta, bg, pep-mandarine, sand, ink) ; aucune valeur hors jeton.
- Vu sur la capture : Ivoire et brique conformes ; pastille noire en tête ; violet et vert dans l'illustration.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre : garder (`src/app/[locale]/formations/secteurs/_v2027/contenu-2027.ts:18`).
- Ligne d’appui : « Vos documents, vos contraintes : la même équipe produit plus. »
- Visuel : Huit vignettes de secteurs (santé, BTP, industrie, banque…) en mosaïque, chacune avec un dossier qui avance sur un tapis.
- Ordinateur : Deux zones : pastille, titre sur trois lignes, une ligne d'appui, bouton brique visible ; à droite la mosaïque des huit secteurs ; l'encadré descend sous le héros. (héros : `public/refonte/pages/formations.css:6 (.fm-hero)`)
- Mobile : Titre, une ligne d'appui, bouton pleine largeur, puis deux rangées de quatre vignettes entièrement visibles ; supprimer l'encadré vide.

### /fr/galerie

Dossier `src/app/[locale]/galerie/_v2027` · clé `galerie` (en ligne) · feuilles : `actualites-connaissances.css`, `galerie-guides-stack.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 3 (ordinateur) et 2 (mobile).

**Héros, constat**

- Titre actuel : « Banque d’images sur l’IA : libres de droits » (8 mots ; 3 ligne(s) à 80 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, scène générique de deux personnages qui discutent avec des bulles ; mobile, même scène, coupée par le bas de l'écran. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (56 mots, boutons : aucun bouton) ; mobile : non (56 mots, boutons : aucun bouton). Mobile composé à part : non.
- Défauts vus : ordinateur, aucun bouton ; le visuel ne montre aucune image de la banque ; encadré « En bref » de quatre lignes ; mobile, deux fils d'Ariane l'un sous l'autre (« Accueil › Banque d'images » puis « ‹ Accueil ») ; aucun bouton ; encadré de six lignes ; visuel rejeté et coupé en bas.
- LCP : ordinateur, image du héros sans width/height ; mobile, l’élément LCP est un texte (<p>), pas l’image du héros ; image du héros sans width/height.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 14 jetons (mocha, border, fg, paper, ink, terracotta, bg, sand, mocha-fg, pep-safran, terracotta-deep, pep-peche, pep-jaune-clair, hm-ivoire-doux) ; aucune valeur hors jeton.
- Vu sur la capture : Aplat pêche plein au lieu de l'ivoire de l'étalon ; pastille safran qui ressemble à un bouton sans en être un ; aucun bouton brique.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Illustrez vos présentations sur l'IA sans payer de droits » (titre actuel : `src/app/[locale]/galerie/_v2027/contenu-2027.ts:6`).
- Ligne d’appui : « Des images réutilisables sous licence CC BY, crédit à citer. »
- Visuel : Un éventail de cinq vraies images de la banque, en cartes inclinées, avec l'étiquette « CC BY » sur la première.
- Ordinateur : Deux zones : titre, une ligne d'appui, bouton brique « Voir les images » ; à droite l'éventail de cinq images réelles.
- Mobile : Un seul fil d'Ariane, titre sur trois lignes, bouton pleine largeur, puis un bandeau de trois images réelles à faire glisser.
- Technique : image du héros sans width/height ; l’élément LCP est un texte (<p>), pas l’image du héros → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/glossaire

Dossier `src/app/[locale]/glossaire/_v2027` · clé `glossaire` (en ligne) · feuilles : `glossaire-ressources.css`, `glossaire.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 5 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Glossaire de l’IA en entreprise » (5 mots ; 2 ligne(s) à 72 px à l’ordinateur, 2 lignes à 37 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, grand disque noir pointillé « A-Z en clair » en safran ; mobile, même disque réduit, calé à gauche au ras du bas. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (60 mots, boutons : aucun bouton) ; mobile : oui (60 mots, boutons : aucun bouton). Mobile composé à part : partiel.
- Défauts vus : ordinateur, pas de bouton principal (le champ de recherche en tient lieu) ; encadré « En bref » de quatre lignes ; grand vide entre la barre et le fil d'Ariane ; mobile, le disque est relégué tout en bas, calé à gauche et touche le bord de l'écran ; encadré de six lignes avant lui.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité ; mobile, visuel en SVG en ligne : l’élément LCP est un texte (<p>), aucune image à charger en priorité.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 17 jetons (terracotta, fg, mocha-fg, border-on-mocha, paper, ink, pep-safran, sand-deep, fg-soft, hm-ivoire-doux, pep-jaune-clair, mocha, bg, terracotta-soft…) ; aucune valeur hors jeton.
- Vu sur la capture : Aplat brique plein écran, à l'opposé de l'étalon ivoire ; brique, safran et noir tous trois en accents forts.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Comprendre les mots de l'IA pour décider plus vite » (titre actuel : `src/app/[locale]/glossaire/_v2027/Corps.tsx:43`).
- Ligne d’appui : « 105 termes expliqués, de l'agent IA à l'AI Act. »
- Visuel : Trois fiches de mots empilées (agent IA, IA générative, AI Act) avec leur définition d'une ligne, devant un grand « A-Z ».
- Ordinateur : Deux zones sur fond ivoire : titre de gain, une ligne d'appui, champ de recherche avec bouton brique ; à droite les trois fiches devant le « A-Z ». (héros : `public/refonte/pages/glossaire-ressources.css:18 (.p27-sec)`)
- Mobile : Titre, champ de recherche pleine largeur avec bouton brique, puis les trois fiches en éventail centré ; l'encadré « En bref » passe dessous.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/glossaire/ia-generative

Dossier `src/app/[locale]/glossaire/[slug]/_v2027` · clé `glossaire-fiche` (en ligne) · feuilles : `glossaire-ressources.css`, `glossaire.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 3 (ordinateur) et 2 (mobile).

**Héros, constat**

- Titre actuel : « IA générative : définition simple » (5 mots ; 2 ligne(s) à 60 px à l’ordinateur, 2 lignes à 32 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, disque noir pointillé avec pictogramme « AB » et « 20 mots » ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (59 mots, boutons : « Fondamentaux ») ; mobile : non (55 mots, boutons : « Fondamentaux »). Mobile composé à part : non.
- Défauts vus : ordinateur, aucun bouton ; le disque « 20 mots » ne dit rien du terme et son chiffre est obscur ; l'encadré de définition est décalé de quelques pixels par rapport au titre ; grand vide en haut ; mobile, texte seul, aucun bouton ; l'encadré est décalé vers la droite, marges inégales ; l'intitulé en capitales laisse un « ? » seul sur sa ligne.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<p>), aucune image à charger en priorité ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 14 jetons (fg, paper, mocha, mocha-fg, terracotta, fg-soft, pep-safran, ink, sand-deep, bg, sand, pep-jaune-clair, hm-ivoire-doux, terracotta-soft) ; aucune valeur hors jeton.
- Vu sur la capture : Aplat brique plein écran ; aucun bouton brique possible sur ce fond ; safran et noir en accents.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « IA générative : ce qu'elle produit pour votre entreprise ».
- Ligne d’appui : « Du texte, des images ou du code, à partir d'une consigne simple. »
- Visuel : Un schéma : une consigne écrite à gauche, une flèche, puis quatre sorties illustrées (texte, image, son, code) à droite.
- Ordinateur : Deux zones sur fond ivoire : pastille de famille, titre, définition en une ligne, bouton brique « Réserver un appel » ; à droite le schéma consigne vers sorties. (héros : `public/refonte/pages/glossaire-ressources.css:18 (.p27-sec)`)
- Mobile : Titre sur deux lignes, définition raccourcie à deux lignes, bouton pleine largeur, puis le schéma en version verticale.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/guide-ia

Dossier `src/app/[locale]/guide-ia/_v2027` · clé `guide-ia` (en ligne) · feuilles : `guide-ia.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 5 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « Guide IA entreprise : où l’IA vous fait gagner » (9 mots ; 3 ligne(s) à 72 px à l’ordinateur, 2 lignes à 28 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, couverture du guide inclinée sur une tache orange, étiquette « 40 pages » ; mobile, petite vignette de la couverture coincée en haut à gauche. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (141 mots, boutons : « Recevoir le guide ») ; mobile : oui (105 mots, boutons : « Recevoir le guide »). Mobile composé à part : oui.
- Défauts vus : ordinateur, deux-points orphelins en début de deuxième ligne ; le titre ne dit pas ce que l'on gagne ; ligne d'appui plus paragraphe de quatre lignes plus mention légale de sept lignes sous le bouton ; mobile, la couverture est réduite à une vignette serrée contre la barre et le fil d'Ariane ; la mention légale de huit lignes, en gros corps, occupe un tiers de l'écran.
- LCP : ordinateur, image du héros sans fetchpriority="high" ; mobile, l’élément LCP est un texte (<p>), pas l’image du héros ; image du héros en loading="lazy" ; image du héros sans fetchpriority="high".

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 15 jetons (terracotta, fg, mocha, pep-safran, ink, paper, border-on-mocha, fg-soft, mocha-fg, terracotta-deep, pep-mandarine, hm-ivoire-doux, bg, terracotta-soft…) ; aucune valeur hors jeton.
- Vu sur la capture : Tenue proche de l'étalon : ivoire dégradé, bouton brique ; l'orange de la tache est plus vif que le pêche de la charte.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Guide IA : sachez où l'IA vous rapporte avant d'investir » (titre actuel : `src/app/[locale]/guide-ia/_v2027/contenu-2027.ts:41`).
- Ligne d’appui : « 40 pages pour décider avant d’investir. »
- Visuel : Garder la couverture inclinée et son étiquette « 40 pages », avec deux pages intérieures qui dépassent derrière elle.
- Ordinateur : Deux zones conservées : titre sur trois lignes sans deux-points orphelins, une ligne d'appui, champ et bouton brique ; la mention légale se replie en une ligne dépliable. (héros : `public/refonte/pages/guide-ia.css:177 (.g-hero)`)
- Mobile : Couverture centrée en bandeau de cent cinquante pixels, titre, champ et bouton pleine largeur ; mention légale en petit corps repliée sous le bouton.
- Technique : image du héros sans fetchpriority="high" ; l’élément LCP est un texte (<p>), pas l’image du héros ; image du héros en loading="lazy" → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.

### /fr/guides

Dossier `src/app/[locale]/guides/_v2027` · clé `guides` (en ligne) · feuilles : `actualites-connaissances.css`, `galerie-guides-stack.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 5 (ordinateur) et 3 (mobile).

**Héros, constat**

- Titre actuel : « Guides IA pour dirigeants : piloter plutôt que subir » (9 mots ; 4 ligne(s) à 80 px à l’ordinateur, 3 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, scène d'écran à graphiques devant cinq têtes vues de dos ; mobile, même scène, coupée par le bas de l'écran. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (51 mots, boutons : aucun bouton) ; mobile : non (53 mots, boutons : aucun bouton). Mobile composé à part : non.
- Défauts vus : ordinateur, aucun bouton ; encadré « En bref » de trois lignes ; visuel générique, de la même famille que ceux de la banque d'images et des formations ; mobile, deux fils d'Ariane l'un sous l'autre ; aucun bouton ; encadré de cinq lignes ; visuel rejeté en bas et coupé.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 14 jetons (fg, border, paper, ink, terracotta, sand, bg, terracotta-deep, pep-safran, mocha-fg, pep-peche, fg-muted, pep-jaune-clair, hm-ivoire-doux) ; aucune valeur hors jeton.
- Vu sur la capture : Aplat pêche plein au lieu de l'ivoire de l'étalon ; pastille safran qui ressemble à un bouton ; une tête verte dans l'illustration ; aucun bouton brique.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Guides IA pour dirigeants : décidez vite, pilotez vos projets vous-même » (titre actuel : `src/app/[locale]/guides/_v2027/contenu-2027.ts:6`).
- Ligne d’appui : « Des étapes claires et des exemples concrets, sans jargon. »
- Visuel : Trois couvertures de guides réels posées en éventail, avec un marque-page safran qui dépasse de la première.
- Ordinateur : Deux zones : titre sur trois lignes, une ligne d'appui, bouton brique « Voir les guides » ; à droite l'éventail de couvertures.
- Mobile : Un seul fil d'Ariane, titre sur trois lignes, bouton pleine largeur, puis l'éventail de couvertures entier avant le pli.
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/guides/pourquoi-auditer-avant-implementer

Dossier `src/app/[locale]/guides/[slug]/_v2027` · clé `guide` (en ligne) · feuilles : `actualites-connaissances.css`, `galerie-guides-stack.css`.

**Notes** : couleur 6 (ordinateur) et 6 (mobile) ; héros 4 (ordinateur) et 3 (mobile).

**Héros, constat**

- Titre actuel : « Pourquoi auditer avant d'implémenter » (4 mots ; 2 ligne(s) à 80 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, vignette générique « L'IA expliquée aux dirigeants », coupée en bas d'écran ; mobile, même vignette générique, entière, petite, sous les métadonnées. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (48 mots, boutons : aucun bouton) ; mobile : non (117 mots, boutons : aucun bouton). Mobile composé à part : partiel.
- Défauts vus : ordinateur, aucun bouton dans le héros ; vignette de partage générique (commune à d'autres articles) rognée à 70 % ; colonne étroite centrée, marges vides ; mobile, aucun bouton ; fil d'Ariane cassé sur deux lignes ; lien « ‹ Guides » collé à la pastille « Guide » ; trois lignes de métadonnées avant le visuel.
- LCP : ordinateur, image du héros sans width/height ; mobile, image du héros sans width/height.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 18 jetons (mocha, fg, terracotta-deep, paper, ink, border, bg, terracotta, border-strong, sand, fg-soft, mocha-fg, fg-muted, pep-peche…) ; 1 valeur(s) hors jeton.
- Vu sur la capture : Fond pêche plein au lieu de l'ivoire de l'étalon ; vignette noire à halo safran et moitié brique : deux accents forts (brique et safran) en concurrence.
- À corriger :
  - `rgba(26,77,217,0.06)` (**bleu**) = jeton interdit `--color-primary`, degrade, 1 élément(s), ex. `aside.bg-halo-warm.border-border.rounded-xl` ; classe `bg-halo-warm` (composant partagé hors du dossier _v2027) → `--color-terracotta` (lien) ou supprimer le halo

**Plan de reprise**

- Titre proposé : « Auditez avant d'implémenter : payez moins cher votre projet IA ».
- Ligne d’appui : « Une ligne qui dit ce que le lecteur saura faire après la lecture (reprise du chapô de l’article). »
- Visuel : Schéma à deux chemins propre à ce guide : « sans audit » en détours coûteux, « avec audit » en ligne droite vers le résultat.
- Ordinateur : Deux zones : à gauche pastille Guide, titre, une ligne d'appui, bouton brique « Réserver un appel » et métadonnées en petit ; à droite le schéma des deux chemins, entier.
- Mobile : Titre, appui d'une ligne, bouton pleine largeur, puis schéma en bandeau horizontal ; métadonnées sur une seule ligne sous le visuel, fil d'Ariane réduit à « ‹ Guides ».
- Technique : image du héros sans width/height → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.
- Couleurs : bleu rendu (−3) ; tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/ils-parlent-de-nous

Dossier `src/app/[locale]/ils-parlent-de-nous/_v2027` · clé `ils-parlent-de-nous` (aperçu) · feuilles : `ils-parlent-de-nous.css`.

**Notes** : couleur 7 (ordinateur) et 7 (mobile) ; héros 1 (ordinateur) et 2 (mobile).

**Héros, constat**

- Titre actuel : « Ils parlent de nous. » (4 mots ; 1 ligne(s) à 80 px à l’ordinateur, 1 lignes à 36 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, aucun ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (54 mots, boutons : aucun bouton) ; mobile : non (81 mots, boutons : aucun bouton). Mobile composé à part : non.
- Défauts vus : ordinateur, héros de texte seul, sans bouton ; appui sur toute la largeur (ligne trop longue) ; juste dessous « Aucun passage pour le moment » : page vide dès le premier écran ; mobile, texte seul, sans bouton ; appui de quatre lignes ; page vide annoncée dès le premier écran.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 10 jetons (fg, paper, bg, terracotta, mocha-fg, terracotta-deep, pep-jaune-clair, sand, mocha, terracotta-on-mocha) ; aucune valeur hors jeton.
- Vu sur la capture : Bandeau brique foncé plus sombre que la brique de marque, accent du titre en safran clair et non en brique ; lien « Accueil » sombre sur brique foncé, peu lisible.
- À corriger :
  - **contraste 2,15:1** (seuil 4,5), au premier écran : fil d’Ariane « Accueil » : #1a1815 sur aplat #8c3010 → fil d’Ariane sur aplat brique → var(--color-mocha-fg) dans public/refonte/pages/ils-parlent-de-nous.css

**Plan de reprise**

- Titre proposé : « La presse en parle : jugez Axion-IA.com sur pièces » (titre actuel : `src/app/[locale]/ils-parlent-de-nous/_v2027/Corps.tsx:116`).
- Ligne d’appui : « Articles, vidéos et podcasts, datés et reliés à leur source. »
- Visuel : Mur de coupures stylisé propre à la page : une une de journal, un micro de podcast et un écran vidéo en aplats de la charte.
- Ordinateur : Deux zones sur fond ivoire : à gauche titre, une ligne d'appui et bouton brique « Réserver un appel » ; à droite le mur de coupures ; tant qu'il n'y a aucun passage, ne pas afficher le bloc vide dans le premier écran.
- Mobile : Titre sur deux lignes, appui d'une ligne, bouton pleine largeur, puis le mur de coupures recadré en bandeau.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : contraste sous AA confirmé (−2) ; tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/implantations

Dossier `src/app/[locale]/implantations/_v2027` · clé `implantations` (aperçu) · feuilles : `implantations.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 6 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « La Journée IA partout en France, dans vos locaux » (9 mots ; 3 ligne(s) à 65 px à l’ordinateur, 3 lignes à 37 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, carte de France mocha avec treize régions étiquetées et outre-mer ; mobile, même carte sans étiquettes, coupée à mi-hauteur en bas d'écran. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (77 mots, boutons : « Réserver un appel ») ; mobile : non (41 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, titre de présence géographique, pas de gain ; appui en paragraphe de quatre lignes ; étiquettes de régions qui débordent du cadre de la carte à droite et à gauche ; mobile, carte visible à moitié seulement ; lien secondaire puis ligne de réassurance de deux lignes qui repoussent le visuel.
- LCP : ordinateur, image du héros sans fetchpriority="high" ; mobile, image du héros sans fetchpriority="high".

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 18 jetons (sand-deep, fg, bg, mocha-fg, terracotta, paper, terracotta-soft, fg-soft, pep-braise, ink, terracotta-deep, pep-safran, hm-ivoire-doux, mocha-soft…) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme à la charte ; points de carte orange vif plus saturés que la brique.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Vos équipes gagnent du temps, sans quitter vos locaux » (titre actuel : `src/app/[locale]/implantations/_v2027/contenu-2027.ts:17`).
- Ligne d’appui : « La Journée IA vient chez vous, partout en France. »
- Visuel : Garder la carte de France des régions, propre à cette page, avec les étiquettes contenues dans le cadre.
- Ordinateur : Garder les deux zones ; raccourcir l'appui à une ligne et rentrer les étiquettes dans la carte. (héros : `public/refonte/pages/implantations.css:259 (.imh-hero)`)
- Mobile : Titre, appui d'une ligne, bouton pleine largeur, puis carte recadrée sur l'Hexagone et entièrement visible ; réassurance déplacée sous la carte.
- Technique : image du héros sans fetchpriority="high" → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.

### /fr/implantations/auvergne-rhone-alpes

Dossier `src/app/[locale]/implantations/_v2027` · clé `region` (aperçu) · feuilles : `implantations.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 2 (ordinateur) et 2 (mobile).

**Héros, constat**

- Titre actuel : « Formation IA en entreprise en Auvergne-Rhône-Alpes : une journée dans vos locaux » (12 mots ; 3 ligne(s) à 54 px à l’ordinateur, 5 lignes à 34 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, aucun ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (158 mots, boutons : « Réserver un appel ») ; mobile : non (83 mots, boutons : « Réserver un appel »). Mobile composé à part : non.
- Défauts vus : ordinateur, héros de texte seul ; moitié droite de l'écran vide ; titre de référencement de douze mots sans gain ; paragraphe de quatre lignes ; mobile, texte seul ; titre sur cinq lignes avec « Auvergne-Rhône- / Alpes » coupé ; fil d'Ariane sur deux lignes collé à la pastille ; paragraphe de sept lignes.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 10 jetons (fg, paper, bg, sand, terracotta, mocha-fg, fg-muted, pep-peche, mocha, mocha-fg-muted) ; aucune valeur hors jeton.
- Vu sur la capture : Aplat pêche plein sur tout le héros au lieu de l'ivoire ; aucun mot d'accent brique en italique dans le titre.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « En Auvergne-Rhône-Alpes, vos équipes produisent plus sans embaucher ».
- Ligne d’appui : « Une journée dans vos locaux, sur vos vrais dossiers. »
- Visuel : Carte détourée de la région Auvergne-Rhône-Alpes avec ses 12 départements et ses grandes villes pointées, dans le style de la carte de France.
- Ordinateur : Deux zones : à gauche pastille, titre court, une ligne d'appui, bouton brique ; à droite la carte de la région sur carte mocha. (héros : `public/refonte/pages/implantations.css:240 (.p27-sec)`)
- Mobile : Fil d'Ariane réduit à « ‹ Implantations », titre sur trois lignes sans coupure du nom de région, appui d'une ligne, bouton pleine largeur, carte de la région ensuite.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/implantations/auvergne-rhone-alpes/lyon

Dossier `src/app/[locale]/implantations/_v2027` · clé `ville` (aperçu) · feuilles : `implantations.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 1 (ordinateur) et 2 (mobile).

**Héros, constat**

- Titre actuel : « Formation IA en entreprise à Lyon : une journée dans vos locaux » (12 mots ; 2 ligne(s) à 54 px à l’ordinateur, 4 lignes à 34 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, aucun ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (146 mots, boutons : « Réserver un appel ») ; mobile : non (96 mots, boutons : « Réserver un appel »). Mobile composé à part : non.
- Défauts vus : ordinateur, héros de texte seul ; tiers droit vide ; deux-points rejetés en début de deuxième ligne du titre ; paragraphe de quatre lignes plus ligne de données ; mobile, texte seul ; deux-points en début de ligne ; fil d'Ariane sur deux lignes et pastille sur deux lignes ; paragraphe de sept lignes ; bouton tout en bas de l'écran.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 12 jetons (fg, paper, fg-muted, bg, border, sand, terracotta, mocha-fg, pep-peche, fg-soft, mocha, mocha-fg-muted) ; aucune valeur hors jeton.
- Vu sur la capture : Aplat pêche plein au lieu de l'ivoire ; pas de mot d'accent brique dans le titre.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « À Lyon, vos équipes produisent plus sans embaucher ».
- Ligne d’appui : « Une journée dans vos locaux, sur vos vrais dossiers. »
- Visuel : Illustration de Lyon en aplats de la charte (colline de Fourvière, quais, confluence) avec un point orange sur une mini-carte de la région.
- Ordinateur : Deux zones : à gauche pastille « Lyon », titre court, une ligne d'appui, bouton brique ; à droite l'illustration de la ville avec la ligne « 519 127 habitants · Rhône (69) » en légende. (héros : `public/refonte/pages/implantations.css:240 (.p27-sec)`)
- Mobile : Fil d'Ariane réduit à « ‹ Auvergne-Rhône-Alpes », titre sur trois lignes, appui d'une ligne, bouton pleine largeur, illustration de la ville en bandeau.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/implementation

Dossier `src/app/[locale]/implementation/_v2027` · clé `mise-en-place` (en ligne) · feuilles : `mise-en-place.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 8 (ordinateur) et 8 (mobile).

**Héros, constat**

- Titre actuel : « Mise en place de l’IA : la même équipe produit plus . » (12 mots ; 4 ligne(s) à 76 px à l’ordinateur, 3 lignes à 40 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, illustration d'atelier : engrenages, robot, courrier trié, document validé ; mobile, même illustration, entière sous le bouton. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (67 mots, boutons : « Réserver un appel ») ; mobile : oui (37 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, encadré de paragraphe de trois lignes sous le bouton ; titre sur quatre lignes très haut ; illustration reprise à l'identique sur trois pages filles ; mobile, illustration identique à celle des pages filles ; ligne d'appui supprimée mais réassurance de deux lignes.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 17 jetons (mocha-fg, ink, terracotta, paper, pep-safran, fg, terracotta-deep, terracotta-soft, fg-soft, mocha-soft, bg, sand-deep, mocha, hm-ivoire-doux…) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme ; l'illustration porte un vert et un violet d'appoint discrets ; filet safran en bas du héros.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre : garder (`src/app/[locale]/implementation/_v2027/contenu-2027.ts:22`).
- Ligne d’appui : « Reliée à vos outils. »
- Visuel : Garder l'atelier à engrenages et le réserver à cette page mère (les pages filles doivent recevoir chacune leur scène).
- Ordinateur : Garder les deux zones ; sortir l'encadré de paragraphe du héros (le descendre sous le filet). (héros : `public/refonte/pages/mise-en-place.css:52 (.mp-hero)`)
- Mobile : Garder : titre, bouton pleine largeur, illustration entière.

### /fr/implementation/agents

Dossier `src/app/[locale]/implementation/_v2027` · clé `mise-en-place-brique` (aperçu) · feuilles : `mise-en-place.css`, `maillage.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 7 (ordinateur) et 7 (mobile).

**Héros, constat**

- Titre actuel : « Assistants IA qui agissent : vous gardez la main. » (9 mots ; 3 ligne(s) à 76 px à l’ordinateur, 3 lignes à 40 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, même atelier à engrenages, plus trois étiquettes d'étapes superposées ; mobile, même atelier à engrenages, sans les étiquettes. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (93 mots, boutons : « Réserver un appel ») ; mobile : oui (39 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, illustration de la page mère réutilisée ; les trois étiquettes masquent le document et la plante et débordent du cadre ; encadré de paragraphe de quatre lignes ; mobile, visuel strictement identique à la page mère et aux pages sœurs ; fil d'Ariane sur deux lignes ; ligne d'appui absente.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 17 jetons (paper, fg, sand-deep, terracotta, border, fg-soft, terracotta-deep, bg, pep-safran, ink, terracotta-soft, mocha-fg, sand, mocha…) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme ; étiquettes blanche, brique et mocha cohérentes avec la charte.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Vos tâches répétitives se font seules, vous validez » (titre actuel : `src/app/[locale]/implementation/_v2027/contenu-briques-2027.ts:113`).
- Ligne d’appui : « L'assistant prépare l'action, vous gardez la main. »
- Visuel : Scène propre à la page : le petit robot présente un dossier prêt et une main appuie sur un gros bouton « Valider ».
- Ordinateur : Deux zones : à gauche titre de gain, une ligne d'appui, bouton brique ; à droite la scène « il prépare, vous validez » avec les trois étapes intégrées au dessin, sans encadré de texte. (héros : `public/refonte/pages/mise-en-place.css:52 (.mp-hero)`)
- Mobile : Titre, bouton pleine largeur, puis scène recadrée serrée sur le robot et le bouton « Valider », trois étapes en ligne dessous.

### /fr/implementation/par-fonction/service-client

Dossier `src/app/[locale]/implementation/_v2027` · clé `mise-en-place-fonction` (en ligne) · feuilles : `mise-en-place.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 8 (ordinateur) et 8 (mobile).

**Héros, constat**

- Titre actuel : « Service client et IA : la même équipe répond plus vite . » (12 mots ; 4 ligne(s) à 76 px à l’ordinateur, 3 lignes à 40 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, même atelier à engrenages, plus trois étiquettes « avis, réponse, relecture » ; mobile, même atelier à engrenages, sans les étiquettes. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (85 mots, boutons : « Réserver un appel ») ; mobile : oui (41 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, illustration de la page mère réutilisée ; étiquettes qui débordent du cadre et masquent le dessin ; encadré de paragraphe de quatre lignes qui frôle le bas de l'écran ; titre sur quatre lignes ; mobile, visuel strictement identique aux pages voisines, rien n'évoque le service client ; fil d'Ariane sur deux lignes.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 16 jetons (paper, sand-deep, terracotta, fg, fg-soft, ink, pep-safran, bg, terracotta-deep, mocha-fg, terracotta-soft, mocha, sand, pep-braise…) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme ; rien d'étranger hors le vert et le violet d'appoint de l'illustration.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre : garder (`src/app/[locale]/implementation/_v2027/contenu-2027.ts:258`).
- Ligne d’appui : « Une réponse jour et nuit. »
- Visuel : Scène de service client propre à la page : messages et avis qui arrivent, triés sur un tapis, une réponse prête à relire sur un écran.
- Ordinateur : Garder les deux zones ; à droite la scène de service client avec les trois étapes dans le dessin ; encadré de paragraphe descendu sous le héros. (héros : `public/refonte/pages/mise-en-place.css:52 (.mp-hero)`)
- Mobile : Titre, bouton pleine largeur, scène de service client recadrée sur l'écran de réponse, entière dans l'écran.
- Couleurs : teinte étrangère vue sur la capture (−1). Appliquer les remplacements listés ci-dessus.

### /fr/implementation/par-fonction

Dossier `src/app/[locale]/implementation/_v2027` · clé `mise-en-place-index` (en ligne) · feuilles : `mise-en-place.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 5 (ordinateur) et 6 (mobile).

**Héros, constat**

- Titre actuel : « L’IA mise en place fonction par fonction. » (7 mots ; 3 ligne(s) à 76 px à l’ordinateur, 3 lignes à 40 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, même atelier à engrenages que la page mère, sans variation ; mobile, même atelier à engrenages, identique. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (68 mots, boutons : « Réserver un appel ») ; mobile : oui (34 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, visuel strictement identique à la page mère ; titre descriptif qui répète « fonction » ; encadré de paragraphe de quatre lignes ; mobile, visuel identique aux pages voisines ; titre sans gain.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 16 jetons (paper, mocha-fg, ink, terracotta-deep, terracotta-soft, fg, fg-soft, pep-safran, terracotta, bg, sand-deep, hm-ivoire-doux, mocha, pep-braise…) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme à l'étalon.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Chaque service de votre entreprise gagne du temps » (titre actuel : `src/app/[locale]/implementation/_v2027/contenu-briques-2027.ts:693`).
- Ligne d’appui : « Choisissez la fonction à alléger en premier. »
- Visuel : Mosaïque de huit tuiles illustrées, une par fonction (service client, ventes, marketing, administratif, RH, données, métier, communication interne).
- Ordinateur : Deux zones : à gauche titre de gain, une ligne d'appui, bouton brique ; à droite la mosaïque des huit fonctions, cliquable, sans encadré de texte. (héros : `public/refonte/pages/mise-en-place.css:52 (.mp-hero)`)
- Mobile : Titre, bouton pleine largeur, puis mosaïque en deux colonnes de quatre tuiles compactes visibles dès le premier écran.

### /fr/indeed

Dossier `src/app/[locale]/indeed/_v2027` · clé `landing-annonce` (aperçu) · feuilles : `landings-portes.css`.

**Notes** : couleur 8 (ordinateur) et 8 (mobile) ; héros 3 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « Présentez la Journée IA à vos contacts » (7 mots ; 1 ligne(s) à 52 px à l’ordinateur, 2 lignes à 34 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, aucun ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (88 mots, boutons : « Compléter mon dossier », « Compléter mon dossier → ») ; mobile : non (55 mots, boutons : « Compléter mon dossier »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, héros de texte seul calé à gauche, toute la moitié droite et le bas du bloc vides ; en-tête différent du site (logo texte « Axion - IA » sans .com, barre blanche) ; ce que gagne la personne n'est pas dit ; mobile, texte seul ; logo « Axion - IA » sans .com ; le gain de l'apporteur n'est pas dit ; bouton pleine largeur bien placé.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<p>) ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 8 jetons (border, paper, fg-muted, fg, terracotta, bg, terracotta-deep, sand) ; 2 valeur(s) hors jeton.
- Vu sur la capture : En-tête blanc au lieu de la barre brique de l'étalon ; bouton brique à angles peu arrondis, forme différente du bouton pilule de l'étalon.
- À corriger :
  - `#faf9f5`, fond, 1 élément(s), ex. `div.lp-app` → `--color-bg` (`#faf8f3`)
  - `#141413`, texte, 1 élément(s), ex. `h1#lp-h1.p27-h.p27-h--1.p27-h--large` → `--color-ink` (`#14100e`)

**Plan de reprise**

- Titre proposé : « Présentez la Journée IA, touchez une commission par vente » (titre actuel : `src/app/[locale]/indeed/_v2027/contenu-2027.ts:33`).
- Ligne d’appui : « Vous présentez, l'équipe d'Axion-IA.com fait le reste. »
- Visuel : Illustration propre à la page : un carnet de contacts dont une fiche s'envole vers un dirigeant, dans le style de la carte « Payé. » de l'étalon mais avec une autre scène.
- Ordinateur : Reprendre la structure de l'étalon : à gauche pastille « Vu sur Indeed · sans CV », titre, une ligne d'appui, bouton brique ; à droite l'illustration du carnet de contacts ; en-tête avec le logo Axion-IA.com. (héros : `public/refonte/pages/landings-portes.css:21 (.lp-hero)`)
- Mobile : Pastille, titre sur deux lignes, appui court, bouton pleine largeur, puis l'illustration en carte arrondie.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : 2 teinte(s) hors jeton (−1) ; tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/interventions/coaching-decouverte

Dossier `src/app/[locale]/interventions/coaching-decouverte/_v2027` · clé `interventions` (aperçu) · feuilles : `interventions.css`, `maillage.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 6 (ordinateur) et 6 (mobile).

**Héros, constat**

- Titre actuel : « Coaching IA : du temps retrouvé sur votre poste » (9 mots ; 3 ligne(s) à 72 px à l’ordinateur, 3 lignes à 39 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, illustration de deux personnes en tête-à-tête autour d'une table ; mobile, aucun dans l'écran (illustration rejetée sous la ligne de flottaison). Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (110 mots, boutons : « Réserver un appel », « Demander cette journée ») ; mobile : non (112 mots, boutons : « Réserver un appel », « Demander cette journée »). Mobile composé à part : non.
- Défauts vus : ordinateur, texte du bouton « Demander cette journée » qui déborde de son contour ; encadré de paragraphe de cinq lignes plus deux pastilles ; héros plus haut que l'écran (ligne de réassurance coupée en bas) ; illustration à angles vifs, partagée avec la page Individuel ; mobile, illustration absente du premier écran ; encadré « En bref » qui paraît vide ; empilement pastille, appui, encadré, pastilles, deux boutons, réassurance.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 16 jetons (border, fg, terracotta-deep, paper, ink, fg-soft, terracotta, terracotta-soft, bg, mocha-fg, sand, pep-mandarine, fg-muted, pep-safran…) ; aucune valeur hors jeton.
- Vu sur la capture : Pastille et contour du second bouton en noir, plus lourds que le contour brique de l'étalon ; illustration avec vert et violet d'appoint.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre : garder (`src/app/[locale]/interventions/coaching-decouverte/_v2027/contenu-2027.ts:16`).
- Ligne d’appui : « Une journée à deux : vos tâches répétitives allégées. »
- Visuel : Scène propre à cette page : un poste de travail dont la pile de tâches fond, une horloge qui rend du temps, l'expert à côté du collaborateur.
- Ordinateur : Deux zones dans l'écran : à gauche pastille, titre, une ligne d'appui, bouton brique et bouton contour brique corrigé ; à droite l'illustration à angles arrondis ; encadré et pastilles descendus sous le héros. (héros : `public/refonte/pages/interventions.css:7 (.iv-hero)`)
- Mobile : Titre, appui d'une ligne, bouton pleine largeur, illustration recadrée sur les deux personnages visible dans l'écran ; second bouton et « En bref » sous l'illustration.

### /fr/interventions/demande

Dossier `src/app/[locale]/interventions/demande/_v2027` · clé `interventions-demande` (aperçu) · feuilles : `interventions.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 5 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « Votre besoin, en quelques mots » (5 mots ; 2 ligne(s) à 72 px à l’ordinateur, 2 lignes à 39 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, carte du formulaire à droite et trois pictogrammes d'étapes à gauche ; mobile, trois pictogrammes d'étapes, puis début du formulaire. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (139 mots, boutons : aucun bouton) ; mobile : non (91 mots, boutons : aucun bouton). Mobile composé à part : partiel.
- Défauts vus : ordinateur, page formulaire : le bénéfice du lecteur (une proposition adaptée) n'est pas dans le titre ; bouton d'envoi hors écran ; l'encadré de paragraphe touche le bord de la carte du formulaire ; pas de visuel autre que trois pictogrammes ; mobile, page formulaire : bouton d'envoi très loin sous l'écran ; encadré « En bref » qui paraît vide ; le formulaire ne commence qu'en bas d'écran.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 16 jetons (border, fg, border-strong, paper, terracotta-deep, terracotta, fg-soft, terracotta-soft, fg-muted, bg, pep-mandarine, ink, sage, ochre…) ; aucune valeur hors jeton.
- Vu sur la capture : Émojis système dans les choix du formulaire (loupe et engrenage bleu-gris, calendrier bleu, chapeau noir) : teintes étrangères à la charte ; pastille noire.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Décrivez votre besoin, recevez une proposition adaptée à votre équipe » (titre actuel : `src/app/[locale]/interventions/demande/_v2027/contenu-2027.ts:16`).
- Ligne d’appui : « Un collaborateur d'Axion-IA.com vous répond. »
- Visuel : Frise illustrée en trois temps propre à la page (vous décrivez, nous lisons, nous répondons) dessinée en aplats de la charte, et pictogrammes de la charte à la place des émojis du formulaire.
- Ordinateur : Garder les deux zones (texte à gauche, formulaire à droite) ; supprimer l'encadré de paragraphe, agrandir la frise en trois temps, raccourcir le formulaire pour que le bouton d'envoi brique soit visible ou rappelé en haut. (héros : `public/refonte/pages/interventions.css:7 (.iv-hero)`)
- Mobile : Titre, une ligne d'appui, frise en trois temps sur une ligne, puis le formulaire dès le milieu de l'écran ; « En bref » supprimé.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : teinte étrangère vue sur la capture (−1). Appliquer les remplacements listés ci-dessus.

### /fr/interventions/dirigeant-vision-strategique

Dossier `src/app/[locale]/interventions/dirigeant-vision-strategique/_v2027` · clé `interventions` (aperçu) · feuilles : `interventions.css`, `maillage.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 5 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « Vision IA stratégique : vos leviers de croissance » (8 mots ; 3 ligne(s) à 72 px à l’ordinateur, 3 lignes à 39 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, illustration loupe sur liste cochée, sablier, graphique en barres décroissantes ; mobile, aucun dans l'écran (seul le bord supérieur de l'illustration apparaît). Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (117 mots, boutons : « Réserver un appel », « Demander cette journée ») ; mobile : non (119 mots, boutons : « Réserver un appel », « Demander cette journée »). Mobile composé à part : non.
- Défauts vus : ordinateur, illustration de l'audit réutilisée, identique à la page Dirigeants, avec un graphique qui descend sous un titre « croissance » ; deux-points rejetés en début de deuxième ligne ; texte du second bouton qui déborde de son contour ; encadré de paragraphe de cinq lignes ; réassurance coupée en bas ; mobile, illustration hors écran ; encadré « En bref » qui paraît vide ; empilement de sept blocs avant le visuel.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’élément LCP est un texte (<h1>), pas l’image du héros.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 16 jetons (border, fg, paper, terracotta-deep, fg-soft, ink, terracotta, terracotta-soft, bg, mocha-fg, sand, pep-mandarine, fg-muted, pep-safran…) ; aucune valeur hors jeton.
- Vu sur la capture : Pastille et contour du second bouton en noir ; illustration avec vert d'appoint ; le reste conforme.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Voyez où l'IA fera grandir votre chiffre d'affaires » (titre actuel : `src/app/[locale]/interventions/dirigeant-vision-strategique/_v2027/contenu-2027.ts:15`).
- Ligne d’appui : « Une journée à deux, une note de cadrage écrite. »
- Visuel : Scène propre à la page : un dirigeant à la longue-vue devant une courbe qui monte, avec des leviers classés du premier au dernier.
- Ordinateur : Deux zones dans l'écran : à gauche pastille, titre sans deux-points orphelin, une ligne d'appui, bouton brique et bouton contour brique ; à droite la scène de la longue-vue ; encadré descendu sous le héros. (héros : `public/refonte/pages/interventions.css:7 (.iv-hero)`)
- Mobile : Titre sur trois lignes, appui d'une ligne, bouton pleine largeur, illustration recadrée sur la courbe montante visible dans l'écran ; second bouton ensuite.
- Technique : l’élément LCP est un texte (<h1>), pas l’image du héros → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.

### /fr/interventions/dirigeants

Dossier `src/app/[locale]/interventions/dirigeants/_v2027` · clé `interventions` (aperçu) · feuilles : `interventions.css`, `maillage.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 4 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Coaching IA pour dirigeants : pilotez, ne subissez plus » (9 mots ; 3 ligne(s) à 72 px à l’ordinateur, 3 lignes à 39 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, même illustration loupe, sablier et graphique que la page Vision stratégique ; mobile, aucun dans l'écran (seul le bord supérieur de l'illustration apparaît). Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (105 mots, boutons : « Réserver un appel », « Demander cette journée ») ; mobile : non (107 mots, boutons : « Réserver un appel », « Demander cette journée »). Mobile composé à part : non.
- Défauts vus : ordinateur, visuel strictement identique à la page Vision stratégique (et repris de l'audit) ; texte du second bouton qui déborde de son contour ; encadré de paragraphe de cinq lignes ; réassurance coupée en bas ; « pilotez, ne subissez plus » ne dit pas un gain ; mobile, illustration hors écran ; encadré « En bref » qui paraît vide ; écran identique à celui de la page voisine à trois mots près.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’élément LCP est un texte (<h1>), pas l’image du héros.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 16 jetons (border, fg, paper, terracotta-deep, ink, terracotta, terracotta-soft, fg-soft, bg, mocha-fg, sand, pep-mandarine, fg-muted, pep-safran…) ; aucune valeur hors jeton.
- Vu sur la capture : Pastille et contour du second bouton en noir ; illustration avec vert d'appoint ; le reste conforme.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Dirigeant, décidez où l'IA rapporte le plus chez vous » (titre actuel : `src/app/[locale]/interventions/dirigeants/_v2027/contenu-2027.ts:17`).
- Ligne d’appui : « Des priorités claires pour votre rentabilité. »
- Visuel : Scène propre à la page : un bureau de dirigeant avec un tableau de priorités numérotées et une main qui place la première en tête.
- Ordinateur : Deux zones dans l'écran : à gauche pastille, titre de gain, une ligne d'appui, bouton brique et bouton contour brique ; à droite le tableau de priorités ; encadré descendu sous le héros. (héros : `public/refonte/pages/interventions.css:7 (.iv-hero)`)
- Mobile : Titre, appui d'une ligne, bouton pleine largeur, illustration recadrée sur le tableau de priorités visible dans l'écran.
- Technique : l’élément LCP est un texte (<h1>), pas l’image du héros → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.

### /fr/interventions/individuel

Dossier `src/app/[locale]/interventions/individuel/_v2027` · clé `interventions` (aperçu) · feuilles : `interventions.css`, `maillage.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 5 (ordinateur) et 6 (mobile).

**Héros, constat**

- Titre actuel : « Coaching IA individuel : plus productif à votre poste » (9 mots ; 4 ligne(s) à 72 px à l’ordinateur, 4 lignes à 39 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, même illustration de tête-à-tête que la page Coaching collaborateurs ; mobile, aucun dans l'écran. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (98 mots, boutons : « Réserver un appel » (coupé), « Demander cette journée » (coupé)) ; mobile : non (111 mots, boutons : « Réserver un appel », « Demander cette journée »). Mobile composé à part : non.
- Défauts vus : ordinateur, les deux boutons sont coupés par le bas de l'écran ; titre sur quatre lignes ; encadré de paragraphe de cinq lignes ; illustration identique à la page Coaching collaborateurs, à angles vifs ; mobile, illustration hors écran ; encadré « En bref » qui paraît vide ; mot d'accent « plus productif » qui frôle le bord gauche ; empilement de blocs avant tout visuel.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 16 jetons (border, fg, terracotta-deep, paper, ink, terracotta, terracotta-soft, fg-soft, bg, mocha-fg, sand, pep-mandarine, fg-muted, pep-safran…) ; aucune valeur hors jeton.
- Vu sur la capture : Pastille et contour du second bouton en noir ; illustration avec vert et violet d'appoint ; le reste conforme.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre : garder (`src/app/[locale]/interventions/individuel/_v2027/contenu-2027.ts:17`).
- Ligne d’appui : « Un expert, une journée, vos tâches. »
- Visuel : Scène propre à la page : une seule personne à son poste, l'expert à ses côtés, un livrable écrit posé sur le bureau.
- Ordinateur : Deux zones dans l'écran : titre ramené à trois lignes, une ligne d'appui, boutons remontés au-dessus de la ligne de flottaison ; à droite la scène du poste individuel ; encadré descendu sous le héros. (héros : `public/refonte/pages/interventions.css:7 (.iv-hero)`)
- Mobile : Titre, appui d'une ligne, bouton pleine largeur, illustration recadrée sur le poste de travail visible dans l'écran ; second bouton ensuite.

### /fr/journee-ia

Dossier `src/app/[locale]/journee-ia/_v2027` · clé `journee-ia` (en ligne) · feuilles : `journee-ia.css`.

**Notes** : couleur 8,5 (ordinateur) et 8,5 (mobile) ; héros 6 (ordinateur) et 7 (mobile).

**Héros, constat**

- Titre actuel : « Journée IA, chez vous : Au moins 10 000 € HT de gains identifiés par an » (16 mots ; 3 ligne(s) à 56 px à l’ordinateur, 3 lignes à 26 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, quatre cartes de promesses, prix « 1 490 € HT » et tampon ; mobile, grille de quatre cartes, prix et tampon « Sinon remboursée ». Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (150 mots, boutons : « Réserver un appel ») ; mobile : oui (99 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, titre de seize mots avec son surtitre ; « 10 000 € » répété dans le titre et dans la première carte ; quatre cartes, un prix, un tampon et un paragraphe de cinq lignes se disputent le regard ; bouton isolé à droite, loin du titre ; mobile, très dense : cartes pleines de texte, carte brique à moitié vide à côté d'une carte plus haute ; titre réduit à une petite taille ; tout tient pourtant dans l'écran avec le bouton au pouce.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<p>) ; mobile, aucune image de héros : l’élément LCP est un texte (<span>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 18 jetons (fg, terracotta, terracotta-deep, fg-soft, paper, ink, role-developpement, terracotta-soft, mocha-fg, pep-safran, sand, bg, pep-jaune-clair, hm-ivoire-doux…) ; 5 teinte(s) `color-mix` ; aucune valeur hors jeton.
- Vu sur la capture : Carte brique foncé avec pictogramme safran : deux accents forts côte à côte ; surtitre brique au-dessus d'un titre déjà accentué ; le reste conforme.
- À corriger :
  - teinte `#f8f5ee` fabriquée par `color-mix(in srgb, var(--color-bg) 80%, var(--color-sand)` (`public/refonte/pages/journee-ia.css:55`) → la remplacer par un jeton exact ou créer le jeton dans la charte (§ 17)
  - teinte `#fffaf5` fabriquée par `color-mix(in srgb, var(--color-paper) 60%, var(--color-pep-creme-abricot)` (`public/refonte/pages/journee-ia.css:58`) → la remplacer par un jeton exact ou créer le jeton dans la charte (§ 17)
  - teinte `#faebdf` fabriquée par `color-mix(in srgb, var(--color-terracotta-soft) 50%, var(--color-pep-creme-abricot)` (`public/refonte/pages/journee-ia.css:96`) → la remplacer par un jeton exact ou créer le jeton dans la charte (§ 17)
  - teinte `#4a433a` fabriquée par `color-mix(in srgb, var(--color-fg-soft) 80%, var(--color-mocha)` (`public/refonte/pages/journee-ia.css:96`) → la remplacer par un jeton exact ou créer le jeton dans la charte (§ 17)
  - teinte `#7e2c10` fabriquée par `color-mix(in srgb, var(--color-terracotta-deep) 88%, var(--color-ink)` (`public/refonte/pages/journee-ia.css:55`) → la remplacer par un jeton exact ou créer le jeton dans la charte (§ 17)

**Plan de reprise**

- Titre proposé : « Au moins 10 000 € HT de gains identifiés par an » (titre actuel : `src/app/[locale]/journee-ia/_v2027/contenu-2027.ts:89`).
- Ligne d’appui : « Une journée dans vos locaux, à 1 490 € HT. »
- Visuel : Chiffre « 10 000 € » mis en scène en grand sur une carte brique unique, avec le tampon « Sinon remboursée* » posé en biais et un cadran matin, après-midi, soir.
- Ordinateur : Deux zones : à gauche surtitre en pastille, titre, une ligne d'appui avec le prix, bouton brique juste dessous ; à droite la carte du chiffre géant avec tampon ; les trois autres promesses et le paragraphe passent sous le héros. (héros : `public/refonte/pages/journee-ia.css:53 (.hero2)`)
- Mobile : Titre sur trois lignes plus grand, carte du chiffre géant avec tampon, prix sur une ligne, bouton pleine largeur ; les trois autres cartes sous la ligne de flottaison.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : 5 teintes fabriquées par color-mix (−0,5) ; tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/memo-isere

Dossier `src/app/[locale]/memo-isere/_v2027` · clé `memo-isere` (aperçu) · feuilles : `contact-recherche.css`, `formulaires.css`.

**Notes** : couleur 8 (ordinateur) et 8 (mobile) ; héros 6 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Présentez la Journée IA à vos contacts » (7 mots ; 3 ligne(s) à 68 px à l’ordinateur, 3 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, maquette d'encart de journal « Le Mémo de l'Isère », annonce encadrée ; mobile, début de la maquette d'encart, coupée après l'en-tête. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (110 mots, boutons : « Compléter mon dossier ») ; mobile : non (97 mots, boutons : « Compléter mon dossier »). Mobile composé à part : non.
- Défauts vus : ordinateur, paragraphe de cinq lignes, décalé vers la droite par rapport au titre ; maquette petite, flottant hors de la grille avec un vide à droite ; la commission n'apparaît que dans le paragraphe ; mobile, paragraphe centré de sept lignes ; fil d'Ariane sur deux lignes avec grand vide ; pastille sur deux lignes ; maquette presque entièrement sous l'écran ; bouton non pleine largeur.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 13 jetons (border, fg, paper, terracotta-deep, terracotta, fg-soft, terracotta-soft, bg, border-strong, fg-muted, pep-mandarine, pep-peche, sand) ; 1 valeur(s) hors jeton.
- Vu sur la capture : Dégradé ivoire vers pêche soutenu en bas du héros, plus chargé que l'étalon ; bouton brique à angles peu arrondis, différent du bouton pilule de l'étalon.
- À corriger :
  - `#faf9f5`, fond, 1 élément(s), ex. `div.lp-app` → `--color-bg` (`#faf8f3`)
  - **contraste 2,42:1** (seuil 3), au premier écran : mot d’accent « contacts » (em.p27-acc, #b23f16) au point où il croise le filet mandarine #ff8a4c → filet sous le mot d’accent → var(--color-pep-peche) ou le décaler sous la ligne de base (socle des landings)

**Plan de reprise**

- Titre proposé : « Présentez la Journée IA, touchez une commission par journée payée » (titre actuel : `src/app/[locale]/memo-isere/_v2027/contenu-2027.ts:19`).
- Ligne d’appui : « Vous présentez, Axion-IA.com fait le reste. »
- Visuel : Garder l'idée propre à la page : une vraie page de journal « Le Mémo de l'Isère » inclinée, l'annonce entourée au feutre brique, plus grande et alignée sur la grille.
- Ordinateur : Deux zones : à gauche pastille, titre, une ligne d'appui, bouton brique et mention « Sans CV · sans exclusivité · 3 minutes » ; à droite la page de journal agrandie jusqu'au bord de la grille ; paragraphe descendu sous le héros. (héros : `public/refonte/pages/contact-recherche.css:17 (.p27-sec)`)
- Mobile : Fil d'Ariane sur une ligne, titre aligné à gauche, appui d'une ligne, bouton pleine largeur, puis l'annonce entourée recadrée serrée et visible dans l'écran.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : 1 teinte(s) hors jeton (−1) ; contraste sous AA confirmé (−1). Appliquer les remplacements listés ci-dessus.

### /fr/mentions-legales

Dossier `src/app/[locale]/mentions-legales/_v2027` · clé `legal` (en ligne) · feuilles : `legal.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 4 (ordinateur) et 2 (mobile).

**Héros, constat**

- Titre actuel : « Mentions légales » (2 mots ; 1 ligne(s) à 80 px à l’ordinateur, 1 lignes à 36 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, petit pictogramme de document signé avec coche safran, à droite ; mobile, aucun. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (144 mots, boutons : aucun bouton) ; mobile : non (87 mots, boutons : aucun bouton). Mobile composé à part : non.
- Défauts vus : ordinateur, paragraphe juridique de six lignes sous le titre, aucun bouton principal (seul « Tout replier » en contour), pictogramme petit perdu dans la moitié droite ; mobile, mur de texte de dix lignes, pictogramme supprimé, aucun bouton principal, chiffres clés empilés sur deux rangs.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<p>), aucune image à charger en priorité ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 14 jetons (terracotta, fg, sand-deep, terracotta-deep, terracotta-soft, paper, mocha, bg, fg-soft, mocha-fg, ink, pep-safran, sand, terracotta-on-mocha) ; aucune valeur hors jeton.
- Vu sur la capture : Tenue conforme (ivoire, brique, safran) ; double filet orange vif + brique sous le héros, absent de l'étalon.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Qui édite ce site, et comment nous joindre vite ».
- Ligne d’appui : « Éditeur, hébergeur et contact : tout est sur cette page. »
- Visuel : Une fiche d'identité illustrée de la société (carte avec tampon safran et trois lignes éditeur, hébergeur, contact) propre à cette page.
- Ordinateur : Deux zones : à gauche pastille « Légal », titre, une ligne, bouton brique « Nous écrire » et lien « Voir le sommaire » ; à droite la fiche d'identité en grand, chiffres clés renvoyés sous le héros. (héros : `public/refonte/pages/legal.css:6 (.l-hero)`)
- Mobile : Titre, une ligne, bouton pleine largeur, puis fiche d'identité réduite visible avant le pli ; le paragraphe juridique descend dans la première rubrique.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/mes-donnees

Dossier `src/app/[locale]/mes-donnees/_v2027` · clé `mes-donnees` (en ligne) · feuilles : `legal.css`, `donnees-privees.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 7 (ordinateur) et 6 (mobile).

**Héros, constat**

- Titre actuel : « Mes données RGPD » (3 mots ; 1 ligne(s) à 80 px à l’ordinateur, 1 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, bouclier au trait avec coche safran, à droite ; mobile, petit bouclier à coche safran sous le bouton. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (76 mots, boutons : « Écrire pour exercer un droit ») ; mobile : oui (46 mots, boutons : « Écrire pour exercer un droit »). Mobile composé à part : oui.
- Défauts vus : ordinateur, bouclier générique, strictement identique à celui de la page « Télécharger mes données » ; titre étiquette sans bénéfice ; mobile, deux lignes d'appui successives ; bouclier petit et identique à la page voisine.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité ; mobile, visuel en SVG en ligne : l’élément LCP est un texte (<p>), aucune image à charger en priorité.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 11 jetons (sand-deep, fg, paper, terracotta, fg-soft, terracotta-deep, bg, mocha, sand, terracotta-soft, pep-safran) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme : bouton brique à texte blanc, safran en appoint ; double filet orange vif + brique sous le héros.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Vos données vous appartiennent : exercez vos droits en un e-mail ».
- Ligne d’appui : « Six droits, un seul e-mail, une réponse sous 30 jours. »
- Visuel : Un chiffre mis en scène « 30 jours » dans un cachet postal avec enveloppe, propre à cette page (le bouclier reste à une seule des deux pages RGPD).
- Ordinateur : Deux zones : à gauche pastille RGPD, titre, une ligne, bouton brique ; à droite le cachet « 30 jours » en grand sur carte pêche. (héros : `public/refonte/pages/legal.css:6 (.l-hero)`)
- Mobile : Titre, une seule ligne d'appui, bouton pleine largeur, puis cachet « 30 jours » centré au-dessus du pli.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/mes-donnees/export

Dossier `src/app/[locale]/mes-donnees/export/_v2027` · clé `mes-donnees` (en ligne) · feuilles : `legal.css`, `donnees-privees.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 4 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Télécharger mes données » (3 mots ; 2 ligne(s) à 80 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, même bouclier au trait avec coche safran ; mobile, même petit bouclier sous le paragraphe. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (78 mots, boutons : « Mes données », « RGPD » (coupé)) ; mobile : non (73 mots, boutons : aucun bouton). Mobile composé à part : partiel.
- Défauts vus : ordinateur, aucun bouton dans le héros, paragraphe de trois lignes, visuel copié de « Mes données », page d'attente qui n'offre comme action qu'un encadré d'avertissement ; mobile, paragraphe de cinq lignes, aucun bouton, bouclier identique à la page voisine.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité ; mobile, visuel en SVG en ligne : l’élément LCP est un texte (<p>), aucune image à charger en priorité.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 11 jetons (sand-deep, fg, paper, bg, mocha, fg-soft, terracotta, terracotta-deep, terracotta-soft, pep-safran, sand) ; 2 valeur(s) hors jeton.
- Vu sur la capture : Conforme ; encadré d'avertissement jaune paille correct ; double filet orange vif + brique sous le héros.
- À corriger :
  - `rgba(255,175,20,0.4)`, bordure, 4 élément(s), ex. `div.relative.flex.gap-3` → `--color-pep-safran` (`#ffb000`)
  - `rgba(255,174,20,0.15)`, fond, 1 élément(s), ex. `div.relative.flex.gap-3` → `--color-pep-safran` (`#ffb000`)

**Plan de reprise**

- Titre proposé : « Récupérez toutes vos données en un seul fichier ».
- Ligne d’appui : « Ouvrez le lien reçu par e-mail : le fichier se télécharge aussitôt. »
- Visuel : Un dossier illustré d'où sort un fichier avec flèche de téléchargement safran, propre à l'export.
- Ordinateur : Deux zones : à gauche titre, une ligne, bouton brique « Demander un nouveau lien » ; à droite le dossier illustré ; l'avertissement devient une ligne sous le bouton. (héros : `public/refonte/pages/legal.css:6 (.l-hero)`)
- Mobile : Titre, ligne d'appui, bouton pleine largeur « Demander un nouveau lien », puis dossier illustré réduit avant le pli.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : 2 teinte(s) hors jeton (−1). Appliquer les remplacements listés ci-dessus.

### /fr/mes-ressources

Dossier `src/app/[locale]/mes-ressources/_v2027` · clé `espace-ressources` (en ligne) · feuilles : `espaces-connectes.css`, `ressources-attestation.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 2 (ordinateur) et 2 (mobile).

**Héros, constat**

- Titre actuel : « Mes ressources » (2 mots ; 1 ligne(s) à 40 px à l’ordinateur, 1 lignes à 28 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, aucun ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (219 mots, boutons : aucun bouton) ; mobile : non (95 mots, boutons : aucun bouton). Mobile composé à part : non.
- Défauts vus : ordinateur, liste de cartes de texte sans visuel ni bouton principal ; titres de cartes tronqués par « … » et extraits coupés en plein mot ; deux barres d'en-tête empilées ; colonne étroite au centre d'un écran vide ; « Axion-IA » seul dans un titre de carte ; mobile, même mur de texte : une seule carte tient à l'écran, titre et extrait tronqués, deux en-têtes empilés qui mangent le haut.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<p>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 11 jetons (terracotta-deep, sand-deep, mocha-soft, fg-soft, mocha, paper, terracotta-soft, sand, bg, fg-muted, terracotta) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme mais terne : aucun aplat, aucune touche d'appoint, bien en dessous de l'étalon.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Vos ressources pour gagner du temps avec l'IA ».
- Ligne d’appui : « Les fiches réservées aux clients d'Axion-IA.com, classées par usage. »
- Visuel : Une pile de fiches illustrées avec onglets brique, safran et pêche, et le nombre de ressources disponibles mis en scène.
- Ordinateur : Bandeau deux zones : à gauche titre, une ligne, bouton brique « Ouvrir la dernière ressource » ; à droite la pile de fiches ; cartes ensuite sur trois colonnes avec titres courts. (héros : `public/refonte/pages/espaces-connectes.css:26 (.hd)`)
- Mobile : Titre, une ligne, bouton pleine largeur, pile de fiches réduite, puis cartes compactes à titre de deux lignes sans extrait.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/methodologie

Dossier `src/app/[locale]/methodologie/_v2027` · clé `methodologie` (en ligne) · feuilles : `methodo-transparence.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 6 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Notre méthode : de l’audit aux gains mesurés » (8 mots ; 3 ligne(s) à 80 px à l’ordinateur, 3 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, carte pêche, pointillé reliant quatre pastilles numérotées ; mobile, haut de la carte pêche à peine entamé sous le pli. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (82 mots, boutons : « Réserver un appel ») ; mobile : non (79 mots, boutons : « Réserver un appel »). Mobile composé à part : non.
- Défauts vus : ordinateur, deux-points orphelin en début de deuxième ligne du titre ; paragraphe de trois lignes ; schéma muet (quatre numéros sans légende) ; date de révision et lien en plus sous le bouton ; mobile, visuel rejeté sous l'écran ; paragraphe de six lignes ; deux-points en début de ligne ; pastille sur deux lignes.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité ; mobile, visuel en SVG en ligne : l’élément LCP est un texte (<p>), aucune image à charger en priorité.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 17 jetons (border-on-mocha, paper, fg, mocha-fg, border, terracotta, ink, terracotta-deep, pep-safran, fg-muted, mocha-soft, bg, pep-peche, mocha…) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme : bouton brique, pêche et safran en appoint.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Quatre étapes pour des gains que vous recomptez vous-même » (titre actuel : `src/app/[locale]/methodologie/_v2027/contenu-2027.ts:41`).
- Ligne d’appui : « De la Journée IA dans vos locaux aux indicateurs convenus à l'avance. »
- Visuel : Le parcours en quatre étapes légendées (Journée IA, rapport chiffré, mise en place, indicateurs) avec la quatrième pastille safran agrandie.
- Ordinateur : Deux zones : à gauche pastille, titre sur trois lignes, une ligne d'appui, bouton brique et lien discret ; à droite le parcours légendé occupant toute la hauteur du héros. (héros : `public/refonte/pages/methodo-transparence.css:10 (.mt-hero)`)
- Mobile : Titre, une ligne, bouton pleine largeur, puis parcours redessiné à la verticale (quatre étapes empilées) visible avant le pli.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/observatoire-ia

Dossier `src/app/[locale]/observatoire-ia/_v2027` · clé `observatoire` (aperçu) · feuilles : `comparatifs-observatoire.css`.

**Notes** : couleur 8,5 (ordinateur) et 8,5 (mobile) ; héros 6 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « L’Observatoire de l’IA dans les entreprises françaises 2026 » (8 mots ; 4 ligne(s) à 80 px à l’ordinateur, 4 lignes à 38 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, carte blanche à quatre barres horizontales et loupe safran ; mobile, aucun (tuiles de chiffres à la place). Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (58 mots, boutons : « Répondre à l’étude ») ; mobile : non (58 mots, boutons : « Répondre à l’étude »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, titre institutionnel sur quatre lignes qui écrase tout ; tuiles de chiffres rognées par le bas de l'écran ; illustration de barres générique ; mobile, illustration absente ; pastille coupée maladroitement après « Étude ouverte · » ; tuiles de chiffres rognées en bas.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 15 jetons (terracotta, sand-deep, paper, ink, border, fg, fg-soft, bg, mocha-fg, pep-safran, terracotta-deep, terracotta-soft, sand, pep-jaune-clair…) ; 1 valeur(s) hors jeton.
- Vu sur la capture : Conforme : brique, safran, noir ; rien d'étranger.
- À corriger :
  - `#000000`, fill, 3 élément(s), ex. `path` → `fill="currentColor"` ou `var(--color-ink)`

**Plan de reprise**

- Titre proposé : « Comparez votre entreprise aux autres sur l'usage de l'IA » (titre actuel : `src/app/[locale]/observatoire-ia/_v2027/contenu-2027.ts:18`).
- Ligne d’appui : « Les résultats de l'Observatoire 2026, sa méthode et ses limites. »
- Visuel : Un graphique de l'étude mis en scène avec un repère « vous » safran placé parmi les barres des autres entreprises.
- Ordinateur : Deux zones : à gauche pastille, titre sur trois lignes, une ligne, bouton brique « Répondre à l'étude » et lien « Voir les résultats » ; à droite le graphique ; les quatre chiffres en une bande entière sous le héros. (héros : `public/refonte/pages/comparatifs-observatoire.css:55 (.p27-sec)`)
- Mobile : Titre réduit, une ligne, bouton pleine largeur, puis graphique compact en bandeau ; les quatre chiffres passent en une rangée de quatre petites tuiles.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : 1 teinte(s) hors jeton (−0.5) ; teinte étrangère vue sur la capture (−1). Appliquer les remplacements listés ci-dessus.

### /fr/plan-du-site

Dossier `src/app/[locale]/plan-du-site/_v2027` · clé `plan-du-site` (en ligne) · feuilles : `plan-du-site.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 7 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Plan du site : les pages principales, rangées » (8 mots ; 4 ligne(s) à 80 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, arborescence illustrée de sept tuiles à icônes, macaron safran ; mobile, haut de l'arborescence et macaron, coupés par le pli. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (76 mots, boutons : « Chercher », « Prestations 14 », « Qui sommes-nous 7 ») ; mobile : non (82 mots, boutons : « Chercher », « Prestations 14 », « Qui sommes-nous 7 »). Mobile composé à part : non.
- Défauts vus : ordinateur, titre sur quatre lignes à 80 px ; paragraphe de quatre lignes ; huit boutons dans le premier écran ; le héros déborde de l'écran ; mobile, débordement horizontal : paragraphe, bouton « Chercher » et rangée de rubriques rognés à droite ; arborescence coupée par le pli ; paragraphe de cinq lignes.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité ; mobile, visuel en SVG en ligne : l’élément LCP est un texte (<p>), aucune image à charger en priorité.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 18 jetons (sand-deep, fg, ink, paper, terracotta, terracotta-deep, mocha-fg, pep-safran, bg, pep-peche, fg-muted, fg-soft, sand, terracotta-on-mocha…) ; aucune valeur hors jeton.
- Vu sur la capture : Une tuile orange vif à côté de la tuile brique : deux accents forts concurrents ; le reste est conforme.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Trouvez la bonne page du site sans chercher longtemps » (titre actuel : `src/app/[locale]/plan-du-site/_v2027/contenu-2027.ts:18`).
- Ligne d’appui : « Cherchez par nom ou parcourez les sept rubriques. »
- Visuel : Garder l'arborescence illustrée, en remplaçant la tuile orange vif par une teinte de la charte.
- Ordinateur : Deux zones : à gauche titre sur deux lignes, une ligne d'appui, champ de recherche avec bouton brique ; à droite l'arborescence ; les rubriques descendent sous le héros. (héros : `public/refonte/pages/plan-du-site.css:8 (.pd-hero)`)
- Mobile : Titre, une ligne, champ et bouton empilés en pleine largeur sans débordement, puis arborescence réduite entière avant le pli.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/podcast

Dossier `src/app/[locale]/podcast/_v2027` · clé `podcast` (aperçu) · feuilles : `contact-recherche.css`, `formulaires.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 4 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Votre podcast, tourné chez vous » (5 mots ; 2 ligne(s) à 68 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, aucun (formulaire à droite) ; mobile, aucun (formulaire). Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (126 mots, boutons : « Envoyer ma demande ») ; mobile : non (24 mots, boutons : aucun bouton). Mobile composé à part : partiel.
- Défauts vus : ordinateur, aucun visuel : le formulaire tient lieu de zone droite ; grand vide dans la colonne gauche entre la ligne d'appui et le paragraphe ; paragraphe de quatre lignes ; bas du formulaire rogné ; mobile, aucun visuel ; le formulaire démarre aussitôt et son bouton « Envoyer » est loin sous l'écran.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 17 jetons (fg, border-strong, border, paper, terracotta-deep, terracotta, terracotta-soft, fg-soft, bg, fg-muted, pep-mandarine, pep-peche, sand, ink…) ; aucune valeur hors jeton.
- Vu sur la capture : Filet orange vif en haut de la carte du formulaire et sous le mot d'accent, à côté du bouton brique ; fond dégradé pêche plus saturé que l'étalon.
- À corriger :
  - **contraste 2,42:1** (seuil 3), au premier écran : mot d’accent « chez vous » (em.p27-acc, #b23f16) au point où il croise le filet mandarine #ff8a4c → filet sous le mot d’accent → var(--color-pep-peche) ou le décaler sous la ligne de base (socle des landings)

**Plan de reprise**

- Titre proposé : « Faites connaître votre entreprise : votre podcast tourné chez vous » (titre actuel : `src/app/[locale]/podcast/_v2027/contenu-2027.ts:15`).
- Ligne d’appui : « Nous venons filmer un épisode dans vos locaux. »
- Visuel : Une illustration de tournage chez le dirigeant (micro, caméra sur pied, dirigeant à son bureau) propre à la page podcast.
- Ordinateur : Deux zones : à gauche titre, une ligne, bouton brique « Envoyer ma demande » qui mène au formulaire ; à droite l'illustration de tournage ; formulaire juste sous le héros. (héros : `public/refonte/pages/contact-recherche.css:17 (.p27-sec)`)
- Mobile : Titre, une ligne, bouton pleine largeur qui fait descendre au formulaire, illustration en bandeau avant le pli, formulaire ensuite.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : contraste sous AA confirmé (−1). Appliquer les remplacements listés ci-dessus.

### /fr/portail/demander-acces

Dossier `src/app/[locale]/portail/_v2027` · clé `portail` (aperçu) · feuilles : `espaces-connectes.css`, `portail.css`.

**Notes** : couleur 8 (ordinateur) et 8 (mobile) ; héros 4 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « Accéder à mon espace » (4 mots ; 1 ligne(s) à 40 px à l’ordinateur, 1 lignes à 28 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, aucun ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (51 mots, boutons : « Recevoir mon lien d'accès ») ; mobile : non (51 mots, boutons : « Recevoir mon lien d'accès »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, aucun visuel ; titre et carte du formulaire ne sont pas alignés sur le même bord gauche ; bande gris-bleu froid vide sous le pied de page ; deux en-têtes empilés ; mobile, aucun visuel ; même bande gris-bleu froid sous le pied de page ; deux en-têtes empilés.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<p>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 11 jetons (sand-deep, terracotta, paper, mocha, fg-soft, chart-6, bg, terracotta-deep, fg-muted, ink, sand) ; 1 valeur(s) hors jeton.
- Vu sur la capture : Bande de fond gris-bleu froid sous le pied de page, étrangère à la charte (ivoire attendu) ; bouton brique conforme.
- À corriger :
  - `#f9fafb`, fond, 1 élément(s), ex. `div.portail-layout.min-h-screen.bg-gray-50` ; src/app/[locale]/portail/layout.tsx:65 (classe `bg-gray-50`) → `--color-bg` (`#faf8f3`) : retirer la classe `bg-gray-50`

**Plan de reprise**

- Titre proposé : « Retrouvez vos attestations et vos questionnaires en un lien ».
- Ligne d’appui : « Saisissez votre e-mail : vous recevez un lien personnel. »
- Visuel : Une illustration d'enveloppe ouverte d'où sort une clé safran, avec attestation en arrière-plan, propre à l'accès par lien.
- Ordinateur : Deux zones centrées : à gauche titre, une ligne, champ e-mail et bouton brique alignés ; à droite l'illustration enveloppe et clé ; fond ivoire jusqu'en bas de l'écran. (héros : `public/refonte/pages/espaces-connectes.css:26 (.hd)`)
- Mobile : Petite illustration en tête, titre, une ligne, champ et bouton pleine largeur au pouce ; fond ivoire continu sous le pied de page.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : 1 teinte(s) hors jeton (−1) ; teinte étrangère vue sur la capture (−1). Appliquer les remplacements listés ci-dessus.

### /fr/pour/tpe

Dossier `src/app/[locale]/pour/[public]/_v2027` · clé `pour-tpe` (en ligne) · feuilles : `secteurs.css`, `pour.css`.

**Notes** : couleur 9,5 (ordinateur) et 10 (mobile) ; héros 7 (ordinateur) et 6 (mobile).

**Héros, constat**

- Titre actuel : « L’IA pour les TPE : plus de temps pour vos clients » (11 mots ; 3 ligne(s) à 80 px à l’ordinateur, 3 lignes à 36 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, illustration d'un commerçant au comptoir, téléphone en main, sur carte inclinée ; mobile, même illustration, moitié haute visible, coupée par le pli. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (76 mots, boutons : « Réserver un appel ») ; mobile : non (75 mots, boutons : « Réserver un appel »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, paragraphe de trois lignes sous le titre ; phrase de réassurance en plus sous les boutons ; mobile, illustration coupée à mi-hauteur ; paragraphe de cinq lignes ; la phrase de réassurance colle au bord de l'illustration.
- LCP : ordinateur, l’élément LCP est un texte (<h1>), pas l’image du héros ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 24 jetons (fg, fg-soft, mocha, sand-deep, paper, terracotta, mocha-fg, terracotta-deep, terracotta-soft, terracotta-on-mocha, pep-safran, sand, bg, ink…) ; 1 teinte(s) `color-mix` ; 1 valeur(s) hors jeton.
- Vu sur la capture : Aplat mocha conforme, bouton brique ; mot d'accent en saumon clair (lisible sur mocha) ; touches de vert dans l'illustration.
- À corriger :
  - `#000000`, fill, 2 élément(s), ex. `path` → `fill="currentColor"` ou `var(--color-ink)`
  - teinte `#f3d6e7` fabriquée par `color-mix(in srgb, var(--color-pep-prune-light) 31%, var(--color-paper)` (`public/refonte/pages/secteurs.css:241`) → la remplacer par un jeton exact ou créer le jeton dans la charte (§ 17)

**Plan de reprise**

- Titre : garder (`src/app/[locale]/pour/[public]/_v2027/contenu-2027.ts:74`).
- Ligne d’appui : « Devis, dépenses, avis, factures impayées : l'IA s'en charge, vous validez. »
- Visuel : Garder l'illustration du commerçant au comptoir, recadrée serrée sur le personnage pour le mobile.
- Ordinateur : Garder les deux zones ; remplacer le paragraphe par une seule ligne d'appui et remonter le bouton. (héros : `public/refonte/pages/pour.css:69 (.p27-sec)`)
- Mobile : Titre, une ligne d'appui, bouton pleine largeur, puis illustration recadrée entièrement visible avant le pli ; réassurance sous l'image.
- Technique : l’élément LCP est un texte (<h1>), pas l’image du héros → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.
- Couleurs : 1 teinte(s) hors jeton (−0.5). Appliquer les remplacements listés ci-dessus.

### /fr/pour/grands-groupes

Dossier `src/app/[locale]/pour/[public]/_v2027` · clé `pour-grands-groupes` (en ligne) · feuilles : `secteurs.css`, `pour.css`.

**Notes** : couleur 9,5 (ordinateur) et 10 (mobile) ; héros 7 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « Grands groupes : une équipe plus efficace avec l’IA » (9 mots ; 3 ligne(s) à 80 px à l’ordinateur, 3 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, illustration d'un immeuble avec un étage encadré de pointillés ; mobile, même illustration, deux tiers visibles, coupée par le pli. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (77 mots, boutons : « Réserver un appel ») ; mobile : non (76 mots, boutons : « Réserver un appel »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, paragraphe de trois lignes ; « plus efficace » reste vague ; gabarit strictement identique à la page TPE (seule l'illustration change) ; mobile, illustration coupée par le pli ; paragraphe de six lignes ; réassurance collée au bord de l'illustration.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 24 jetons (fg, fg-soft, mocha, sand-deep, paper, terracotta, mocha-fg, terracotta-deep, terracotta-soft, terracotta-on-mocha, pep-safran, sand, bg, ink…) ; 1 teinte(s) `color-mix` ; 1 valeur(s) hors jeton.
- Vu sur la capture : Aplat mocha conforme, bouton brique ; mot d'accent saumon clair ; un peu de vert dans l'illustration.
- À corriger :
  - `#000000`, fill, 2 élément(s), ex. `path` → `fill="currentColor"` ou `var(--color-ink)`
  - teinte `#f3d6e7` fabriquée par `color-mix(in srgb, var(--color-pep-prune-light) 31%, var(--color-paper)` (`public/refonte/pages/secteurs.css:241`) → la remplacer par un jeton exact ou créer le jeton dans la charte (§ 17)

**Plan de reprise**

- Titre proposé : « Grands groupes : des gains identifiés, un service à la fois ».
- Ligne d’appui : « Un site, un service ou une équipe : un périmètre clair, vous décidez. »
- Visuel : Garder l'immeuble à l'étage encadré, en grossissant l'étage ciblé pour que l'idée « un périmètre » se lise d'un coup d'œil.
- Ordinateur : Garder les deux zones ; une seule ligne d'appui à la place du paragraphe, bouton remonté. (héros : `public/refonte/pages/pour.css:69 (.p27-sec)`)
- Mobile : Titre, une ligne, bouton pleine largeur, puis illustration recadrée sur l'étage encadré, entière avant le pli.
- Couleurs : 1 teinte(s) hors jeton (−0.5). Appliquer les remplacements listés ci-dessus.

### /fr/preferences-cookies

Dossier `src/app/[locale]/preferences-cookies/_v2027` · clé `preferences-cookies` (en ligne) · feuilles : `legal.css`, `preferences-cookies.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 7 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Préférences cookies » (2 mots ; 1 ligne(s) à 80 px à l’ordinateur, 1 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, biscuit safran croqué avec deux interrupteurs ; mobile, aucun. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (97 mots, boutons : aucun bouton) ; mobile : non (64 mots, boutons : aucun bouton). Mobile composé à part : non.
- Défauts vus : ordinateur, aucun bouton dans le héros alors que la page sert à choisir ; titre étiquette ; mobile, illustration supprimée ; aucun bouton ; trois chiffres empilés qui allongent le héros.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 14 jetons (sand-deep, fg, fg-soft, paper, terracotta-deep, mocha, sand, bg, terracotta, terracotta-soft, border, pep-safran, pep-vert-soft, pep-peche) ; aucune valeur hors jeton.
- Vu sur la capture : Héros conforme ; juste dessous, pastille d'icône vert pâle sur « Cookies nécessaires », teinte hors charte.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Vos cookies, votre choix : changez d'avis à tout moment » (titre actuel : `src/app/[locale]/preferences-cookies/_v2027/contenu-2027.ts:7`).
- Ligne d’appui : « Aucun cookie de suivi tiers par défaut. »
- Visuel : Garder le biscuit aux deux interrupteurs, propre à cette page.
- Ordinateur : Deux zones : à gauche titre, une ligne, bouton brique « Régler mes choix » et bouton contour « Tout refuser » ; à droite le biscuit en plus grand. (héros : `public/refonte/pages/legal.css:6 (.l-hero)`)
- Mobile : Titre, une ligne, bouton pleine largeur, puis biscuit réduit visible avant le pli ; les trois chiffres en une seule rangée dessous.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/presse

Dossier `src/app/[locale]/presse/_v2027` · clé `presse` (en ligne) · feuilles : `presse.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 4 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Salle de presse Axion-IA.com. » (4 mots ; 2 ligne(s) à 80 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, portrait photo de Williams Jullin et trois tuiles (logo, communiqué, parutions) ; mobile, aucun. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (102 mots, boutons : « Voir le kit média », « Williams Jullin », « CommuniquéLancement ») ; mobile : non (96 mots, boutons : « Voir le kit média »). Mobile composé à part : non.
- Défauts vus : ordinateur, tuiles de droite rognées et mots collés : « CommuniquéLancem », « ParutionsFormaVers » ; bouton à deux flèches ; paragraphe de cinq lignes encadré ; second encadré coupé en bas ; mobile, portrait et tuiles rejetés sous l'écran ; paragraphe encadré de neuf lignes ; bouton à deux flèches.
- LCP : ordinateur, image du héros sans fetchpriority="high" ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 18 jetons (sand-deep, paper, fg, mocha-fg, mocha-fg-muted, terracotta, border-strong, terracotta-deep, fg-muted, mocha, border, bg, pep-safran, fg-soft…) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme (brique, mocha, safran sur la tuile sombre) ; le logo orange vif côtoie le brique.
- À corriger :
  - 8 code(s) en dur dans `src/app/[locale]/presse/_v2027/contenu-2027.ts` : l. 321 `#b23f16` → `var(--color-terracotta)` ; l. 322 `#2a2520` → `var(--color-mocha)` ; l. 323 `#faf8f3` → `var(--color-bg)` ; l. 324 `#f0e9da` → `var(--color-sand)` ; l. 325 `#14100e` → `var(--color-ink)` ; l. 326 `#8c3010` → `var(--color-terracotta-deep)` ; … (liste complète au § 8)

**Plan de reprise**

- Titre proposé : « Journalistes : faits, chiffres et porte-parole en une page » (titre actuel : `src/app/[locale]/presse/_v2027/contenu-2027.ts:37`).
- Ligne d’appui : « Communiqué, kit média et contact direct, en reprise libre. »
- Visuel : Garder le portrait du porte-parole, avec deux tuiles redessinées dont l'étiquette et le titre tiennent sur deux lignes séparées.
- Ordinateur : Deux zones : à gauche pastille, titre, une ligne, bouton brique « Voir le kit média » à une seule flèche ; à droite portrait et deux tuiles lisibles ; le texte de présentation descend sous le héros. (héros : `public/refonte/pages/presse.css:22 (.p27-sec)`)
- Mobile : Titre, une ligne, bouton pleine largeur, puis portrait recadré en bandeau visible avant le pli ; paragraphe ensuite.
- Technique : image du héros sans fetchpriority="high" → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.
- Couleurs : codes écrits en dur dans les fichiers de la page (−1). Appliquer les remplacements listés ci-dessus.

### /fr/presse/kit-media

Dossier `src/app/[locale]/presse/_v2027` · clé `presse` (en ligne) · feuilles : `presse.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 4 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Kit média et contact presse. » (5 mots ; 2 ligne(s) à 80 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, logo Axion-IA.com seul dans une carte blanche ; mobile, même logo dans une carte sous les boutons. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (58 mots, boutons : « Voir le kit », « Contacter la presse ») ; mobile : oui (55 mots, boutons : « Voir le kit », « Contacter la presse »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, visuel réduit au logo, déjà présent dans l'en-tête et sur la page presse ; bouton à deux flèches ; paragraphe de trois lignes ; logo répété juste sous le héros ; mobile, paragraphe de cinq lignes ; bouton à deux flèches ; logo seul comme visuel.
- LCP : ordinateur, l’élément LCP est un texte (<h1>), pas l’image du héros ; image du héros sans fetchpriority="high" ; mobile, l’élément LCP est un texte (<p>), pas l’image du héros ; image du héros sans fetchpriority="high".

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 18 jetons (sand-deep, fg, paper, terracotta, border-strong, fg-muted, terracotta-deep, bg, mocha-fg-muted, sand, pep-safran, border, terracotta-soft, fg-soft…) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme : bouton brique, secondaire en contour ; l'orange vif du logo ressort en grand à côté du brique.
- À corriger :
  - 8 code(s) en dur dans `src/app/[locale]/presse/_v2027/contenu-2027.ts` : l. 321 `#b23f16` → `var(--color-terracotta)` ; l. 322 `#2a2520` → `var(--color-mocha)` ; l. 323 `#faf8f3` → `var(--color-bg)` ; l. 324 `#f0e9da` → `var(--color-sand)` ; l. 325 `#14100e` → `var(--color-ink)` ; l. 326 `#8c3010` → `var(--color-terracotta-deep)` ; … (liste complète au § 8)

**Plan de reprise**

- Titre proposé : « Logos, couleurs, portrait et textes : prêts à publier ».
- Ligne d’appui : « Tout le kit média d'Axion-IA.com, en français et en anglais. »
- Visuel : Une planche de kit mise en scène : logo, nuancier des couleurs de la marque, vignette du portrait et bloc de texte, disposés en éventail.
- Ordinateur : Deux zones : à gauche pastille, titre, une ligne, bouton brique « Voir le kit » à une flèche et bouton contour « Contacter la presse » ; à droite la planche en éventail. (héros : `public/refonte/pages/presse.css:22 (.p27-sec)`)
- Mobile : Titre, une ligne, bouton pleine largeur et lien discret, puis planche réduite à trois éléments visible avant le pli.
- Technique : l’élément LCP est un texte (<h1>), pas l’image du héros ; image du héros sans fetchpriority="high" ; l’élément LCP est un texte (<p>), pas l’image du héros → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.
- Couleurs : codes écrits en dur dans les fichiers de la page (−1). Appliquer les remplacements listés ci-dessus.

### /fr/prix-audit-ia

Dossier `src/app/[locale]/prix-audit-ia/_v2027` · clé `prix-audit-ia` (en ligne) · feuilles : `audit.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 8 (ordinateur) et 8 (mobile).

**Héros, constat**

- Titre actuel : « Combien coûte un audit IA ? » (6 mots ; 2 ligne(s) à 76 px à l’ordinateur, 2 lignes à 40 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, illustration d'équipe autour d'une table, macaron noir « 1 490 € » ; mobile, même illustration, macaron « 1 490 € » plus petit. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (104 mots, boutons : « Réserver un appel ») ; mobile : oui (53 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, encadré « En bref » de quatre lignes dans le héros ; titre en question, sans bénéfice ; illustration sans doute partagée avec la page Journée IA (fichier carte-journee-ia) ; mobile, prix devenu petit dans le macaron, textes du macaron à la limite du lisible ; phrase de réassurance en plus sous le bouton.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 17 jetons (terracotta, fg, terracotta-deep, fg-soft, paper, pep-safran, terracotta-soft, ink, pep-braise, hm-ivoire-doux, sand-deep, mocha, bg, mocha-fg…) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme : bouton brique, macaron noir à chiffre safran ; filet ondulé orange vif sous le mot d'accent ; touches de vert dans l'illustration.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Audit IA à prix affiché : 1 490 € HT » (titre actuel : `src/app/[locale]/prix-audit-ia/_v2027/contenu-2027.ts:26`).
- Ligne d’appui : « Audit et formation compris ; le reste se chiffre sur devis. »
- Visuel : Le prix « 1 490 € » mis en scène en très grand à côté d'une illustration propre à cette page (étiquette de prix posée sur le rapport d'audit).
- Ordinateur : Deux zones : à gauche titre, chiffre géant, une ligne, bouton brique ; à droite l'illustration ; « En bref » descend sous le héros. (héros : `public/refonte/pages/audit.css:131 (.fm-fiche)`)
- Mobile : Titre, chiffre géant, une ligne, bouton pleine largeur, puis illustration sans macaron miniature.

### /fr/questionnaire-barometre-ia-2027

Dossier `src/app/[locale]/questionnaire-barometre-ia-2027/_v2027` · clé `questionnaire-barometre` (aperçu) · feuilles : `contact-recherche.css`, `formulaires.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 1 (ordinateur) et 1 (mobile).

**Héros, constat**

- Titre actuel : « L’IA dans les entreprises : votre avis » (7 mots ; 3 ligne(s) à 68 px à l’ordinateur, 3 lignes à 36 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, aucun ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (111 mots, boutons : aucun bouton) ; mobile : non (83 mots, boutons : aucun bouton). Mobile composé à part : non.
- Défauts vus : ordinateur, héros de texte seul, centré ; aucun bouton principal (le seul bouton, blanc, ouvre la mention RGPD) ; deux-points orphelin en début de ligne ; ligne d'appui puis paragraphe de cinq lignes qui se répètent ; mobile, même héros de texte : paragraphe de sept lignes, trois puces empilées, aucun bouton brique, deux-points en début de ligne.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 10 jetons (fg, border, ink, paper, bg, terracotta-deep, pep-mandarine, fg-soft, terracotta, pep-peche) ; aucune valeur hors jeton.
- Vu sur la capture : Aucun bouton brique : l'action visible est un bouton blanc ; dégradé pêche saturé en bas ; filet orange vif sous le mot d'accent.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Cinq minutes pour vous comparer aux autres dirigeants » (titre actuel : `src/app/[locale]/questionnaire-barometre-ia-2027/_v2027/contenu-2027.ts:14`).
- Ligne d’appui : « 14 questions fermées, 2 ouvertes, réponses anonymes. »
- Visuel : Un chronomètre « 5 minutes » mis en scène à côté d'une feuille de questionnaire aux cases cochées en brique.
- Ordinateur : Deux zones : à gauche pastille, titre, une ligne, bouton brique « Commencer le questionnaire » et lien discret vers la mention RGPD ; à droite chronomètre et feuille. (héros : `public/refonte/pages/contact-recherche.css:17 (.p27-sec)`)
- Mobile : Titre, une ligne, bouton pleine largeur au pouce, puis chronomètre réduit avant le pli ; les trois puces passent en une ligne sous l'image.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/recherche

Dossier `src/app/[locale]/recherche/_v2027` · clé `recherche` (en ligne) · feuilles : `contact-recherche.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 5 (ordinateur) et 6 (mobile).

**Héros, constat**

- Titre actuel : « Que cherchez-vous ? » (3 mots ; 1 ligne(s) à 68 px à l’ordinateur, 1 lignes à 32 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, aucun (champ de recherche et suggestions) ; mobile, aucun (champ de recherche et suggestions). Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (71 mots, boutons : « Rechercher », « Journée IA », « Formation IA ») ; mobile : non (30 mots, boutons : « Rechercher », « Journée IA », « Formation IA »). Mobile composé à part : oui.
- Défauts vus : ordinateur, aucun visuel ; toute la moitié droite du héros est vide ; mobile, aucun visuel ; le reste est propre et tient à l'écran.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 16 jetons (border, border-strong, paper, fg, terracotta-deep, terracotta, terracotta-soft, fg-soft, bg, mocha-fg, pep-mandarine, pep-peche, fg-muted, mocha…) ; aucune valeur hors jeton.
- Vu sur la capture : Bouton brique conforme ; filet orange vif sous le mot d'accent ; dégradé pêche plus saturé que l'étalon.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Trouvez votre réponse sur l'IA en une recherche ».
- Ligne d’appui : « Une ville, un métier, un mot : essayez. »
- Visuel : Une grande loupe illustrée posée sur trois fiches de résultats (ville, métier, prestation) aux couleurs de la charte.
- Ordinateur : Deux zones : à gauche pastille, titre, champ avec bouton brique et suggestions ; à droite la loupe sur fiches qui occupe la moitié vide. (héros : `public/refonte/pages/contact-recherche.css:17 (.p27-sec)`)
- Mobile : Garder l'ordre actuel et glisser la loupe en petit à droite du titre ou en filigrane derrière le champ.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/ressources

Dossier `src/app/[locale]/ressources/_v2027` · clé `ressources` (en ligne) · feuilles : `glossaire-ressources.css`, `ressources.css`.

**Notes** : couleur 8 (ordinateur) et 8 (mobile) ; héros 7 (ordinateur) et 6 (mobile).

**Héros, constat**

- Titre actuel : « Ressources IA pour décider plus vite » (6 mots ; 2 ligne(s) à 60 px à l’ordinateur, 2 lignes à 32 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, Quatre cartes inclinées (texte, barres, fiche, liste) autour d'un cercle pointillé ; mobile, Mêmes cartes, réduites à une vignette en bas à gauche. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (59 mots, boutons : « Par où commencer ») ; mobile : oui (55 mots, boutons : « Par où commencer »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, encadré « En bref » de quatre lignes sous le titre ; bandes vides en haut et en bas du bloc foncé ; mobile, paragraphe de six lignes avant le bouton ; illustration réduite à une vignette calée à gauche, moitié droite vide.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité ; mobile, visuel en SVG en ligne : l’élément LCP est un texte (<p>), aucune image à charger en priorité.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 18 jetons (sand-deep, fg, ink, paper, mocha-fg, fg-soft, terracotta, terracotta-deep, pep-safran, terracotta-soft, bg, mocha, pep-prune-light, hm-peche-claire…) ; aucune valeur hors jeton.
- Vu sur la capture : Fond presque noir, plus sombre que le mocha de la charte ; l'illustration porte un rose et un vert étrangers à la charte, et l'accent du titre est safran, pas brique.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Décidez plus vite : tout comprendre de l'IA sans jargon » (titre actuel : `src/app/[locale]/ressources/_v2027/Corps.tsx:56`).
- Ligne d’appui : « Glossaire, questions fréquentes, guides et baromètre, en lecture libre. »
- Visuel : Une pile de quatre documents nommés (Glossaire, Questions, Guides, Baromètre) aux couleurs de la charte, sans rose ni vert.
- Ordinateur : Deux zones sur mocha : à gauche titre, une ligne et bouton brique ; à droite la pile de documents en grand, l'encadré « En bref » descendu sous le héros. (héros : `public/refonte/pages/glossaire-ressources.css:18 (.p27-sec)`)
- Mobile : Titre, une ligne, bouton pleine largeur, puis la pile de documents sur toute la largeur.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1) ; teinte étrangère vue sur la capture (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/ressources/barometre-ia-tpe-pme-2027

Dossier `src/app/[locale]/ressources/barometre-ia-tpe-pme-2027/_v2027` · clé `barometre` (aperçu) · feuilles : `glossaire-ressources.css`, `ressources.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 5 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Baromètre : l’IA dans les TPE et PME françaises » (9 mots ; 3 ligne(s) à 80 px à l’ordinateur, 3 lignes à 36 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, Chiffre géant « 40 % » et deux barres 2024 / 2026 ; mobile, Chiffre « 40 % » en bas d'écran, barres hors écran. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (101 mots, boutons : aucun bouton) ; mobile : non (89 mots, boutons : aucun bouton). Mobile composé à part : non.
- Défauts vus : ordinateur, aucun bouton ; encadré de cinq lignes ; titre descriptif sur trois lignes à 80 px ; mobile, aucun bouton ; encadré de huit lignes qui repousse le chiffre en bas d'écran, barres invisibles.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 14 jetons (border, fg, terracotta, paper, sand, mocha-fg, ink, fg-muted, bg, pep-safran, mocha, terracotta-on-mocha, terracotta-deep, mocha-fg-muted) ; aucune valeur hors jeton.
- Vu sur la capture : Safran en plein fond : le safran devient la couleur dominante au lieu d'une touche ; l'italique brique sur safran se lit moins bien que sur ivoire.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « 40 % des TPE et PME utilisent l'IA : situez-vous » (titre actuel : `src/app/[locale]/ressources/barometre-ia-tpe-pme-2027/_v2027/Corps.tsx:124`).
- Ligne d’appui : « Les chiffres publics par taille et par secteur, chacun avec sa source. »
- Visuel : Garder le « 40 % » géant et les deux barres 13 % / 40 %, agrandis et placés au centre du héros.
- Ordinateur : Deux zones : à gauche titre court, une ligne et bouton brique « Voir les chiffres » ; à droite le 40 % et les barres ; l'encadré passe sous le héros. (héros : `public/refonte/pages/glossaire-ressources.css:18 (.p27-sec)`)
- Mobile : Titre, puis le 40 % et les deux barres, puis le bouton pleine largeur ; l'encadré après le premier écran.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/retrouvez

Dossier `src/app/[locale]/retrouvez/_v2027` · clé `landing-qr` (aperçu) · feuilles : `retrouvez.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 7 (ordinateur) et 6 (mobile).

**Héros, constat**

- Titre actuel : « Retrouvez Axion-IA.com » (2 mots ; 2 ligne(s) à 80 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, Schéma en étoile : pastille « A » brique reliée à six icônes ; mobile, Même schéma, rogné en bas de l'écran. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (88 mots, boutons : « Voir où nous trouver ») ; mobile : non (48 mots, boutons : « Voir où nous trouver »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, titre qui nomme la page sans rien promettre ; paragraphe de quatre lignes ; mobile, paragraphe de six lignes ; schéma coupé en bas (deux icônes tronquées).
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité ; mobile, visuel en SVG en ligne : l’élément LCP est un texte (<p>), aucune image à charger en priorité.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 18 jetons (terracotta, sand-deep, fg, terracotta-deep, paper, fg-muted, terracotta-soft, sand, mocha, ink, bg, mocha-fg, border, fg-soft…) ; aucune valeur hors jeton.
- Vu sur la capture : Tenue conforme à l'étalon : ivoire, brique, pêche ; un fin anneau safran en appoint.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Vérifiez qui nous sommes avant de nous confier votre temps » (titre actuel : `src/app/[locale]/retrouvez/_v2027/contenu-2027.ts:18`).
- Ligne d’appui : « Nos fiches d'annuaires, nos réseaux et les outils avec lesquels nous travaillons. »
- Visuel : Garder le schéma en étoile, en remplaçant les icônes par les noms réels des annuaires et réseaux.
- Ordinateur : Deux zones conservées : titre de bénéfice, une ligne, bouton brique ; schéma à droite. (héros : `public/refonte/pages/retrouvez.css:10 (.rt-hero)`)
- Mobile : Titre, une ligne, bouton pleine largeur, puis le schéma réduit pour tenir entier dans l'écran.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/roi

Dossier `src/app/[locale]/roi/_v2027` · clé `simulateur` (aperçu) · feuilles : `simulateur.css`.

**Notes** : couleur 8 (ordinateur) et 8 (mobile) ; héros 7 (ordinateur) et 6 (mobile).

**Héros, constat**

- Titre actuel : « Quelles tâches confier à l’IA en premier pour gagner le plus ? » (12 mots ; 4 ligne(s) à 72 px à l’ordinateur, 4 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, Carte du simulateur : question et six choix de volume ; mobile, Même carte, sous le texte, pied de carte coupé. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (113 mots, boutons : « Moins de 10 », « 10 à 30 », « 30 à 80 ») ; mobile : oui (100 mots, boutons : « Moins de 10 », « 10 à 30 », « 30 à 80 »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, titre de douze mots sur quatre lignes ; paragraphe de cinq lignes ; aucun bouton brique, six boutons contour ; mobile, paragraphe de cinq lignes et date avant la carte ; la carte touche le bas de l'écran.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 16 jetons (ink, terracotta, fg, mocha, pep-safran, border-on-mocha, paper, mocha-fg, sand-deep, fg-soft, sand, terracotta-deep, terracotta-soft, hm-ivoire-doux…) ; aucune valeur hors jeton.
- Vu sur la capture : Fond mocha ; accent du titre en safran et non en brique ; aucun bouton brique dans le héros.
- À corriger :
  - 39 code(s) en dur dans `public/refonte/pages/simulateur.css` : l. 10 `#ffd27a` → `var(--color-pep-jaune-clair)` ; l. 33 `#ffb000` → `var(--color-pep-safran)` ; l. 40 `#ffb000` → `var(--color-pep-safran)` ; l. 41 `#8c3010` → `var(--color-terracotta-deep)` ; l. 44 `#fff` → `var(--color-paper)` ; l. 44 `rgba(178,63,22,.55)` ; … (liste complète au § 8)

**Plan de reprise**

- Titre proposé : « Trouvez les tâches qui vous coûtent le plus de temps » (titre actuel : `src/app/[locale]/roi/_v2027/contenu-2027.ts:37`).
- Ligne d’appui : « Une dizaine de questions sur vos volumes, un rapport sans inscription. »
- Visuel : Garder la carte de question, précédée d'un aperçu du rapport (fourchette de temps et d'argent en barres).
- Ordinateur : Deux zones sur mocha : titre raccourci et une ligne à gauche ; carte de question à droite, le choix cliqué servant d'action principale. (héros : `public/refonte/pages/simulateur.css:37 (.band)`)
- Mobile : Titre court, une ligne, puis la carte de question entière au pouce ; la date et le détail après.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : codes écrits en dur dans les fichiers de la page (−1) ; tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/secteurs

Dossier `src/app/[locale]/secteurs/_v2027` · clé `secteurs` (aperçu) · feuilles : `secteurs.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 6 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « L’IA par secteur : moins de tâches répétitives, plus de rentabilité dans votre métier » (14 mots ; 4 ligne(s) à 58 px à l’ordinateur, 4 lignes à 35 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, Trois photos inclinées (chantier, bloc opératoire, commerce) et pastille « 10 secteurs » ; mobile, aucun. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (75 mots, boutons : « Réserver un appel ») ; mobile : non (76 mots, boutons : « Réserver un appel »). Mobile composé à part : non.
- Défauts vus : ordinateur, titre de quatorze mots sur quatre lignes ; paragraphe de quatre lignes ; la photo de chantier est celle de la fiche BTP ; mobile, aucun visuel : le montage photo disparaît ; titre de quatorze mots et paragraphe de cinq lignes.
- LCP : ordinateur, l’élément LCP est un texte (<h1>), pas l’image du héros ; image du héros en loading="lazy" ; image du héros sans fetchpriority="high" ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 18 jetons (fg, ink, mocha-fg, mocha, terracotta-deep, sand-deep, pep-safran, paper, terracotta, fg-soft, terracotta-soft, pep-jaune-clair, terracotta-on-mocha, bg…) ; 1 teinte(s) `color-mix` ; aucune valeur hors jeton.
- Vu sur la capture : Fond pêche pâle, bouton brique : conforme. Les photos apportent du gris-vert froid (bloc opératoire).
- À corriger :
  - teinte `#f3d6e7` fabriquée par `color-mix(in srgb, var(--color-pep-prune-light) 31%, var(--color-paper)` (`public/refonte/pages/secteurs.css:241`) → la remplacer par un jeton exact ou créer le jeton dans la charte (§ 17)

**Plan de reprise**

- Titre proposé : « Moins de tâches répétitives, plus de rentabilité dans votre métier » (titre actuel : `src/app/[locale]/secteurs/_v2027/contenu-2027.ts:836`).
- Ligne d’appui : « Dix métiers, chacun avec ses tâches chronophages. »
- Visuel : Garder le montage de trois photos et la pastille « 10 secteurs », avec des photos réchauffées et distinctes de celles des fiches.
- Ordinateur : Deux zones conservées : titre raccourci, une ligne, bouton brique et lien « Voir les 10 secteurs » ; montage à droite. (héros : `public/refonte/pages/secteurs.css:5 (.band)`)
- Mobile : Titre court, une ligne, bouton pleine largeur, puis une bande de trois photos avec la pastille, visible dans l'écran.
- Technique : l’élément LCP est un texte (<h1>), pas l’image du héros ; image du héros en loading="lazy" ; image du héros sans fetchpriority="high" → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/secteurs/btp_immobilier

Dossier `src/app/[locale]/secteurs/_v2027` · clé `secteur` (en ligne) · feuilles : `secteurs.css`.

**Notes** : couleur 9,5 (ordinateur) et 10 (mobile) ; héros 7 (ordinateur) et 6 (mobile).

**Héros, constat**

- Titre actuel : « BTP : moins de papier, plus de chantier avec l’IA » (10 mots ; 2 ligne(s) à 51 px à l’ordinateur, 3 lignes à 34 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, Photo de chantier vue de haut, cadre incliné, crédit photo ; mobile, Même photo, seul le haut dépasse en bas d'écran. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (79 mots, boutons : « Réserver un appel ») ; mobile : non (72 mots, boutons : « Réserver un appel »). Mobile composé à part : non.
- Défauts vus : ordinateur, paragraphe de quatre lignes ; titre sans mot d'accent en italique ; grande bande vide au-dessus du fil d'Ariane ; même photo que sur la page Secteurs ; mobile, photo rejetée sous le bouton, visible aux deux tiers hors écran ; paragraphe de cinq lignes.
- LCP : ordinateur, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions ; mobile, l’image du héros est l’élément LCP, avec `fetchpriority="high"` et dimensions.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 18 jetons (mocha, fg, mocha-fg, paper, terracotta, ink, terracotta-deep, fg-soft, pep-safran, sand-deep, terracotta-on-mocha, terracotta-soft, pep-jaune-clair, sand…) ; 1 teinte(s) `color-mix` ; 1 valeur(s) hors jeton.
- Vu sur la capture : Fond mocha, bouton brique ; aucun mot d'accent brique ou safran dans le titre, tenue plus terne que l'étalon.
- À corriger :
  - `#000000`, fill, 1 élément(s), ex. `path` → `fill="currentColor"` ou `var(--color-ink)`
  - teinte `#f3d6e7` fabriquée par `color-mix(in srgb, var(--color-pep-prune-light) 31%, var(--color-paper)` (`public/refonte/pages/secteurs.css:241`) → la remplacer par un jeton exact ou créer le jeton dans la charte (§ 17)

**Plan de reprise**

- Titre : garder.
- Ligne d’appui : « Plannings, appels d'offres, comptes rendus : l'IA prépare, vous décidez. »
- Visuel : Photo de chantier propre à la fiche (différente de celle de la page Secteurs), avec une étiquette « Planning prêt » posée dessus.
- Ordinateur : Deux zones conservées : remonter le bloc, mettre « plus de chantier » en italique d'accent, une seule ligne d'appui. (héros : `public/refonte/pages/secteurs.css:5 (.band)`)
- Mobile : Pastille, titre, bandeau photo court, puis bouton pleine largeur ; le texte long après le premier écran.
- Couleurs : 1 teinte(s) hors jeton (−0.5). Appliquer les remplacements listés ci-dessus.

### /fr/simulateur

Dossier `src/app/[locale]/simulateur/_v2027` · clé `simulateur-tunnel` (aperçu) · feuilles : `simulateur.css`, `simulateur-tunnel.css`.

**Notes** : couleur 6 (ordinateur) et 6 (mobile) ; héros 3 (ordinateur) et 3 (mobile).

**Héros, constat**

- Titre actuel : « Quelles tâches votre entreprise doit automatiser en premier ? » (9 mots ; 3 ligne(s) à 48 px à l’ordinateur, 3 lignes à 28 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, aucun ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (60 mots, boutons : aucun bouton) ; mobile : non (58 mots, boutons : aucun bouton). Mobile composé à part : non.
- Défauts vus : ordinateur, titre presque invisible (texte ivoire sur fond ivoire), seuls « doit automatiser » se lisent ; la question « Dans quel secteur travaillez-vous ? » est illisible elle aussi ; aucun visuel ; pas d'en-tête ; mobile, même défaut de lisibilité du titre et de la question ; aucun visuel ; grille de choix coupée en bas.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 8 jetons (mocha-fg-muted, border-on-mocha, mocha-fg, mocha, terracotta-on-mocha, fg, bg, terracotta) ; aucune valeur hors jeton.
- Vu sur la capture : Texte clair prévu pour un fond foncé affiché sur fond ivoire : contraste quasi nul sur le titre et la question. Les choix sont des aplats mocha, aucun bouton brique.
- À corriger :
  - 39 code(s) en dur dans `public/refonte/pages/simulateur.css` : l. 10 `#ffd27a` → `var(--color-pep-jaune-clair)` ; l. 33 `#ffb000` → `var(--color-pep-safran)` ; l. 40 `#ffb000` → `var(--color-pep-safran)` ; l. 41 `#8c3010` → `var(--color-terracotta-deep)` ; l. 44 `#fff` → `var(--color-paper)` ; l. 44 `rgba(178,63,22,.55)` ; … (liste complète au § 8)
  - **contraste 1,04 à 2,46:1** (seuil 3 et 4,5), au premier écran : titre h1, marque, question et libellés d’étape : texte clair (#f7f3ea, #b5aa9c, #eb8560) rendu sur fond ivoire, le fond sombre prévu n’est pas peint → poser background: var(--color-mocha) sur le conteneur du tunnel (public/refonte/pages/simulateur-tunnel.css) ou repasser les textes en var(--color-fg)

**Plan de reprise**

- Titre proposé : « Voyez où votre entreprise perd le plus de temps » (titre actuel : `src/app/[locale]/simulateur/_v2027/CorpsTunnel.tsx:24`).
- Ligne d’appui : « Une dizaine de questions sur vos volumes réels, sans inscription. »
- Visuel : Un aperçu du rapport final : trois barres de tâches classées par temps récupérable, sans valeur chiffrée.
- Ordinateur : Corriger d'abord la couleur du titre ; deux zones : à gauche titre et une ligne, à droite la première question dans une carte, l'aperçu du rapport en filigrane.
- Mobile : Titre lisible sur deux lignes, barre d'étape, puis la première question avec six choix visibles au pouce.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : contraste sous AA confirmé (−2) ; codes écrits en dur dans les fichiers de la page (−1) ; tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/sites-web-augmentes

Dossier `src/app/[locale]/sites-web-augmentes/_v2027` · clé `sites-web` (en ligne) · feuilles : `sites-web.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 8 (ordinateur) et 8 (mobile).

**Héros, constat**

- Titre actuel : « Sites web IA : votre site répond à vos clients, même le soir et le week-end » (16 mots ; 4 ligne(s) à 70 px à l’ordinateur, 4 lignes à 39 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, Tablette inclinée montrant un échange de chatbot, étiquette « Sur votre site actuel » ; mobile, Même maquette raccourcie à un échange, sous le bouton. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (96 mots, boutons : « Réserver un appel ») ; mobile : oui (60 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, titre de seize mots sur quatre lignes à 70 px, il écrase la maquette ; même maquette que la page Assistant IA ; mobile, titre de seize mots sur quatre lignes ; visuel identique à la page voisine.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 20 jetons (border, ink, border-on-mocha, fg, mocha-fg, pep-safran, fg-soft, paper, terracotta, terracotta-soft, terracotta-deep, bg, hm-ivoire-doux, mocha…) ; aucune valeur hors jeton.
- Vu sur la capture : Conforme à l'étalon : ivoire, brique, touches safran sur les étiquettes.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Votre site répond à vos clients, même soir et week-end » (titre actuel : `src/app/[locale]/sites-web-augmentes/_v2027/contenu-2027.ts:31`).
- Ligne d’appui : « Un chatbot répond avec vos contenus, cite sa source et passe la main. »
- Visuel : Garder la tablette de discussion mais y montrer une heure tardive (pastille « samedi, 21 h ») pour la distinguer de la page Assistant IA.
- Ordinateur : Deux zones conservées avec un titre ramené à trois lignes, la maquette agrandie. (héros : `public/refonte/pages/sites-web.css:109 (.sw-hero)`)
- Mobile : Composition actuelle conservée, titre raccourci à trois lignes.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/sites-web-augmentes/chatbot-rag

Dossier `src/app/[locale]/sites-web-augmentes/_v2027` · clé `sites-web-gabarit` (en ligne) · feuilles : `sites-web.css`.

**Notes** : couleur 7 (ordinateur) et 7 (mobile) ; héros 8 (ordinateur) et 8 (mobile).

**Héros, constat**

- Titre actuel : « Un assistant IA qui répond avec vos documents » (8 mots ; 3 ligne(s) à 70 px à l’ordinateur, 3 lignes à 39 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, Tablette inclinée, échange de chatbot sur la politique de retour ; mobile, Même maquette raccourcie, sous le bouton. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (87 mots, boutons : « Réserver un appel ») ; mobile : oui (58 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, ligne d'appui qui répète le titre mot pour mot ; maquette identique à celle de la page Sites web IA ; mobile, même répétition titre / appui ; visuel identique à la page parente.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 19 jetons (fg, ink, border, mocha-fg, pep-safran, fg-soft, terracotta, terracotta-soft, bg, paper, mocha, hm-ivoire-doux, pep-mandarine, terracotta-deep…) ; 1 valeur(s) hors jeton.
- Vu sur la capture : Conforme à l'étalon : ivoire, brique, étiquettes safran.
- À corriger :
  - `#1a4dd9` (**bleu**) = jeton interdit `--color-primary`, texte, 3 élément(s), ex. `a.text-primary.text-base.underline` ; classe `text-primary` (composant partagé hors du dossier _v2027) → `--color-terracotta` (lien) ou supprimer le halo

**Plan de reprise**

- Titre proposé : « Vos clients obtiennent la bonne réponse sans mobiliser votre équipe » (titre actuel : `src/app/[locale]/sites-web-augmentes/_v2027/contenu-2027.ts:197`).
- Ligne d’appui : « L'assistant répond avec vos documents, cite sa source et passe la main. »
- Visuel : Un document ouvert d'où part une flèche vers la bulle de réponse, avec l'étiquette « Source : page Retours ».
- Ordinateur : Deux zones : titre de gain, une ligne, bouton brique à gauche ; schéma document vers réponse à droite. (héros : `public/refonte/pages/sites-web.css:109 (.sw-hero)`)
- Mobile : Titre, une ligne, bouton pleine largeur, puis le schéma document vers réponse en format court.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : bleu rendu (−3). Appliquer les remplacements listés ci-dessus.

### /fr/sous-processeurs

Dossier `src/app/[locale]/sous-processeurs/_v2027` · clé `sous-processeurs` (en ligne) · feuilles : `legal.css`, `texte.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 2 (ordinateur) et 3 (mobile).

**Héros, constat**

- Titre actuel : « Sous-traitants & sous-processeurs RGPD » (4 mots ; 2 ligne(s) à 80 px à l’ordinateur, 3 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, aucun ; mobile, aucun. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (99 mots, boutons : aucun bouton) ; mobile : non (95 mots, boutons : aucun bouton). Mobile composé à part : non.
- Défauts vus : ordinateur, page légale : héros de texte seul, aucun bouton, moitié droite vide, paragraphe de trois lignes. Bénéfice pour le lecteur (savoir qui traite ses données) non énoncé ; mobile, texte seul, aucun bouton, paragraphe de cinq lignes ; coupure « & sous- / processeurs ».
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 14 jetons (fg, sand-deep, fg-soft, sand, terracotta-deep, pep-vert, paper, terracotta, pep-vert-soft, terracotta-soft, border-strong, bg, pep-or-soft, pep-or) ; aucune valeur hors jeton.
- Vu sur la capture : Ivoire et dégradé pêche, filet brique : conforme, mais aucun élément visuel.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Sachez précisément qui traite vos données, et dans quel pays ».
- Ligne d’appui : « La liste tenue à jour : finalité, localisation, cadre de transfert. »
- Visuel : Les compteurs déjà affichés plus bas (25, 13, 12, 4) remontés dans le héros en quatre grandes tuiles.
- Ordinateur : Deux zones : à gauche titre, une ligne, bouton brique « Voir la liste » ; à droite les quatre compteurs en tuiles. (héros : `public/refonte/pages/legal.css:6 (.l-hero)`)
- Mobile : Titre, une ligne, rangée de compteurs deux par deux, bouton « Voir la liste » pleine largeur.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/stack-ia

Dossier `src/app/[locale]/stack-ia/_v2027` · clé `stack-ia` (en ligne) · feuilles : `actualites-connaissances.css`, `galerie-guides-stack.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 4 (ordinateur) et 3 (mobile).

**Héros, constat**

- Titre actuel : « Outils IA en entreprise : lesquels vous font gagner du temps ? » (12 mots ; 4 ligne(s) à 80 px à l’ordinateur, 4 lignes à 36 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, Scène de trois engrenages au-dessus d'une route sombre ; mobile, Haut de la même scène, coupée en bas d'écran. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (64 mots, boutons : aucun bouton) ; mobile : non (66 mots, boutons : aucun bouton). Mobile composé à part : non.
- Défauts vus : ordinateur, aucun bouton ; encadré de trois lignes ; illustration d'engrenages générique, issue du dossier Ressources ; mobile, fil d'Ariane en double (« Accueil > Outils IA » puis « < Accueil ») ; aucun bouton ; encadré de six lignes ; illustration rejetée en bas, coupée.
- LCP : ordinateur, l’élément LCP est un texte (<h1>), pas l’image du héros ; mobile, l’élément LCP est un texte (<p>), pas l’image du héros.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 18 jetons (border, fg, paper, terracotta, mocha, mocha-fg, bg, terracotta-deep, ink, sand, pep-safran, pep-vert, pep-mandarine-deep, pep-framboise…) ; aucune valeur hors jeton.
- Vu sur la capture : Pêche vif en plein fond avec pastille safran et italique brique : deux accents forts ensemble ; le gris de l'engrenage et de la route est froid.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Choisissez les outils IA qui vous font gagner du temps » (titre actuel : `src/app/[locale]/stack-ia/_v2027/contenu-2027.ts:11`).
- Ligne d’appui : « Classés par usage, avec leurs limites, sans partenariat commercial. »
- Visuel : Une grille de tuiles d'outils rangées par usage (Penser, Rédiger, Automatiser) avec une tuile mise en avant.
- Ordinateur : Deux zones sur ivoire : titre, une ligne, bouton brique « Voir les outils » ; grille de tuiles à droite ; l'encadré sous le héros.
- Mobile : Un seul fil d'Ariane, titre, une ligne, bouton pleine largeur, puis deux rangées de tuiles d'outils.
- Technique : l’élément LCP est un texte (<h1>), pas l’image du héros ; l’élément LCP est un texte (<p>), pas l’image du héros → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/stack-ia/claude

Dossier `src/app/[locale]/stack-ia/[tool]/_v2027` · clé `stack-ia-outil` (en ligne) · feuilles : `actualites-connaissances.css`, `galerie-guides-stack.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 2 (ordinateur) et 1 (mobile).

**Héros, constat**

- Titre actuel : « Claude en entreprise : à quoi ça sert » (8 mots ; 3 ligne(s) à 80 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, Trois cartes de texte (Claude, Formule, Hébergement) ; mobile, Début d'une carte « Claude » coupée en bas d'écran. Visuel fort propre à la page : non.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : non (87 mots, boutons : aucun bouton) ; mobile : non (75 mots, boutons : aucun bouton). Mobile composé à part : non.
- Défauts vus : ordinateur, aucun bouton (seulement un lien vers l'éditeur) ; le mot « Hébergement » déborde de sa carte ; cartes étroites au texte haché ; encadré jargonnant (« tokens ») ; zone droite à moitié vide ; mobile, deux-points rejetés en début de ligne (« : à quoi ça sert ») ; fil d'Ariane en double ; aucun bouton ; cartes hors écran ; encadré de sept lignes.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 18 jetons (border, fg, paper, terracotta, terracotta-deep, mocha, mocha-fg, bg, ink, pep-safran, sand, pep-peche, terracotta-soft, pep-vert…) ; aucune valeur hors jeton.
- Vu sur la capture : Pêche vif en plein fond, pastille safran, italique brique : deux accents forts ; pas de bouton brique.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Claude en entreprise : les tâches qu'il vous fait gagner ».
- Ligne d’appui : « Rédiger, analyser, structurer : ce qu'il fait bien, et ses limites. »
- Visuel : Une fiche d'outil unique et large : pastille de l'outil, trois usages en lignes cochées, formule et hébergement en pied.
- Ordinateur : Deux zones sur ivoire : titre, une ligne, bouton brique « Voir les usages » à gauche ; la fiche d'outil unique à droite, sans débordement.
- Mobile : Un seul fil d'Ariane, titre sur deux lignes sans deux-points orphelins, fiche d'outil compacte, bouton pleine largeur.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/tarifs

Dossier `src/app/[locale]/tarifs/_v2027` · clé `tarifs` (en ligne) · feuilles : `tarifs.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 7 (ordinateur) et 8 (mobile).

**Héros, constat**

- Titre actuel : « Tarifs IA entreprise : des prix clairs, des gains concrets » (10 mots ; 4 ligne(s) à 76 px à l’ordinateur, 3 lignes à 40 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, Six tuiles d'icônes nommant les prestations ; mobile, Mêmes six tuiles en grille de trois, sous le bouton. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (92 mots, boutons : « Réserver un appel ») ; mobile : oui (57 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, titre sur quatre lignes à 76 px ; encadré de quatre lignes sous le bouton ; tuiles d'icônes génériques, plus menu que visuel ; mobile, tuiles petites et génériques ; sinon bien recomposé.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<h1>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 16 jetons (terracotta, fg, paper, sand-deep, ink, terracotta-deep, fg-soft, pep-safran, mocha-fg, mocha, bg, terracotta-soft, pep-mandarine, sand…) ; aucune valeur hors jeton.
- Vu sur la capture : Brique, mocha et une tuile safran : conforme. Une tuile d'un brique plus sombre que la teinte de marque.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Des prix clairs pour gagner du temps et des marges » (titre actuel : `src/app/[locale]/tarifs/_v2027/contenu-2027.ts:39`).
- Ligne d’appui : « Six prestations, dont la Journée IA à 1 490 € HT. »
- Visuel : Le prix « 1 490 € HT » mis en scène en chiffre géant sur une étiquette, les cinq autres prestations en petites lignes « sur devis ».
- Ordinateur : Deux zones : titre court, une ligne, bouton brique à gauche ; étiquette de prix géante à droite ; l'encadré sous le héros. (héros : `public/refonte/pages/tarifs.css:41 (.hero)`)
- Mobile : Titre, chiffre du prix en grand, bouton pleine largeur, puis la grille des six prestations.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/transparence

Dossier `src/app/[locale]/transparence/_v2027` · clé `transparence` (en ligne) · feuilles : `methodo-transparence.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 6 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « Transparence IA : où nous utilisons l’IA » (7 mots ; 3 ligne(s) à 80 px à l’ordinateur, 2 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, Carte « Étiquette de transparence » avec quatre lignes cochées ; mobile, Même carte, coupée après deux lignes en bas d'écran. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (93 mots, boutons : « Charte éditoriale », « Corrections ») ; mobile : non (75 mots, boutons : « Charte éditoriale », « Corrections »). Mobile composé à part : partiel.
- Défauts vus : ordinateur, page d'information : titre descriptif ; paragraphe de trois lignes ; pas de bouton principal, trois onglets dont un actif brun ; carte de texte en guise de visuel ; mobile, paragraphe de cinq lignes et onglets sur deux rangées repoussent la carte, coupée en bas.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 15 jetons (border, fg, paper, terracotta-deep, terracotta, border-on-mocha, mocha-fg, fg-muted, bg, mocha, terracotta-on-mocha, mocha-soft, pep-peche, sand…) ; aucune valeur hors jeton.
- Vu sur la capture : Onglet actif en brique sombre plutôt qu'en brique de marque ; reste conforme (ivoire, pêche).
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Sachez exactement où l'IA intervient dans ce que vous lisez » (titre actuel : `src/app/[locale]/transparence/_v2027/contenu-2027.ts:28`).
- Ligne d’appui : « Contenus rédigés avec l'IA, contrôlés, corrigés sur signalement. »
- Visuel : Un schéma en trois étapes (l'IA rédige, contrôle automatique, relecture humaine) relié par des flèches.
- Ordinateur : Deux zones : titre, une ligne, bouton brique « Signaler une erreur » à gauche ; schéma en trois étapes à droite ; onglets sous le héros. (héros : `public/refonte/pages/methodo-transparence.css:10 (.mt-hero)`)
- Mobile : Titre, une ligne, schéma en trois étapes vertical court, bouton pleine largeur ; onglets ensuite.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).
- Couleurs : tenue du premier écran éloignée de l’étalon (−1). Appliquer les remplacements listés ci-dessus et ramener le premier écran à la tenue de l’étalon (fond ivoire, un seul accent fort brique, bouton principal brique à texte blanc).

### /fr/un-a-un

Dossier `src/app/[locale]/un-a-un/_v2027` · clé `coaching` (en ligne) · feuilles : `coaching.css`.

**Notes** : couleur 9 (ordinateur) et 9 (mobile) ; héros 7 (ordinateur) et 8 (mobile).

**Héros, constat**

- Titre actuel : « Coaching IA : en une journée, vos tâches allégées . » (10 mots ; 3 ligne(s) à 76 px à l’ordinateur, 3 lignes à 40 px au mobile). Gain de dirigeant : oui.
- Visuel : ordinateur, Illustration : deux personnes à une table de café, tablette et documents ; mobile, Même illustration entière, sous le bouton. Visuel fort propre à la page : oui.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (70 mots, boutons : « Réserver un appel ») ; mobile : oui (34 mots, boutons : « Réserver un appel »). Mobile composé à part : oui.
- Défauts vus : ordinateur, encadré de quatre lignes sous le bouton ; pas de bouton secondaire ; illustration au style plus chargé que l'étalon.
- LCP : ordinateur, image du héros sans fetchpriority="high" ; mobile, image du héros sans fetchpriority="high".

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 15 jetons (terracotta, terracotta-deep, paper, fg, ink, mocha, pep-safran, sand-deep, mocha-fg, fg-soft, pep-braise, bg, terracotta-soft, sand…) ; 1 teinte(s) `color-mix` ; aucune valeur hors jeton.
- Vu sur la capture : Illustration avec du vert et du violet, étrangers à la charte ; le reste est conforme (ivoire, brique).
- À corriger :
  - teinte `#be4317` fabriquée par `color-mix(in srgb, var(--color-terracotta) 85%, var(--color-pep-braise)` (`public/refonte/pages/coaching.css:892`) → la remplacer par un jeton exact ou créer le jeton dans la charte (§ 17)

**Plan de reprise**

- Titre : garder (`src/app/[locale]/un-a-un/_v2027/contenu-2027.ts:21`).
- Ligne d’appui : « Une journée en tête-à-tête avec un expert, sur vos vraies tâches. »
- Visuel : Garder la scène de tête-à-tête, recolorée dans les teintes de la charte (brique, safran, pêche, mocha).
- Ordinateur : Deux zones conservées ; l'encadré descriptif passe sous le héros, remplacé par une ligne d'appui. (héros : `public/refonte/pages/coaching.css:37 (.cch-hero)`)
- Technique : image du héros sans fetchpriority="high" → image du héros en `priority` (`fetchpriority="high"`, pas de `lazy`), `width` et `height` posés, et taille d’affichage suffisante pour qu’elle soit l’élément LCP.
- Couleurs : teinte étrangère vue sur la capture (−1). Appliquer les remplacements listés ci-dessus.

### /fr/visibilite-entreprise

Dossier `src/app/[locale]/visibilite-entreprise/_v2027` · clé `visibilite-entreprise` (aperçu) · feuilles : `contact-recherche.css`, `formulaires.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 6 (ordinateur) et 5 (mobile).

**Héros, constat**

- Titre actuel : « Votre entreprise présentée sur Axion-IA.com » (5 mots ; 3 ligne(s) à 68 px à l’ordinateur, 3 lignes à 36 px au mobile). Gain de dirigeant : flou.
- Visuel : ordinateur, Maquette filaire d'une fiche « Votre entreprise » dans un navigateur ; mobile, aucun. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (82 mots, boutons : « Réserver un appel ») ; mobile : non (71 mots, boutons : « Réserver un appel »). Mobile composé à part : non.
- Défauts vus : ordinateur, ligne d'appui, paragraphe de trois lignes et trois pastilles avant le bouton ; maquette filaire petite et pâle ; tiers droit vide ; mobile, maquette absente de l'écran ; paragraphe de cinq lignes et trois pastilles empilées ; bouton tout en bas, lien secondaire au ras de l'écran.
- LCP : ordinateur, aucune image de héros : l’élément LCP est un texte (<h1>) ; mobile, aucune image de héros : l’élément LCP est un texte (<p>).

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 17 jetons (border, fg, terracotta-deep, paper, fg-soft, terracotta-soft, border-strong, terracotta, bg, pep-peche, pep-mandarine, fg-muted, mocha-fg, sand…) ; aucune valeur hors jeton.
- Vu sur la capture : Dégradé pêche soutenu en bas de héros ; bouton brique conforme ; maquette trop pâle pour porter l'écran.
- Aucune couleur fautive mesurée ; aucun code en dur ; aucun contraste sous AA.

**Plan de reprise**

- Titre proposé : « Votre entreprise gagne en visibilité avec la Journée IA » (titre actuel : `src/app/[locale]/visibilite-entreprise/_v2027/contenu-2027.ts:10`).
- Ligne d’appui : « Présentée sur Axion-IA.com, avec un lien vers votre site. »
- Visuel : Une vraie fiche d'entreprise d'exemple, en grand : logo, nom, trois lignes, bouton « Voir le site », sous l'étiquette « Exemple ».
- Ordinateur : Deux zones : titre, une ligne, bouton brique et lien secondaire à gauche ; la fiche d'exemple agrandie occupant toute la zone droite. (héros : `public/refonte/pages/contact-recherche.css:17 (.p27-sec)`)
- Mobile : Titre aligné à gauche, une ligne, bouton pleine largeur, puis la fiche d'exemple ; pastilles et paragraphe après.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

### /fr/vivier-opposition

Dossier `src/app/[locale]/vivier-opposition/_v2027` · clé `vivier-opposition` (en ligne) · feuilles : `legal.css`, `donnees-privees.css`.

**Notes** : couleur 10 (ordinateur) et 10 (mobile) ; héros 5 (ordinateur) et 4 (mobile).

**Héros, constat**

- Titre actuel : « Votre demande » (2 mots ; 1 ligne(s) à 80 px à l’ordinateur, 1 lignes à 36 px au mobile). Gain de dirigeant : non.
- Visuel : ordinateur, Bouclier au trait avec coche safran ; mobile, Même bouclier, petit, centré sous le texte. Visuel fort propre à la page : faible.
- Premier écran : ordinateur, titre + visuel + bouton ensemble : oui (55 mots, boutons : « Retour à l’accueil ») ; mobile : non (52 mots, boutons : aucun bouton). Mobile composé à part : partiel.
- Défauts vus : ordinateur, état d'erreur capturé (lien sans jeton) : le bouclier coché dit « c'est fait » alors que la page annonce un échec ; titre « Votre demande » sans information ; le bouton principal renvoie à l'accueil au lieu d'écrire ; mobile, bouton absent de l'écran ; même contradiction du bouclier coché ; l'adresse d'écriture arrive tout en bas.
- LCP : ordinateur, visuel en SVG en ligne : l’élément LCP est un texte (<h1>), aucune image à charger en priorité ; mobile, visuel en SVG en ligne : l’élément LCP est un texte (<p>), aucune image à charger en priorité.

**Couleurs, constat**

- Rendu (zone page, ordinateur) : 11 jetons (sand-deep, fg, terracotta, paper, bg, terracotta-deep, mocha, terracotta-soft, pep-safran, fg-soft, sand) ; 1 teinte(s) `color-mix` ; aucune valeur hors jeton.
- Vu sur la capture : Ivoire, brique, coche safran : conforme ; l'encadré d'erreur rosé reste dans la gamme.
- À corriger :
  - teinte `#f9eee8` fabriquée par `color-mix(in srgb, var(--color-terracotta-soft) 60%, var(--color-paper)` (`public/refonte/pages/donnees-privees.css:40`) → la remplacer par un jeton exact ou créer le jeton dans la charte (§ 17)

**Plan de reprise**

- Titre proposé : « Votre opposition sera traitée : écrivez-nous, c'est immédiat ».
- Ligne d’appui : « L'enregistrement automatique a échoué ; un message suffit. »
- Visuel : Une enveloppe au trait avec une flèche vers le bouclier, à la place du bouclier coché, pour l'état d'erreur.
- Ordinateur : Deux zones : titre d'état, une ligne et bouton brique « Écrire à contact@axion-ia.com » à gauche ; enveloppe à droite ; « Retour à l'accueil » en lien discret. (héros : `public/refonte/pages/legal.css:6 (.l-hero)`)
- Mobile : Titre, une ligne, bouton « Nous écrire » pleine largeur au pouce, petit pictogramme d'enveloppe au-dessus du titre.
- Technique : si le nouveau visuel est une image, la charger en priorité avec `width` et `height` ; s’il reste un SVG en ligne, le LCP restera le titre (acceptable, à dire dans la PR).

## 7. Classement, de la pire à la meilleure

Moyenne des quatre notes (couleur et héros, ordinateur et mobile). À égalité, la page au héros le plus faible passe devant.

| Rang | Page                                                  | Moyenne | C·O | C·M | H·O | H·M |
| ---- | ----------------------------------------------------- | ------- | --- | --- | --- | --- |
| 1    | `/fr/ils-parlent-de-nous`                             | 4,3     | 7   | 7   | 1   | 2   |
| 2    | `/fr/simulateur`                                      | 4,5     | 6   | 6   | 3   | 3   |
| 3    | `/fr/guides/pourquoi-auditer-avant-implementer`       | 4,8     | 6   | 6   | 4   | 3   |
| 4    | `/fr/connaissances/kb-fact-form-081-fr`               | 5,0     | 9   | 9   | 1   | 1   |
| 5    | `/fr/questionnaire-barometre-ia-2027`                 | 5,0     | 9   | 9   | 1   | 1   |
| 6    | `/fr/actualites`                                      | 5,3     | 9   | 9   | 1   | 2   |
| 7    | `/fr/implantations/auvergne-rhone-alpes/lyon`         | 5,3     | 9   | 9   | 1   | 2   |
| 8    | `/fr/stack-ia/claude`                                 | 5,3     | 9   | 9   | 2   | 1   |
| 9    | `/fr/avis`                                            | 5,3     | 7   | 7   | 3   | 4   |
| 10   | `/fr/implantations/auvergne-rhone-alpes`              | 5,5     | 9   | 9   | 2   | 2   |
| 11   | `/fr/actualites/3-quick-wins-2026`                    | 5,8     | 9   | 9   | 3   | 2   |
| 12   | `/fr/centre-aide/perimetre-audit-ia`                  | 5,8     | 9   | 9   | 3   | 2   |
| 13   | `/fr/galerie`                                         | 5,8     | 9   | 9   | 3   | 2   |
| 14   | `/fr/glossaire/ia-generative`                         | 5,8     | 9   | 9   | 3   | 2   |
| 15   | `/fr/equipe`                                          | 5,8     | 8   | 8   | 3   | 4   |
| 16   | `/fr/equipe/williams`                                 | 5,8     | 6   | 7   | 6   | 4   |
| 17   | `/fr/mes-ressources`                                  | 6,0     | 10  | 10  | 2   | 2   |
| 18   | `/fr/avis/deposer`                                    | 6,0     | 9   | 9   | 4   | 2   |
| 19   | `/fr/blog/categorie/blog-audits-ia`                   | 6,0     | 9   | 9   | 3   | 3   |
| 20   | `/fr/faq/par-thematique/general`                      | 6,0     | 9   | 9   | 3   | 3   |
| 21   | `/fr/indeed`                                          | 6,0     | 8   | 8   | 3   | 5   |
| 22   | `/fr/sous-processeurs`                                | 6,3     | 10  | 10  | 2   | 3   |
| 23   | `/fr/accessibilite`                                   | 6,3     | 9   | 9   | 3   | 4   |
| 24   | `/fr/formations/ia-pour-les-equipes`                  | 6,3     | 9   | 9   | 3   | 4   |
| 25   | `/fr/stack-ia`                                        | 6,3     | 9   | 9   | 4   | 3   |
| 26   | `/fr/faq`                                             | 6,3     | 8   | 8   | 4   | 5   |
| 27   | `/fr/portail/demander-acces`                          | 6,3     | 8   | 8   | 4   | 5   |
| 28   | `/fr/confirmation/newsletter`                         | 6,5     | 10  | 10  | 3   | 3   |
| 29   | `/fr/diagnostic`                                      | 6,5     | 10  | 10  | 3   | 3   |
| 30   | `/fr/mentions-legales`                                | 6,5     | 10  | 10  | 4   | 2   |
| 31   | `/fr/avis/charte`                                     | 6,5     | 9   | 9   | 4   | 4   |
| 32   | `/fr/cartographie`                                    | 6,5     | 9   | 9   | 5   | 3   |
| 33   | `/fr/demande-devis`                                   | 6,5     | 9   | 9   | 4   | 4   |
| 34   | `/fr/guides`                                          | 6,5     | 9   | 9   | 5   | 3   |
| 35   | `/fr/mes-donnees/export`                              | 6,5     | 9   | 9   | 4   | 4   |
| 36   | `/fr/podcast`                                         | 6,5     | 9   | 9   | 4   | 4   |
| 37   | `/fr/presse`                                          | 6,5     | 9   | 9   | 4   | 4   |
| 38   | `/fr/presse/kit-media`                                | 6,5     | 9   | 9   | 4   | 4   |
| 39   | `/fr/memo-isere`                                      | 6,5     | 8   | 8   | 6   | 4   |
| 40   | `/fr/blog`                                            | 6,8     | 10  | 10  | 4   | 3   |
| 41   | `/fr/a-propos`                                        | 6,8     | 9   | 9   | 5   | 4   |
| 42   | `/fr/appel/reserver`                                  | 6,8     | 9   | 9   | 5   | 4   |
| 43   | `/fr/connaissances`                                   | 6,8     | 9   | 9   | 5   | 4   |
| 44   | `/fr/espace-formateur/connexion`                      | 6,8     | 9   | 9   | 4   | 5   |
| 45   | `/fr/glossaire`                                       | 6,8     | 9   | 9   | 5   | 4   |
| 46   | `/fr/ressources/barometre-ia-tpe-pme-2027`            | 6,8     | 9   | 9   | 5   | 4   |
| 47   | `/fr/interventions/dirigeants`                        | 7,0     | 10  | 10  | 4   | 4   |
| 48   | `/fr/interventions/demande`                           | 7,0     | 9   | 9   | 5   | 5   |
| 49   | `/fr/secteurs`                                        | 7,0     | 9   | 9   | 6   | 4   |
| 50   | `/fr/observatoire-ia`                                 | 7,0     | 8,5 | 8,5 | 6   | 5   |
| 51   | `/fr/faq/comment-commencer`                           | 7,3     | 10  | 10  | 5   | 4   |
| 52   | `/fr/formations/secteurs`                             | 7,3     | 10  | 10  | 4   | 5   |
| 53   | `/fr/vivier-opposition`                               | 7,3     | 10  | 10  | 5   | 4   |
| 54   | `/fr/appel`                                           | 7,3     | 9   | 9   | 7   | 4   |
| 55   | `/fr/charte-editoriale`                               | 7,3     | 9   | 9   | 6   | 5   |
| 56   | `/fr/espace-ressources/connexion`                     | 7,3     | 9   | 9   | 5   | 6   |
| 57   | `/fr/plan-du-site`                                    | 7,3     | 9   | 9   | 7   | 4   |
| 58   | `/fr/transparence`                                    | 7,3     | 9   | 9   | 6   | 5   |
| 59   | `/fr/ce-que-l-ia-fait/veille-appels-d-offres`         | 7,3     | 8   | 8   | 7   | 6   |
| 60   | `/fr/ressources`                                      | 7,3     | 8   | 8   | 7   | 6   |
| 61   | `/fr/roi`                                             | 7,3     | 8   | 8   | 7   | 6   |
| 62   | `/fr/audit/demande`                                   | 7,5     | 10  | 10  | 5   | 5   |
| 63   | `/fr/blog/automatisation-comptable-roi`               | 7,5     | 10  | 10  | 4   | 6   |
| 64   | `/fr/guide-ia`                                        | 7,5     | 10  | 10  | 5   | 5   |
| 65   | `/fr/interventions/dirigeant-vision-strategique`      | 7,5     | 10  | 10  | 5   | 5   |
| 66   | `/fr/methodologie`                                    | 7,5     | 10  | 10  | 6   | 4   |
| 67   | `/fr/centre-aide`                                     | 7,5     | 9   | 9   | 6   | 6   |
| 68   | `/fr/corrections`                                     | 7,5     | 9   | 9   | 7   | 5   |
| 69   | `/fr/faq/ai-act-2026`                                 | 7,5     | 9   | 9   | 6   | 6   |
| 70   | `/fr/journee-ia`                                      | 7,5     | 8,5 | 8,5 | 6   | 7   |
| 71   | `/fr/sites-web-augmentes/chatbot-rag`                 | 7,5     | 7   | 7   | 8   | 8   |
| 72   | `/fr/audit/strategique-pme`                           | 7,8     | 10  | 10  | 6   | 5   |
| 73   | `/fr/desabonnement`                                   | 7,8     | 10  | 10  | 6   | 5   |
| 74   | `/fr/formations/metiers`                              | 7,8     | 10  | 10  | 6   | 5   |
| 75   | `/fr/implantations`                                   | 7,8     | 10  | 10  | 6   | 5   |
| 76   | `/fr/implementation/par-fonction`                     | 7,8     | 10  | 10  | 5   | 6   |
| 77   | `/fr/interventions/individuel`                        | 7,8     | 10  | 10  | 5   | 6   |
| 78   | `/fr/preferences-cookies`                             | 7,8     | 10  | 10  | 7   | 4   |
| 79   | `/fr/recherche`                                       | 7,8     | 10  | 10  | 5   | 6   |
| 80   | `/fr/visibilite-entreprise`                           | 7,8     | 10  | 10  | 6   | 5   |
| 81   | `/fr/pour/grands-groupes`                             | 7,9     | 9,5 | 10  | 7   | 5   |
| 82   | `/fr/ce-que-l-ia-fait`                                | 8,0     | 10  | 10  | 6   | 6   |
| 83   | `/fr/interventions/coaching-decouverte`               | 8,0     | 10  | 10  | 6   | 6   |
| 84   | `/fr/ce-que-l-ia-fait/trier-les-e-mails`              | 8,0     | 9   | 9   | 7   | 7   |
| 85   | `/fr/comparaisons/internalisation-vs-externalisation` | 8,0     | 9   | 9   | 7   | 7   |
| 86   | `/fr/pour/tpe`                                        | 8,1     | 9,5 | 10  | 7   | 6   |
| 87   | `/fr/secteurs/btp_immobilier`                         | 8,1     | 9,5 | 10  | 7   | 6   |
| 88   | `/fr/confirmation`                                    | 8,3     | 10  | 10  | 6   | 7   |
| 89   | `/fr/contact`                                         | 8,3     | 10  | 10  | 7   | 6   |
| 90   | `/fr/formations`                                      | 8,3     | 10  | 10  | 6   | 7   |
| 91   | `/fr/mes-donnees`                                     | 8,3     | 10  | 10  | 7   | 6   |
| 92   | `/fr/retrouvez`                                       | 8,3     | 10  | 10  | 7   | 6   |
| 93   | `/fr/un-a-un`                                         | 8,3     | 9   | 9   | 7   | 8   |
| 94   | `/fr/implementation/agents`                           | 8,5     | 10  | 10  | 7   | 7   |
| 95   | `/fr`                                                 | 8,5     | 9,5 | 9,5 | 8   | 7   |
| 96   | `/fr/comparaisons`                                    | 8,5     | 9,5 | 9,5 | 8   | 7   |
| 97   | `/fr/ce-que-l-ia-fait/tableaux-de-bord-sans-excel`    | 8,5     | 9   | 9   | 8   | 8   |
| 98   | `/fr/implementation/par-fonction/service-client`      | 8,5     | 9   | 9   | 8   | 8   |
| 99   | `/fr/tarifs`                                          | 8,8     | 10  | 10  | 7   | 8   |
| 100  | `/fr/audit`                                           | 8,8     | 9,5 | 9,5 | 8   | 8   |
| 101  | `/fr/implementation`                                  | 9,0     | 10  | 10  | 8   | 8   |
| 102  | `/fr/prix-audit-ia`                                   | 9,0     | 10  | 10  | 8   | 8   |
| 103  | `/fr/sites-web-augmentes`                             | 9,0     | 10  | 10  | 8   | 8   |

## 8. Défauts communs, à corriger une seule fois dans le socle

Classés par nombre de pages touchées. Chaque point dit où corriger.

### Héros

1. **Gabarit « aplat pêche plein cadre, texte à gauche, rien à droite »** (`public/refonte/pages/actualites-connaissances.css`, repris par `galerie-guides-stack.css`) : 10 pages (`/fr/actualites`, `/fr/actualites/3-quick-wins-2026`, `/fr/cartographie`, `/fr/connaissances`, `/fr/connaissances/kb-fact-form-081-fr`, `/fr/galerie`, `/fr/guides`, `/fr/guides/pourquoi-auditer-avant-implementer`, `/fr/stack-ia`, `/fr/stack-ia/claude`). Notes de héros de 1 à 5. À refaire une fois : fond ivoire avec halo pêche comme l’étalon, deux zones, un emplacement de visuel obligatoire à droite, un bouton principal brique, pastille safran qui ne ressemble plus à un bouton. Même défaut, autre feuille : `public/refonte/pages/implantations.css` pour les pages de région et de ville (héros de texte seul, titre de référencement de 12 mots).
2. **Gabarit des pages de formulaire et de message** (`public/refonte/pages/contact-recherche.css` et `formulaires.css`) : 10 pages (`/fr/confirmation`, `/fr/confirmation/newsletter`, `/fr/contact`, `/fr/demande-devis`, `/fr/diagnostic`, `/fr/memo-isere`, `/fr/podcast`, `/fr/questionnaire-barometre-ia-2027`, `/fr/recherche`, `/fr/visibilite-entreprise`). Le héros est un titre centré ou à gauche, sans visuel, et le premier champ ou le bouton d’envoi est sous l’écran. Prévoir dans la feuille commune : une zone de visuel (pictogramme mis en scène ou illustration par page), et le début du formulaire ou le bouton visible dans le premier écran, y compris à 390 px.
3. **Gabarit des pages de texte et de données personnelles** (`public/refonte/pages/legal.css`, `texte.css`, `donnees-privees.css`) : 8 pages (`/fr/accessibilite`, `/fr/desabonnement`, `/fr/mentions-legales`, `/fr/mes-donnees`, `/fr/mes-donnees/export`, `/fr/preferences-cookies`, `/fr/sous-processeurs`, `/fr/vivier-opposition`). Aucun bouton principal dans le héros des pages de texte ; le même bouclier sert à plusieurs pages et disparaît au mobile sur certaines. Ajouter au gabarit : une action utile en bouton (« Écrire au délégué », « Télécharger en PDF », « Aller au sommaire ») et un pictogramme propre à chaque page, gardé au mobile.
4. **Illustrations partagées dans une même famille** (le brief interdit « le même visuel que la page voisine ») :
   - `public/refonte/pages/formations/carte-formations.svg` : `/fr/formations`, sa fiche, `/fr/formations/metiers`, `/fr/formations/secteurs` ;
   - `public/refonte/pages/mise-en-place/carte-mise-en-place.svg` : `/fr/implementation`, brique, fonction, index ;
   - `public/refonte/pages/audit/carte-audit.svg` : `/fr/audit`, `/fr/audit/strategique-pme`, `/fr/interventions/dirigeant-vision-strategique`, `/fr/interventions/dirigeants` ;
   - `public/refonte/pages/coaching/carte-coaching-ia.svg` : `/fr/un-a-un`, `/fr/interventions/coaching-decouverte`, `/fr/interventions/individuel` ;
   - `public/refonte/pages/blog/scene-implementation.svg` : `/fr/blog` et l’article ; `/api/og/article/generale` : la fiche d’actualité et la fiche de guide ;
   - le bouclier de `donnees-privees.css` : `/fr/mes-donnees`, `/fr/mes-donnees/export`, `/fr/desabonnement`, `/fr/vivier-opposition`, `/fr/mentions-legales`, `/fr/preferences-cookies` ; `/fr/appel` et `/fr/appel/reserver` montrent le même écran.
     Règle à poser : une illustration par gabarit au moins, et pour les gabarits à données (fiche de formation, brique, secteur, ville) un visuel paramétré par la fiche (pictogramme, chiffre de la fiche, photo).
5. **Mobile : visuel rejeté sous l’écran et encadré « En bref » qui paraît vide** sur `/fr/interventions/coaching-decouverte`, `/fr/interventions/dirigeant-vision-strategique`, `/fr/interventions/dirigeants`, `/fr/interventions/individuel`, `/fr/formations/metiers`, `/fr/formations/secteurs` (`public/refonte/pages/interventions.css`, `formations-listes.css`, `maillage.css`). Recomposer une fois l’ordre mobile du gabarit : titre, une ligne, bouton, visuel réduit dans l’écran ; « En bref » après le premier écran.
6. **Mobile : fil d’Ariane affiché deux fois** sur `/fr/galerie`, `/fr/guides`, `/fr/stack-ia/claude` (gabarit `galerie-guides-stack.css`).
7. **Paragraphe dans le héros** : le brief demande une ligne d’appui au plus. 40 pages ont deux blocs de 12 mots ou plus au premier écran à l’ordinateur, et 37 dépassent 90 mots (étalon : 49). À régler dans chaque `contenu-2027.ts`, avec une règle de socle : une seule classe d’appui (`.p27-appui`), limitée à deux lignes.
8. **Titres sans gain** : 26 titres sont des étiquettes (« Avis clients Axion-IA.com », « Mentions légales », « Nos collaborateurs »…) et 54 disent un gain flou. Les titres proposés du § 6 suivent tous la même forme : résultat pour le dirigeant d’abord, l’IA comme moyen, 8 à 10 mots, un mot d’accent brique.
9. **Image du héros et LCP** : sur 23 pages l’image du héros n’a pas `fetchpriority="high"`, est en `lazy`, n’a pas de dimensions, ou n’est pas l’élément LCP (souvent au mobile, où elle passe sous l’écran et où le titre devient le LCP). 22 pages ont un visuel en SVG en ligne (le LCP est alors le titre : acceptable, à écrire dans la PR). Créer un composant de socle unique « visuel de héros » (`src/components/pages-2027/socle/`) qui impose `priority`, `width`, `height` et une taille mobile visible.
10. **Bandeau de cookies sur le bouton du héros** : à la première visite, le bandeau fixe en bas (environ 155 px à l’ordinateur) recouvre le bouton principal du héros, y compris sur l’étalon. Réduire sa hauteur ou le passer en pastille d’angle à l’ordinateur ; au mobile, vérifier qu’il ne masque pas le bouton au pouce. Composant du bandeau, hors des dossiers `_v2027`.
11. **Texte interdit par le brief vu sur les captures** : « Axion-IA » sans « .com » dans le titre d’une fiche de connaissance (`/fr/connaissances/kb-fact-form-081-fr`, contenu de base), dans un titre de carte de `/fr/mes-ressources` et dans le logo de l’en-tête réduit de `/fr/indeed`. À corriger à la source (contenu de la base, composant d’en-tête des landings).

### Couleurs

12. **Tunnel du simulateur illisible** (`/fr/simulateur`, `public/refonte/pages/simulateur-tunnel.css`) : les textes clairs prévus pour un fond sombre sont rendus sur fond ivoire (titre 1,04:1). Vu en aperçu local ; à confirmer puis corriger avant tout allumage de la clé `simulateur-tunnel`.
13. **Aplats de héros hors de la tenue de l’étalon** : aplat pêche plein cadre (point 1), aplat brique foncé plein écran avec accent safran et bouton peu visible (`avis.css` : 3 pages ; `faq.css` et `glossaire.css` : `/fr/faq`, `/fr/faq/par-thematique/general`, `/fr/glossaire`, `/fr/glossaire/ia-generative` ; `/fr/ils-parlent-de-nous` ; `/fr/blog/categorie/…`), safran en plein fond (`/fr/ressources/barometre-ia-tpe-pme-2027`). La charte permet ces aplats pour une section ; le brief demande la tenue de l’étalon au premier écran : fond ivoire, un seul accent fort. Décision à prendre une fois, puis à appliquer dans ces feuilles.
14. **Filet mandarine sous le mot d’accent** (`public/refonte/pages/contact-recherche.css:45`, `var(--color-pep-mandarine)`) : il passe sous le texte brique du mot d’accent, 2,42:1 au point de croisement (mesuré sur `/fr/memo-isere` et `/fr/podcast`, même règle sur les 10 pages de la feuille). Le descendre sous la ligne de base ou le passer en `var(--color-pep-peche)`.
15. **Texte ou lien sur aplat brique foncé** : `/fr/avis` (lien invisible, 1,00:1) et `/fr/ils-parlent-de-nous` (fil d’Ariane à 2,15:1). Ajouter au socle une règle `.p27-sec--brique a, .p27-sec--brique .p27-fil { color: var(--color-mocha-fg); }` (`public/refonte/socle-2027.css`, après la ligne 97).
16. **Bleu hérité** : `--color-primary` (`#1a4dd9`) est encore rendu par la classe `text-primary` sur trois liens de `/fr/sites-web-augmentes/chatbot-rag` et par le halo `bg-halo-warm` (bleu à 6 %) de la fiche de guide et de la page d’attestation. Remplacer `text-primary` par `text-terracotta` dans le composant partagé, et retirer le bleu de `bg-halo-warm` dans `src/app/globals.css`. Dans `public/refonte/pages/partenaires.css` (l. 62 à 74), cinq codes bleus ou gris froids en dur (`#b5dcf3`, `#dbeffb`, `#0f5c8a`, `#3f4a52`) : aucune page auditée ne charge cette feuille, mais elle est dans le socle des pages 2027.
17. **Émojis système** dans les choix de formulaire (`/fr/demande-devis`, `/fr/interventions/demande`) : ils apportent du bleu et du gris froid que la charte ne connaît pas. Les remplacer par des pictogrammes au trait du socle (`PictoTrait.tsx`).
18. **Noir pur `#000000`** dans des tracés SVG sans `fill` déclaré (accueil, audit, comparaisons, observatoire, pour, secteur, Williams) : poser `fill="currentColor"` ou `var(--color-ink)`.
19. **Teintes « à peu près »** :

- valeurs de repli fausses dans les feuilles des gabarits d’article : `var(--color-sand, #f1ebdd)` (le jeton vaut `#f0e9da`), `var(--color-terracotta-deep, #8a2f0f)` (jeton : `#8c3010`), `var(--color-sable, #f1ece1)` (ce jeton n’existe pas : c’est le repli qui s’affiche), `#5a5148`, `#e6dfd0`, `#f6e3da`, `#e6e0d4`, `#8f2f0e` : `public/refonte/pages/blog-gabarit-cas.css` (l. 44, 63, 98), `-chiffres.css` (l. 11, 69, 86), `-comparatif.css` (l. 5, 113), `-definition.css` (l. 37, 63, 64), `-guide.css` (l. 15), `-selection.css` (l. 21). Retirer tous les replis ; corriger `--color-sable` en `--color-sand` ;
- `/fr/indeed` et `/fr/memo-isere` : fond `#faf9f5` (au lieu de `--color-bg` `#faf8f3`) et titre `#141413` (au lieu de `--color-fg`) sur `.lp-app` : coquille de tunnel des landings ;
- `/fr/portail/demander-acces` : classe `bg-gray-50` (`#f9fafb`, gris froid) sur `.portail-layout` ;
- verts des pages « Ce que l’IA fait » : `#458d62` et `#e2f1e7` (`cas-usage-tableau.css`, `cas-usage-emails.css`, `cas-usage-veille.css`) → `--color-rdv-ok` / `--color-rdv-ok-fond` ou `--color-pep-vert` / `--color-pep-vert-soft` ;
- `color-mix()` : 284 appels dans les feuilles de `public/refonte` (les plus gros : `mise-en-place.css` 23, `accueil.css` 16, `cas-usage-emails.css` 15, `nav-2027.css` 15, `faq.css` 14). La plupart ne font qu’une transparence d’un jeton ; ceux qui mélangent deux jetons créent une teinte qui n’est pas dans la charte (relevés page par page au § 6, `journee-ia.css` en tête avec 5). Soit créer le jeton dans la charte (§ 17), soit prendre le jeton voisin.

20. **Codes écrits en dur** (280 occurrences dans 12 fichiers sur 516 balayés) : `public/refonte/pages/blog-gabarit-analyse.css` (5), `public/refonte/pages/blog-gabarit-cas.css` (13), `public/refonte/pages/blog-gabarit-chiffres.css` (10), `public/refonte/pages/blog-gabarit-comparatif.css` (20), `public/refonte/pages/blog-gabarit-definition.css` (10), `public/refonte/pages/blog-gabarit-faq.css` (19), `public/refonte/pages/blog-gabarit-guide.css` (10), `public/refonte/pages/blog-gabarit-selection.css` (6), `public/refonte/pages/partenaires.css` (18), `public/refonte/pages/simulateur.css` (39), `src/app/[locale]/appel/_v2027/sprite-2027.ts` (122), `src/app/[locale]/presse/_v2027/contenu-2027.ts` (8). Les trois gros : `src/app/[locale]/appel/_v2027/sprite-2027.ts` (121 codes égaux à un jeton, dans des chaînes SVG, plus `#3b2c22` hors jeton l. 7), `public/refonte/pages/simulateur.css` (35 codes égaux à un jeton et 4 `rgba()` l. 44, 48, 164, 182) et les feuilles `blog-gabarit-*.css`. À remplacer par `var(--color-…)` ; dans un sprite SVG, par `currentColor` ou des propriétés `fill` posées en CSS.
21. **Jetons hérités à retirer de `globals.css`** quand plus rien ne les lit : `--color-primary*`, `--color-info`, `--color-accent-*`, `--color-gray-*`. Tant qu’ils existent, une classe Tailwind (`text-primary`, `bg-gray-50`) suffit à faire entrer une teinte interdite sans aucun code en dur.

## 9. Les 15 héros à refaire en premier

Ordre calculé : poids de la page (3 pour une page d’offre, de conversion ou un gabarit à fort volume ; 2 pour un contenu ; 1 pour une page utilitaire) × écart à 10 de la note de héros moyenne, majoré de 30 % si la page est déjà en ligne. `/fr/appel/reserver` est écartée (même écran que `/fr/appel`).

| Rang | Page                                          | État     | H·O | H·M | Titre proposé                                                           | Visuel à produire                                                                                                                              |
| ---- | --------------------------------------------- | -------- | --- | --- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | `/fr/implantations/auvergne-rhone-alpes/lyon` | aperçu   | 1   | 2   | « À Lyon, vos équipes produisent plus sans embaucher »                  | Illustration de Lyon en aplats de la charte (colline de Fourvière, quais, confluence) avec un point orange sur une mini-carte de la région.    |
| 2    | `/fr/blog`                                    | en ligne | 4   | 3   | « Des idées concrètes pour gagner du temps avec l'IA »                  | L'article à la une en grande carte éditoriale avec une illustration propre au sujet du moment, jamais les engrenages communs.                  |
| 3    | `/fr/formations/ia-pour-les-equipes`          | en ligne | 3   | 4   | « Formation IA pour vos équipes : du temps gagné chaque jour »          | Une équipe de quatre personnes autour d'une table, chacune avec son dossier, et une horloge safran dont un quart est rendu.                    |
| 4    | `/fr/implantations/auvergne-rhone-alpes`      | aperçu   | 2   | 2   | « En Auvergne-Rhône-Alpes, vos équipes produisent plus sans embaucher » | Carte détourée de la région Auvergne-Rhône-Alpes avec ses 12 départements et ses grandes villes pointées, dans le style de la carte de France. |
| 5    | `/fr/stack-ia/claude`                         | en ligne | 2   | 1   | « Claude en entreprise : les tâches qu'il vous fait gagner »            | Une fiche d'outil unique et large : pastille de l'outil, trois usages en lignes cochées, formule et hébergement en pied.                       |
| 6    | `/fr/faq`                                     | en ligne | 4   | 5   | « L'IA en entreprise : les réponses pour investir sans vous tromper »   | Trois vraies questions de dirigeants en cartes inclinées (coût, données, mise en place) autour d'un grand « 87 » safran.                       |
| 7    | `/fr/diagnostic`                              | aperçu   | 3   | 3   | « Sachez où en est votre entreprise et où l'IA rapporte »               | Une jauge en demi-cercle graduée de 0 à 100, aiguille brique, avec sept petits repères pour les sept critères.                                 |
| 8    | `/fr/simulateur`                              | aperçu   | 3   | 3   | « Voyez où votre entreprise perd le plus de temps »                     | Un aperçu du rapport final : trois barres de tâches classées par temps récupérable, sans valeur chiffrée.                                      |
| 9    | `/fr/centre-aide/perimetre-audit-ia`          | en ligne | 3   | 2   | « L'audit IA vous montre où gagner et par où commencer »                | Un schéma en trois cartes numérotées (état des lieux, gains classés, plan) repris du contenu de l'article.                                     |
| 10   | `/fr/galerie`                                 | en ligne | 3   | 2   | « Illustrez vos présentations sur l'IA sans payer de droits »           | Un éventail de cinq vraies images de la banque, en cartes inclinées, avec l'étiquette « CC BY » sur la première.                               |
| 11   | `/fr/glossaire/ia-generative`                 | en ligne | 3   | 2   | « IA générative : ce qu'elle produit pour votre entreprise »            | Un schéma : une consigne écrite à gauche, une flèche, puis quatre sorties illustrées (texte, image, son, code) à droite.                       |
| 12   | `/fr/blog/automatisation-comptable-roi`       | en ligne | 4   | 6   | « Automatiser la comptabilité : ce que cela rapporte sur 12 mois »      | Courbe illustrée coût puis gain sur douze mois, avec le point de bascule marqué en brique, propre à cet article.                               |
| 13   | `/fr/faq/par-thematique/general`              | en ligne | 3   | 3   | « Comment Axion-IA.com vous fait gagner du temps, partout en France »   | Une carte de France stylisée semée de pastilles de villes, avec une bulle « 26 réponses » accrochée dessus.                                    |
| 14   | `/fr/connaissances/kb-fact-form-081-fr`       | aperçu   | 1   | 1   | « Une journée dans vos locaux pour mettre l'IA au travail »             | Une illustration d'une salle de réunion avec un écran et une frise d'une journée (matin, midi, fin de journée).                                |
| 15   | `/fr/questionnaire-barometre-ia-2027`         | aperçu   | 1   | 1   | « Cinq minutes pour vous comparer aux autres dirigeants »               | Un chronomètre « 5 minutes » mis en scène à côté d'une feuille de questionnaire aux cases cochées en brique.                                   |

Trois remarques pour l’ordre des travaux :

- Refaire d’abord les **gabarits** (§ 8, points 1 à 3) : les pages de ville et de région, la fiche de formation, la fiche du glossaire, l’article d’aide et l’article de blog sont des gabarits ; un seul travail corrige des dizaines ou des centaines d’URL.
- Les pages d’offre déjà en ligne qui ont un bon fond mais un héros entre 4 et 8 (`/fr/journee-ia`, `/fr/tarifs`, `/fr/appel`, `/fr/a-propos`, `/fr/formations`) viennent juste après : leur reprise est courte (un visuel propre, une ligne d’appui au lieu d’un paragraphe).
- Aucune page éteinte ne devrait être allumée avec un héros sous 9 : la colonne « État » du § 5 donne la liste des pages en aperçu.
