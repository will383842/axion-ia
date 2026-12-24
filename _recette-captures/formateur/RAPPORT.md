# Recette à l'écran : espace formateur, questionnaires, annuler / reporter un rendez-vous

24/12/2026, sur `origin/main` au commit `835997424` (la branche part de `39af410ad`, arrivé entre-temps : il ne touche que le pilotage SEO). **126 captures** (63 états, en PC 1440 × 900 et en mobile 390 × 844 tactile).

## En bref

- Toutes les pages demandées s'ouvrent, avec le gabarit 2027. Aucun débordement horizontal, aucune image cassée, un seul titre H1 visible partout, codes HTTP conformes. Aucune erreur de console, sauf le 404 lui-même sur les pages d'erreur voulues.
- **Un défaut grave** : le formateur qui contresigne lit le texte du stagiaire (« J'atteste avoir suivi… »). Voir D1.
- **Trois défauts gênants** : « Choisir un autre créneau » peut laisser deux rendez-vous (D2) ; le cadre de signature s'ouvre hors de l'écran sur téléphone (D3) ; les horaires sont presque cachés sur téléphone (D4).
- Le reste est de la finition (D5 à D19).

## Comment ç'a été fait

Site compilé en mode production (`next build --webpack --experimental-build-mode compile`, puis `next start`), PostgreSQL 16 et Redis locaux, migrations du dépôt appliquées, données inventées (`example.test`). Calendly est **simulé** (`outils/reseau-simule.cjs`) : le serveur refuse tout autre appel extérieur, et le navigateur de recette bloque tout hôte autre que `localhost`. Aucun e-mail, aucune production.

Les envois visibles (accepter une mission, envoyer le questionnaire, annuler, déplacer) n'ont écrit que dans la base locale. Les compteurs de limite de débit du Redis local étaient vidés pendant les captures, car toutes venaient de la même adresse.

Une réserve : pendant la compilation, l'outil Sentry du dépôt a annoncé l'envoi de sa télémétrie d'outillage (réglage par défaut de `next.config.ts`). Je ne sais pas si cet envoi a abouti.

Pour rejouer : `outils/env-local.sh`, `outils/semer.ts`, `outils/tout.sh`.

## Défauts, du plus grave au plus léger

### Grave

**D1. Contresignature : le formateur voit le texte du stagiaire.** Captures `session-03-contresignature`.
L'écran affiche « J'atteste avoir **suivi** l'après-midi… » et « justifier de **votre assiduité** », alors que la case à cocher dit « J'atteste avoir animé ». Le serveur, lui, enregistre la version `cs-v1`, celle d'un autre texte que la personne n'a donc pas lu. Le bon texte est déjà fourni par le serveur (`mentionsContresignature`), mais il n'est pas affiché.

- Code : `src/components/espace-formateur/EmargementGroupe.tsx:563` (`demiJournee.mentions.map`). Version enregistrée : `src/server/qualiopi/emargement/contresignature-service.ts:373` et `:416`.
- Correctif : `demiJournee.mentionsContresignature.map(…)` à la ligne 563, plus un test qui rend le composant (le test existant `feuille-groupe-sert-le-bon-texte.spec.ts` porte sur la lecture serveur).
- À décider par Will : que faire des contresignatures déjà recueillies avec ce texte. Je n'ai pas regardé la production, donc je ne sais pas s'il y en a.

### Gênant

**D2. « Vous préférez le déplacer ? Choisir un autre créneau » ouvre une nouvelle réservation.** Captures `annuler-01`, `02`, `03`, `05`.
Pour un rendez-vous client, le lien mène à `/fr/appel` (vérifié) : la personne réserve un second créneau et l'ancien reste pris.

- Code : `src/app/[locale]/appel/annuler/page.tsx:166` (le lien de report n'est fabriqué que pour les parcours privés ; le commentaire dit que c'est voulu pour un client).
- Correctif proposé, à valider : fabriquer le lien `reschedule` pour tous dès que `rdv.startTime` existe.

**D3. Sur téléphone, « Faire signer » ouvre le cadre de signature hors de l'écran.** Capture `session-02-signature-stagiaire__mobile`.
Le cadre « Passez l'appareil à… » s'ouvre sous toutes les demi-journées : son titre est à 1 372 px pour un écran de 844 px. Rien ne défile, on croit que le bouton ne marche pas.

- Code : `src/components/espace-formateur/EmargementGroupe.tsx:271` (ouverture) et `:305` (cadre).
- Correctif : ouvrir le cadre sous la ligne du stagiaire, ou faire défiler et porter le focus sur son titre.

**D4. Déplacer un rendez-vous sur téléphone : les horaires sont presque invisibles.** Captures `reporter-01-choisir__mobile`, `reporter-04-creneau-pris__mobile`.
Le calendrier est enfermé dans une boîte de 620 px qui défile à l'intérieur (532 px visibles sur 1 110 px). Seuls 23 px du premier horaire dépassent en bas.

- Code : `src/app/[locale]/appel/reporter/page.tsx:320` (`height={620}`) et `src/components/booking/CalendlySlotPicker.tsx:277`.
- Correctif : hauteur libre sous 768 px, hauteur fixe seulement en PC.

### Finition

**D5. Mot coupé : « En visioconférenc / e ».** Captures `reporter-01`, `04`, `05` mobile. Code : `public/refonte/pages/appel-jeton.css:627` (`overflow-wrap: anywhere`). Correctif : `overflow-wrap: normal` et un texte plus petit ou « En visio » sur cette carte.

**D6. L'après-midi passe avant le matin dans l'émargement.** Captures `session-01` à `04`. C'est un tri alphabétique (`apres_midi` avant `matin`), et c'est l'après-midi qui s'ouvre par défaut. Code : `src/server/qualiopi/emargement/feuille-groupe.ts:252`. Correctif : trier par date, puis matin, après-midi, journée.

**D7. Champs trop étroits dans le suivi : le texte est coupé** (« Rédiger les dev », « Chaque semain ») alors qu'il reste de la place à droite. Captures `seance-01`, `seance-03`, `seance-06`, PC et mobile. Code : `src/components/espace-formateur/SeanceEditor.tsx:139` (`w-32`). Correctif : grille de colonnes souples (`flex-1`, pleine largeur sur téléphone).

**D8. « Salle Salle de réunion ».** Captures `mission-*`. Le mot « Salle » est ajouté même si le nom de la salle commence déjà par lui. Code : `src/server/qualiopi/lieu/format-lieu.ts:142`. Correctif : ne pas l'ajouter dans ce cas.

**D9. Délai dépassé : messages contradictoires.** Capture `mission-05`. On lit « Vous êtes libre d'accepter ou de refuser » alors que ce n'est plus possible, puis « La session a été libérée… Nous ne l'avons peut-être pas encore fait. » Code : `src/app/[locale]/espace-formateur/mission/[token]/_v2027/Mission.tsx:185` et `:222`. Correctif : masquer la première phrase quand le délai est dépassé et écrire « La session peut être confiée à quelqu'un d'autre. »

**D10. Rendez-vous sur place : phrase et bouton se contredisent.** Capture `reporter-06`. « Il ne se déplace pas depuis cette page », puis un gros bouton « Choisir un autre créneau ». Code : `src/components/booking/ReportSurPlace.tsx:27` et `:35`. Correctif : « Déplacer depuis notre agenda en ligne ».

**D11. Dates et nombres non français dans le suivi** : « 2026-12-21 », « ≈ 0.8 h/sem », « 1.5 h/sem ». Captures `seance-02`, `04`, `05`. Code : `SeanceEditor.tsx:706`, `:443`, `:867`. Correctif : « 21 décembre 2026 », « 0,8 ».

**D12. Ancien habillage resté dans les blocs d'action.** L'éditeur de suivi, l'émargement et la réponse à une mission gardent des boutons presque carrés d'environ 44 px et des champs à petits angles. La charte (§ 9) demande des pilules de 56 px et des champs à angles de 18 px. Code : `SeanceEditor.tsx`, `EmargementGroupe.tsx`, `MissionReponseForm.tsx`, `EmargementDemandeContresignature.tsx`. Correctif : règles dans `public/refonte/pages/formateur-commun.css`, sans toucher à la logique.

**D13. Coupures malheureuses sur « rendez-vous » et les boutons.** « Ce rendez- / vous est annulé » (`reporter-07`, PC et mobile) ; « Prendre un nouveau rendez- / vous » (`reporter-07`, `reporter-11`, `annuler-10`, mobile) ; « Me connecter à mon / espace » (`mission-07`, `08`, mobile). Code : `src/app/[locale]/appel/_v2027/EcransReporter.tsx` et `EcransAnnuler.tsx`. Correctif : `<span class="nw">rendez-vous</span>`, et un libellé plus court (« Nouveau rendez-vous »).

**D14. Fausse adresse coupée dans l'illustration** des liens refusés, mobile. Captures `annuler-07` à `09`, `reporter-08` à `10`. Code : `src/app/[locale]/appel/_v2027/visuels-jeton.tsx:167`. Correctif : adresse plus courte (« axion-ia.com/… »).

**D15. Fiche formation : informations répétées et trous.** Dates, lieu, effectif et rôle sont écrits deux ou trois fois (bandeau, tuiles, phrase « en tant que… »). La grille laisse des cases vides à droite. À distance, le titre reste « Pour arriver et entrer ». Captures `session-01`, `04`, `05`. Code : `src/app/[locale]/espace-formateur/sessions/[id]/_v2027/Formation.tsx:217` et `public/refonte/pages/formateur-formation.css:406`. Correctif : retirer des tuiles ce que dit déjà le bandeau ; « Pour se connecter » à distance.

**D16. Proposition chiffrée : mêmes informations deux fois** (billet, puis tableau), ce qui repousse « J'accepte » très bas sur téléphone. Le bouton « Répondre à la proposition » du haut compense en partie. Capture `mission-01__mobile`. Code : `Mission.tsx`. Correctif : ne garder dans le tableau que honoraires, déplacement et date limite.

**D17. Petites cibles et petits textes.** Jours du calendrier : 40 × 40 px en mobile, 34 × 40 px en PC, sous les 44 px. Jours de la semaine en 10 px. Code : `CalendlySlotPicker.tsx:382` et `:347`. En PC, les liens légaux du pied font 32 px de haut.

**D18. Petites fautes d'affichage.**

- « cette demi-journée attend… vous **les** avez **animées** » : accord faux au singulier (`EmargementDemandeContresignature.tsx:47`).
- « pourquoi / ? » : le point d'interrogation passe seul à la ligne, espace insécable manquante (`mission-copy.ts:50`).
- « Comptes rendus » en haut, « Comptes-rendus » dans l'onglet (`SeanceEditor.tsx:83`).
- « 18:00 » sur la mission, « 10 h 00 » sur les rendez-vous (`PropositionSixLignes.tsx:12`).
- Chaque demi-journée affiche l'horaire du jour entier, « 09:00–17:00 » (`feuille-groupe.ts`, variable `horaires`).

**D19. Message d'erreur rose sur les rappels**, alors qu'il est pêche et brique sur les autres pages. Captures `rappels-03`, `04`. Code : `public/refonte/pages/questionnaire-rappels.css:82`. Correctif : reprendre les couleurs de `AlerteJeton`.

## Mots interdits

- **« start-up »** : présent dans le pied de page commun, « © 2026 AXION IA SAS, start-up française » (`src/components/nav/v2027/FooterV2027.tsx:257`). La charte (§ 2) demande au contraire « start-up française ». **Les deux consignes se contredisent : à trancher par Will.**
- **« garanti »** : « garantit l'intégrité de ce qui est signé », dans la mention légale de signature (`src/server/qualiopi/emargement/mentions.ts:82`). Ce n'est pas une promesse commerciale. Changer ce texte impose de changer sa version.
- « AXION IA SAS » est la raison sociale, permise par la charte : non compté.
- Aucun autre mot de la liste. La recherche porte sur le texte affiché par le site avec mes données fictives, pas sur les textes que saisira l'équipe.

## Ce qui n'est PAS un défaut

- Sur les captures pleine page en mobile, la barre d'onglets et le bouton « Envoyer mes réponses » semblent posés au milieu du texte : ce sont des barres collées au bas de l'écran.
- « mm/dd/yyyy » dans le champ de date vient du navigateur de test, réglé en anglais.
- La mention « Essai : rien n'a été enregistré » (`rappels-02`) est voulue : j'ai utilisé le mode essai.

## Mesures

Cible : la plus petite zone à toucher, largeur × hauteur en px, hors liens au fil d'une phrase et lien d'évitement masqué. « (pied) » : dans le pied de page commun. Sans JavaScript, le questionnaire contient un second H1, masqué. En mobile, le mot « start-up » du pied n'est pas toujours relevé (le bas de page n'est rendu qu'en approchant) : le pied est pourtant le même partout.

| Page          | État (capture)                                                                       | Largeur | HTTP | Débord. px | H1 visibles | Images cassées | Console     | Plus petite cible                            | Mots interdits  |
| ------------- | ------------------------------------------------------------------------------------ | ------- | ---- | ---------- | ----------- | -------------- | ----------- | -------------------------------------------- | --------------- |
| mission       | [01-normal](mission-01-normal__pc.jpg)                                               | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| mission       | [01-normal](mission-01-normal__mobile.jpg)                                           | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | aucun           |
| mission       | [02-refus-ouvert](mission-02-refus-ouvert__pc.jpg)                                   | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| mission       | [02-refus-ouvert](mission-02-refus-ouvert__mobile.jpg)                               | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | aucun           |
| mission       | [03-salarie-motif-demande](mission-03-salarie-motif-demande__pc.jpg)                 | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| mission       | [03-salarie-motif-demande](mission-03-salarie-motif-demande__mobile.jpg)             | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| mission       | [04-salarie-motif-ouvert](mission-04-salarie-motif-ouvert__pc.jpg)                   | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| mission       | [04-salarie-motif-ouvert](mission-04-salarie-motif-ouvert__mobile.jpg)               | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| mission       | [05-delai-depasse](mission-05-delai-depasse__pc.jpg)                                 | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| mission       | [05-delai-depasse](mission-05-delai-depasse__mobile.jpg)                             | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | aucun           |
| mission       | [06-deja-refusee](mission-06-deja-refusee__pc.jpg)                                   | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| mission       | [06-deja-refusee](mission-06-deja-refusee__mobile.jpg)                               | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| mission       | [07-lien-expire](mission-07-lien-expire__pc.jpg)                                     | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| mission       | [07-lien-expire](mission-07-lien-expire__mobile.jpg)                                 | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| mission       | [08-lien-invalide](mission-08-lien-invalide__pc.jpg)                                 | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| mission       | [08-lien-invalide](mission-08-lien-invalide__mobile.jpg)                             | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| mission       | [09-acceptee](mission-09-acceptee__pc.jpg)                                           | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| mission       | [09-acceptee](mission-09-acceptee__mobile.jpg)                                       | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| session       | [01-en-cours](session-01-en-cours__pc.jpg)                                           | 1440    | 200  | 0          | 1           | 0              | 0           | 143×22 a « » (pied)                          | aucun           |
| session       | [01-en-cours](session-01-en-cours__mobile.jpg)                                       | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | aucun           |
| session       | [02-signature-stagiaire](session-02-signature-stagiaire__pc.jpg)                     | 1440    | 200  | 0          | 1           | 0              | 0           | 143×22 a « » (pied)                          | garanti (texte) |
| session       | [02-signature-stagiaire](session-02-signature-stagiaire__mobile.jpg)                 | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | garanti (texte) |
| session       | [03-contresignature](session-03-contresignature__pc.jpg)                             | 1440    | 200  | 0          | 1           | 0              | 0           | 143×22 a « » (pied)                          | garanti (texte) |
| session       | [03-contresignature](session-03-contresignature__mobile.jpg)                         | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | garanti (texte) |
| session       | [04-a-venir-mission-en-attente](session-04-a-venir-mission-en-attente__pc.jpg)       | 1440    | 200  | 0          | 1           | 0              | 0           | 143×22 a « » (pied)                          | aucun           |
| session       | [04-a-venir-mission-en-attente](session-04-a-venir-mission-en-attente__mobile.jpg)   | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | aucun           |
| session       | [05-a-distance-sans-participant](session-05-a-distance-sans-participant__pc.jpg)     | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| session       | [05-a-distance-sans-participant](session-05-a-distance-sans-participant__mobile.jpg) | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| session       | [06-formation-d-un-autre](session-06-formation-d-un-autre__pc.jpg)                   | 1440    | 404  | 0          | 1           | 0              | 404 attendu | 28×32 a « CGV » (pied)                       | start-up (pied) |
| session       | [06-formation-d-un-autre](session-06-formation-d-un-autre__mobile.jpg)               | 390     | 404  | 0          | 1           | 0              | 404 attendu | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| session       | [07-sans-connexion](session-07-sans-connexion__pc.jpg)                               | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| session       | [07-sans-connexion](session-07-sans-connexion__mobile.jpg)                           | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| seance        | [01-complet-cartographie](seance-01-complet-cartographie__pc.jpg)                    | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| seance        | [01-complet-cartographie](seance-01-complet-cartographie__mobile.jpg)                | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | aucun           |
| seance        | [02-optimisations](seance-02-optimisations__pc.jpg)                                  | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| seance        | [02-optimisations](seance-02-optimisations__mobile.jpg)                              | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | aucun           |
| seance        | [03-plan](seance-03-plan__pc.jpg)                                                    | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| seance        | [03-plan](seance-03-plan__mobile.jpg)                                                | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| seance        | [04-comptes-rendus](seance-04-comptes-rendus__pc.jpg)                                | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| seance        | [04-comptes-rendus](seance-04-comptes-rendus__mobile.jpg)                            | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| seance        | [05-journal](seance-05-journal__pc.jpg)                                              | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| seance        | [05-journal](seance-05-journal__mobile.jpg)                                          | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| seance        | [06-enregistre](seance-06-enregistre__pc.jpg)                                        | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| seance        | [06-enregistre](seance-06-enregistre__mobile.jpg)                                    | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | aucun           |
| seance        | [07-vide](seance-07-vide__pc.jpg)                                                    | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| seance        | [07-vide](seance-07-vide__mobile.jpg)                                                | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| seance        | [08-seance-d-un-autre](seance-08-seance-d-un-autre__pc.jpg)                          | 1440    | 404  | 0          | 1           | 0              | 404 attendu | 28×32 a « CGV » (pied)                       | start-up (pied) |
| seance        | [08-seance-d-un-autre](seance-08-seance-d-un-autre__mobile.jpg)                      | 390     | 404  | 0          | 1           | 0              | 404 attendu | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| questionnaire | [01-accueil](questionnaire-01-accueil__pc.jpg)                                       | 1440    | 200  | 0          | 1           | 0              | 0           | 300×60 button « Commencer »                  | aucun           |
| questionnaire | [01-accueil](questionnaire-01-accueil__mobile.jpg)                                   | 390     | 200  | 0          | 1           | 0              | 0           | 358×60 button « Commencer »                  | aucun           |
| questionnaire | [02-question-vide](questionnaire-02-question-vide__pc.jpg)                           | 1440    | 200  | 0          | 1           | 0              | 0           | 175×48 button « Je ne sais pas »             | aucun           |
| questionnaire | [02-question-vide](questionnaire-02-question-vide__mobile.jpg)                       | 390     | 200  | 0          | 1           | 0              | 0           | 175×48 button « Je ne sais pas »             | aucun           |
| questionnaire | [03-question-puces-remplie](questionnaire-03-question-puces-remplie__pc.jpg)         | 1440    | 200  | 0          | 1           | 0              | 0           | 125×48 button « Tableur »                    | aucun           |
| questionnaire | [03-question-puces-remplie](questionnaire-03-question-puces-remplie__mobile.jpg)     | 390     | 200  | 0          | 1           | 0              | 0           | 125×48 button « Tableur »                    | aucun           |
| questionnaire | [04-relecture](questionnaire-04-relecture__pc.jpg)                                   | 1440    | 200  | 0          | 1           | 0              | 0           | 101×48 button « Modifier »                   | aucun           |
| questionnaire | [04-relecture](questionnaire-04-relecture__mobile.jpg)                               | 390     | 200  | 0          | 1           | 0              | 0           | 101×48 button « Modifier »                   | aucun           |
| questionnaire | [05-erreur-aucune-reponse](questionnaire-05-erreur-aucune-reponse__pc.jpg)           | 1440    | 200  | 0          | 1           | 0              | 0           | 101×48 button « Modifier »                   | aucun           |
| questionnaire | [05-erreur-aucune-reponse](questionnaire-05-erreur-aucune-reponse__mobile.jpg)       | 390     | 200  | 0          | 1           | 0              | 0           | 101×48 button « Modifier »                   | aucun           |
| questionnaire | [06-erreur-trop-d-envois](questionnaire-06-erreur-trop-d-envois__pc.jpg)             | 1440    | 200  | 0          | 1           | 0              | 0           | 101×48 button « Modifier »                   | aucun           |
| questionnaire | [06-erreur-trop-d-envois](questionnaire-06-erreur-trop-d-envois__mobile.jpg)         | 390     | 200  | 0          | 1           | 0              | 0           | 101×48 button « Modifier »                   | aucun           |
| questionnaire | [07-merci](questionnaire-07-merci__pc.jpg)                                           | 1440    | 200  | 0          | 1           | 0              | 0           | aucune                                       | aucun           |
| questionnaire | [07-merci](questionnaire-07-merci__mobile.jpg)                                       | 390     | 200  | 0          | 1           | 0              | 0           | aucune                                       | aucun           |
| questionnaire | [08-deja-envoye](questionnaire-08-deja-envoye__pc.jpg)                               | 1440    | 200  | 0          | 1           | 0              | 0           | 300×56 a « Nous écrire »                     | aucun           |
| questionnaire | [08-deja-envoye](questionnaire-08-deja-envoye__mobile.jpg)                           | 390     | 200  | 0          | 1           | 0              | 0           | 358×56 a « Nous écrire »                     | aucun           |
| questionnaire | [09-lien-invalide](questionnaire-09-lien-invalide__pc.jpg)                           | 1440    | 404  | 0          | 1           | 0              | 404 attendu | 300×56 a « Nous écrire »                     | aucun           |
| questionnaire | [09-lien-invalide](questionnaire-09-lien-invalide__mobile.jpg)                       | 390     | 404  | 0          | 1           | 0              | 404 attendu | 358×56 a « Nous écrire »                     | aucun           |
| questionnaire | [10-clos](questionnaire-10-clos__pc.jpg)                                             | 1440    | 404  | 0          | 1           | 0              | 404 attendu | 300×56 a « Nous écrire »                     | aucun           |
| questionnaire | [10-clos](questionnaire-10-clos__mobile.jpg)                                         | 390     | 404  | 0          | 1           | 0              | 404 attendu | 358×56 a « Nous écrire »                     | aucun           |
| questionnaire | [11-sans-javascript](questionnaire-11-sans-javascript__pc.jpg)                       | 1440    | 200  | 0          | 1           | 0              | 0           | 517×52 input « nojs-repondant »              | aucun           |
| questionnaire | [11-sans-javascript](questionnaire-11-sans-javascript__mobile.jpg)                   | 390     | 200  | 0          | 1           | 0              | 0           | 358×52 input « nojs-repondant »              | aucun           |
| rappels       | [01-normal](rappels-01-normal__pc.jpg)                                               | 1440    | 200  | 0          | 1           | 0              | 0           | 320×56 button « Ne plus recevoir de rappel » | aucun           |
| rappels       | [01-normal](rappels-01-normal__mobile.jpg)                                           | 390     | 200  | 0          | 1           | 0              | 0           | 358×56 button « Ne plus recevoir de rappel » | aucun           |
| rappels       | [02-arretes](rappels-02-arretes__pc.jpg)                                             | 1440    | 200  | 0          | 1           | 0              | 0           | aucune                                       | aucun           |
| rappels       | [02-arretes](rappels-02-arretes__mobile.jpg)                                         | 390     | 200  | 0          | 1           | 0              | 0           | aucune                                       | aucun           |
| rappels       | [03-erreur-panne](rappels-03-erreur-panne__pc.jpg)                                   | 1440    | 200  | 0          | 1           | 0              | 0           | 320×56 button « Ne plus recevoir de rappel » | aucun           |
| rappels       | [03-erreur-panne](rappels-03-erreur-panne__mobile.jpg)                               | 390     | 200  | 0          | 1           | 0              | 0           | 358×56 button « Ne plus recevoir de rappel » | aucun           |
| rappels       | [04-erreur-trop](rappels-04-erreur-trop__pc.jpg)                                     | 1440    | 200  | 0          | 1           | 0              | 0           | 320×56 button « Ne plus recevoir de rappel » | aucun           |
| rappels       | [04-erreur-trop](rappels-04-erreur-trop__mobile.jpg)                                 | 390     | 200  | 0          | 1           | 0              | 0           | 358×56 button « Ne plus recevoir de rappel » | aucun           |
| rappels       | [05-lien-invalide](rappels-05-lien-invalide__pc.jpg)                                 | 1440    | 404  | 0          | 1           | 0              | 404 attendu | 300×56 a « Nous écrire »                     | aucun           |
| rappels       | [05-lien-invalide](rappels-05-lien-invalide__mobile.jpg)                             | 390     | 404  | 0          | 1           | 0              | 404 attendu | 358×56 a « Nous écrire »                     | aucun           |
| annuler       | [01-visio](annuler-01-visio__pc.jpg)                                                 | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| annuler       | [01-visio](annuler-01-visio__mobile.jpg)                                             | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| annuler       | [02-telephone](annuler-02-telephone__pc.jpg)                                         | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| annuler       | [02-telephone](annuler-02-telephone__mobile.jpg)                                     | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| annuler       | [03-sur-place](annuler-03-sur-place__pc.jpg)                                         | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| annuler       | [03-sur-place](annuler-03-sur-place__mobile.jpg)                                     | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| annuler       | [04-annule](annuler-04-annule__pc.jpg)                                               | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| annuler       | [04-annule](annuler-04-annule__mobile.jpg)                                           | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| annuler       | [05-agenda-muet](annuler-05-agenda-muet__pc.jpg)                                     | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| annuler       | [05-agenda-muet](annuler-05-agenda-muet__mobile.jpg)                                 | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| annuler       | [06-deja-annule](annuler-06-deja-annule__pc.jpg)                                     | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| annuler       | [06-deja-annule](annuler-06-deja-annule__mobile.jpg)                                 | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| annuler       | [07-lien-expire](annuler-07-lien-expire__pc.jpg)                                     | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| annuler       | [07-lien-expire](annuler-07-lien-expire__mobile.jpg)                                 | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| annuler       | [08-lien-invalide](annuler-08-lien-invalide__pc.jpg)                                 | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| annuler       | [08-lien-invalide](annuler-08-lien-invalide__mobile.jpg)                             | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| annuler       | [09-mauvais-geste](annuler-09-mauvais-geste__pc.jpg)                                 | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| annuler       | [09-mauvais-geste](annuler-09-mauvais-geste__mobile.jpg)                             | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| annuler       | [10-introuvable](annuler-10-introuvable__pc.jpg)                                     | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| annuler       | [10-introuvable](annuler-10-introuvable__mobile.jpg)                                 | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| annuler       | [11-sans-lien](annuler-11-sans-lien__pc.jpg)                                         | 1440    | 404  | 0          | 1           | 0              | 404 attendu | 28×32 a « CGV » (pied)                       | start-up (pied) |
| annuler       | [11-sans-lien](annuler-11-sans-lien__mobile.jpg)                                     | 390     | 404  | 0          | 1           | 0              | 404 attendu | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| reporter      | [01-choisir](reporter-01-choisir__pc.jpg)                                            | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| reporter      | [01-choisir](reporter-01-choisir__mobile.jpg)                                        | 390     | 200  | 0          | 1           | 0              | 0           | 40×40 a « 24 »                               | start-up (pied) |
| reporter      | [02-confirmer](reporter-02-confirmer__pc.jpg)                                        | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| reporter      | [02-confirmer](reporter-02-confirmer__mobile.jpg)                                    | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| reporter      | [03-deplace](reporter-03-deplace__pc.jpg)                                            | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| reporter      | [03-deplace](reporter-03-deplace__mobile.jpg)                                        | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| reporter      | [04-creneau-pris](reporter-04-creneau-pris__pc.jpg)                                  | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| reporter      | [04-creneau-pris](reporter-04-creneau-pris__mobile.jpg)                              | 390     | 200  | 0          | 1           | 0              | 0           | 40×40 a « 24 »                               | start-up (pied) |
| reporter      | [05-calendrier-indisponible](reporter-05-calendrier-indisponible__pc.jpg)            | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| reporter      | [05-calendrier-indisponible](reporter-05-calendrier-indisponible__mobile.jpg)        | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| reporter      | [06-sur-place](reporter-06-sur-place__pc.jpg)                                        | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| reporter      | [06-sur-place](reporter-06-sur-place__mobile.jpg)                                    | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| reporter      | [07-deja-annule](reporter-07-deja-annule__pc.jpg)                                    | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| reporter      | [07-deja-annule](reporter-07-deja-annule__mobile.jpg)                                | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| reporter      | [08-lien-expire](reporter-08-lien-expire__pc.jpg)                                    | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| reporter      | [08-lien-expire](reporter-08-lien-expire__mobile.jpg)                                | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| reporter      | [09-lien-invalide](reporter-09-lien-invalide__pc.jpg)                                | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| reporter      | [09-lien-invalide](reporter-09-lien-invalide__mobile.jpg)                            | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| reporter      | [10-mauvais-geste](reporter-10-mauvais-geste__pc.jpg)                                | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| reporter      | [10-mauvais-geste](reporter-10-mauvais-geste__mobile.jpg)                            | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| reporter      | [11-introuvable](reporter-11-introuvable__pc.jpg)                                    | 1440    | 200  | 0          | 1           | 0              | 0           | 28×32 a « CGV » (pied)                       | start-up (pied) |
| reporter      | [11-introuvable](reporter-11-introuvable__mobile.jpg)                                | 390     | 200  | 0          | 1           | 0              | 0           | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |
| reporter      | [12-sans-lien](reporter-12-sans-lien__pc.jpg)                                        | 1440    | 404  | 0          | 1           | 0              | 404 attendu | 28×32 a « CGV » (pied)                       | start-up (pied) |
| reporter      | [12-sans-lien](reporter-12-sans-lien__mobile.jpg)                                    | 390     | 404  | 0          | 1           | 0              | 404 attendu | 97×44 a « Axion-IA.com, accueil »            | start-up (pied) |

## Ce que je n'ai pas pu voir, et pourquoi

- **Contresignature et signature validées jusqu'au bout** : non cliquées. J'ai vu les formulaires ouverts, pas la confirmation.
- **Refus d'une mission, message après délai** : formulaires remplis, non envoyés. L'état « réponse enregistrée » a été vu avec une mission déjà refusée en base.
- **Fiche formation** : kit imprimé, bilan de fin de formation, évaluation finale, relevé de connexion et dossier clos. Ces blocs demandent des fichiers ou des interrupteurs que je n'ai pas semés.
- **Rappels** : l'arrêt réel n'a pas été joué, seulement le mode essai. Les deux messages d'erreur sont ouverts par leur adresse, pas provoqués.
- **Questionnaire** : messages « aucune réponse » et « trop d'envois » ouverts par leur adresse ; écrans « pas de connexion » et « l'envoi n'a pas abouti » non vus.
- **Vrai Calendly** : simulé. Les jours et horaires affichés sont inventés.
- **Bandeau de cookies** : refusé là où il s'affichait ; il n'apparaît pas sur les pages de rendez-vous ni sur les questionnaires.
- **Réglages de production** : la proposition chiffrée et le refus sans motif dépendent de deux interrupteurs (`formateurs.choix_cartes`, `formateurs.affectation_sure`) que j'ai allumés en local. Je ne connais pas leur état en production.
- **Autres navigateurs** : seul Chromium a été utilisé, pas Safari ni Firefox.
