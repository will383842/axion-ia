# Recette à l'écran du portail 2027, deuxième passage

26/12/2026, sur `origin/main` au commit `6f900f881`, qui contient les corrections du train 81 (#5171). **174 captures** : 87 états, chacun à 390 et 1440 px, plus 2 vues de débordement à 320 et 360 px. Premier passage : branche `captures/recette-portail-2027`.

## En bref

- **14 défauts sur 17 sont corrigés**, D7 l'est en partie, D6 et D8 ne le sont pas.
- **À corriger avant d'allumer la clé** : l'en-tête de l'espace stagiaire déborde sur les téléphones de moins de 380 px de large (N1).
- À 390 et 1440 px : aucun débordement horizontal, un seul H1 par page, aucune exception JavaScript.
- Cibles tactiles à 390 px : toutes font 44 px de haut dans le contenu. Contrastes : seules les étoiles vides des avis sont trop pâles (N2).
- Émargement et signature vont maintenant jusqu'au bout avec un tracé, en local (stockage simulé).

## Défauts D1 à D17

| N°  | Défaut du premier rapport                               | État            | Preuve                                                                                                                                                                                                                                                                    |
| --- | ------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | En-tête qui déborde sur ordinateur                      | **Corrigé**     | 0 px de trop de 1024 à 1920 px sur les 6 vues connectées, même avec un nom de 48 caractères. Le menu passe sous le nom. [Capture](formations-liste-1440.jpg). Mais débordement au téléphone étroit : N1.                                                                  |
| D2  | Marges des formulaires écrasées                         | **Corrigé**     | [mon-espace](mon-espace-positionnement-vide-390.jpg), [mon-compte](mon-compte-adaptation-ouverte-390.jpg), [émargement](emarger-cadre-trace-390.jpg), [signature](signer-devis-vide-390.jpg) : textes, cases et boutons sont espacés.                                     |
| D3  | Émargement et signature à l'ancien habillage            | **Corrigé**     | Carte, mot d'accent, illustration, boutons orange brique (`rgb(178, 63, 22)`), écran de fin en carte. [Émargement](emarger-a-signer-1440.jpg), [signature](signer-devis-vide-1440.jpg), [fin](signer-devis-succes-trace-390.jpg).                                         |
| D4  | « Accès impossible » sans bouton                        | **Corrigé**     | Bouton « Recevoir un nouveau lien ». [Capture](mon-espace-acces-expire-390.jpg).                                                                                                                                                                                          |
| D5  | Formation finie « En cours », mauvaise carte            | **Corrigé**     | La session des 15 et 16 novembre porte « Terminée » : [liste](formations-liste-390.jpg). La carte montre la formation en cours, du 25 au 27 décembre : [accueil](mon-espace-a-jour-avec-formation-390.jpg).                                                               |
| D6  | Code de signature : message faux après un échec d'envoi | **Non corrigé** | Rejoué : le premier envoi échoue, le second clic répond « Un code vient de vous être envoyé ». [Capture](signer-devis-a-formules-code-second-clic-390.jpg). Code inchangé : `code-signature-devis.ts` enregistre le code avant l'envoi et ne l'annule pas en cas d'échec. |
| D7  | Textes interdits                                        | **En partie**   | Corrigé : titres de l'émargement, « Terminée, signature fermée », en-tête et écran de fin de l'enquête, lignes du devis à formules. Reste : voir plus bas.                                                                                                                |
| D8  | Deux en-têtes empilés                                   | **Non corrigé** | Le menu public reste au-dessus, y compris pendant une signature. [Capture](signer-devis-vide-390.jpg). À décider par Will.                                                                                                                                                |
| D9  | « Une chose vous attend » après l'envoi                 | **Corrigé**     | « C'est envoyé. Vous êtes à jour. », sans compteur : [un seul](mon-espace-avis-a-chaud-succes-390.jpg). Avec deux questionnaires dont un envoyé : « Vous pouvez continuer ci-dessous » : [capture](mon-espace-deux-a-faire-un-envoye-1440.jpg).                           |
| D10 | Cartes collées au téléphone                             | **Corrigé**     | 14 px entre les cartes sur `mon-compte` et `mon-espace`, à 390 px.                                                                                                                                                                                                        |
| D11 | Tableau du devis coupé sur ordinateur                   | **Corrigé**     | « QTÉ » et chaque montant tiennent sur une ligne à 1440 px. [Capture](signer-devis-vide-1440.jpg).                                                                                                                                                                        |
| D12 | Supports : colonne étroite                              | **Corrigé**     | Description large de 262 px, sur 4 lignes au lieu de 7. [Capture](supports-liste-390.jpg).                                                                                                                                                                                |
| D13 | Icônes décentrées                                       | **Corrigé**     | Écart au centre du rond : 0 px, listes formations et supports, aux deux largeurs.                                                                                                                                                                                         |
| D14 | Petites cibles au téléphone                             | **Corrigé**     | Choix de niveau, « Lire », « Télécharger (PDF) », « Une question sur ce devis ? » : 44 px de haut. Plus aucun texte sous 14 px.                                                                                                                                           |
| D15 | Cases cochées en bleu                                   | **Corrigé**     | `accent-color` orange brique sur les 48 vues qui montrent des cases ou des ronds.                                                                                                                                                                                         |
| D16 | Petites fautes de texte                                 | **Corrigé**     | « Document établi par », « À faire (1) » (5,6 px d'écart), « 4 demi-journées à signer », « e-mail » partout sur `demander-acces`, onglet « Signature de votre document », « l'après-midi » d'un seul tenant.                                                              |
| D17 | Boutons grisés sans explication                         | **Corrigé**     | Une phrase dit ce qui manque : [enquête](enquete-vide-390.jpg), [aménagement](mon-compte-adaptation-ouverte-390.jpg). L'émargement a le même manque : N3.                                                                                                                 |

### Ce qui reste de D7

- **Tirets longs** : notes de l'enquête (« 1 — Très insatisfait », `EnqueteEntrepriseForm.tsx:15-19`) ; choix vide « — » des listes déroulantes (`PositionnementPortailForm.tsx:302`, `SatisfactionV2PortailForm.tsx:190`) ; « aménagement pratique — matériel » (`DeclarationBesoinAdaptationForm.tsx:128`) ; mentions de l'émargement et de la convention (« tracé — pression, vitesse, inclinaison — »).
- **« garantit l'intégrité »** : mention de l'émargement et de la convention, texte versionné lié aux preuves. À décider par Will. Dans les mentions du devis, le mot trouvé est « garanties », dans un autre sens.
- **Étoiles ★** des avis : toujours un caractère.

## Nouveaux défauts

### Gênant

**N1. L'en-tête de l'espace stagiaire déborde sur les téléphones étroits.** « Se déconnecter » est coupé et la page glisse de côté, sur les 6 vues connectées. Rien ne déborde à 390 px. Les pages à lien (émargement, signature, enquête, présence) vont bien dès 320 px.

| Largeur | Débordement | Capture                                |
| ------- | ----------- | -------------------------------------- |
| 320 px  | 22 px       | [voir](formations-debordement-320.jpg) |
| 360 px  | 11 à 12 px  | [voir](formations-debordement-360.jpg) |
| 375 px  | 4 px        | mesuré, sans capture                   |

Code : `public/refonte/pages/espaces-connectes.css`, `.hd-in` et `.quit-w`. Piste : masquer « Espace stagiaire » ou remplacer « Se déconnecter » par une icône nommée sous 380 px. À 320 px, le clic simulé sur « Refuser » du bandeau cookies a aussi échoué sur cette page, alors qu'il passe sur `demander-acces`, qui ne déborde pas : à vérifier sur un vrai téléphone.

### Finition

**N2. Étoiles vides trop pâles.** Contraste de 1,87 sur blanc ; le minimum est 3 pour un élément à toucher. Avis à chaud et à froid. Code : `text-gray-300`, `SatisfactionV2PortailForm.tsx:77` et `SatisfactionPortailForm.tsx:97`. [Capture](mon-espace-avis-a-chaud-vide-390.jpg).

**N3. « Valider ma signature » grisé sans explication** sur l'émargement. La page de signature, elle, dit quoi faire. [Capture](emarger-cadre-trace-390.jpg).

**N4. Titre de groupe collé à la carte d'avant** dans « Mes documents », quand la personne a plusieurs formations : 0 px au-dessus, 10 px au-dessous. Aux deux largeurs. [Capture](documents-liste-1440.jpg).

**N5. Aménagement détaillé : cases inertes sans explication.** « Type de besoin » reste pâle tant que l'accord n'est pas coché, et rien ne le dit. [Capture](mon-espace-adaptation-ouverte-390.jpg).

## Contrôles demandés

- **Débordement à 390 px** : aucun, sur 87 états. Balayage complémentaire de 320 à 1920 px sur 11 pages : seul N1 ressort.
- **Cibles sous 44 px, à 390 px** : aucune sous 44 px de haut dans le contenu. « Lire » (conditions générales) fait 26 px de large. Dans le pied, « Nous écrire. » fait 21 px de haut, mais c'est un lien dans une phrase, et le même lien existe à côté en 44 px.
- **Contrastes** : axe-core ne trouve aucune faute, mais laisse des textes sans verdict sur les fonds en dégradé. J'ai donc relu la couleur réelle des pixels derrière chaque texte visible. Seul N2 ressort. Les boutons grisés sont entre 1,3 et 2,5, et « Effacer et recommencer » grisé à 3,4 : la règle ne vise pas les éléments inactifs. Le texte des mentions repliées n'a pas été mesuré ouvert.

## Méthode et réserves

- Même méthode que le premier passage : site compilé en mode production et servi en local, base et Redis locaux, personnes inventées (`example.test`), réseau extérieur bloqué côté serveur, aucun e-mail envoyé.
- La clé `portail` a été passée à « nouvelle » dans la copie de travail seulement. **La branche ne contient aucun changement du code du site.**
- **Stockage simulé** : pour voir un tracé enregistré, un second serveur local garde les images en mémoire. Cela montre les écrans, pas le bon fonctionnement du vrai stockage.
- **Code de signature** : aucun e-mail ne part, le script pose un code connu dans la base locale.
- Les mêmes lots qu'au premier passage sont allumés en local. Je n'ai pas vérifié leur état en production.
- Sentry a de nouveau annoncé l'envoi de sa télémétrie pendant la compilation. Je ne sais pas si cet envoi a abouti.
- Images : JPEG, 800 px de large au plus. Au téléphone, la fenêtre est agrandie avant la photo dans l'espace stagiaire : la bande vide sous les onglets vient de là.
- **Non capturés** : contrat-cadre avec code, convention tripartite, procuration et contrat (la convention sert d'exemple) ; « Profil introuvable » ; les téléchargements, qui sont des fichiers.
- `mon-compte-adaptation-erreur` et `mon-espace-adaptation-erreur` sont obtenues en levant la validation du navigateur par script. `supports-rubrique-eteinte` est la page 404 générale du site, attendue quand le lot est éteint.

## Toutes les captures

« Replié » : présent dans un bloc fermé. Les erreurs de console notées sont les réponses 404 attendues.

| Route (sous `/fr/portail/`) | État                                                                                   | Largeur | Débordement | H1  | Textes interdits trouvés       |
| --------------------------- | -------------------------------------------------------------------------------------- | ------- | ----------- | --- | ------------------------------ |
| `acces/[token]`             | [lien-expire](acces-token-lien-expire-390.jpg)                                         | 390     | non         | 1   | aucun                          |
| `acces/[token]`             | [lien-expire](acces-token-lien-expire-1440.jpg)                                        | 1440    | non         | 1   | aucun                          |
| `acces/[token]`             | [lien-invalide](acces-token-lien-invalide-390.jpg)                                     | 390     | non         | 1   | aucun                          |
| `acces/[token]`             | [lien-invalide](acces-token-lien-invalide-1440.jpg)                                    | 1440    | non         | 1   | aucun                          |
| `acces/[token]`             | [lien-revoque](acces-token-lien-revoque-390.jpg)                                       | 390     | non         | 1   | aucun                          |
| `acces/[token]`             | [lien-revoque](acces-token-lien-revoque-1440.jpg)                                      | 1440    | non         | 1   | aucun                          |
| `acces/[token]`             | [lien-valide](acces-token-lien-valide-390.jpg)                                         | 390     | non         | 1   | aucun                          |
| `acces/[token]`             | [lien-valide](acces-token-lien-valide-1440.jpg)                                        | 1440    | non         | 1   | aucun                          |
| `acces-invalide`            | [normal](acces-invalide-normal-390.jpg)                                                | 390     | non         | 1   | aucun                          |
| `acces-invalide`            | [normal](acces-invalide-normal-1440.jpg)                                               | 1440    | non         | 1   | aucun                          |
| `demander-acces`            | [erreur-adresse-invalide](demander-acces-erreur-adresse-invalide-390.jpg)              | 390     | non         | 1   | aucun                          |
| `demander-acces`            | [erreur-adresse-invalide](demander-acces-erreur-adresse-invalide-1440.jpg)             | 1440    | non         | 1   | aucun                          |
| `demander-acces`            | [succes](demander-acces-succes-390.jpg)                                                | 390     | non         | 1   | aucun                          |
| `demander-acces`            | [succes](demander-acces-succes-1440.jpg)                                               | 1440    | non         | 1   | aucun                          |
| `demander-acces`            | [vide](demander-acces-vide-390.jpg)                                                    | 390     | non         | 1   | aucun                          |
| `demander-acces`            | [vide](demander-acces-vide-1440.jpg)                                                   | 1440    | non         | 1   | aucun                          |
| `emarger/[token]`           | [a-signer](emarger-a-signer-390.jpg)                                                   | 390     | non         | 1   | aucun                          |
| `emarger/[token]`           | [a-signer](emarger-a-signer-1440.jpg)                                                  | 1440    | non         | 1   | aucun                          |
| `emarger/[token]`           | [cadre-trace](emarger-cadre-trace-390.jpg)                                             | 390     | non         | 1   | garanti (1), tiret long (2)    |
| `emarger/[token]`           | [cadre-trace](emarger-cadre-trace-1440.jpg)                                            | 1440    | non         | 1   | garanti (1), tiret long (2)    |
| `emarger/[token]`           | [confirmation-vide](emarger-confirmation-vide-390.jpg)                                 | 390     | non         | 1   | garanti (1), tiret long (2)    |
| `emarger/[token]`           | [confirmation-vide](emarger-confirmation-vide-1440.jpg)                                | 1440    | non         | 1   | garanti (1), tiret long (2)    |
| `emarger/[token]`           | [deja-tout-signe](emarger-deja-tout-signe-390.jpg)                                     | 390     | non         | 1   | aucun                          |
| `emarger/[token]`           | [deja-tout-signe](emarger-deja-tout-signe-1440.jpg)                                    | 1440    | non         | 1   | aucun                          |
| `emarger/[token]`           | [demi-journees-closes](emarger-demi-journees-closes-390.jpg)                           | 390     | non         | 1   | aucun                          |
| `emarger/[token]`           | [demi-journees-closes](emarger-demi-journees-closes-1440.jpg)                          | 1440    | non         | 1   | aucun                          |
| `emarger/[token]`           | [erreur-nom-different](emarger-erreur-nom-different-390.jpg)                           | 390     | non         | 1   | garanti (1), tiret long (2)    |
| `emarger/[token]`           | [erreur-nom-different](emarger-erreur-nom-different-1440.jpg)                          | 1440    | non         | 1   | garanti (1), tiret long (2)    |
| `emarger/[token]`           | [lien-desactive](emarger-lien-desactive-390.jpg)                                       | 390     | non         | 1   | aucun                          |
| `emarger/[token]`           | [lien-desactive](emarger-lien-desactive-1440.jpg)                                      | 1440    | non         | 1   | aucun                          |
| `emarger/[token]`           | [lien-expire](emarger-lien-expire-390.jpg)                                             | 390     | non         | 1   | aucun                          |
| `emarger/[token]`           | [lien-expire](emarger-lien-expire-1440.jpg)                                            | 1440    | non         | 1   | aucun                          |
| `emarger/[token]`           | [lien-invalide](emarger-lien-invalide-390.jpg)                                         | 390     | non         | 1   | aucun                          |
| `emarger/[token]`           | [lien-invalide](emarger-lien-invalide-1440.jpg)                                        | 1440    | non         | 1   | aucun                          |
| `emarger/[token]`           | [lien-sans-inscription](emarger-lien-sans-inscription-390.jpg)                         | 390     | non         | 1   | aucun                          |
| `emarger/[token]`           | [lien-sans-inscription](emarger-lien-sans-inscription-1440.jpg)                        | 1440    | non         | 1   | aucun                          |
| `emarger/[token]`           | [succes-trace](emarger-succes-trace-390.jpg)                                           | 390     | non         | 1   | aucun                          |
| `emarger/[token]`           | [succes-trace](emarger-succes-trace-1440.jpg)                                          | 1440    | non         | 1   | aucun                          |
| `emarger/[token]`           | [succes-une-signee](emarger-succes-une-signee-390.jpg)                                 | 390     | non         | 1   | aucun                          |
| `emarger/[token]`           | [succes-une-signee](emarger-succes-une-signee-1440.jpg)                                | 1440    | non         | 1   | aucun                          |
| `emarger/[token]`           | [trace-dessine](emarger-trace-dessine-390.jpg)                                         | 390     | non         | 1   | garanti (1), tiret long (2)    |
| `emarger/[token]`           | [trace-dessine](emarger-trace-dessine-1440.jpg)                                        | 1440    | non         | 1   | garanti (1), tiret long (2)    |
| `presence/[token]`          | [deja-repondu-non](presence-deja-repondu-non-390.jpg)                                  | 390     | non         | 1   | aucun                          |
| `presence/[token]`          | [deja-repondu-non](presence-deja-repondu-non-1440.jpg)                                 | 1440    | non         | 1   | aucun                          |
| `presence/[token]`          | [erreur-trop-de-tentatives](presence-erreur-trop-de-tentatives-390.jpg)                | 390     | non         | 1   | aucun                          |
| `presence/[token]`          | [erreur-trop-de-tentatives](presence-erreur-trop-de-tentatives-1440.jpg)               | 1440    | non         | 1   | aucun                          |
| `presence/[token]`          | [formation-commencee](presence-formation-commencee-390.jpg)                            | 390     | non         | 1   | aucun                          |
| `presence/[token]`          | [formation-commencee](presence-formation-commencee-1440.jpg)                           | 1440    | non         | 1   | aucun                          |
| `presence/[token]`          | [inscription-sortie](presence-inscription-sortie-390.jpg)                              | 390     | non         | 1   | aucun                          |
| `presence/[token]`          | [inscription-sortie](presence-inscription-sortie-1440.jpg)                             | 1440    | non         | 1   | aucun                          |
| `presence/[token]`          | [lien-expire](presence-lien-expire-390.jpg)                                            | 390     | non         | 1   | aucun                          |
| `presence/[token]`          | [lien-expire](presence-lien-expire-1440.jpg)                                           | 1440    | non         | 1   | aucun                          |
| `presence/[token]`          | [lien-invalide](presence-lien-invalide-390.jpg)                                        | 390     | non         | 1   | aucun                          |
| `presence/[token]`          | [lien-invalide](presence-lien-invalide-1440.jpg)                                       | 1440    | non         | 1   | aucun                          |
| `presence/[token]`          | [question](presence-question-390.jpg)                                                  | 390     | non         | 1   | aucun                          |
| `presence/[token]`          | [question](presence-question-1440.jpg)                                                 | 1440    | non         | 1   | aucun                          |
| `presence/[token]`          | [succes-oui](presence-succes-oui-390.jpg)                                              | 390     | non         | 1   | aucun                          |
| `presence/[token]`          | [succes-oui](presence-succes-oui-1440.jpg)                                             | 1440    | non         | 1   | aucun                          |
| `enquete/[token]`           | [deja-repondu](enquete-deja-repondu-390.jpg)                                           | 390     | non         | 1   | aucun                          |
| `enquete/[token]`           | [deja-repondu](enquete-deja-repondu-1440.jpg)                                          | 1440    | non         | 1   | aucun                          |
| `enquete/[token]`           | [erreur-deja-repondu-ailleurs](enquete-erreur-deja-repondu-ailleurs-390.jpg)           | 390     | non         | 1   | tiret long (6)                 |
| `enquete/[token]`           | [erreur-deja-repondu-ailleurs](enquete-erreur-deja-repondu-ailleurs-1440.jpg)          | 1440    | non         | 1   | tiret long (6)                 |
| `enquete/[token]`           | [lien-invalide](enquete-lien-invalide-390.jpg)                                         | 390     | non         | 1   | aucun                          |
| `enquete/[token]`           | [lien-invalide](enquete-lien-invalide-1440.jpg)                                        | 1440    | non         | 1   | aucun                          |
| `enquete/[token]`           | [remplie](enquete-remplie-390.jpg)                                                     | 390     | non         | 1   | tiret long (5)                 |
| `enquete/[token]`           | [remplie](enquete-remplie-1440.jpg)                                                    | 1440    | non         | 1   | tiret long (5)                 |
| `enquete/[token]`           | [succes](enquete-succes-390.jpg)                                                       | 390     | non         | 1   | aucun                          |
| `enquete/[token]`           | [succes](enquete-succes-1440.jpg)                                                      | 1440    | non         | 1   | aucun                          |
| `enquete/[token]`           | [vide](enquete-vide-390.jpg)                                                           | 390     | non         | 1   | tiret long (5)                 |
| `enquete/[token]`           | [vide](enquete-vide-1440.jpg)                                                          | 1440    | non         | 1   | tiret long (5)                 |
| `signer/[token]`            | [convention-vide](signer-convention-vide-390.jpg)                                      | 390     | non         | 1   | replié : garanti, tiret long   |
| `signer/[token]`            | [convention-vide](signer-convention-vide-1440.jpg)                                     | 1440    | non         | 1   | replié : garanti, tiret long   |
| `signer/[token]`            | [deja-signe](signer-deja-signe-390.jpg)                                                | 390     | non         | 1   | aucun                          |
| `signer/[token]`            | [deja-signe](signer-deja-signe-1440.jpg)                                               | 1440    | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-a-formules-choisi](signer-devis-a-formules-choisi-390.jpg)                      | 390     | non         | 1   | replié : garanti               |
| `signer/[token]`            | [devis-a-formules-choisi](signer-devis-a-formules-choisi-1440.jpg)                     | 1440    | non         | 1   | replié : garanti               |
| `signer/[token]`            | [devis-a-formules-code-envoye](signer-devis-a-formules-code-envoye-390.jpg)            | 390     | –           | –   | état intermédiaire, non mesuré |
| `signer/[token]`            | [devis-a-formules-code-envoye](signer-devis-a-formules-code-envoye-1440.jpg)           | 1440    | –           | –   | état intermédiaire, non mesuré |
| `signer/[token]`            | [devis-a-formules-code-second-clic](signer-devis-a-formules-code-second-clic-390.jpg)  | 390     | non         | 1   | replié : garanti               |
| `signer/[token]`            | [devis-a-formules-code-second-clic](signer-devis-a-formules-code-second-clic-1440.jpg) | 1440    | non         | 1   | replié : garanti               |
| `signer/[token]`            | [devis-a-formules-erreur-code](signer-devis-a-formules-erreur-code-390.jpg)            | 390     | non         | 1   | replié : garanti               |
| `signer/[token]`            | [devis-a-formules-erreur-code](signer-devis-a-formules-erreur-code-1440.jpg)           | 1440    | non         | 1   | replié : garanti               |
| `signer/[token]`            | [devis-a-formules-perime](signer-devis-a-formules-perime-390.jpg)                      | 390     | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-a-formules-perime](signer-devis-a-formules-perime-1440.jpg)                     | 1440    | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-a-formules-succes](signer-devis-a-formules-succes-390.jpg)                      | 390     | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-a-formules-succes](signer-devis-a-formules-succes-1440.jpg)                     | 1440    | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-a-formules-vide](signer-devis-a-formules-vide-390.jpg)                          | 390     | non         | 1   | replié : garanti               |
| `signer/[token]`            | [devis-a-formules-vide](signer-devis-a-formules-vide-1440.jpg)                         | 1440    | non         | 1   | replié : garanti               |
| `signer/[token]`            | [devis-deja-accepte](signer-devis-deja-accepte-390.jpg)                                | 390     | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-deja-accepte](signer-devis-deja-accepte-1440.jpg)                               | 1440    | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-erreur-stockage](signer-devis-erreur-stockage-390.jpg)                          | 390     | non         | 1   | replié : garanti               |
| `signer/[token]`            | [devis-erreur-stockage](signer-devis-erreur-stockage-1440.jpg)                         | 1440    | non         | 1   | replié : garanti               |
| `signer/[token]`            | [devis-expire](signer-devis-expire-390.jpg)                                            | 390     | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-expire](signer-devis-expire-1440.jpg)                                           | 1440    | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-illisible](signer-devis-illisible-390.jpg)                                      | 390     | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-illisible](signer-devis-illisible-1440.jpg)                                     | 1440    | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-non-emis](signer-devis-non-emis-390.jpg)                                        | 390     | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-non-emis](signer-devis-non-emis-1440.jpg)                                       | 1440    | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-refuse](signer-devis-refuse-390.jpg)                                            | 390     | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-refuse](signer-devis-refuse-1440.jpg)                                           | 1440    | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-succes](signer-devis-succes-390.jpg)                                            | 390     | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-succes](signer-devis-succes-1440.jpg)                                           | 1440    | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-succes-trace](signer-devis-succes-trace-390.jpg)                                | 390     | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-succes-trace](signer-devis-succes-trace-1440.jpg)                               | 1440    | non         | 1   | aucun                          |
| `signer/[token]`            | [devis-trace-dessine](signer-devis-trace-dessine-390.jpg)                              | 390     | non         | 1   | replié : garanti               |
| `signer/[token]`            | [devis-trace-dessine](signer-devis-trace-dessine-1440.jpg)                             | 1440    | non         | 1   | replié : garanti               |
| `signer/[token]`            | [devis-vide](signer-devis-vide-390.jpg)                                                | 390     | non         | 1   | replié : garanti               |
| `signer/[token]`            | [devis-vide](signer-devis-vide-1440.jpg)                                               | 1440    | non         | 1   | replié : garanti               |
| `signer/[token]`            | [lien-desactive](signer-lien-desactive-390.jpg)                                        | 390     | non         | 1   | aucun                          |
| `signer/[token]`            | [lien-desactive](signer-lien-desactive-1440.jpg)                                       | 1440    | non         | 1   | aucun                          |
| `signer/[token]`            | [lien-expire](signer-lien-expire-390.jpg)                                              | 390     | non         | 1   | aucun                          |
| `signer/[token]`            | [lien-expire](signer-lien-expire-1440.jpg)                                             | 1440    | non         | 1   | aucun                          |
| `signer/[token]`            | [lien-invalide](signer-lien-invalide-390.jpg)                                          | 390     | non         | 1   | aucun                          |
| `signer/[token]`            | [lien-invalide](signer-lien-invalide-1440.jpg)                                         | 1440    | non         | 1   | aucun                          |
| `signer/[token]`            | [piece-annulee](signer-piece-annulee-390.jpg)                                          | 390     | non         | 1   | aucun                          |
| `signer/[token]`            | [piece-annulee](signer-piece-annulee-1440.jpg)                                         | 1440    | non         | 1   | aucun                          |
| `mon-espace`                | [a-jour](mon-espace-a-jour-390.jpg)                                                    | 390     | non         | 1   | aucun                          |
| `mon-espace`                | [a-jour](mon-espace-a-jour-1440.jpg)                                                   | 1440    | non         | 1   | aucun                          |
| `mon-espace`                | [a-jour-avec-formation](mon-espace-a-jour-avec-formation-390.jpg)                      | 390     | non         | 1   | aucun                          |
| `mon-espace`                | [a-jour-avec-formation](mon-espace-a-jour-avec-formation-1440.jpg)                     | 1440    | non         | 1   | aucun                          |
| `mon-espace`                | [acces-expire](mon-espace-acces-expire-390.jpg)                                        | 390     | non         | 1   | aucun                          |
| `mon-espace`                | [acces-expire](mon-espace-acces-expire-1440.jpg)                                       | 1440    | non         | 1   | aucun                          |
| `mon-espace`                | [adaptation-erreur](mon-espace-adaptation-erreur-390.jpg)                              | 390     | non         | 1   | tiret long (1)                 |
| `mon-espace`                | [adaptation-erreur](mon-espace-adaptation-erreur-1440.jpg)                             | 1440    | non         | 1   | tiret long (1)                 |
| `mon-espace`                | [adaptation-ouverte](mon-espace-adaptation-ouverte-390.jpg)                            | 390     | non         | 1   | tiret long (1)                 |
| `mon-espace`                | [adaptation-ouverte](mon-espace-adaptation-ouverte-1440.jpg)                           | 1440    | non         | 1   | tiret long (1)                 |
| `mon-espace`                | [avis-a-chaud-erreur](mon-espace-avis-a-chaud-erreur-390.jpg)                          | 390     | non         | 1   | étoile ★ (20)                  |
| `mon-espace`                | [avis-a-chaud-erreur](mon-espace-avis-a-chaud-erreur-1440.jpg)                         | 1440    | non         | 1   | étoile ★ (20)                  |
| `mon-espace`                | [avis-a-chaud-succes](mon-espace-avis-a-chaud-succes-390.jpg)                          | 390     | non         | 1   | aucun                          |
| `mon-espace`                | [avis-a-chaud-succes](mon-espace-avis-a-chaud-succes-1440.jpg)                         | 1440    | non         | 1   | aucun                          |
| `mon-espace`                | [avis-a-chaud-v1](mon-espace-avis-a-chaud-v1-390.jpg)                                  | 390     | non         | 1   | étoile ★ (5)                   |
| `mon-espace`                | [avis-a-chaud-v1](mon-espace-avis-a-chaud-v1-1440.jpg)                                 | 1440    | non         | 1   | étoile ★ (5)                   |
| `mon-espace`                | [avis-a-chaud-vide](mon-espace-avis-a-chaud-vide-390.jpg)                              | 390     | non         | 1   | étoile ★ (20)                  |
| `mon-espace`                | [avis-a-chaud-vide](mon-espace-avis-a-chaud-vide-1440.jpg)                             | 1440    | non         | 1   | étoile ★ (20)                  |
| `mon-espace`                | [avis-a-froid-vide](mon-espace-avis-a-froid-vide-390.jpg)                              | 390     | non         | 1   | tiret long (1), étoile ★ (5)   |
| `mon-espace`                | [avis-a-froid-vide](mon-espace-avis-a-froid-vide-1440.jpg)                             | 1440    | non         | 1   | tiret long (1), étoile ★ (5)   |
| `mon-espace`                | [deux-a-faire](mon-espace-deux-a-faire-390.jpg)                                        | 390     | non         | 1   | tiret long (1), étoile ★ (20)  |
| `mon-espace`                | [deux-a-faire](mon-espace-deux-a-faire-1440.jpg)                                       | 1440    | non         | 1   | tiret long (1), étoile ★ (20)  |
| `mon-espace`                | [deux-a-faire-un-envoye](mon-espace-deux-a-faire-un-envoye-390.jpg)                    | 390     | non         | 1   | tiret long (1)                 |
| `mon-espace`                | [deux-a-faire-un-envoye](mon-espace-deux-a-faire-un-envoye-1440.jpg)                   | 1440    | non         | 1   | tiret long (1)                 |
| `mon-espace`                | [positionnement-erreur](mon-espace-positionnement-erreur-390.jpg)                      | 390     | non         | 1   | tiret long (1)                 |
| `mon-espace`                | [positionnement-erreur](mon-espace-positionnement-erreur-1440.jpg)                     | 1440    | non         | 1   | tiret long (1)                 |
| `mon-espace`                | [positionnement-succes](mon-espace-positionnement-succes-390.jpg)                      | 390     | non         | 1   | aucun                          |
| `mon-espace`                | [positionnement-succes](mon-espace-positionnement-succes-1440.jpg)                     | 1440    | non         | 1   | aucun                          |
| `mon-espace`                | [positionnement-vide](mon-espace-positionnement-vide-390.jpg)                          | 390     | non         | 1   | tiret long (1)                 |
| `mon-espace`                | [positionnement-vide](mon-espace-positionnement-vide-1440.jpg)                         | 1440    | non         | 1   | tiret long (1)                 |
| `mon-espace`                | [sans-connexion](mon-espace-sans-connexion-390.jpg)                                    | 390     | non         | 1   | aucun                          |
| `mon-espace`                | [sans-connexion](mon-espace-sans-connexion-1440.jpg)                                   | 1440    | non         | 1   | aucun                          |
| `mon-espace/formations`     | [liste](formations-liste-390.jpg)                                                      | 390     | non         | 1   | aucun                          |
| `mon-espace/formations`     | [liste](formations-liste-1440.jpg)                                                     | 1440    | non         | 1   | aucun                          |
| `mon-espace/formations`     | [vide](formations-vide-390.jpg)                                                        | 390     | non         | 1   | aucun                          |
| `mon-espace/formations`     | [vide](formations-vide-1440.jpg)                                                       | 1440    | non         | 1   | aucun                          |
| `mon-espace/documents`      | [liste](documents-liste-390.jpg)                                                       | 390     | non         | 1   | aucun                          |
| `mon-espace/documents`      | [liste](documents-liste-1440.jpg)                                                      | 1440    | non         | 1   | aucun                          |
| `mon-espace/documents`      | [vide](documents-vide-390.jpg)                                                         | 390     | non         | 1   | aucun                          |
| `mon-espace/documents`      | [vide](documents-vide-1440.jpg)                                                        | 1440    | non         | 1   | aucun                          |
| `mon-espace/supports`       | [liste](supports-liste-390.jpg)                                                        | 390     | non         | 1   | aucun                          |
| `mon-espace/supports`       | [liste](supports-liste-1440.jpg)                                                       | 1440    | non         | 1   | aucun                          |
| `mon-espace/supports`       | [rubrique-eteinte](supports-rubrique-eteinte-390.jpg)                                  | 390     | non         | 1   | aucun                          |
| `mon-espace/supports`       | [rubrique-eteinte](supports-rubrique-eteinte-1440.jpg)                                 | 1440    | non         | 1   | aucun                          |
| `mon-espace/supports`       | [vide](supports-vide-390.jpg)                                                          | 390     | non         | 1   | aucun                          |
| `mon-espace/supports`       | [vide](supports-vide-1440.jpg)                                                         | 1440    | non         | 1   | aucun                          |
| `mon-espace/mon-compte`     | [adaptation-deja-declaree](mon-compte-adaptation-deja-declaree-390.jpg)                | 390     | non         | 1   | aucun                          |
| `mon-espace/mon-compte`     | [adaptation-deja-declaree](mon-compte-adaptation-deja-declaree-1440.jpg)               | 1440    | non         | 1   | aucun                          |
| `mon-espace/mon-compte`     | [adaptation-erreur](mon-compte-adaptation-erreur-390.jpg)                              | 390     | non         | 1   | tiret long (1)                 |
| `mon-espace/mon-compte`     | [adaptation-erreur](mon-compte-adaptation-erreur-1440.jpg)                             | 1440    | non         | 1   | tiret long (1)                 |
| `mon-espace/mon-compte`     | [adaptation-ouverte](mon-compte-adaptation-ouverte-390.jpg)                            | 390     | non         | 1   | tiret long (1)                 |
| `mon-espace/mon-compte`     | [adaptation-ouverte](mon-compte-adaptation-ouverte-1440.jpg)                           | 1440    | non         | 1   | tiret long (1)                 |
| `mon-espace/mon-compte`     | [adaptation-succes](mon-compte-adaptation-succes-390.jpg)                              | 390     | non         | 1   | aucun                          |
| `mon-espace/mon-compte`     | [adaptation-succes](mon-compte-adaptation-succes-1440.jpg)                             | 1440    | non         | 1   | aucun                          |
| `mon-espace/mon-compte`     | [donnees-demandees](mon-compte-donnees-demandees-390.jpg)                              | 390     | non         | 1   | aucun                          |
| `mon-espace/mon-compte`     | [donnees-demandees](mon-compte-donnees-demandees-1440.jpg)                             | 1440    | non         | 1   | aucun                          |
| `mon-espace/mon-compte`     | [normal](mon-compte-normal-390.jpg)                                                    | 390     | non         | 1   | aucun                          |
| `mon-espace/mon-compte`     | [normal](mon-compte-normal-1440.jpg)                                                   | 1440    | non         | 1   | aucun                          |

## Rejouer

Passer `portail` à « nouvelle » dans la copie de travail, puis : `source outils/env-local.sh`, migrations Prisma (extension pgvector nécessaire), `next build --webpack --experimental-build-mode compile`, puis `next start` avec `NODE_OPTIONS=--require outils/reseau-simule.cjs`, deux fois : port 3000 tel quel, port 3001 avec `RECETTE_STOCKAGE=1`, des valeurs fictives pour les variables `R2_*` et sans `BULLMQ_DISABLED`. Ensuite `outils/semer.ts` (avec `NODE_OPTIONS=--conditions=react-server`), `outils/tout.sh` (avec `AXE_JS`, chemin de `axe.min.js`) et `outils/sondes.cjs`. Resemer avant chaque passage.
