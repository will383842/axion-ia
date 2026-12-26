# Recette à l'écran : portail des stagiaires, version 2027

26/12/2026, sur `origin/main` au commit `d5f79f993`. **160 captures** : 80 états, chacun en 390 × 844 et en 1440 × 900.

## En bref

- Les 11 pages du portail s'ouvrent en version 2027, avec un seul H1 partout et aucune erreur JavaScript.
- **À corriger avant d'allumer la clé** : l'en-tête de l'espace stagiaire déborde sur ordinateur (D1), les marges des formulaires sont écrasées (D2), la feuille d'émargement et la page de signature gardent l'ancien habillage (D3).
- Textes interdits : ni « Diagnostic IA », ni « offert », ni « Qualiopi », ni « certifié ». Restent des tirets longs sur 5 pages, « garantit » dans une mention légale, et des étoiles ★ (D7).

## Méthode

- Site compilé en mode production, servi en local. Base PostgreSQL et Redis locales, personnes inventées (`example.test`).
- La clé `portail` a été passée à « nouvelle » **dans la copie de travail seulement**. Cette retouche n'est pas dans la branche.
- Bandeau cookies refusé avant chaque capture. Aucun e-mail envoyé : file coupée et réseau extérieur bloqué côté serveur.
- Lots allumés dans la base locale : présence, supports, réclamations, devis à formules ; émargement par demi-journée et aménagements en mode « essai ». Je n'ai pas vérifié leur état en production.
- Images en JPEG qualité 70, 800 px de large au plus : celles de 1440 px sont réduites.
- Au téléphone, la fenêtre est agrandie juste avant la photo pour que la barre d'onglets ne masque pas le milieu de la page.
- Une réserve : au premier passage, la route d'accès a redirigé le navigateur vers `axion-ia.com` (adresse codée pour la production). Les 8 essais de connexion ont été refusés par le bac à sable, la production n'a rien reçu. Le script suit désormais la redirection en local.
- Autre réserve : l'outil Sentry a annoncé l'envoi de sa télémétrie pendant la compilation. Je ne sais pas si cet envoi a abouti.

## Défauts

### Gênant

**D1. L'en-tête de l'espace stagiaire déborde sur ordinateur.** « Se déconnecter » est coupé et la page défile de côté. Toutes les pages connectées de l'espace, en 1440.

| Largeur d'écran | Avec « Mes supports » | Sans « Mes supports » |
| --------------- | --------------------- | --------------------- |
| 1024 px         | 261 à 308 px de trop  | 125 à 172 px          |
| 1200 px         | 125 à 172 px          | 0 à 36 px             |
| 1280 px         | 85 à 132 px           | 0                     |
| 1366 px         | 42 à 89 px            | 0                     |
| 1440 px         | 5 à 52 px             | 0                     |
| 1600 px et plus | 0                     | 0                     |

La valeur dépend de la longueur du nom. Les écrans de 390 à 900 px vont bien. Code : `public/refonte/pages/espaces-connectes.css`, bloc `min-width:1024px` (`.hd-user` et `.hd-nom` en `flex:none`). Piste : masquer le nom sous 1600 px et laisser l'avatar, ou resserrer le menu.

**D2. Les marges des formulaires sont écrasées : textes et boutons collés.** Exemples : « Votre fonction » collé à la phrase d'avant, « Envoyer mes réponses » collé au cadre, cases posées sur la bordure, messages d'erreur collés au bouton. Pages `mon-espace`, `mon-compte`, `emarger`, `signer`. Cause probable : la ligne 14 de `espaces-connectes.css` met à zéro marges et retraits des `p`, `ul`, `fieldset`, et l'emporte sur les classes des formulaires repris. Piste : exclure `.reprise` de cette règle.

**D3. Feuille d'émargement et page de signature : ancien habillage.** Titre petit, sans mot d'accent ni illustration, contenu à même le fond. Les boutons « Signer » et « Valider ma signature » de l'émargement sont d'un noir bleuté (`bg-gray-900`), alors que la charte exclut le bleu et demande l'orange brique. L'écran de succès de la signature est une page de texte sans carte. Code : `EmargementForm.tsx:173` et `:249`, `PieceSignatureForm.tsx`.

**D4. « Accès impossible » sans bouton.** Le message dit « Demandez-en un nouveau » mais n'offre aucun lien vers `/fr/portail/demander-acces`. Capture `mon-espace-acces-expire`. Code : `_v2027/Espace.tsx`, `AccesRefuse2027`.

**D5. Une formation finie s'affiche « En cours », et « Votre formation » montre la mauvaise.** Capture `formations-liste` : la session des 15 et 16 novembre, réalisée, porte « En cours ». Capture `mon-espace-a-jour-avec-formation` : la carte montre la formation interrompue alors qu'une autre est en cours. Code : l'étiquette ne regarde que l'inscription (`Espace.tsx`, `ETATS`) ; la carte prend la dernière inscription créée (`mon-espace/page.tsx:93`).

**D6. Code de signature : message faux après un échec d'envoi.** Si l'e-mail ne part pas, un second clic dans la minute répond « Un code vient de vous être envoyé ». Vu au premier passage ; confirmé dans `src/server/qualiopi/devis/code-signature-devis.ts` : le code est enregistré avant l'envoi et compte dans le délai. Ce défaut existe aussi avec la version actuelle.

### Finition

**D7. Textes interdits trouvés.**

- Tirets longs : émargement (« 25 décembre 2026 — la matinée », « Terminée — signature fermée »), enquête (« — pour Menuiserie Exemple », « 1 — Très insatisfait », « déjà été renseignée — merci »), devis à formules (« Mise en place — 1 × », « préparées — 500,00 € »), mon compte (« aménagement pratique — matériel »), listes déroulantes de `mon-espace` (choix vide « — »). Aussi dans les mentions repliées de la signature.
- « garantit l'intégrité de ce qui est signé » : mention légale de l'émargement et de la signature. Texte versionné et lié aux preuves : **à décider par Will**, à ne pas changer sans nouvelle version.
- Étoiles ★ des avis : un caractère, pas un émoji en couleur. À remplacer par une icône si la règle est stricte.

**D8. Deux en-têtes empilés.** Le menu public (« Réserver un appel », « Tarifs »…) reste au-dessus de l'en-tête du portail : deux logos, et une porte de sortie au milieu d'une signature. Le pied public, lui, est bien masqué. À décider par Will.

**D9. Après un envoi réussi, l'écran dit encore « Une chose vous attend ».** Le menu affiche toujours « À faire(1) » jusqu'au rechargement. Captures `mon-espace-*-succes`.

**D10. Cartes collées au téléphone** : « Besoin d'une adaptation ? » et « Mes données », « Vous êtes à jour » et « Votre formation ». Code : `.grid2` n'a pas d'espacement sous le palier ordinateur.

**D11. Tableau du devis sur ordinateur** : « QTÉ » coupé en « QT / É », le signe € passe seul à la ligne. Capture `signer-devis-vide-1440`.

**D12. Supports au téléphone** : la description tient dans une colonne étroite, sur 7 lignes. Capture `supports-liste-390`.

**D13. Icônes décentrées** dans leur rond, vers le haut, sur les listes formations et supports.

**D14. Petites cibles au téléphone** : choix « Je découvre / Quelques notions / Je maîtrise » de 23 px de haut, « Lire » et « Télécharger (PDF) » des conditions générales, « Une question sur ce devis ? ». Repère : 44 px. Mentions en 12 px.

**D15. Cases et ronds cochés en bleu** (couleur du navigateur) : enquête, émargement, signature, positionnement. Piste : `accent-color` orange brique.

**D16. Petites fautes de texte.**

- « Devis… **Établie** par » : accord faux (`PieceSignatureForm.tsx:501`).
- « À faire(1) » : espace manquante. « 4 demi-journée(s) à signer ».
- « email » et « e-mail » sur la même page `demander-acces`.
- L'onglet du navigateur dit « Signature du devis » même pour une convention.
- « après-midi » coupé en deux lignes sur l'émargement au téléphone.

**D17. Boutons grisés sans explication** : enquête sans note, déclaration d'aménagement sans choix. Rien ne dit ce qui manque.

## États non atteints ou forcés

- **Tracé enregistré avec succès** (émargement et signature) : non atteint. L'image demande le stockage distant, coupé ici. Le succès est capturé par la voie « signer sans tracer » ; l'échec par `signer-devis-erreur-stockage`.
- **Signature d'un devis à formules menée au bout** : non atteinte, elle demande un code reçu par e-mail.
- **Contrat-cadre de sous-traitance avec code**, et les autres pièces (convention tripartite, procuration, contrat) : non semés. La convention sert d'exemple, la page est la même.
- **« Profil introuvable »** (panne de la base) : non provoqué. Même écran que `acces-expire`, autre phrase.
- **Téléchargements** (`documents/[id]`, `supports/[id]`, `signer/[token]/pdf`) : ce sont des fichiers, sans écran.
- **`acces/[token]`** n'a pas d'écran : la capture montre la page d'arrivée.
- **Erreurs de validation non visibles par l'usager** : l'enquête sans note et la déclaration sans choix grisent le bouton. `mon-compte-adaptation-erreur` et `mon-espace-adaptation-erreur` ont été obtenues en levant ce blocage par script. Pour l'enquête, l'erreur capturée est « déjà renseignée ailleurs ».
- **`supports-rubrique-eteinte`** : la page 404 générale du site, attendue quand le lot est éteint.
- La liste des supports répète les mêmes fichiers : la personne fictive a plusieurs sessions de la même formation.

## Toutes les captures

H1 : nombre de titres H1 dans la page. Le nombre entre parenthèses est celui des occurrences visibles. « Replié » : présent dans un bloc fermé.

| Route (sous `/fr`)               | État                                                                          | Largeur | Débordement horizontal | H1  | Textes interdits trouvés          |
| -------------------------------- | ----------------------------------------------------------------------------- | ------- | ---------------------- | --- | --------------------------------- |
| `/portail/acces/[token]`         | [lien-expire](acces-token-lien-expire-390.jpg)                                | 390     | non                    | 1   | aucun                             |
| `/portail/acces/[token]`         | [lien-expire](acces-token-lien-expire-1440.jpg)                               | 1440    | non                    | 1   | aucun                             |
| `/portail/acces/[token]`         | [lien-invalide](acces-token-lien-invalide-390.jpg)                            | 390     | non                    | 1   | aucun                             |
| `/portail/acces/[token]`         | [lien-invalide](acces-token-lien-invalide-1440.jpg)                           | 1440    | non                    | 1   | aucun                             |
| `/portail/acces/[token]`         | [lien-revoque](acces-token-lien-revoque-390.jpg)                              | 390     | non                    | 1   | aucun                             |
| `/portail/acces/[token]`         | [lien-revoque](acces-token-lien-revoque-1440.jpg)                             | 1440    | non                    | 1   | aucun                             |
| `/portail/acces/[token]`         | [lien-valide](acces-token-lien-valide-390.jpg)                                | 390     | non                    | 1   | aucun                             |
| `/portail/acces/[token]`         | [lien-valide](acces-token-lien-valide-1440.jpg)                               | 1440    | **oui, 36 px**         | 1   | aucun                             |
| `/portail/acces-invalide`        | [normal](acces-invalide-normal-390.jpg)                                       | 390     | non                    | 1   | aucun                             |
| `/portail/acces-invalide`        | [normal](acces-invalide-normal-1440.jpg)                                      | 1440    | non                    | 1   | aucun                             |
| `/portail/demander-acces`        | [erreur-adresse-invalide](demander-acces-erreur-adresse-invalide-390.jpg)     | 390     | non                    | 1   | aucun                             |
| `/portail/demander-acces`        | [erreur-adresse-invalide](demander-acces-erreur-adresse-invalide-1440.jpg)    | 1440    | non                    | 1   | aucun                             |
| `/portail/demander-acces`        | [succes](demander-acces-succes-390.jpg)                                       | 390     | non                    | 1   | aucun                             |
| `/portail/demander-acces`        | [succes](demander-acces-succes-1440.jpg)                                      | 1440    | non                    | 1   | aucun                             |
| `/portail/demander-acces`        | [vide](demander-acces-vide-390.jpg)                                           | 390     | non                    | 1   | aucun                             |
| `/portail/demander-acces`        | [vide](demander-acces-vide-1440.jpg)                                          | 1440    | non                    | 1   | aucun                             |
| `/portail/emarger/[token]`       | [a-signer](emarger-a-signer-390.jpg)                                          | 390     | non                    | 1   | tiret long (6)                    |
| `/portail/emarger/[token]`       | [a-signer](emarger-a-signer-1440.jpg)                                         | 1440    | non                    | 1   | tiret long (6)                    |
| `/portail/emarger/[token]`       | [cadre-trace](emarger-cadre-trace-390.jpg)                                    | 390     | non                    | 1   | garanti (1), tiret long (8)       |
| `/portail/emarger/[token]`       | [cadre-trace](emarger-cadre-trace-1440.jpg)                                   | 1440    | non                    | 1   | garanti (1), tiret long (8)       |
| `/portail/emarger/[token]`       | [confirmation-vide](emarger-confirmation-vide-390.jpg)                        | 390     | non                    | 1   | garanti (1), tiret long (8)       |
| `/portail/emarger/[token]`       | [confirmation-vide](emarger-confirmation-vide-1440.jpg)                       | 1440    | non                    | 1   | garanti (1), tiret long (8)       |
| `/portail/emarger/[token]`       | [deja-tout-signe](emarger-deja-tout-signe-390.jpg)                            | 390     | non                    | 1   | tiret long (6)                    |
| `/portail/emarger/[token]`       | [deja-tout-signe](emarger-deja-tout-signe-1440.jpg)                           | 1440    | non                    | 1   | tiret long (6)                    |
| `/portail/emarger/[token]`       | [demi-journees-closes](emarger-demi-journees-closes-390.jpg)                  | 390     | non                    | 1   | tiret long (9)                    |
| `/portail/emarger/[token]`       | [demi-journees-closes](emarger-demi-journees-closes-1440.jpg)                 | 1440    | non                    | 1   | tiret long (9)                    |
| `/portail/emarger/[token]`       | [erreur-nom-different](emarger-erreur-nom-different-390.jpg)                  | 390     | non                    | 1   | garanti (1), tiret long (8)       |
| `/portail/emarger/[token]`       | [erreur-nom-different](emarger-erreur-nom-different-1440.jpg)                 | 1440    | non                    | 1   | garanti (1), tiret long (8)       |
| `/portail/emarger/[token]`       | [lien-desactive](emarger-lien-desactive-390.jpg)                              | 390     | non                    | 1   | aucun                             |
| `/portail/emarger/[token]`       | [lien-desactive](emarger-lien-desactive-1440.jpg)                             | 1440    | non                    | 1   | aucun                             |
| `/portail/emarger/[token]`       | [lien-expire](emarger-lien-expire-390.jpg)                                    | 390     | non                    | 1   | aucun                             |
| `/portail/emarger/[token]`       | [lien-expire](emarger-lien-expire-1440.jpg)                                   | 1440    | non                    | 1   | aucun                             |
| `/portail/emarger/[token]`       | [lien-invalide](emarger-lien-invalide-390.jpg)                                | 390     | non                    | 1   | aucun                             |
| `/portail/emarger/[token]`       | [lien-invalide](emarger-lien-invalide-1440.jpg)                               | 1440    | non                    | 1   | aucun                             |
| `/portail/emarger/[token]`       | [lien-sans-inscription](emarger-lien-sans-inscription-390.jpg)                | 390     | non                    | 1   | aucun                             |
| `/portail/emarger/[token]`       | [lien-sans-inscription](emarger-lien-sans-inscription-1440.jpg)               | 1440    | non                    | 1   | aucun                             |
| `/portail/emarger/[token]`       | [succes-une-signee](emarger-succes-une-signee-390.jpg)                        | 390     | non                    | 1   | tiret long (6)                    |
| `/portail/emarger/[token]`       | [succes-une-signee](emarger-succes-une-signee-1440.jpg)                       | 1440    | non                    | 1   | tiret long (6)                    |
| `/portail/emarger/[token]`       | [trace-dessine](emarger-trace-dessine-390.jpg)                                | 390     | non                    | 1   | garanti (1), tiret long (8)       |
| `/portail/emarger/[token]`       | [trace-dessine](emarger-trace-dessine-1440.jpg)                               | 1440    | non                    | 1   | garanti (1), tiret long (8)       |
| `/portail/presence/[token]`      | [deja-repondu-non](presence-deja-repondu-non-390.jpg)                         | 390     | non                    | 1   | aucun                             |
| `/portail/presence/[token]`      | [deja-repondu-non](presence-deja-repondu-non-1440.jpg)                        | 1440    | non                    | 1   | aucun                             |
| `/portail/presence/[token]`      | [erreur-trop-de-tentatives](presence-erreur-trop-de-tentatives-390.jpg)       | 390     | non                    | 1   | aucun                             |
| `/portail/presence/[token]`      | [erreur-trop-de-tentatives](presence-erreur-trop-de-tentatives-1440.jpg)      | 1440    | non                    | 1   | aucun                             |
| `/portail/presence/[token]`      | [formation-commencee](presence-formation-commencee-390.jpg)                   | 390     | non                    | 1   | aucun                             |
| `/portail/presence/[token]`      | [formation-commencee](presence-formation-commencee-1440.jpg)                  | 1440    | non                    | 1   | aucun                             |
| `/portail/presence/[token]`      | [inscription-sortie](presence-inscription-sortie-390.jpg)                     | 390     | non                    | 1   | aucun                             |
| `/portail/presence/[token]`      | [inscription-sortie](presence-inscription-sortie-1440.jpg)                    | 1440    | non                    | 1   | aucun                             |
| `/portail/presence/[token]`      | [lien-expire](presence-lien-expire-390.jpg)                                   | 390     | non                    | 1   | aucun                             |
| `/portail/presence/[token]`      | [lien-expire](presence-lien-expire-1440.jpg)                                  | 1440    | non                    | 1   | aucun                             |
| `/portail/presence/[token]`      | [lien-invalide](presence-lien-invalide-390.jpg)                               | 390     | non                    | 1   | aucun                             |
| `/portail/presence/[token]`      | [lien-invalide](presence-lien-invalide-1440.jpg)                              | 1440    | non                    | 1   | aucun                             |
| `/portail/presence/[token]`      | [question](presence-question-390.jpg)                                         | 390     | non                    | 1   | aucun                             |
| `/portail/presence/[token]`      | [question](presence-question-1440.jpg)                                        | 1440    | non                    | 1   | aucun                             |
| `/portail/presence/[token]`      | [succes-oui](presence-succes-oui-390.jpg)                                     | 390     | non                    | 1   | aucun                             |
| `/portail/presence/[token]`      | [succes-oui](presence-succes-oui-1440.jpg)                                    | 1440    | non                    | 1   | aucun                             |
| `/portail/enquete/[token]`       | [deja-repondu](enquete-deja-repondu-390.jpg)                                  | 390     | non                    | 1   | tiret long (1)                    |
| `/portail/enquete/[token]`       | [deja-repondu](enquete-deja-repondu-1440.jpg)                                 | 1440    | non                    | 1   | tiret long (1)                    |
| `/portail/enquete/[token]`       | [erreur-deja-repondu-ailleurs](enquete-erreur-deja-repondu-ailleurs-390.jpg)  | 390     | non                    | 1   | tiret long (7)                    |
| `/portail/enquete/[token]`       | [erreur-deja-repondu-ailleurs](enquete-erreur-deja-repondu-ailleurs-1440.jpg) | 1440    | non                    | 1   | tiret long (7)                    |
| `/portail/enquete/[token]`       | [lien-invalide](enquete-lien-invalide-390.jpg)                                | 390     | non                    | 1   | aucun                             |
| `/portail/enquete/[token]`       | [lien-invalide](enquete-lien-invalide-1440.jpg)                               | 1440    | non                    | 1   | aucun                             |
| `/portail/enquete/[token]`       | [remplie](enquete-remplie-390.jpg)                                            | 390     | non                    | 1   | tiret long (6)                    |
| `/portail/enquete/[token]`       | [remplie](enquete-remplie-1440.jpg)                                           | 1440    | non                    | 1   | tiret long (6)                    |
| `/portail/enquete/[token]`       | [succes](enquete-succes-390.jpg)                                              | 390     | non                    | 1   | tiret long (1)                    |
| `/portail/enquete/[token]`       | [succes](enquete-succes-1440.jpg)                                             | 1440    | non                    | 1   | tiret long (1)                    |
| `/portail/enquete/[token]`       | [vide](enquete-vide-390.jpg)                                                  | 390     | non                    | 1   | tiret long (6)                    |
| `/portail/enquete/[token]`       | [vide](enquete-vide-1440.jpg)                                                 | 1440    | non                    | 1   | tiret long (6)                    |
| `/portail/signer/[token]`        | [convention-vide](signer-convention-vide-390.jpg)                             | 390     | non                    | 1   | replié : garanti, tiret long      |
| `/portail/signer/[token]`        | [convention-vide](signer-convention-vide-1440.jpg)                            | 1440    | non                    | 1   | replié : garanti, tiret long      |
| `/portail/signer/[token]`        | [deja-signe](signer-deja-signe-390.jpg)                                       | 390     | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [deja-signe](signer-deja-signe-1440.jpg)                                      | 1440    | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [devis-a-formules-choisi](signer-devis-a-formules-choisi-390.jpg)             | 390     | non                    | 1   | tiret long (2) ; replié : garanti |
| `/portail/signer/[token]`        | [devis-a-formules-choisi](signer-devis-a-formules-choisi-1440.jpg)            | 1440    | non                    | 1   | tiret long (2) ; replié : garanti |
| `/portail/signer/[token]`        | [devis-a-formules-erreur-code](signer-devis-a-formules-erreur-code-390.jpg)   | 390     | non                    | 1   | tiret long (2) ; replié : garanti |
| `/portail/signer/[token]`        | [devis-a-formules-erreur-code](signer-devis-a-formules-erreur-code-1440.jpg)  | 1440    | non                    | 1   | tiret long (2) ; replié : garanti |
| `/portail/signer/[token]`        | [devis-a-formules-perime](signer-devis-a-formules-perime-390.jpg)             | 390     | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [devis-a-formules-perime](signer-devis-a-formules-perime-1440.jpg)            | 1440    | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [devis-a-formules-vide](signer-devis-a-formules-vide-390.jpg)                 | 390     | non                    | 1   | tiret long (2) ; replié : garanti |
| `/portail/signer/[token]`        | [devis-a-formules-vide](signer-devis-a-formules-vide-1440.jpg)                | 1440    | non                    | 1   | tiret long (2) ; replié : garanti |
| `/portail/signer/[token]`        | [devis-deja-accepte](signer-devis-deja-accepte-390.jpg)                       | 390     | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [devis-deja-accepte](signer-devis-deja-accepte-1440.jpg)                      | 1440    | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [devis-erreur-stockage](signer-devis-erreur-stockage-390.jpg)                 | 390     | non                    | 1   | replié : garanti                  |
| `/portail/signer/[token]`        | [devis-erreur-stockage](signer-devis-erreur-stockage-1440.jpg)                | 1440    | non                    | 1   | replié : garanti                  |
| `/portail/signer/[token]`        | [devis-expire](signer-devis-expire-390.jpg)                                   | 390     | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [devis-expire](signer-devis-expire-1440.jpg)                                  | 1440    | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [devis-illisible](signer-devis-illisible-390.jpg)                             | 390     | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [devis-illisible](signer-devis-illisible-1440.jpg)                            | 1440    | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [devis-non-emis](signer-devis-non-emis-390.jpg)                               | 390     | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [devis-non-emis](signer-devis-non-emis-1440.jpg)                              | 1440    | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [devis-refuse](signer-devis-refuse-390.jpg)                                   | 390     | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [devis-refuse](signer-devis-refuse-1440.jpg)                                  | 1440    | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [devis-succes](signer-devis-succes-390.jpg)                                   | 390     | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [devis-succes](signer-devis-succes-1440.jpg)                                  | 1440    | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [devis-trace-dessine](signer-devis-trace-dessine-390.jpg)                     | 390     | non                    | 1   | replié : garanti                  |
| `/portail/signer/[token]`        | [devis-trace-dessine](signer-devis-trace-dessine-1440.jpg)                    | 1440    | non                    | 1   | replié : garanti                  |
| `/portail/signer/[token]`        | [devis-vide](signer-devis-vide-390.jpg)                                       | 390     | non                    | 1   | replié : garanti                  |
| `/portail/signer/[token]`        | [devis-vide](signer-devis-vide-1440.jpg)                                      | 1440    | non                    | 1   | replié : garanti                  |
| `/portail/signer/[token]`        | [lien-desactive](signer-lien-desactive-390.jpg)                               | 390     | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [lien-desactive](signer-lien-desactive-1440.jpg)                              | 1440    | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [lien-expire](signer-lien-expire-390.jpg)                                     | 390     | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [lien-expire](signer-lien-expire-1440.jpg)                                    | 1440    | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [lien-invalide](signer-lien-invalide-390.jpg)                                 | 390     | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [lien-invalide](signer-lien-invalide-1440.jpg)                                | 1440    | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [piece-annulee](signer-piece-annulee-390.jpg)                                 | 390     | non                    | 1   | aucun                             |
| `/portail/signer/[token]`        | [piece-annulee](signer-piece-annulee-1440.jpg)                                | 1440    | non                    | 1   | aucun                             |
| `/portail/mon-espace`            | [a-jour](mon-espace-a-jour-390.jpg)                                           | 390     | non                    | 1   | aucun                             |
| `/portail/mon-espace`            | [a-jour](mon-espace-a-jour-1440.jpg)                                          | 1440    | **oui, 12 px**         | 1   | aucun                             |
| `/portail/mon-espace`            | [a-jour-avec-formation](mon-espace-a-jour-avec-formation-390.jpg)             | 390     | non                    | 1   | aucun                             |
| `/portail/mon-espace`            | [a-jour-avec-formation](mon-espace-a-jour-avec-formation-1440.jpg)            | 1440    | **oui, 36 px**         | 1   | aucun                             |
| `/portail/mon-espace`            | [acces-expire](mon-espace-acces-expire-390.jpg)                               | 390     | non                    | 1   | aucun                             |
| `/portail/mon-espace`            | [acces-expire](mon-espace-acces-expire-1440.jpg)                              | 1440    | non                    | 1   | aucun                             |
| `/portail/mon-espace`            | [adaptation-erreur](mon-espace-adaptation-erreur-390.jpg)                     | 390     | non                    | 1   | tiret long (1)                    |
| `/portail/mon-espace`            | [adaptation-erreur](mon-espace-adaptation-erreur-1440.jpg)                    | 1440    | **oui, 52 px**         | 1   | tiret long (1)                    |
| `/portail/mon-espace`            | [adaptation-ouverte](mon-espace-adaptation-ouverte-390.jpg)                   | 390     | non                    | 1   | tiret long (1)                    |
| `/portail/mon-espace`            | [adaptation-ouverte](mon-espace-adaptation-ouverte-1440.jpg)                  | 1440    | **oui, 52 px**         | 1   | tiret long (1)                    |
| `/portail/mon-espace`            | [avis-a-chaud-erreur](mon-espace-avis-a-chaud-erreur-390.jpg)                 | 390     | non                    | 1   | pictogramme ★ (20)                |
| `/portail/mon-espace`            | [avis-a-chaud-erreur](mon-espace-avis-a-chaud-erreur-1440.jpg)                | 1440    | **oui, 52 px**         | 1   | pictogramme ★ (20)                |
| `/portail/mon-espace`            | [avis-a-chaud-succes](mon-espace-avis-a-chaud-succes-390.jpg)                 | 390     | non                    | 1   | aucun                             |
| `/portail/mon-espace`            | [avis-a-chaud-succes](mon-espace-avis-a-chaud-succes-1440.jpg)                | 1440    | **oui, 52 px**         | 1   | aucun                             |
| `/portail/mon-espace`            | [avis-a-chaud-v1](mon-espace-avis-a-chaud-v1-390.jpg)                         | 390     | non                    | 1   | pictogramme ★ (5)                 |
| `/portail/mon-espace`            | [avis-a-chaud-v1](mon-espace-avis-a-chaud-v1-1440.jpg)                        | 1440    | **oui, 52 px**         | 1   | pictogramme ★ (5)                 |
| `/portail/mon-espace`            | [avis-a-chaud-vide](mon-espace-avis-a-chaud-vide-390.jpg)                     | 390     | non                    | 1   | pictogramme ★ (20)                |
| `/portail/mon-espace`            | [avis-a-chaud-vide](mon-espace-avis-a-chaud-vide-1440.jpg)                    | 1440    | **oui, 52 px**         | 1   | pictogramme ★ (20)                |
| `/portail/mon-espace`            | [avis-a-froid-vide](mon-espace-avis-a-froid-vide-390.jpg)                     | 390     | non                    | 1   | tiret long (1), pictogramme ★ (5) |
| `/portail/mon-espace`            | [avis-a-froid-vide](mon-espace-avis-a-froid-vide-1440.jpg)                    | 1440    | **oui, 52 px**         | 1   | tiret long (1), pictogramme ★ (5) |
| `/portail/mon-espace`            | [positionnement-erreur](mon-espace-positionnement-erreur-390.jpg)             | 390     | non                    | 1   | tiret long (1)                    |
| `/portail/mon-espace`            | [positionnement-erreur](mon-espace-positionnement-erreur-1440.jpg)            | 1440    | **oui, 52 px**         | 1   | tiret long (1)                    |
| `/portail/mon-espace`            | [positionnement-succes](mon-espace-positionnement-succes-390.jpg)             | 390     | non                    | 1   | aucun                             |
| `/portail/mon-espace`            | [positionnement-succes](mon-espace-positionnement-succes-1440.jpg)            | 1440    | **oui, 52 px**         | 1   | aucun                             |
| `/portail/mon-espace`            | [positionnement-vide](mon-espace-positionnement-vide-390.jpg)                 | 390     | non                    | 1   | tiret long (1)                    |
| `/portail/mon-espace`            | [positionnement-vide](mon-espace-positionnement-vide-1440.jpg)                | 1440    | **oui, 52 px**         | 1   | tiret long (1)                    |
| `/portail/mon-espace`            | [sans-connexion](mon-espace-sans-connexion-390.jpg)                           | 390     | non                    | 1   | aucun                             |
| `/portail/mon-espace`            | [sans-connexion](mon-espace-sans-connexion-1440.jpg)                          | 1440    | non                    | 1   | aucun                             |
| `/portail/mon-espace/formations` | [liste](formations-liste-390.jpg)                                             | 390     | non                    | 1   | aucun                             |
| `/portail/mon-espace/formations` | [liste](formations-liste-1440.jpg)                                            | 1440    | **oui, 37 px**         | 1   | aucun                             |
| `/portail/mon-espace/formations` | [vide](formations-vide-390.jpg)                                               | 390     | non                    | 1   | aucun                             |
| `/portail/mon-espace/formations` | [vide](formations-vide-1440.jpg)                                              | 1440    | **oui, 13 px**         | 1   | aucun                             |
| `/portail/mon-espace/documents`  | [liste](documents-liste-390.jpg)                                              | 390     | non                    | 1   | aucun                             |
| `/portail/mon-espace/documents`  | [liste](documents-liste-1440.jpg)                                             | 1440    | **oui, 37 px**         | 1   | aucun                             |
| `/portail/mon-espace/documents`  | [vide](documents-vide-390.jpg)                                                | 390     | non                    | 1   | aucun                             |
| `/portail/mon-espace/documents`  | [vide](documents-vide-1440.jpg)                                               | 1440    | **oui, 13 px**         | 1   | aucun                             |
| `/portail/mon-espace/supports`   | [liste](supports-liste-390.jpg)                                               | 390     | non                    | 1   | aucun                             |
| `/portail/mon-espace/supports`   | [liste](supports-liste-1440.jpg)                                              | 1440    | **oui, 37 px**         | 1   | aucun                             |
| `/portail/mon-espace/supports`   | [rubrique-eteinte](supports-rubrique-eteinte-390.jpg)                         | 390     | non                    | 1   | aucun                             |
| `/portail/mon-espace/supports`   | [rubrique-eteinte](supports-rubrique-eteinte-1440.jpg)                        | 1440    | non                    | 1   | aucun                             |
| `/portail/mon-espace/supports`   | [vide](supports-vide-390.jpg)                                                 | 390     | non                    | 1   | aucun                             |
| `/portail/mon-espace/supports`   | [vide](supports-vide-1440.jpg)                                                | 1440    | **oui, 13 px**         | 1   | aucun                             |
| `/portail/mon-espace/mon-compte` | [adaptation-deja-declaree](mon-compte-adaptation-deja-declaree-390.jpg)       | 390     | non                    | 1   | aucun                             |
| `/portail/mon-espace/mon-compte` | [adaptation-deja-declaree](mon-compte-adaptation-deja-declaree-1440.jpg)      | 1440    | **oui, 5 px**          | 1   | aucun                             |
| `/portail/mon-espace/mon-compte` | [adaptation-erreur](mon-compte-adaptation-erreur-390.jpg)                     | 390     | non                    | 1   | tiret long (1)                    |
| `/portail/mon-espace/mon-compte` | [adaptation-erreur](mon-compte-adaptation-erreur-1440.jpg)                    | 1440    | **oui, 36 px**         | 1   | tiret long (1)                    |
| `/portail/mon-espace/mon-compte` | [adaptation-ouverte](mon-compte-adaptation-ouverte-390.jpg)                   | 390     | non                    | 1   | tiret long (1)                    |
| `/portail/mon-espace/mon-compte` | [adaptation-ouverte](mon-compte-adaptation-ouverte-1440.jpg)                  | 1440    | **oui, 36 px**         | 1   | tiret long (1)                    |
| `/portail/mon-espace/mon-compte` | [adaptation-succes](mon-compte-adaptation-succes-390.jpg)                     | 390     | non                    | 1   | aucun                             |
| `/portail/mon-espace/mon-compte` | [adaptation-succes](mon-compte-adaptation-succes-1440.jpg)                    | 1440    | **oui, 50 px**         | 1   | aucun                             |
| `/portail/mon-espace/mon-compte` | [donnees-demandees](mon-compte-donnees-demandees-390.jpg)                     | 390     | non                    | 1   | aucun                             |
| `/portail/mon-espace/mon-compte` | [donnees-demandees](mon-compte-donnees-demandees-1440.jpg)                    | 1440    | **oui, 50 px**         | 1   | aucun                             |
| `/portail/mon-espace/mon-compte` | [normal](mon-compte-normal-390.jpg)                                           | 390     | non                    | 1   | aucun                             |
| `/portail/mon-espace/mon-compte` | [normal](mon-compte-normal-1440.jpg)                                          | 1440    | **oui, 36 px**         | 1   | aucun                             |

## Rejouer

Passer `portail` à « nouvelle » dans la copie de travail, puis : `source outils/env-local.sh`, migrations Prisma, `next build --webpack --experimental-build-mode compile`, `next start` avec `NODE_OPTIONS=--require outils/reseau-simule.cjs`, `outils/semer.ts` (avec `NODE_OPTIONS=--conditions=react-server`), `outils/tout.sh`. Resemer avant chaque passage : certains liens ne servent qu'une fois.
