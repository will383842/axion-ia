# Croisement des interrupteurs (lecture seule)

Tête relue : `origin/main` @ 6b6fe0bbc8. PR ouvertes lues pour information : #4213 (`claude/appel-avant-allumage`), #4223 (`claude/g3b-resultats-envoi`, empile #4213), #4216 et #4220 (2FA : aucun fichier d'interrupteur touché).
Aucun code modifié, aucun test lancé (lecture seule, comme demandé). Verdict : **À CORRIGER avant tout allumage** (points 1 à 4).

## 1. Inventaire (ce que chacun allume)

Deux familles. Les clés `equipe.*` sont des lignes `SiteSetting` (`src/server/equipe/interrupteurs.ts:10-87`), lues avec un cache de 30 s ; clé absente, mal formée ou base muette = éteint. Les variables `APPORTEUR(S)_*` sont des variables d'environnement Coolify, vraies seulement à la valeur exacte « true » (`src/env.ts:161-194`).

Régime des demandes :
- `equipe.contact_page` : bouton « Écrire à {Prénom} » et sous-page `/fr/equipe/<slug>/contact` (`src/app/[locale]/equipe/[slug]/page.tsx:468`). Éteint, la fiche renvoie vers `/contact?depuis=` et `/appel?depuis=`.
- `equipe.informer_collaborateur` : e-mail au collaborateur (#7 ou #17). `enregistrer.ts:191`, `promesse.ts:22`.
- `equipe.fenetre_rappel` : ancien régime (fenêtre de rappel, reprise). `reprise.ts:69`, `alertes-reprise.ts:49`, `actions.ts:84,147`. Libellé : « remplacé par l'offre de priorité ».
- `equipe.garde_demandes` : offre de priorité, e-mails du régime, passes d'échéance (`garde.ts`, `relecture-au-depart.ts:752-756`).
- `equipe.avenant_appel` : proposition et acceptation de l'avenant « option d'appel » (`proposition-appel.ts:133`).
- `equipe.appel_reception` : réception sous le régime appel, naissance des offres (`garde.ts:235`, `emetteurs-appel.ts:376`, `rattrapage-emails-appel.ts:486`).
- `equipe.console_appels` : écrans « À appeler maintenant » et « À relancer », gestes de l'équipe, examen d'appel (`appel-equipe.ts:183`, `gestes-equipe.ts`, `examen-appel.ts`, `demandes-nav-counts.ts:149`).
- `equipe.affectation_forcee` : bouton « Attribuer à un collaborateur » (`affectation-forcee.ts:271`).
- `equipe.relances_entreprise` : relances #15 (J+2 ouvrés) et #16 (J+7 ouvrés) à l'entreprise, au nom d'Axion-IA.com (`relances.ts:1-3,134`).
- `equipe.fenetre_declaration_page`, `equipe.acces_demandes_contact`, `equipe.visio_rattachee`, `equipe.suivi_demande_page` (non branché), `equipe.affectation_auto_page` (non branché).

Variables d'environnement du réseau :
- `APPORTEUR_ESPACE_V10_ENABLED` : nouvel espace pour tous (`interrupteur-espace-v10.ts:13`). Pas de dépendance dans le code.
- `APPORTEURS_CONTACT_AUTO` : site ET worker (`contact-auto.ts:62`, `env.ts:182`).
- `APPORTEURS_EMAIL_REFUS` : site, à allumer APRÈS le worker (`refus-annonce.ts:29`).
- `APPORTEURS_DECLARATION_EMAILS_ENABLED`, `APPORTEURS_LIEN_RESERVATION_ENABLED` (route `/rdv`), `APPORTEUR_MES_COMMISSIONS_ENABLED` et `APPORTEUR_CHALLENGES_PRIMES_ENABLED` (argent), `APPORTEUR_CHANGEMENT_IBAN_ENABLED` (argent).
- `APPORTEURS_PURGE_RGPD` : voir point 5.

Les pages des collaborateurs : la commande d'allumage groupé (`interrupteurs.ts:98-105`) pose `contact_page`, `mini_fiche_carte`, `bloc_regions`, `signalement_moteurs`, `logo_photo`, `llms_collaborateurs`, dans cet ordre.

## 2. Ordre d'allumage sûr (régime des demandes)

1. `avenant_appel` (les avenants se signent, rien ne change pour les clients).
2. `informer_collaborateur`, puis la reprise par Axion-IA.com (point 3), puis `contact_page`.
3. `garde_demandes`.
4. `appel_reception` (jamais avant le 3).
5. `console_appels` (après le 4).
6. `relances_entreprise`, en dernier, après relecture des textes #15/#16.
`affectation_forcee` : pas avant la correction du point 4.
Extinction : ordre inverse. Éteindre ne retire rien de ce qui est déjà posé.
Variables : un worker d'abord, le site ensuite pour `APPORTEURS_EMAIL_REFUS` et `APPORTEURS_CONTACT_AUTO`.

## 3. Constats

1. **BLOQUE ALLUMAGE** : `equipe.appel_reception` allumé sans `equipe.garde_demandes`. `garde.ts:235` (le régime ne lit pas `garde_demandes`), `enregistrer.ts:211-221` et `288-292` (le régime est écrit sur la demande et n'est effacé que dans la branche « garde »), `relecture-au-depart.ts:752-756` (les e-mails du régime sont retenus si `garde_demandes` est éteint). Scénario : l'allumage du seul `appel_reception` fait naître des demandes marquées « appel », masquées dans l'espace, sans e-mail, et les passes de reprise ne les rattrapent pas (`apporteur-crons-worker.ts:573-577`). Correctif : fusionner #4213 (règle unique `receptionAppelEnService`, `reception-en-service.ts`) AVANT tout allumage, puis #4223 (elle l'empile). Reprendre l'ordre de son runbook (`docs/runbooks/allumer-la-reception-appel.md`) : avenant, garde, réception, console. Tant que #4213 n'est pas fusionnée, ne rien allumer dans ce régime.
2. **BLOQUE ALLUMAGE** : `contact_page` est allumé sans `informer_collaborateur` ni reprise. `interrupteurs.ts:98-105` (le groupe d'allumage des pages l'allume seul), `promesse.ts:22`, `enregistrer.ts:118-120` (motif non informé : « Axion-IA.com a la main »). Scénario : le client écrit au collaborateur, qui n'est pas prévenu. Décision du 20/12 : le client ne contacte que le collaborateur, Axion-IA.com reçoit tout en double et reprend la main. Ici personne ne rappelle au nom du collaborateur et la reprise dépend d'un autre interrupteur (point 3). Correctif : ajouter `informer_collaborateur` au groupe d'allumage avant `contact_page`, ou refuser l'allumage de `contact_page` si le circuit d'information est éteint.
3. **BLOQUE ALLUMAGE** : la reprise par Axion-IA.com dépend de l'ancien interrupteur `fenetre_rappel`. `reprise.ts:69` et `alertes-reprise.ts:49` sortent sans rien faire s'il est éteint ; `promesse.ts:22` le exige aussi pour annoncer l'information. Scénario : `informer_collaborateur` allumé avec `fenetre_rappel` éteint et sans régime d'offre : le collaborateur reçoit la demande, aucune échéance n'est posée, Axion-IA.com ne reprend jamais la main. Avec `fenetre_rappel` et `garde_demandes` allumés ensemble, deux horloges coexistent (séparées par `HORS_REGIME_APPEL`, `reprise.ts:65`). Correctif : décider quel régime est le seul en service (le libellé dit que l'ancien est remplacé) et écrire dans le runbook la combinaison autorisée ; faire dépendre `promesse.ts` du régime retenu et non de l'ancien interrupteur.
4. **BLOQUE ALLUMAGE (`affectation_forcee`)** : le geste accepte l'entreprise du collaborateur lui-même avec une simple confirmation (`affectation-forcee.ts:493-500`, en-tête l. 17-21 : « aucun calcul de commission n'est touché ici »). L'avenant dit (`texte-option-appel-modele.ts:57,224-226`) que la propre entreprise n'est pas proposée et n'ouvre droit à aucune commission. Scénario : une attribution confirmée crée une présentation « confirmée » sur le SIREN du collaborateur, qui occupe l'entreprise sans commission possible. Correctif : refuser sans confirmation possible, comme le refus « déjà suivie » ; ajouter un test que la commission n'est pas créée (le calcul exclut déjà le même SIREN : `passage-quotidien.ts:1862,1981,2167,2225,2306`).
5. **BLOQUE ALLUMAGE** : `APPORTEURS_PURGE_RGPD`. `env.ts:186` écrit « ne jamais poser » ; pourtant `purge-rgpd.ts:35-40` allume sur « essai » ou « appliquer » et le mode « appliquer » écrit (`purge-rgpd.ts:139-179`, dont un `deleteMany` sur le contenu des pièces), lancé le 1er du mois par `passage-quotidien.ts:708`. Décision : aucune purge de données de personnes. Scénario : une valeur posée par erreur dans Coolify efface des pièces au passage suivant. Correctif : neutraliser la lecture (toujours « éteint ») ou retirer le mode « appliquer », avec un test d'architecture.
6. **PLUS TARD** : documents contradictoires sur l'extinction de `garde_demandes`. En-tête de `garde.ts:4-9` (les passes d'échéance tournent quand même) contre `docs/rgpd/demandes-garde.md`, dernier paragraphe (elles s'arrêtent, la demande reste masquée), contre `apporteur-crons-worker.ts:576-577` (« sort sans rien lire »). Correctif : relire `passerGardes`, trancher, aligner les trois textes. À confirmer par un test avant d'éteindre en production.
7. **PLUS TARD** : `console_appels` allumé sans `appel_reception` : les gestes s'ouvrent mais aucun e-mail ne part (`messages-gestes-appel.ts:9`). À confirmer après #4213. Correctif : afficher l'état dans l'écran, ou refuser l'allumage.
8. **PLUS TARD** : relances #15/#16. Elles partent au nom d'Axion-IA.com vers l'entreprise (`relances.ts:1-3`) ; l'arrêt tient compte du régime appel (`offreOuOptionOuverte`) mais pas des demandes sans régime. Je n'ai pas lu les textes des gabarits. Correctif : relire avant allumage qu'ils ne portent ni coordonnées, ni lien direct vers Axion-IA.com tant que la page du collaborateur est en cours.
9. **PLUS TARD** : délais de rapport « sous N jours ouvrés » encore en ligne, hors tout interrupteur : `src/app/[locale]/_accueil/contenu.ts:61,89`, `_v2027/Corps.tsx:366`, `_v2027/contenu-2027.ts:64`, `journee-ia/_v2027/contenu-2027.ts:174,256,292`, `journee-ia/_composants/Ruban.tsx:1`, `audit/page.tsx:112,140,146`, `implantations/[region]/[ville]/page.tsx:406,542`, `implantations/_v2027/contenu-2027.ts:39,80`, `cartographie/contenu.ts:65`, `a-propos/_v2027/contenu-2027.ts:147`. Source : `DELAI_RAPPORT_JOURS_OUVRES`. Décision du 20/12 : plus aucun délai de rapport. Correctif : retirer la constante et les phrases, avec un test de garde. Ce n'est pas un interrupteur : c'est déjà visible.
10. **PLUS TARD** : « Grenoble ». La charte (`docs/charte/CHARTE-AXION-IA-COM.md:109`) le permet dans certains cas ; la décision du 20/12 dit jamais. Hors tests, il reste dans l'écran admin du blog (`content-gen/audit-blog/_v2/AuditBlogV2.tsx:42,199`, zone interdite à cette routine). Correctif : aligner la charte sur la décision.
11. **PLUS TARD** : contrat sans SIREN. Le texte du contrat en fait une condition de signature (`contrat-v2.ts:469`). Je n'ai pas retrouvé dans le temps imparti le contrôle côté code à la signature et à la contresignature ; à confirmer par un test (contrat sans SIREN valide : refus).
12. **PLUS TARD** : ordre de fusion des PR. #4223 contient #4213 (mêmes fichiers) : fusionner #4213 d'abord. Mettre #4213 en production avant l'avenant : le runbook interdit le retour arrière (gabarits sans repli) et la règle d'AGENTS.md sur les deux conteneurs s'applique (nouveaux gabarits `apporteur-avenant-appel-enregistre`, `apporteur-examen-appel-non-retenu`).

## 4. Ce qui change déjà, interrupteurs éteints

- Nouvelle lecture unique d'interrupteurs dans la pastille de la console (`demandes-nav-counts.ts:149`) : sans requête de plus tant que `console_appels` est éteint (dit par le libellé).
- `avenant_appel` éteint : la fin demandée et le renvoi de l'exemplaire restent possibles pour un avenant déjà accepté.
- Un avenant « option d'appel » accepté est lu tel quel, interrupteur éteint.
- Les variables `APPORTEURS_*` lues au démarrage du worker et du site : à ne poser qu'après les deux versions en ligne.
- Un `equipe.*` illisible (base muette) est éteint ; il ne casse aucune page.

## 5. Vérifications non faites

Aucun test lancé (lecture seule). Non lus : gabarits e-mail des relances, contrôle du SIREN à la signature, détail des PR #4216 et #4220 (aucun fichier d'interrupteur dans leur liste de fichiers).
