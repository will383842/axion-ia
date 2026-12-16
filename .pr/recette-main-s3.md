# Recette par l'interface — origin/main (pages collaborateurs + espace apporteur)

- Base testée : `origin/main` (2026-12-16, code de `e56d5468` pour le premier passage ; `main` a avancé depuis, aucun écart relevé sur les écrans testés). Branche : `verdict/recette-main-s3`. Aucun correctif de code, aucune PR.
- Méthode : Playwright (Chromium réel), 390 px et 1280 px ; Postgres 16 + pgvector et Redis locaux, migrations appliquées, données FICTIVES (`@exemple.invalid`), aucun appel à la production, aucun e-mail réel (aucun SMTP, aucun worker d'e-mails, aucun worker de textes, aucune clé de modèle IA).
- Dépôt public : aucune donnée réelle, aucun secret, aucun montant.
- Deuxième passage : le conteneur du premier avait été réinitialisé, l'environnement a été reconstruit à l'identique.

## Rappel de l'outillage (écart constaté)

L'outillage `bout-en-bout.spec.ts` suppose un formulaire « Ma page » d'un seul tenant ; le produit est maintenant un parcours en 10 étapes (une visible à la fois, « Suivant »). Onze essais de l'ancien fichier échouent donc sur `#q-prenom` « not visible » : c'est l'OUTIL qui est en retard, pas le produit. Un remplissage pas à pas a été écrit (`recette-s3-outils.ts`, `recette-s3.spec.ts`), non commité.

## Résultats

| Scénario                                                                             | Largeur     | Attendu                               | Obtenu                                                                                                                                                                                                                                                                         | Verdict   |
| ------------------------------------------------------------------------------------ | ----------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| Environnement local                                                                  | —           | Postgres + Redis + migrations + app   | Reconstruit (pgvector installé), 428 migrations, `pnpm dev`                                                                                                                                                                                                                    | BON       |
| 4a Parcours « Ma page » : remplir, préparer, « C'est bon pour moi » (collaboratrice) | 1280        | Page prête, envoi, statut `a_valider` | Page prête, envoi accepté, `a_valider`                                                                                                                                                                                                                                         | BON       |
| 4b Même parcours (collaborateur)                                                     | 390         | Idem, sans défilement horizontal      | Envoi accepté, `a_valider`. La page défile latéralement : 277 à 725 px de trop (cf. défaut D1)                                                                                                                                                                                 | DÉFAUT D1 |
| 3a Console : examen IA indisponible                                                  | 390 et 1280 | Message qui dit quoi faire            | « Valider et mettre en ligne » refusé : « La relecture automatique n'a pas rendu « prête » pour cette version de la page. » Bloc : « Examen non rendu : tâche non lancée. … Relancer l'examen. Seul le dirigeant peut mettre en ligne une page que la relecture déconseille. » | DÉFAUT D2 |
| 3b Console : photo validée puis mise en ligne (examen éteint en local)               | 390 et 1280 | Statut `publie`                       | Les deux fiches passent à `publie` au clic. Avant : « Photo validée. », puis, sur le 1er clic de la passe précédente, « La fiche a changé depuis l'affichage : rechargez la page. » (le message dit quoi faire)                                                                | BON       |

## Défauts

- **D1 — « Ma page » à 390 px : la page défile latéralement.** Mesuré `scrollWidth − innerWidth` = 277 à 299 px dès l'étape 1 après quelques réponses, 725 px à l'étape finale. Cause : les libellés `sr-only` « (remplie) » des pastilles d'étapes sont en position absolue ; le `<nav>` à `overflow-x-auto` n'est pas `relative`, donc ils sortent de son cadre et élargissent le document. Fichier probable : `src/app/apporteur/dossier/[id]/[jeton]/ma-page/AssistantEtapes.tsx` (nav l.192-195 : ajouter `relative`). Gravité : moyenne (le visiteur peut faire glisser la page à vide).
- **D2 — Examen indisponible : les messages ne disent pas quoi faire.** Le refus dit seulement que la relecture « n'a pas rendu prête » ; le bloc dit « tâche non lancée » (jargon) et « Seul le dirigeant peut… » sans dire que faire (attendre ? relancer ? qui prévenir ?). Le bouton « Relancer l'examen » est là mais n'est pas relié au message de refus. Fichiers probables : `src/server/equipe/examen/refus.ts` (MESSAGE_EXAMEN_NON_PRETE), `src/components/admin/collaborateurs/ExamenPage.tsx` (l.232-233, 262). Remarque : ici l'examen n'a pas pu tourner parce qu'aucun worker de textes ni aucune clé de modèle n'existent dans le bac à sable ; le cas « modèle en panne avec worker » n'a pas été joué.

## Scénario 1 — pages publiques (fiche, liste, région, département, carte de France)

Deux fiches publiées (Camille à Lyon, ville affichée ; Paul en Gironde, département seulement). Chaque page : statut HTTP, titre, débordement horizontal, présence des personnes.

| Page                                    | Largeur     | Attendu                             | Obtenu                                                                                                                        | Verdict |
| --------------------------------------- | ----------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------- |
| Fiche Camille `/fr/equipe/camille-lyon` | 390 et 1280 | 200, « à Lyon », pas de débordement | 200, « Camille, collaboratrice Axion-IA.com à Lyon », débordement 0                                                           | BON     |
| Fiche Paul `/fr/equipe/paul-gironde`    | 390 et 1280 | 200, département seulement          | 200, « … dans la Gironde » ; « Bordeaux » absent à 390 px (voir note)                                                         | BON     |
| Liste `/fr/equipe` et hub par type      | 390 et 1280 | Les deux personnes                  | Les deux présentes, débordement 0                                                                                             | BON     |
| Région Auvergne-Rhône-Alpes             | 390 et 1280 | 200, Camille listée, Paul absent    | 200, Camille présente, Paul absent                                                                                            | BON     |
| Département 69                          | 390 et 1280 | 200, Camille                        | 200, « Collaborateurs Axion-IA.com dans le Rhône », Camille présente                                                          | BON     |
| Ville Lyon                              | 390 et 1280 | 200                                 | 200 (« Paul » repéré = « Halles Paul Bocuse », faux positif)                                                                  | BON     |
| Carte de France `/fr/implantations`     | 390 et 1280 | 200, pas de débordement             | 200, débordement 0 ; les prénoms ne figurent pas dans le texte de la page (la carte affiche des points, non vérifiés un à un) | BON     |

Note : à 1280 px le texte de la fiche de Paul contient « Bordeaux » alors que la ville n'est pas cochée (à 390 px non). Il faut vérifier si ce mot vient d'un bloc générique de la page (ville voisine, carte) ou de la ville de la personne : à contrôler, non classé défaut faute de preuve.

## Scénario 2 — formulaire « Écrire à Camille » (`/fr/equipe/camille-lyon/contact`)

Parcours : nom, entreprise, e-mail, message, case de consentement, « Envoyer à Axion-IA.com ».

| Étape                                        | Largeur     | Attendu                                                        | Obtenu                                                                                                                                                                            | Verdict |
| -------------------------------------------- | ----------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Clic souris réel sur la case de consentement | 390 et 1280 | Case cochée                                                    | Cochée (case de 20 × 20 px)                                                                                                                                                       | BON     |
| Clic sur le libellé                          | 390 et 1280 | Bascule la case                                                | Décochée → cochée                                                                                                                                                                 | BON     |
| Envoi                                        | 390 et 1280 | Écran « C'est envoyé, merci »                                  | « C'est envoyé, merci. Axion-IA.com a bien reçu votre message et vous répond. » + « Ce qui se passe ensuite »                                                                     | BON     |
| Enregistrement en base                       | 390 et 1280 | 1 `submissions` + 1 `team_member_demandes` rattachée à Camille | Deux lignes `submissions` (statut `new`, source `equipe:camille-lyon`) et deux `team_member_demandes` (issue `en_cours`, `informe = non_envoye_interrupteur`, aucun e-mail parti) | BON     |

**Case de consentement du premier passage : ce n'est PAS un défaut pour un visiteur, c'est l'outil.** La case est une case native non contrôlée (`FormulaireEcrireA.tsx` l.262-286) : un vrai clic de souris (sur la case, puis sur le libellé) change son état, à 390 comme à 1280 px. Le défaut du premier passage venait de l'automatisation (clic avant hydratation / sélecteur), pas du site.

Remarque mineure (non classée défaut) : à 390 px la case ne fait que 20 × 20 px, sous la cible tactile de 44 px ; le libellé, lui, est cliquable et suffit.

(Suite : retrait de la page, imprimés — à compléter.)
