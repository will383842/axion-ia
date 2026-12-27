# Recette finale 2027 : portail, espaces à lien et pages de ville

27/12/2026, sur `origin/main` au commit **`6face82c752f9f3e28ae16cd489c7a3ea42f14d9`** (il contient les PR 5333 et 5335). Site compilé en local en mode production, base et Redis locaux, personnes inventées, aucun envoi. Clés allumées dans la copie de travail seulement : `portail`, `prestation-ville`, `equipe-hub`, `equipe-williams`.

544 captures : tous les états ci-dessous aux largeurs 320, 390, 768 et 1440 px. Chaque capture a été regardée, sur planche ; les plus longues (devis à formules, « À faire », fiches équipe) l'ont été en réduction ou sur leur partie haute.

## Verdict par page

| Page | États vus | Verdict |
| --- | --- | --- |
| A. `portail/acces-invalide` | page, lien invalide, expiré, désactivé | CONFORME |
| A. `portail/demander-acces` | vide, sans adresse, adresse mal écrite, envoyée | CONFORME |
| A. `portail/emarger/[token]` | à signer, cadre, tracé, nom tapé, erreur, signée, tout signé, closes, expiré, désactivé, invalide | À CORRIGER (R5, R9) |
| A. `portail/enquete/[token]` | vide, remplie, note manquante, remerciement, déjà répondu, lien invalide | À CORRIGER (R5, R10) |
| A. `portail/mon-espace` | à jour, à faire (1 et 2), positionnement, avis à chaud et à froid, erreurs, envois, accès expiré | À CORRIGER (R5) |
| A. `mon-espace/documents` | avec données, vide | CONFORME |
| A. `mon-espace/formations` | avec données, vide | CONFORME |
| A. `mon-espace/supports` | avec données, vide | CONFORME |
| A. `mon-espace/mon-compte` | normal, formulaire, erreur, succès, déjà déclaré, demandes RGPD | À CORRIGER (R4, R5) |
| A. `portail/presence/[token]` | question, oui, déjà répondu, trop d'essais, commencée, sortie, invalide, expiré | CONFORME |
| A. `portail/signer/[token]` | devis, devis à formules, convention, erreurs, succès, déjà signé, 10 écrans de refus | À CORRIGER (R5, R6) |
| B. `espace-ressources/connexion` | vide, sans adresse, adresse mal écrite, lien refusé, envoyé | À CORRIGER (R7) |
| B. `mes-ressources` | avec ressources, vide, non connecté | À CORRIGER (R7, R8) |
| B. `verifier-attestation/[token]` | valide, copie, annulée, remplacée, introuvable | À CORRIGER (R7) |
| C. `questionnaire/[id]/[jeton]` | accueil, question, relecture, reprise, erreur, hors ligne, merci, déjà envoyé, invalide | À CORRIGER (R3, R11) |
| C. `questionnaire/rappels/[id]/[jeton]` | question, erreur, fait, essai | À CORRIGER (R11, cadrage de l'image) ; lien invalide NON VU |
| D. `audit/par-ville` | Lyon, Saint-James, Saint-Pantaléon-de-Larche | À CORRIGER (R12, R13) |
| D. `formations/par-ville` | les trois mêmes | À CORRIGER (R12, R13) |
| D. `implementation/par-ville` | les trois mêmes | À CORRIGER (R12, R13) |
| D. `sites-web-augmentes/par-ville` | Lyon, Fougères, Brive-la-Gaillarde (voir « Non vu ») | À CORRIGER (R12, R13) |
| D. `un-a-un/par-ville` | Lyon, Saint-James, Saint-Pantaléon-de-Larche | **À CORRIGER (R1)**, R12, R13 |
| E. `equipe/[slug]/apercu` | lien valide (deux fiches), invalide, expiré, sans jeton | **À CORRIGER (R2)**, R14 |

Aucun défaut bloquant : toutes les pages s'ouvrent et tous les parcours joués aboutissent.

## Défauts gênants

**R1. Le « : » reste seul en début de ligne dans le titre des pages coaching.** « Coaching IA à Saint-Pantaléon-de-Larche / : une journée à deux ». La PR 5333 a corrigé les deux autres titres, pas celui-ci.
- Preuve : `preuves/ville-coaching-deux-points-seul.jpg`, `ville-un-a-un-saint-james-768`, `ville-un-a-un-saint-pantaleon-de-larche-390`.
- Mesuré aussi sur cinq autres villes et huit largeurs : Annecy (6 largeurs sur 8), Boulogne-Billancourt (4), La Mézière (2) ; rien à Lyon, Paris ni Saint-Étienne.
- Les quatre autres prestations n'ont ce défaut dans aucun titre mesuré.
- Cause : `src/components/prestation-ville-2027/contenu.ts:148`, espace ordinaire dans `" : une journée…"`.
- Correctif : `"\u00a0: une journée à deux, sur vos vraies tâches"`.

**R2. Fiche équipe : le mot « Tous » est coupé.** Dans « En bref », on lit « ous les secte » sur ordinateur.
- Preuve : `preuves/equipe-tous-coupe-1440.jpg`, `equipe-apercu-valide-lui-1440`. À 320 px, « Tous » est rogné de 7 px de chaque côté.
- La fiche « Camille » (deux cases) est moins touchée : la petite image de droite est rognée à 1440 px.
- Cause : `src/components/equipe/RepereCollaborateur.tsx:52` met un mot dans une case faite pour un nombre ; `src/components/equipe/fiche-v4-css.ts:11`, `.nums dd`, taille de 4,5 à 10 rem.
- Correctif : une taille plus petite quand la valeur est un mot, et l'unité dessous.
- Le même composant sert à la fiche publique : à vérifier en ligne.

**R3. Questionnaire client à 320 px : mots coupés et étiquette recouverte.** « Suivan / t », « Accue / il », « confident / iel ». La pastille « Enregistré » recouvre « Questionnaire » à 320, 360 et 375 px (42, 21 et 6 px).
- Preuve : `preuves/telephone-320-mots-coupes.jpg`, `questionnaire-question-320`, `questionnaire-relecture-320`.
- Cause : `overflow-wrap:anywhere` hérité de `public/refonte/pages/espaces-connectes.css` (`.esp`) ; boutons `QuestionnaireEnLigne.tsx:141-142` ; pastille `QuestionnaireEnLigne.tsx:233`.
- Correctif : `white-space:nowrap` et retrait plus petit sur ces boutons sous 360 px ; masquer l'étiquette « Questionnaire » pendant l'affichage de la pastille.
- Cette clé est déjà à « nouvelle » dans `main`.

**R4. « Mon compte » : « Transmett / re » et « Annul / er ».** À 320 et 360 px.
- Preuve : `mon-compte-adaptation-ouverte-320`. L'exemple du champ est aussi coupé en bas.
- Cause : même règle que R3 ; `src/components/portail/DeclarationBesoinAdaptationForm.tsx:189-204`.
- Correctif : `flex-wrap` sur la rangée et `white-space:nowrap` sur les boutons.

**R5. Messages d'erreur non reliés aux champs.** Ils sont annoncés (`role="alert"`), mais aucun champ ne porte `aria-invalid` ni `aria-describedby`, et le message est loin du champ : « Indiquez votre satisfaction globale » s'affiche en bas d'un long formulaire.
- Preuve : `mon-espace-avis-a-chaud-erreur-390`, `emarger-erreur-nom-different-390`.
- Fichiers, dans `src/components/portail/` : `SatisfactionV2PortailForm.tsx:278`, `SatisfactionPortailForm.tsx:139`, `PositionnementPortailForm.tsx:445`, `DeclarationBesoinAdaptationForm.tsx:184`, `EmargementForm.tsx:261`, `EnqueteEntrepriseForm.tsx:158`, `PieceSignatureForm.tsx:1059`.
- Correctif : un `id` sur le message, les deux attributs sur le champ fautif, et le focus sur ce champ.

**R6. Code de signature : message faux après un échec d'envoi (D6, toujours là).** Le second clic répond « Un code vient de vous être envoyé » alors que rien n'est parti.
- Preuve : `signer-devis-a-formules-erreur-code-390` puis `signer-devis-a-formules-code-second-clic-390`.
- Cause : `src/server/qualiopi/devis/code-signature-devis.ts`, le code est enregistré avant l'envoi (l. 139) et compte dans le délai.
- Correctif : la PR 5296, ouverte, porte ce sujet. Je ne l'ai pas testée.

**R7. Deux en-têtes empilés et pied commercial sur l'espace ressources et la vérification d'attestation.** Le menu public et « Réserver un appel » restent, avec deux logos sur l'espace ressources. La maquette n'a que l'en-tête privé. C'est l'équivalent de D8, corrigé sur le portail seulement.
- Preuve : `ressources-connexion-390`, `mes-ressources-connecte-1440`, `verifier-valide-390`.
- Cause : `public/refonte/nav-2027.css:2014-2030`, règle limitée à `data-page="portail"`.
- Correctif : étendre la règle à ces deux pages. **À décider par Will**, ces pages étant déjà allumées.

**R8. « Mes ressources » : ni « Quitter », ni accès à « Mes documents » au téléphone.** La maquette montre l'icône de sortie.
- Preuve : `mes-ressources-connecte-390`.
- Cause : `src/components/espace-ressources/v2027/Chassis.tsx:91` (menu masqué au téléphone). L'absence de « Quitter » est expliquée dans le rapport de la PR 5335 : cette page s'ouvre avec la session de la console.
- Correctif : décider d'abord quelle session ouvre cette page.

## Détails

- **R9. Mentions de l'émargement** : tirets longs (« dynamique de tracé — pression… ») et « garantit l'intégrité ». `src/server/qualiopi/emargement/mentions.ts:83` et `:88`. Texte juridique versionné : à décider par Will.
- **R10. Ponctuation seule à la ligne** : « déjà été renseignée, merci / ! » (`enquete-erreur-deja-repondu-ailleurs-390`) ; l'astérisque de « votre entreprise est… » seul à 320 px (`enquete-vide-320`).
- **R11. Illustration rognée à 768 px** : le carnet et la cloche perdent leur haut (`questionnaire-accueil-768`, `rappels-question-768`). Cause : hauteur fixe de 176 px, `questionnaire-client.css:46`, et de 196 px, `questionnaire-rappels.css:16`.
- **R12. Pages de ville, téléphone et tablette** : la barre fixe « Réserver un appel » recouvre la dernière ligne du pied, même tout en bas (`preuves/ville-pied-sous-la-barre-390.jpg`), et une bande vide de 88 px sépare la page du pied. Cause : la réserve est posée sur `.pv-pg` (`prestation-ville.css:14`), donc avant le pied. Correctif : la mettre après le pied.
- **R13. Ponctuation seule dans les textes des pages de ville** (pas dans les titres) : « services divers / : 22 485 » à 390 px (`src/components/prestation-ville-2027/donnees.ts:68`) ; « En bref » à 320 et 768 px (`contenu.ts`, champ `enBref`) ; « à Lyon / ? » à 320 px. Correctif : espace insécable.
- **R14. Fiche équipe** : « La transformation » écrit par-dessus « Transformer l'entreprise » à 320 et 360 px (`preuves/telephone-320-mots-coupes.jpg`, `ServicesEtDirection.tsx:52`). La section « Écrire à Thomas » n'a aucun bouton dans l'aperçu : `apercu/page.tsx` ne transmet pas `contactPage`, contrairement à la fiche publique. Texte de 11,5 px dans le cachet rond, décoratif.
- **R15. Deux liens « Aller au contenu » à la suite** au clavier, dont un non habillé (`preuves/double-lien-aller-au-contenu.jpg`).
- **R16. « Nous écrire. » dans le pied des espaces privés** : 21 px de haut. Un second lien « Nous écrire » de 44 px est juste dessous sur la plupart des pages. « Lire » (conditions générales) fait 26 px de large sur 44 de haut.
- **R17. Tiret long dans un titre du catalogue** : « IA pour bien commencer — journée complète » (`ressources-documents-390`).

## Défauts D1 à D14 du rapport initial

| N° | État | Constat |
| --- | --- | --- |
| D1 en-tête qui déborde | Disparu | 0 px sur les 5 pages connectées, de 1024 à 1600 px |
| D2 marges écrasées | Disparu | vu aux quatre largeurs |
| D3 ancien habillage émargement et signature | Disparu | carte, illustration, boutons orange brique |
| D4 « Accès impossible » sans bouton | Disparu | « Recevoir un nouveau lien » |
| D5 formation finie « En cours » | Disparu | « Terminée », et la carte montre la formation en cours |
| D6 message faux après échec d'envoi | **Toujours là** | voir R6 |
| D7 textes interdits | **En partie** | restent les mentions de l'émargement (R9) ; mentions repliées de la signature non relues |
| D8 deux en-têtes | Disparu sur le portail | reste sur les pages voisines (R7) |
| D9 « Une chose vous attend » après envoi | Disparu | « C'est envoyé. Vous êtes à jour. » |
| D10 cartes collées au téléphone | Disparu | |
| D11 tableau du devis | Disparu | « QTÉ » et « € » d'un seul tenant |
| D12 supports sur 7 lignes | Disparu à 390 px | 4 à 5 lignes à 320 px |
| D13 icônes décentrées | Disparu | écart mesuré 0 px |
| D14 petites cibles, textes de 12 px | Disparu pour l'essentiel | reste R16 |

## Mesures communes

- Débordement horizontal : 0 sur tous les écrans. Un seul H1 par écran. Aucune image cassée.
- axe-core (WCAG A et AA) : aucune faute, étiquettes de champs comprises. Il laisse « indécis » les textes sur dégradé ; un second calcul, sur les pixels à 390 et 1440 px, n'a signalé que des faux positifs (texte sous une barre fixe, bulle du navigateur, éléments masqués).
- Focus : contour visible sur les éléments parcourus à la touche Tab (45 au plus par écran, états sans manipulation).
- Console : aucune erreur, hors réponses 404 voulues.
- `noindex` : présent sur toutes les pages personnelles. Les pages de ville testées sont en `noindex, follow`, Lyon comprise.
- Polices et couleurs : Manrope et italique d'accent, cases cochées orange brique, aucun bouton bleu.
- Bandeau cookies : absent du portail ; refusé avant capture sur les pages publiques.

## Non vu, ou vu autrement

- `questionnaire/rappels` avec un lien invalide : oublié dans la liste des captures.
- `sites-web-augmentes` pour une petite ville : l'adresse redirige vers la grande ville voisine (Saint-James vers Fougères, Saint-Pantaléon-de-Larche vers Brive). Les captures portent le nom demandé mais montrent la ville d'arrivée.
- Aucune maquette trouvée pour l'aperçu d'une fiche équipe : seule existe celle de la page du fondateur. Jugé sur la charte.
- Aperçu équipe : fiches avec avatar seulement, pas de vraie photo. Le lien « valide » a été signé pour 6 h au lieu de 10 min, le temps des captures. La page nomme le fondateur et montre sa photo : contenu public du site, seul vrai nom des captures.
- Pièces non semées : convention tripartite, procuration, contrat-cadre. La convention simple sert d'exemple.
- E-mails, PDF téléchargés, vrai téléphone, lecteur d'écran, panne de base : non testés.
- La signature tracée et le code ont été joués avec un stockage simulé et un code posé en base locale.
- Dans les captures de ville, le pied apparaît en aplat sombre : il n'est dessiné qu'une fois à l'écran. Contrôlé à part sur la page audit de Lyon.
- Les barres fixes apparaissent au milieu des captures pleine page : c'est un effet de la prise de vue.

## Contenu de la branche

`captures/` : `page-etat-largeur.jpg`. `preuves/` : gros plans. `outils/` : semis, captures et mesures.
