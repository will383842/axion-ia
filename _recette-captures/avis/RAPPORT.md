# Recette à l'écran : pages « avis » (24/12/2026)

Site lancé en local depuis `origin/main` (`835997424`), base PostgreSQL locale, **données fictives**. Aucune connexion à la production, aucun e-mail envoyé. Aucun fichier du site n'est modifié.

**En bref** : 30 pages ou états, 60 captures. Aucun débordement, un seul h1 par page, aucune image cassée, aucune erreur de console anormale. **Deux défauts gênent vraiment les visiteurs** : un lien expiré affiche le mauvais message, et une erreur d'envoi efface tout l'avis saisi. Le reste est de la finition.

## 1. Mesures

| Page et état                       | Largeur | HTTP | Débordement | h1  | Images cassées | Erreurs console       | Plus petite cible (contenu)            | Plus petite cible (page entière) | Mots interdits          |
| ---------------------------------- | ------- | ---- | ----------- | --- | -------------- | --------------------- | -------------------------------------- | -------------------------------- | ----------------------- |
| `avis-collaborateur-erreur-champs` | 1440    | 200  | 0 px        | 1   | 0              | 0                     | 624×45 « title »                       | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-collaborateur-erreur-champs` | 390     | 200  | 0 px        | 1   | 0              | 0                     | 324×48 « title »                       | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-collaborateur-expire`        | 1440    | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-collaborateur-expire`        | 390     | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-collaborateur-invalide`      | 1440    | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-collaborateur-invalide`      | 390     | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-collaborateur-merci`         | 1440    | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-collaborateur-merci`         | 390     | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-collaborateur-normal`        | 1440    | 200  | 0 px        | 1   | 0              | 0                     | 624×45 « title »                       | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-collaborateur-normal`        | 390     | 200  | 0 px        | 1   | 0              | 0                     | 324×48 « title »                       | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-collaborateur-revoque`       | 1440    | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-collaborateur-revoque`       | 390     | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-collaborateur-utilise`       | 1440    | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-collaborateur-utilise`       | 390     | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-departement-sous-seuil`      | 1440    | 404  | 0 px        | 1   | 0              | 0 (+ la 404 attendue) | 509×50 « Rechercher sur Axion-IA.com » | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-departement-sous-seuil`      | 390     | 404  | 0 px        | 1   | 0              | 0 (+ la 404 attendue) | 245×50 « Rechercher sur Axion-IA.com » | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-departement`                 | 1440    | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-departement`                 | 390     | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-donner-erreur-champs`        | 1440    | 200  | 0 px        | 1   | 0              | 0                     | 624×45 « Choisir… »                    | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-donner-erreur-champs`        | 390     | 200  | 0 px        | 1   | 0              | 0                     | 324×46 « Choisir… »                    | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-donner-expire`               | 1440    | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-donner-expire`               | 390     | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-donner-invalide`             | 1440    | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-donner-invalide`             | 390     | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-donner-merci`                | 1440    | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-donner-merci`                | 390     | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-donner-normal`               | 1440    | 200  | 0 px        | 1   | 0              | 0                     | 624×45 « Choisir… »                    | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-donner-normal`               | 390     | 200  | 0 px        | 1   | 0              | 0                     | 324×46 « Choisir… »                    | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-donner-revoque`              | 1440    | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-donner-revoque`              | 390     | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-donner-utilise`              | 1440    | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-donner-utilise`              | 390     | 200  | 0 px        | 1   | 0              | 0                     | aucune                                 | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-fiche-introuvable`           | 1440    | 404  | 0 px        | 1   | 0              | 0 (+ la 404 attendue) | 509×50 « Rechercher sur Axion-IA.com » | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-fiche-introuvable`           | 390     | 404  | 0 px        | 1   | 0              | 0 (+ la 404 attendue) | 245×50 « Rechercher sur Axion-IA.com » | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-fiche-minimale`              | 1440    | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-fiche-minimale`              | 390     | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-fiche-titre-long`            | 1440    | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-fiche-titre-long`            | 390     | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-fiche`                       | 1440    | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-fiche`                       | 390     | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-hub-filtre-sans-resultat`    | 1440    | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-hub-filtre-sans-resultat`    | 390     | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-hub-page-2`                  | 1440    | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-hub-page-2`                  | 390     | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-hub-vide`                    | 1440    | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-hub-vide`                    | 390     | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-hub`                         | 1440    | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-hub`                         | 390     | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-secteur-sous-seuil`          | 1440    | 404  | 0 px        | 1   | 0              | 0 (+ la 404 attendue) | 509×50 « Rechercher sur Axion-IA.com » | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-secteur-sous-seuil`          | 390     | 404  | 0 px        | 1   | 0              | 0 (+ la 404 attendue) | 245×50 « Rechercher sur Axion-IA.com » | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-secteur`                     | 1440    | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-secteur`                     | 390     | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-service-sous-seuil`          | 1440    | 404  | 0 px        | 1   | 0              | 0 (+ la 404 attendue) | 509×50 « Rechercher sur Axion-IA.com » | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-service-sous-seuil`          | 390     | 404  | 0 px        | 1   | 0              | 0 (+ la 404 attendue) | 245×50 « Rechercher sur Axion-IA.com » | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-service`                     | 1440    | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-service`                     | 390     | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-ville-sous-seuil`            | 1440    | 404  | 0 px        | 1   | 0              | 0 (+ la 404 attendue) | 509×50 « Rechercher sur Axion-IA.com » | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-ville-sous-seuil`            | 390     | 404  | 0 px        | 1   | 0              | 0 (+ la 404 attendue) | 245×50 « Rechercher sur Axion-IA.com » | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |
| `avis-ville`                       | 1440    | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 28×32 « CGV »                    | start-up (pied de page) |
| `avis-ville`                       | 390     | 200  | 0 px        | 1   | 0              | 0                     | 54×44 « Accueil »                      | 97×44 « Axion-IA.com, accueil »  | start-up (pied de page) |

Lecture du tableau :

- « Débordement » = `scrollWidth - clientWidth`. Il est mesuré à 390 et 1440 px seulement, pas à 320 px.
- La cible tactile exclut les liens au fil d'une phrase et le lien d'évitement (visible au clavier seulement). Une case à cocher est mesurée avec son libellé.
- Mots interdits : cherchés dans le texte affiché. Le contenu replié (réponses de la FAQ, réponses aux avis, « Précisions facultatives ») n'est pas couvert.
- Les réponses 404 sont voulues : avis non publié, ou facette de moins de 3 avis. L'avis « en attente » du semis n'apparaît nulle part.
- Les pages à jeton répondent 200 même quand le lien est refusé. Elles sont toutes en `noindex`.

## 2. Défauts

### Importants

1. **Un lien expiré dit « Ce lien ne fonctionne pas » au lieu de « Ce lien a expiré ».** Client et collaborateur.
   - Captures : `avis-donner-expire-*`, `avis-collaborateur-expire-*` (identiques à `*-invalide-*`).
   - Cause : `src/server/reviews/invitation-lecture.ts:40` appelle `verifierInvitation`, qui refuse aussi un jeton dont l'échéance est passée (`src/lib/security/lien-signe.ts:86`). La ligne 55 (« expiree ») n'est donc pas atteinte pour un lien normal.
   - Effet : la personne est invitée à rouvrir le message d'origine, ce qui ne marchera jamais. Un lien déjà utilisé ou retiré, une fois l'échéance passée, donne aussi ce message (déduit du code).
   - Correctif : distinguer « signature fausse » de « signature juste mais échéance passée » ; dans le second cas, lire la ligne en base et rendre l'état réel. Ajouter un test avec un vrai jeton expiré.

2. **Après une erreur d'envoi, tout ce qui a été saisi est perdu, et le message est hors écran.** Client et collaborateur.
   - Vérifié en envoyant le formulaire en local à 390 px, contrôle du navigateur désactivé pour atteindre l'erreur du serveur : avis, nom et case de consentement reviennent vides. Le message est à environ 2 040 px du haut de l'écran (client) et 1 750 px (collaborateur), sans déplacement ni focus.
   - Le navigateur bloque d'abord un avis trop court. Restent les refus du serveur : photo refusée, trop de tentatives, erreur interne.
   - Code : redirection `?erreur=…` dans `src/features/review-submission/actions-invitation.ts:15` et `src/features/avis-collaborateurs/actions.ts:14` ; message dans `src/app/[locale]/avis/donner/[id]/[jeton]/page.tsx:125` et `src/app/[locale]/avis/collaborateur/[id]/[jeton]/page.tsx:218`.
   - Correctif : rendre l'erreur sans redirection, avec les valeurs saisies (`useActionState`), et placer le message en haut du formulaire. Au minimum : message en haut et ancre dans l'adresse de retour.

### Moyens

3. **Émojis dans les formulaires** (⭐, 👤 bleu, 📷), interdits par la charte § 11 ; le bleu est aussi hors charte.
   - Code : `src/components/reviews/ChampsAvisClient.tsx:140` et `:249`, `src/components/reviews/ChampPhoto.tsx:20`.
   - Correctif : icônes `lucide-react` (Star, User, Camera), ou aucun signe comme dans les deux premiers titres du formulaire collaborateur.

4. **Phrases incorrectes sur la fiche** : « 5/5 à Axion-IA.com pour journée IA », « pour mise en place de l'IA », « noté 4,6/5 sur 5 avis pour journée IA ».
   - Code : `src/app/[locale]/avis/_v2027/CorpsFiche.tsx:92`, `src/app/[locale]/avis/[slug]/page.tsx:133` et `:140`.
   - Correctif : ajouter à chaque offre de `src/lib/reviews/offres.ts` une forme avec article (« la Journée IA », « l'audit IA », « la mise en place de l'IA »).

5. **« Vous avez déjà donné votre avis » porte le dessin du lien cassé**, alors que tout va bien (`avis-donner-utilise-*`, `avis-collaborateur-utilise-*`).
   - Code : `src/app/[locale]/avis/_v2027/CorpsDonner.tsx` et `visuels-jeton.tsx:67` (`VisuelEtatJeton`), qui ne connaît que deux dessins.
   - Correctif : passer l'état et montrer la coche verte pour « utilisée ».

6. **« Vous pouvez aussi nous écrire » n'est pas cliquable** dans la carte d'erreur. Le seul accès est dans l'en-tête, le menu ou le pied de page.
   - Code : `CorpsDonner.tsx` (« Aucun lien » est un choix écrit) et les textes dans `invitation-lecture.ts`.
   - Correctif proposé, à trancher : un bouton vers `/fr/contact` pour les états invalide et expiré.

7. **Le hub est la page la moins visuelle de la famille.** « Parcourir par lieu ou métier » laisse la moitié droite vide à 1440, les quatre règles n'ont pas de pictogramme, « Voir aussi » est une ligne de liens. Les règles et « Voir aussi » sont pareils sur le hub vide.
   - Code : `src/app/[locale]/avis/_v2027/CorpsHub.tsx:170`, `:181` et `:259`, `CorpsHubVide.tsx:34`, `commun.tsx:120`.
   - Correctif : reprendre `ReglesAvis` et `VoirAussiFamille` (`famille.tsx:117` et `:157`), déjà en place sur les facettes, et ranger ville, département et secteur en trois colonnes.

### Finition

8. **Le badge « Expérience vérifiée » a deux couleurs** : pêche sur le hub (`public/refonte/pages/avis.css:157`), vert sur les fiches et facettes (`public/refonte/pages/avis-famille.css:153`). Garder une seule des deux.
9. **Qui relit ?** Sur le hub : « relu par le fondateur » (`contenu-2027.ts:28`), puis « Notre équipe contrôle » (`contenu-2027.ts:44`). Choisir une seule formule.
10. **« Des avis contrôlés, jamais triés »** contredit « du plus récent au plus ancien », écrit à côté (`CorpsFacette.tsx:130`). Proposer « jamais triés par note ».
11. **« à Lyon et ses environs »** : la page ne montre que les avis rattachés à la ville (`src/app/[locale]/avis/ville/[ville]/page.tsx:86`). Retirer « et ses environs ».
12. **Guillemet seul en fin de ligne** : « (par exemple « / Marie D. ») ». Mettre des espaces insécables dans `ChampsAvisClient.tsx:280` et `collaborateur/[id]/[jeton]/page.tsx:190`.
13. **À 1440, la carte d'avis cache une partie du dessin** des facettes (coche, épingle, étoiles) : `public/refonte/pages/avis-facette.css:133`. La descendre ou la réduire.
14. **Trou dans la grille avec 4 avis** (`avis-secteur-1440`) : la première carte prend deux colonnes, la dernière ligne n'a que deux cartes (`public/refonte/pages/avis-famille.css:307`). Adapter selon le nombre d'avis.
15. **« Précisions facultatives » garde le triangle noir du navigateur**, alors que les autres blocs repliables ont un « + » brique (`ChampsAvisClient.tsx:307`).
16. **La page 404 ne propose pas les avis** : pour une facette sous le seuil, elle parle de « faute de frappe » sans lien vers `/fr/avis`. Ajouter ce lien à la page 404 commune.

### Hors des pages avis (éléments communs)

17. **« start-up »** est dans le pied de page de toutes les pages : « © 2026 AXION IA SAS, start-up française » (`src/components/nav/v2027/FooterV2027.tsx:257`). Votre liste l'interdit, mais la charte § 2 demande « start-up française ». **À trancher par Will** ; aucun autre mot de la liste n'a été trouvé.
18. **« sans engagement » écrit deux fois** dans le même encadré du pied de page au téléphone (`FooterV2027.tsx:86` et `:106`).
19. **Refuser les cookies envoie deux fois la même demande** `DELETE /api/utm-consent` : le script en ligne et React répondent tous deux au clic (`src/components/analytics/CookieConsent.tsx:353` et `:427`). Sans effet visible.

## 3. Ce que je n'ai pas pu voir

- **Un vrai envoi réussi** : la page « Merci » est ouverte avec une invitation déjà marquée comme utilisée.
- **Le bouton « Publier aussi sur Google »** : aucun lien Google dans la base locale.
- **Les avis avec photo ou logo** : le semis n'en a pas, seuls les avatars automatiques sont vus.
- **L'état « page momentanément indisponible »** (base en panne) : non provoqué.
- **Les variantes** : une seule valeur par facette (Lyon, 69, Artisanat & services, Journée IA). Les noms très longs, comme « Transformation de l'entreprise grâce à l'IA », ne sont pas vus sur l'étiquette du dessin.
- **Les contenus dépliés, le survol, le clavier et les animations** (animations réduites pendant la capture). Contrastes non mesurés.
- **`/fr/avis/charte` et `/fr/avis/deposer`** : hors de la demande.
- **Différences avec la production** : build `compile` sans pré-rendu ; l'étape qui inscrit les variables publiques dans les scripts du navigateur a échoué (`next build --experimental-build-mode generate-env`, `EISDIR: illegal operation on a directory, read`). Mesure d'audience et anti-robots ne sont donc pas testés.
- Les deux fichiers de recherche plein texte (`prisma/migrations_fts`) ont échoué en local (`fr_unaccent` absent) ; les pages avis ne s'en servent pas.

## 4. Refaire la recette

`outils/semis.ts` (données fictives, refuse une base non locale), `outils/captures.cjs` (captures et mesures, bloque tout hôte autre que `localhost`), `outils/mesures.json` (mesures brutes). Les commandes sont en tête de chaque script. Le hub vide vient d'un second serveur, sur une base où l'affichage des avis est éteint.
