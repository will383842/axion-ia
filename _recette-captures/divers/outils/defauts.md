# Recette à l'écran : presse, attestation, gabarits du blog, actualité, offre, widget

**Date** : 24/12/2026. **Code** : `origin/main` au commit `835997424`. **Rien n'a été changé au site.**

## En bref

- Toutes les pages demandées ont été vues, en PC (1440×900) et en mobile (390×844, tactile) : **84 captures**.
- Partout : **0 débordement horizontal, 0 image cassée, un seul h1, JSON-LD lisible**. Les pages d'erreur répondent bien 404.
- **Le logo du widget reste lisible sur fond sombre** : sa pilule blanche le protège.
- **6 défauts importants**, dont trois sur la vraie page d'article : texte dans une colonne de 240 px, bouton bleu sur brique illisible, mention « Publicité » en partie cachée.

## À savoir avant de lire

- Base PostgreSQL locale et données fictives. Aucune requête du navigateur n'est sortie de la machine (bloquées et comptées : 0 tentative relevée sur les pages capturées).
- L'interrupteur `BLOG_GABARITS_V2` était **allumé** ici : sans lui, l'aperçu des gabarits répond 404. **Je ne connais pas sa valeur en production** ; les défauts 2 et 6 en dépendent.
- Animations réduites et `content-visibility` désactivé pendant la capture, sinon des blocs hors écran sortent vides.
- Sur mobile, une barre fixe apparaît au milieu des captures en pleine page : c'est l'effet de la capture, pas un défaut.
- « Erreurs console » : un 404 volontaire compte pour 1. La seule autre erreur est celle du PDF (défaut 4).

## Défauts importants

### 1. Article de blog sans sommaire : le texte tient dans une colonne de 240 px sur PC

- **Où** : [capture](temoin-article-blog--normal--pc-1440.jpg). Mesuré sur 3 articles du semis local.
- **Cause** : `public/refonte/pages/blog.css:882` pose deux colonnes (`240px` + `720px`) même quand le sommaire est absent. Or `src/app/[locale]/blog/_v2027/CorpsArticle.tsx:168` ne l'affiche qu'à partir de 3 titres. Le texte tombe alors dans la première colonne.
- **Correctif** : une seule colonne sans sommaire, par exemple `.p27 .bgp .a-grid:not(:has(.a-som)){grid-template-columns:minmax(0,720px)}` au-delà de 1000 px.
- Page hors de la liste demandée, ouverte comme témoin. À vérifier en ligne sur un article court.

### 2. Bouton « Ouvrir mon compte pro » illisible : texte bleu sur fond brique (contraste 1,16)

- **Où** : encart partenaires en fin d'article, [mobile](temoin-article-blog--normal--mobile-390.jpg) et PC.
- **Cause** : la règle `[data-gabarit] a` (`src/styles/article-v2/socle.css:70`, couleur `--color-primary`) l'emporte sur `.pa-btn` (`public/refonte/pages/partenaires.css:25`, texte blanc).
- **Même cause** : les liens bleus des 8 gabarits et de l'article 2027 (fil d'Ariane, « Suivant », « Rédaction »). La charte interdit le bleu.
- **Correctif** : `:where([data-gabarit]) a` avec `var(--color-terracotta-deep)`, et la même couleur au survol (ligne 75).

### 3. Mention « Publicité · lien de parrainage » en partie cachée sur mobile

- **Où** : [même capture mobile](temoin-article-blog--normal--mobile-390.jpg) : la pastille « Jusqu'à 430 € offerts » recouvre la fin de la mention.
- **Cause** : `public/refonte/pages/partenaires.css:38` (`.pa-cachet`, position absolue, 104 px) passe sur `.pa-pub` (ligne 6).
- **Correctif** : remonter la pastille ou réserver sa place à droite. Une mention publicitaire doit se lire en entier.

### 4. Communiqué en PDF : le lecteur est vide, le PDF ne s'affiche jamais

- **Où** : [PC](presse-communique--normal-pdf--pc-1440.jpg), [mobile](presse-communique--normal-pdf--mobile-390.jpg) : un grand cadre beige avec une feuille blanche.
- **Cause** : `src/app/[locale]/presse/_v2027/CorpsCommunique.tsx:182` utilise `<object>`, que la règle de sécurité `object-src 'none'` bloque (`src/lib/csp.ts:298`). Le navigateur l'écrit en console.
- **Correctif** : ne pas ouvrir la règle de sécurité. Remplacer le cadre par une carte courte avec le bouton « Télécharger le PDF », qui est déjà là. Corriger aussi la fiche, qui dit « Le texte complet est sur cette page » (`communique-2027.ts:30`).

### 5. Widget : le bandeau de cookies s'affiche sur le site qui l'accueille

- **Où** : [widget posé dans un site fictif](widget-dans-un-site--bandeau-cookies.png) : le bandeau couvre le bas du widget.
- **Cause** : `src/app/[locale]/layout.tsx:381` affiche `CookieConsent` partout ; `src/app/[locale]/carrieres/widget/layout.tsx` masque l'en-tête et le pied, pas le bandeau.
- **Correctif** : ajouter la route du widget à `isRouteSansScriptsTiers` (`src/lib/analytics/ad-landing-routes.ts:108`), lue aussi par les scripts de mesure. Ne pas masquer le bandeau seul en CSS.

### 6. L'aperçu des gabarits montre l'ancien habillage, pas celui des articles en ligne

- **Où** : les 8 captures `gabarit-*` (colonne « 2027 » : non).
- **Cause** : `src/app/[locale]/blog/apercu-gabarit/[gabarit]/page.tsx:38` rend `ArticleGabarit`, alors qu'un article de la base passe par `CorpsArticle2027` (`src/app/[locale]/blog/[slug]/page.tsx:640`).
- **Correctif** : faire rendre à l'aperçu les gabarits de `src/app/[locale]/blog/_v2027/gabarits/`. Aujourd'hui, ces captures ne valident pas ce que voit le public.

## Défauts moyens

| #   | Défaut                                                                                                                                                                          | Code                                                                                               | Correctif proposé                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| 7   | Une offre **pourvue** reste dans le widget et compte dans « 4 postes » ; ouverte, elle dit « Cette offre est pourvue ».                                                         | `src/lib/careers/job-offers.ts:9` (filtre sur le seul statut)                                      | Filtrer avec `isOfferOpen` avant l'affichage du widget |
| 8   | Page d'une offre pourvue : la pastille dit encore « Recrutement permanent ».                                                                                                    | `src/app/[locale]/carrieres/[slug]/page.tsx:310`                                                   | Afficher « Poste pourvu » ou « Offre clôturée »        |
| 9   | Offre pourvue, PC : le billet incliné mord sur le bandeau noir « Cette offre est pourvue ».                                                                                     | `public/refonte/pages/carriere-offre.css:17` et `:101`                                             | Plus d'espace sous `.cof-clos`                         |
| 10  | [Actualité retirée](actualite--retiree--pc-1440.jpg) : ancien habillage et **bouton bleu**, textes décalés entre eux. Elle répond 200 (choix écrit dans le code, avec noindex). | `src/components/content-gen/Tombstone.tsx:43`                                                      | Version 2027, comme la page 404                        |
| 11  | Encadré « **Axion-IA** prépare la certification qualité » : nom sans « .com » et mention de certification, sur les 8 aperçus.                                                   | `src/components/qualiopi/QualiopiContentBadge.tsx:68`                                              | Retirer l'encadré, ou au moins écrire « Axion-IA.com » |
| 12  | Presse sans communiqué : la tuile « Communiqué : Lancement », le titre « Le communiqué de lancement » et trois filtres restent affichés.                                        | `src/app/[locale]/presse/_v2027/contenu-2027.ts:96` et `:204`                                      | Les masquer quand la liste est vide                    |
| 13  | Presse : le bloc « Photos de Williams Jullin dans la galerie » garde l'ancien style (titre serif, autre largeur) et suit un autre bloc de portraits.                            | `src/components/equipe/PhotosFondateurIndexables.tsx:25`, appelé par `presse/_v2027/Corps.tsx:222` | Titre et largeur 2027, ou une seule galerie            |
| 14  | Widget sur mobile : contrat et salaire coupés (« CDI temps p… », « 34… »).                                                                                                      | `public/refonte/pages/carrieres-widget.css:150`                                                    | Autoriser deux lignes                                  |
| 15  | Widget sombre : le tour du widget reste ivoire, alors que le fond est voulu transparent.                                                                                        | `src/app/globals.css:622` (fond sur `html`), `carrieres/widget/layout.tsx` (ne traite que `body`)  | Rendre aussi `html` transparent sur cette route        |

## Petits défauts

- **Deux liens identiques et deux logos** sur la vérification d'attestation : « Nous écrire » deux fois de suite, second logo juste sous l'en-tête du site (`src/components/espace-ressources/v2027/Chassis.tsx:137` et `:142`).
- **Podcast** : le bouton promet « moments clés » même sans moment clé (`ils-parlent-de-nous/_v2027/Corps.tsx:85`) ; sans vignette, le lecteur est un grand rectangle vide.
- **« Ils parlent de nous »** : pas de visuel dans le premier écran ; avec un seul passage par type, les deux tiers de la ligne restent vides (`public/refonte/pages/ils-parlent-de-nous.css:69`).
- **« Sites et blogs »** annonce « sans contrepartie » alors qu'une carte peut porter « contenu sponsorisé » (`src/content/ils-parlent-de-nous.ts`, `LIBELLES_TYPES`).
- **Gabarits (ancien habillage)** : listes sans puces ni numéros et citation sans style ; « ↓ suite du sommaire » écrit deux fois l'un sur l'autre (`src/styles/article-v2/socle.css:834`) ; « 6 min » touche la photo sur mobile ; gabarit FAQ : « ou un Un premier échange gratuit ».
- **Salaire** écrit « 38k–46k EUR /an » (`src/lib/careers/format.ts:160`) : « 38 000 à 46 000 € par an » serait plus clair.
- **Offre, mobile** : un « : » se retrouve seul en début de ligne (`src/content/careers/employer-brand.ts:93`, espace insécable manquante).
- **Actualité** : la photo est recadrée ; une bannière avec logo ou texte en haut est coupée (`public/refonte/pages/actualites-connaissances.css:383`). Cas créé par mon image d'essai.
- **Formulaire presse** : « cahier des charges, devis » ne parle pas à un journaliste (`src/components/forms/UnifiedContactForm.tsx:160`).
- **Communiqué inconnu** : deux balises robots contraires, « index, follow » et « noindex » (`src/app/[locale]/presse/[slug]/page.tsx:112`). Renvoyer `robots: { index: false }`.
- **Cibles tactiles sous 44 px** : case à cocher du formulaire presse, 24×24 (`src/components/ui/checkbox.tsx:22`, le libellé voisin n'a pas été testé) ; « Ajouter des détails », 26 px de haut ; « LinkedIn » (24 px) et « Copier le lien » (36 px) dans les anciens gabarits.

## Mots interdits trouvés dans le texte du code

| Mot                                   | Où                                                                                               | Avis                                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| start-up                              | Pied de toutes les pages (`src/components/nav/v2027/FooterV2027.tsx:257`), bio de la page presse | **À trancher** : votre liste l'interdit, la charte (§ 2) demande « start-up française » |
| startup tech IA                       | Offres, bloc « Qui est Axion-IA.com ? » (`src/content/careers/employer-brand.ts:27` et `:78`)    | À réécrire                                                                              |
| Axion-IA sans « .com », certification | Aperçus de gabarits                                                                              | Défaut 11                                                                               |
| offerts                               | Encart partenaires de l'article témoin                                                           | Offre d'un tiers, à trancher                                                            |

« 250 personnes » (formulaire presse) est une taille d'entreprise, pas l'équipe : fausse alerte. L'article témoin contient aussi « Axion-IA » et des chiffres de gain sans source : ils viennent du semis `prisma/seed.ts:239`, à nettoyer si ces articles sont en ligne. Aucun des autres mots de la liste n'a été trouvé.

## « Ils parlent de nous » : quand la page s'affiche

La base ne joue aucun rôle. Il faut **deux conditions**, toutes les deux dans le code :

1. la clé `ils-parlent-de-nous` à « nouvelle » dans `src/lib/refonte/pages.ts` (« ancienne » aujourd'hui) ;
2. au moins **un passage réel** dans `PASSAGES` (`src/content/ils-parlent-de-nous.ts`, vide aujourd'hui), avec un lien `https` et sans `aVerifier`.

Elle n'est indexable qu'à partir de **3 passages**. Une fiche existe seulement pour une vidéo ou un podcast qui a un `slug`. J'ai capturé ces états dans une copie du dépôt, hors de git, avec cinq passages fictifs.

## Mesures

« Plus petite cible » : dans le contenu, hors liens au milieu d'une phrase. « 2027 » : présence du nouveau gabarit. `Organization` et `WebSite`, présents sur toutes les pages, ne sont pas répétés. Le mot « start-up » du pied de page non plus.

{{TABLEAU}}

## Ce que je n'ai pas pu voir

- **La production** : non consultée, comme demandé. Je ne sais donc pas quels défauts y sont visibles aujourd'hui.
- **Les 8 gabarits en version 2027** : l'aperçu ne les rend pas (défaut 6). Seul un article simple a été vu.
- **État vide** des pages attestation, communiqué, actualité et offre : il n'existe pas, la page répond 404.
- **Panne de la base (erreur 500)** : non provoquée.
- **« Ils parlent de nous »** a été vue en mode développement, et son état vide avec un aperçu administrateur simulé, sans vraie connexion.
- **Safari et Firefox** : seul Chromium a servi.
- **Statistiques de compilation** : l'outil Sentry du projet annonce, pendant la construction, l'envoi de données d'usage à Sentry. Je ne l'ai pas désactivé et n'ai pas vérifié si l'envoi a abouti. Aucune donnée du site ni aucun secret réel n'était présent.

## Refaire la recette

Outils dans [`outils/`](outils/) : `semer.ts` (données fictives, refuse une base non locale), `capturer.mjs` (captures et mesures), `copie-ils-parlent.sh`, `widget-dans-un-site.mjs`, `rapport.py`. Mesures brutes : `outils/mesures-*.json`.
