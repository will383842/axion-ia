# Recette à l'écran du portail 2027, troisième passage

27/12/2026, sur `origin/main` au commit `2cc80425`. Le site a été compilé en mode production et regardé dans un navigateur, deux fois : avant et après correction. **592 écrans** mesurés à chaque passage, aux largeurs 320, 360, 390, 1024, 1280 et 1440 px. Passages précédents : branches `captures/recette-portail-2027` et `captures/recette-portail-2027-v2`.

## En bref

- **Sur les 22 défauts, 19 sont corrigés, D7 l'est en grande partie, D6 et D8 restent.** N1 à N5 étaient déjà corrigés sur `main`.
- **Un défaut nouveau, déjà en ligne : dans l'espace ressources, au téléphone, le titre d'un document était écrasé à une lettre par ligne** quand il avait deux liens (« Télécharger » et « Source »). Corrigé dans la PR.
- Après correction : aucun débordement horizontal, un seul H1 par écran, aucune exception JavaScript, aucun texte sous 14 px.
- **D6** est traité par la PR 5296, encore en brouillon. **D8** (en-tête public au-dessus du portail) attend une décision.

## Défaut par défaut

| N°  | Défaut                                               | État                  | Preuve                                                                                                                                                                                            |
| --- | ---------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | En-tête qui déborde sur ordinateur                   | Corrigé               | 0 px de débordement sur 7 vues connectées de 320 à 1920 px, nom très long compris. [Capture](mon-espace-a-jour-avec-formation-1024.jpg)                                                             |
| D2  | Marges des formulaires écrasées                      | Corrigé               | [mon-espace](mon-espace-positionnement-vide-390.jpg), [compte](mon-compte-adaptation-ouverte-390.jpg)                                                                                              |
| D3  | Émargement et signature à l'ancien habillage         | Corrigé               | [émargement](emarger-a-signer-1440.jpg), [signature](signer-devis-vide-1440.jpg), [succès](signer-devis-succes-390.jpg)                                                                            |
| D4  | « Accès impossible » sans bouton                     | Corrigé               | « Recevoir un nouveau lien ». [Capture](mon-espace-acces-expire-390.jpg)                                                                                                                           |
| D5  | Formation finie « En cours », mauvaise carte         | Corrigé               | « Terminée » sur la formation finie, carte sur celle en cours. [Liste](formations-liste-1440.jpg), [carte](mon-espace-a-jour-avec-formation-390.jpg). La PR ajoute l'étiquette verte de la maquette |
| D6  | Code de signature : message faux après un échec      | **Reste**             | Revu à l'écran : [second clic](signer-devis-a-formules-code-second-clic-390.jpg). `code-signature-devis.ts:45`. Voir plus bas                                                                      |
| D7  | Textes interdits                                     | **En grande partie**  | Étoiles ★ et tirets longs des refus : corrigés dans la PR. Voir plus bas                                                                                                                           |
| D8  | Deux en-têtes empilés                                | **Reste, à décider**  | Voir plus bas                                                                                                                                                                                     |
| D9  | « Une chose vous attend » après l'envoi              | Corrigé               | [un envoi](mon-espace-avis-a-chaud-succes-390.jpg), [deux questionnaires](mon-espace-deux-a-faire-un-envoye-390.jpg)                                                                               |
| D10 | Cartes collées au téléphone                          | Corrigé               | 14 px entre les cartes, à 390 px                                                                                                                                                                  |
| D11 | Tableau du devis coupé                               | Corrigé               | En-têtes et montants sur une seule ligne, à 1440 px. [Capture](signer-devis-vide-1440.jpg)                                                                                                         |
| D12 | Description des supports en colonne étroite          | Corrigé               | 262 px de large, 4 lignes au lieu de 7. [Capture](supports-liste-390.jpg)                                                                                                                          |
| D13 | Icônes décentrées                                    | Corrigé               | Écart de 0 px, à 390 et 1440 px                                                                                                                                                                    |
| D14 | Petites cibles au téléphone                          | Corrigé               | 44 px de haut partout dans le contenu, de 320 à 390 px. « Lire » (conditions de vente) fait 26 px de large                                                                                         |
| D15 | Cases cochées en bleu                                | Corrigé               | Orange brique sur les 124 écrans qui montrent des cases ou des ronds                                                                                                                              |
| D16 | Petites fautes de texte                              | Corrigé               | [« 4 demi-journées à signer »](emarger-a-signer-390.jpg), « Document établi par », onglet « Signature de votre document »                                                                         |
| D17 | Boutons grisés sans explication                      | Corrigé               | [enquête](enquete-vide-390.jpg), [aménagement](mon-compte-adaptation-ouverte-390.jpg)                                                                                                              |
| N1  | En-tête qui déborde sur téléphone étroit             | Corrigé sur `main`    | 0 px à 320 et 360 px. [Capture](mon-compte-normal-320.jpg)                                                                                                                                         |
| N2  | Étoiles vides trop pâles                             | Corrigé sur `main`    | Contraste de 3,94 au premier tour ; la PR les remplace ensuite par les cases chiffrées de la maquette                                                                                             |
| N3  | « Valider ma signature » grisé sans explication      | Corrigé sur `main`    | [Capture](emarger-cadre-trace-390.jpg)                                                                                                                                                             |
| N4  | Titre de groupe collé dans « Mes documents »         | Corrigé sur `main`    | [Capture](documents-liste-1440.jpg)                                                                                                                                                                |
| N5  | Cases inertes sans explication                       | Corrigé sur `main`    | [Capture](mon-espace-adaptation-ouverte-390.jpg)                                                                                                                                                   |

### D6 : correctif proposé, non codé ici

La PR 5296 (brouillon) le traite : la seconde réponse parle d'une demande et non d'un envoi, et « Code envoyé à… » disparaît si l'envoi échoue. Je n'ai pas touché à ses fichiers. Deux suites possibles :

1. Ne pas compter dans le délai d'une minute un code dont l'e-mail n'est pas entré dans la file, en le marquant invalide quand l'envoi échoue. La personne pourrait alors réessayer tout de suite. Garder le plafond horaire.
2. La même phrase existe pour le contrat-cadre des formateurs : `formateurs-independants/code-signature-envoi.ts:47`.

### D7 : ce qui reste

- **Mentions versionnées** de l'émargement et de la convention : tirets longs (« tracé — pression, vitesse, inclinaison — ») et « garantit l'intégrité ». Hors de ma mission ; « garantit » est traité par la PR 5296.
- **Nom d'une prestation du catalogue** : « IA pour bien commencer — journée complète », visible dans l'espace ressources. Il vient du catalogue commun, je ne l'ai pas changé.

### D8 : état

| Pages                                                   | En-tête public au-dessus | Pied public en dessous |
| ------------------------------------------------------- | ------------------------ | ---------------------- |
| Portail (toutes les pages)                              | oui                      | non, masqué            |
| Espace ressources, mes ressources, vérifier attestation | oui                      | oui                    |
| Questionnaires et rappels                               | non                      | non                    |

Les maquettes ne montrent ni l'un ni l'autre. L'en-tête public reste collé en haut : sur un écran de 320 × 640, il couvre le haut du cadre de signature quand la page s'y arrête.

## Défauts nouveaux, corrigés dans la PR

1. **Espace ressources au téléphone** : titres écrasés. [Avant](avant/ressources-documents-390.jpg), [après](ressources-documents-390.jpg).
2. **Espace ressources** : la note de version était collée au numéro (« version 3Horaires de l'après-midi… »), à toutes les largeurs. [Avant](avant/ressources-documents-1440.jpg), [après](ressources-documents-1440.jpg).
3. **Verts hors charte** : « Demande enregistrée » et les messages de réussite. [Avant](avant/demander-acces-succes-390.jpg), [après](demander-acces-succes-390.jpg).
4. À 320 px, « Signaler un besoin d'aménagement » était centré sur deux lignes : aligné à gauche.

## Page par page, face à la maquette

L'habillage illustré (bandeau sombre, scènes) va plus loin que les maquettes, partout, et à dessein. « Conforme » veut dire : même contenu, mêmes gestes, même ordre.

| Page                        | Verdict                     | Écarts                                                                                                                                                                    |
| --------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `portail/acces-invalide`    | Conforme, un écart de texte | « il expire au bout de 90 jours » est gardé ; l'inventaire demandait de le retirer, un test l'exige                                                                       |
| `portail/demander-acces`    | Conforme, un écart          | Après l'envoi, pas de bouton « Saisir une autre adresse »                                                                                                                 |
| `mon-espace` (à faire)      | Conforme après la PR        | « (facultatif) » au lieu de « si vous le souhaitez »                                                                                                                      |
| `mon-espace/formations`     | Conforme après la PR        | Aucun                                                                                                                                                                     |
| `mon-espace/documents`      | Conforme                    | Aucun                                                                                                                                                                     |
| `mon-espace/supports`       | Conforme                    | « Ouvrir » au lieu de « Télécharger »                                                                                                                                     |
| `mon-espace/mon-compte`     | Conforme, avec écarts       | Formulaire à ouvrir, choix entre aménagement et handicap, texte RGPD plus long                                                                                            |
| `portail/emarger/[token]`   | **Non conforme**            | Pas d'étiquettes « Signée », « À signer », « Fermée » ; aucune demi-journée ouverte d'avance ; mentions complètes affichées. Composant lié à la preuve, laissé tel quel   |
| `portail/enquete/[token]`   | **En partie**               | Notes en cinq lignes, et non en cinq cases côte à côte ; « (facultatif) »                                                                                                 |
| `portail/presence/[token]`  | Conforme                    | Aucun                                                                                                                                                                     |
| `portail/signer/[token]`    | **En partie**               | Une seule carte au lieu de deux ; signataire affiché et non saisi ; formules, code et mentions absents de la maquette                                                     |
| `espace-ressources`         | Conforme après la PR        | Lien « Source » en plus ; pied public en dessous                                                                                                                          |
| `espace-ressources/connexion` | Conforme, un écart        | Après l'envoi, un message sous le bouton au lieu d'un écran « Votre lien est parti »                                                                                      |
| `mes-ressources`            | Conforme, un écart          | Pas de bouton « Quitter »                                                                                                                                                 |
| `verifier-attestation`      | Conforme                    | Les quatre états sont justes ; pied public en dessous                                                                                                                     |
| `questionnaire`             | Conforme, un écart          | Durée « environ 3 minutes » gardée ; la maquette n'en écrit pas                                                                                                            |
| `questionnaire/rappels`     | Conforme                    | Aucun                                                                                                                                                                     |

Sur téléphone, le portail affiche « Se déconnecter » en toutes lettres et cache l'avatar ; la maquette montre l'avatar et une icône.

## Méthode et limites

- Base PostgreSQL et Redis locales et jetables, personnes inventées (`example.test`). Réseau extérieur coupé côté serveur, compilation comprise. Aucun e-mail, aucun accès à la production.
- La clé `portail` a été passée à « nouvelle » dans la copie de travail seulement.
- **Stockage simulé** pour les signatures tracées ; code de signature posé dans la base locale.
- Les envois définitifs (signature, questionnaire, avis) ne sont joués qu'à 390 et 1440 px.
- L'étoile dessinée de la page **actuelle** a été vue en retirant l'habillage 2027 dans le navigateur, pas dans une compilation avec la clé éteinte.
- Après la dernière compilation, deux réglages de style ont suivi : la hauteur des cases (56 px), revue à l'écran, et le survol des cases limité à la souris, non revu.
- Contrastes : relevés à 390 et 1440 px. Trois signalements restent, tous des erreurs de mesure : un bouton lu pendant l'affichage d'une bulle, et deux textes du questionnaire passés sous la barre collante.
- Non vus : `portail/documents/[token]` (fusionnée pendant ce passage), l'écran d'erreur du questionnaire, « Profil introuvable », les fichiers à télécharger, l'arrêt réel des rappels (l'écran « fait » a été ouvert par son adresse).

## Rejouer

Passer `portail` à « nouvelle » dans la copie de travail, puis : `source outils/env-local.sh`, migrations Prisma (extension pgvector), `next build --webpack --experimental-build-mode compile`, puis `next start` avec `NODE_OPTIONS=--require outils/reseau-simule.cjs`, deux fois : port 3000 tel quel, port 3001 avec `RECETTE_STOCKAGE=1`, des valeurs fictives pour les variables `R2_*` et sans `BULLMQ_DISABLED`. Copier `semer.ts` puis `semer-voisines.ts` dans `scripts/` et les lancer avec `NODE_OPTIONS=--conditions=react-server`. Enfin `outils/tout.sh` (variables `VOISINES` et `AXE_JS`), `outils/resumer.cjs` et `outils/sondes.cjs`. Resemer avant chaque passage.
