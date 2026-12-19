# REPRENDRE : échanges avec les personnes depuis la console (créé le 11/12/2026)

## BLOC DU HAUT (relire avant d'agir ; mis à jour à chaque étape)
**Dernière mise à jour : 13/12/2026 ~15:30 UTC.**

**🟢 POINT 13/12 ~16:25 UTC : alerte Telegram CONFIRMÉE par Will (reçue, sans donnée personnelle) ; demande de test ARCHIVÉE (vérifié) ; #3648 FUSIONNÉE. RESTE : export RGPD (test), SONDE_LIVRAISON_ENABLED (alias Zoho), nettoyage branches, pousser ce REPRENDRE sur GitHub.**
**🟢 POINT 13/12 ~16:10 UTC : ESSAI RÉEL VALIDÉ côté UI** : réponse reçue relevée par le worker (« Reçue : la personne a répondu » sur les 2 envois), fil complet sur la fiche message ET sur la fiche personne (téléphone lisible, état commercial). « Archivé » enregistré sur la demande de test (message « Mise à jour enregistrée », mais le menu affichait encore « En cours » : à revérifier dans la liste). RESTE : alerte Telegram (à voir sur le téléphone de Will), export RGPD (gdpr-export) de williamsjullin@gmail.com, SONDE_LIVRAISON_ENABLED (alias Zoho), #3648, nettoyage branches, pousser ce REPRENDRE sur GitHub.
**🟢 POINT 13/12 ~15:50 UTC : ESSAI RÉEL EN COURS (prod).** Demande de TEST créée par le formulaire public (Essai TEST-INTERNE, williamsjullin@gmail.com, id 16ccd746-410f-455b-a94e-c62cc0c435b0, console `.../contacts/messages/<id>`, À ARCHIVER à la fin). Réponses 1 et 2 envoyées depuis le composeur : OK (aperçu marque, accusé « acceptée par le service d'envoi », arrivées dans le même fil Gmail). INTERRUPTEURS ALLUMÉS (worker) : REPONSES_ENTETES_FIL (15:45) puis CONTACTS_REPONSES_RECUES_ENABLED (15:48). Réponse de test « OK essai » envoyée de Gmail vers contact@axion-ia.com (15:49) : À VÉRIFIER dans la console (fil, alerte Telegram sans donnée perso, fiche personne, export RGPD). Reste allumer SONDE_LIVRAISON_ENABLED (exige l'alias Zoho de la sonde, voir docs/guides-reseau-interrupteurs.md). Ne répondre à AUCUNE vraie personne.
**🟢 POINT 13/12 ~15:30 UTC : TOUT LE CODE EST FUSIONNÉ** (L1a, L1b, L2, L2b, L3a, L3b, L4a, L4b, L4c, L4e, L4e bis #3636, L4f, L5a, L5b, L5b3+L6bis #3637, L5c #3630, L6 #3628, L7 #3606, test #3638). En production : la tête de main déployée à 14:59 UTC (4ae3ae9d) contient tout sauf peut-être #3637 (déploiement suivant à vérifier). Suivi en cours : PR « code/suivi-echanges-tests » (3 tests + registre des traitements), agent a21b5b33b2a3f3db9.
**RESTE** : (1) ESSAI RÉEL par l'UI (Chrome « William sans s », onglet de mon groupe) : répondre à une personne de test, recevoir sa réponse, alerte Telegram, fiche personne, export RGPD, sonde. BLOQUÉ : l'adresse de la console contient un préfixe secret (ADMIN_URL_PREFIX, variable Coolify, pas dans le dépôt) ; /fr/admin = 404. Demander l'URL de la console à Will (ou la lire dans Coolify). (2) Allumer UN PAR UN, après essai réel : CONTACTS_REPONSES_RECUES_ENABLED, REPONSES_ENTETES_FIL, SONDE_LIVRAISON_ENABLED (workflow coolify-drapeau.yml). (3) Nettoyage branches code/l*, code/suivi-*. (4) Fiche d'avancement si Will la demande.
**PIÈGES** : ne JAMAIS fusionner une PR dont la base est périmée sans diff contre main (#3637 aurait défait #3630) ; Prettier 3.9.6 en LF avant « prête » (porte 0) ; une migration à la fois ; PC en manque de mémoire.

**🟢 POINT 13/12 ~10:30 UTC (mode FORFAIT Max, codage Sonnet, une relecture Opus par PR après CI verte).**
FUSIONNÉES : L1a, L2, L4a, L5a, L4f, L4b, L3b, L1b, L4c, #3614, #3605 (L2b), #3609 (L5b), #3607 (L4e sonde, interrupteur éteint), #3611 (L3a couleurs e-mails : fusion auto armée avant relecture, risque faible).
OUVERTES, CI en cours après corrections : #3606 (L7 RGPD : 2e relecture Opus = 2 bloquants corrigés, commit 72d088c22 ; relecture finale + auditeur Opus à faire), #3628 (L6 fiche personne : téléphone déchiffré, commit 779b2fd80 ; relecture finale), #3630 (L5c Telegram + L5b2 ; Prettier corrigé f5993795 ; relecture Opus + auditeur Opus à faire).
RESTE : relire puis `gh pr merge N --squash --auto` ; lots de suivi (boîtes denses : lire Zoho du plus ancien au plus récent ; 4 défauts sonde L4e : lireEntetes hors try, état provisoire avant envoi, boîte indésirables, test d'échec ; L6 : lecture Zoho unique) ; vérifier la mise en ligne (migrations L4a/L5a) ; tests par l'UI de tous les flux ; allumer CONTACTS_REPONSES_RECUES_ENABLED, REPONSES_ENTETES_FIL, SONDE_LIVRAISON_ENABLED SEULEMENT après essai réel ; fiche d'avancement.
PIÈGES : PC en manque de mémoire (un guetteur a été tué) : pas de boucle d'attente en arrière-plan, seulement des `gh` ponctuels ; CRLF de ci.yml (#3627) peut faire échouer poids-du-bundle-garde-vraiment et portee-ne-saute-jamais-du-code jusqu'à la fusion de #3629 : ne pas relancer en boucle ; un seul push groupé par correctif, Prettier avant push ; la fusion auto peut être armée par une autre session par erreur (vérifier `autoMergeRequest`).
ATTENDU DE WILL : rien (idéalement libérer de la mémoire sur le PC).
Sessions à tenir informées : Goulots CI (ci.yml, AGENTS.md), Générateur de contenus (content-gen/**), Apporteurs e-mail #3592 (apporteurs-reseau, changements-de-compte, modeles-emails), Paiements Telegram.

**POINT 13/12 00:00 UTC (reprise « continue en autopilot jusqu'à tout terminer ») : L1a, L2, L4a, L5a FUSIONNÉES (L4a confirmée MERGED). Rang 3 lancé en agents Sonnet de fond (forfait) : L4b (branche code/l4b-webhook-etat-livraison) et L4f (code/l4f-entetes-fil-reponses). Ensuite : L4c, puis relecture Opus de chaque PR après CI verte (L4b/L4f = Opus + auditeur), fusion --squash.**

**POINT 13/12 ~01:30 UTC : PR ouvertes (forfait, agents Sonnet) : #3594 L4b (relecture Opus faite, bloquant corrigé 9be89be5, CI relancée) ; #3593 L4f (relecture Opus faite, bloquant corrigé 3c48aebd, CI relancée) ; #3601 L3b lettre personnelle (CI en cours, relecture Sonnet/Opus à lancer après CI verte) ; L5b en codage (branche code/l5b-releve-reponses-contacts). Fusion --squash dès CI verte (corrections = celles des relecteurs). Ensuite : L4c puis L4d (après fusion de #3594/#3593 : mêmes fichiers), L4e, L5c, L6, L7, L1b, L2b, L3a. Ordre de Will 13/12 : AUTOPILOTE TOTAL, ne jamais s'arrêter, tester via l'UI tous les flux, tous droits (Coolify, GitHub), cloud max, REPRENDRE à jour à la fin. Allumer les interrupteurs seulement après essai réel.**

**POINT 22:45 UTC : #3580 L2 FUSIONNÉE (B1 corrigé). #3583 L5a et #3582 L4a : CI verte (L4a 1 contrôle en attente), fusion auto armée (squash). Reste de L2 : lot L2b (finitions N1-N9, verdict sur origin/verdict/pr-3580-l2). PROCHAIN : après fusion des migrations et mise en ligne (minute 07 UTC) → vérifier que l'envoi de réponse manuelle marche encore (pas de P2022) ; puis RANG 3 : L4b (webhook juste + état honnête + alerte Telegram REPONSE_NON_REMISE), L4c, L4f (worker, interrupteur REPONSES_ENTETES_FIL), puis L4d, L4e, L3b, L5b, L5c, L6, L7, L1b ; L3a à refaire. Mode FORFAIT (agents Sonnet eq-dev-*, relecture Opus). Le PC manque de mémoire : pas d'attente en arrière-plan, relevés légers gh seulement.**

**POINT 00:50 : relectures Opus des migrations : #3582 (L4a) BON, #3583 (L5a) BON (rien de bloquant). Agent Sonnet de FINITIONS lancé (commentaire schéma, tests de migration, retrait du reformatage hors lot de #3583, ligne en double de #3582). Ensuite : CI verte puis `gh pr merge <n> --squash --auto`. ⚠️ AVANT FUSION de #3582 : demander à la session déployeuse (f4) / vérifier que l'auto-déploiement Coolify du WORKER est coupé (sinon worker avant app = erreurs P2022 sur les envois de réponses ~15 min) ; sinon fusionner juste avant la mise en ligne horaire et vérifier `prisma migrate status` dans le conteneur app. L2 #3580 : CI en cours après correction B1.**

**🔁 CHANGEMENT DE MODE (Will, 12/12 « CONTINUE… JE VIENS DE CHANGER DE COMPTE CLAUDE PRO MAX ; je veux que tu continues en utilisant le FORFAIT Claude Pro Max et PAS les crédits API ») : on travaille maintenant sur le FORFAIT (nouveau compte). NE PLUS lancer claude-credit-api.yml. Codage = Sonnet (moi ou agents eq-dev-*), relectures = agents Opus (relecteur-qualite), lecture économe, une relecture Opus par PR. Le garde-fou #3581 (comptes autorisés, défaut A) est FUSIONNÉ : il reste en place, sans effet sur le forfait.**

**ÉTAT 12/12 00:20 : #3579 L1a FUSIONNÉE. #3580 L2 : correction B1 (schéma lien, attribut title) POUSSÉE à la main (commits 9fce9079, fc388a53) + test ; CI à relever, puis fusion ; points non bloquants N1-N9 du verdict (docs/verdicts/pr-3580-l2.md sur origin/verdict/pr-3580-l2) à traiter dans un lot L2b après fusion. #3582 L4a et #3583 L5a (migrations) passées « prêtes » ; relectures Opus lancées en agents de fond (résultats à lire). Ensuite : rang 3 (L4b, L4c, L4f), rang 4, etc. L3a à refaire.**

**⏸ EN PAUSE sur ordre de Will (« mets en pause »). Aucun robot en cours : le robot de correction L2 (run 48858652091) a été ANNULÉ ; à relancer au redémarrage (compte=A). Rien d'autre n'est lancé. Seule la fusion auto de #3581 (garde-fou des comptes) reste armée.**

**ÉTAT 22:40 UTC : PR #3579 (L1a) FUSIONNÉE (relecture BONNE, CI verte). PR #3580 (L2) : relecture = À CORRIGER (lien refusé par le schéma strict, B1) ; robot de correction sur compte A lancé (run 48858652091, même branche) ; ensuite re-vérifier CI puis fusionner. PR #3582 (L4a) et #3583 (L5a) : migrations, brouillons, relecture Opus + auditeur À LANCER (compte A). PR #3581 (garde-fou comptes, défaut A) : fusion auto en attente de la CI. L3a : à refaire en dernier.**

**RÈGLE CRÉDITS (Will 11/12, fer) : TOUT robot de codage ou de relecture = `-f compte=A` (crédits PROMO mensuels, console beeeditions : 0 $ acheté, 172,97 $ promo « Ultra » au 11/12, expire 09/01/2027). JAMAIS B ni C : les crédits PAYÉS (≈10 €) sont gardés pour le pilotage. PIÈGE : `compte=B` retombait sur C (B vide) : mes runs 14:35-17:10 UTC (10 robots) ont tourné sur C ; C n'a plus répondu 200 à 17:29 (probablement épuisé). Garde-fou : PR #3581 (variable de dépôt COMPTES_ROBOT_AUTORISES, défaut A), fusion auto activée. Les 5 autres sessions ont été prévenues (SendMessage).**

**POINT 18:10 UTC : PR #3579 (L1a) et #3580 (L2) passées « prêtes » (la CI refuse les brouillons) : CI en cours (5 contrôles pending). L3a : 2e robot (run 48836748357) a affiché succès MAIS n'a poussé AUCUNE branche code/l3a… (ses branches listées étaient celles d'autres sessions) : lot à refaire ou à reporter, faible priorité. Rang 2 lancé sur compte A : L4a (code/l4a-migration-livraison-reponses) et L5a (code/l5a-migration-reponses-recues), runs 48843463669 et 48843479956.**

**RANG 1 : L1a = PR #3579 (brouillon), L2 = PR #3580 (brouillon) : à suivre (CI verte, puis relecture Opus ; L2 = Opus sécurité). L3a : 1er robot ÉCHOUÉ (n'a rien poussé, run 48819787079) ; RELANCÉ sur compte C (run 48836748357), branche code/l3a-couleurs-emails-charte.**

**ÉTAT : CONCEPTION FINIE, CODAGE RANG 1 LANCÉ.** Plan final = `docs/plans/ECHANGES-CONSOLE-PLAN-FINAL-2026-12-11.md` (branche `plan/echanges-console-synthese-2026-12-11`, PR #3578 en brouillon, docs seulement) + critique `...CRITIQUE-2026-12-11.md`. 17 lots (L1a, L2, L3a rang 1 ; L4a/L5a migrations rang 2 ; L4b/c/f rang 3 ; L4d/e, L3b rang 4 ; L5b rang 5 ; L5c rang 6 ; L6, L7 rang 7 ; L1b rang 8).
**Robots Sonnet de codage lancés (run 48819757371, 48819772046, 48819787079 ; branches code/l1a-pastille-prospect-client, code/l2-composeur-sans-markdown, code/l3a-couleurs-emails-charte)** : à relever ; pousser la PR de chacun (corps dans .pr/<branche>.md) ; relecture Opus après CI verte (L2 = Opus sécurité).
**DÉCISION DE WILL (11/12, « OUI OK ») : garder le texte ENTIER des réponses reçues, chiffré, revue à 3 ans, aucune suppression auto (§ 4 du plan final). Ne plus redemander. L5/L7 débloqués.**
**Prochaine commande** : gh run list -R will383842/axion-ia --workflow claude-credit-api.yml -L 5 ; puis gh pr create --head <branche> pour chaque lot fini.

**Objectif (demande de Will)** : dans la console Axion-IA.com, répondre aux personnes qui écrivent par le site, garder TOUT l'historique, recevoir leurs réponses (fil complet), modèle d'e-mail de marque, message Telegram (sans donnée personnelle) à chaque réponse reçue, tous les échanges sur la fiche de la personne, composeur SANS le mot « markdown », personne = prospect puis client selon nos conditions habituelles (plus de bouton « Convertir en client »). NOUVEAU (11/12) : s'assurer que la personne REÇOIT bien la réponse (suivi de livraison, rebonds, erreurs visibles).

**Mode** : crédits API au maximum, forfait au strict minimum (décision de Will du 11/12). Tout passe par le workflow `claude-credit-api.yml` (dépôt will383842/axion-ia), jamais d'agent de codage dans la session.

**Cas vivant** : Mme Annie Claude Richon a écrit par le FORMULAIRE du site (Will l'a confirmé : pas par Zoho, directement dans la console). Chemin = formulaire de contact unifié, table `Submission`.

**Fait**
- 6 robots Opus lancés le 11/12 à ~14 h 35 UTC. Les 5 spécialistes ont fini (succès) ; notes poussées sur des branches `notes/...-2026-12-11` (fichiers `docs/plans/notes-echanges/NOTE-*.md`) :
  - `notes/richon-2026-12-11` : enquête (chemins d'arrivée, marche à suivre, script lecture seule par empreinte)
  - `notes/flux-email-2026-12-11` : chaîne e-mail / Zoho
  - `notes/donnees-rgpd-2026-12-11` : données, migration, RGPD
  - `notes/ui-telegram-2026-12-11` : composeur, fil, Telegram, maquette HTML
  - `notes/prospect-client-2026-12-11` : règles prospect → client
- Copies locales des notes : `C:\Users\willi\AppData\Local\Temp\claude\s\844726182210\scratchpad\NOTE-*.md`.
- Robot du PLAN GLOBAL : TERMINÉ (succès, 14:48 UTC), branche `plan/echanges-console-2026-12-11`, fichier docs/plans/ECHANGES-CONSOLE-2026-12-11.md.
- Robot de SYNTHÈSE + CRITIQUE + volet LIVRAISON (Opus, run 48807263969, lancé ~14:55 UTC), branche `plan/echanges-console-synthese-2026-12-11` : EN COURS. Livrables : ...PLAN-FINAL..., ...CRITIQUE..., .pr/plan-echanges-console-synthese-2026-12-11.md.

**Constats clés (preuves dans les notes)**
1. La réponse de la personne ne revient PAS dans la console aujourd'hui : Reply-To = contact@axion-ia.com ; le relevé Zoho (15 min) ne garde que les apporteurs invités et les candidats. À étendre aux messages de contact.
2. Le relevé ne garde que 300 caractères chiffrés : « fil complet » = décision RGPD + migration additive (relecture Opus + auditeur).
3. « Convertir en client » (SubmissionDetailContent.tsx:242-258) crée en fait un PROSPECT ; la règle « client au devis signé » existe déjà (dossier-client/devis-signe-fait-client.ts). Proposition : statut calculé Prospect / Devis envoyé / Client / Ancien client / Perdu, sans migration ; retirer le bouton.
4. Telegram actuel du formulaire envoie nom, e-mail, téléphone, message entier (décision du 15/10) : la NOUVELLE alerte « réponse reçue » doit être sans donnée personnelle, ne pas copier ce gabarit.
5. Rattachement par adresse exacte : une réponse depuis une autre adresse n'est pas rattachée.
6. Piège contrat app/worker : un nouveau gabarit d'e-mail doit être connu du worker AVANT l'app.
7. Ne pas répondre à la fois depuis Zoho et la console : seul l'envoi console est historisé.

**Reste à faire (dans l'ordre)**
1. Attendre la fin du robot de synthèse (run 48807263969) ; lire le plan final et la critique.
2. (fait, lancé) Robot de SYNTHÈSE + CRITIQUE (Opus) : fusionne plan + 5 notes, ajoute le volet « la personne reçoit bien la réponse » (suivi de livraison, rebonds ZeptoMail, état « échec » visible, renvoi, test de bout en bout vers une boîte de test), liste ce qui manque.
3. Ouvrir la PR du plan (docs seulement).
4. Lots de codage Sonnet (API) : lot 1 composeur sans markdown + statut prospect/client ; lot 2 relevé des réponses + fil (migration, Opus + auditeur) ; lot 3 Telegram ; lot 4 fiche personne ; lot 5 livraison garantie.
5. Une relecture Opus par PR après CI verte ; migration/données : auditeur en plus. Tests UI réels. Mise en ligne. Compte rendu à Will.

**Décisions de Will (ne pas redemander)**
- « Utilise les crédits API au maximum et au strict minimum le forfait » (11/12).
- « Équipe d'agents IA hiérarchisée » pour un plan parfait (11/12).
- Tout chercher en profondeur pour Mme Richon (11/12) ; elle est venue par le formulaire du site.
- « S'assurer qu'ils reçoivent bien la réponse et qu'il n'y a pas de problèmes » (11/12).

**Décision RGPD à prendre par Will** (à poser clairement, une fois, par le plan) : garder le corps COMPLET des réponses (chiffré) plutôt que 300 caractères. Recommandation à fournir par le robot.

**Pièges / règles**
- Le PC manque de mémoire (< 1 Go) : un garde-fou refuse les commandes lourdes ; rester sur des appels gh légers, une commande à la fois.
- `git show origin/main:chemin` : préfixer `MSYS_NO_PATHCONV=1` sous Git Bash. La branche locale d'axionia est en retard de 727 commits : ne rien y modifier, lire `origin/main`.
- Ne pas écrire l'adresse ni le message de Mme Richon dans le dépôt (public).
- Ne pas lancer de migration ni d'allumage sans relecture Opus + auditeur.

**Attendu de Will** : rien pour l'instant.

## Journal
- 11/12 14:35 UTC : plan global lancé (run 48803957052).
- 11/12 14:38 UTC : 5 spécialistes lancés (runs 48804499450, 48804514278, 48804528596, 48804543741, 48804558307).
- 11/12 14:47 UTC : 5 spécialistes terminés avec succès, notes sur GitHub.
- 11/12 14:55 UTC : synthèse + critique + livraison lancés (run 48807263969).
- 11/12 15:58 UTC : synthèse terminée (succès) ; PR #3578 ouverte (brouillon).
- 11/12 ~16:05 UTC : rang 1 lancé en Sonnet (L1a, L2, L3a).
- 11/12 : Will répond OUI OK au texte entier chiffré des réponses reçues.
- 11/12 17:28 UTC : L1a et L2 livrés, PR #3579 et #3580 ouvertes en brouillon ; L3a échoué puis relancé (run 48836748357).
- 11/12 18:10 UTC : L3a faux succès (rien poussé). Rang 2 (migrations L4a, L5a) lancé en Sonnet ; relecture Opus + auditeur obligatoire.
- 11/12 ~19:30 UTC : audit crédits : 10 runs sur C (payé ?), 3 sur A ; correctif #3581 ; sessions prévenues. Reviews L1a/L2 lancées sur compte B->C avant le correctif.
- 11/12 22:40 UTC : #3579 fusionnée ; #3580 à corriger (robot lancé) ; #3582 #3583 ouvertes ; #3581 durcie (défaut A, bascule filtrée).
- 11/12 ~22:45 UTC : PAUSE demandée par Will ; run 48858652091 annulé.
- 12/12 ~00:20 : Will passe au FORFAIT (nouveau compte Max) ; arrêt des robots API ; B1 de L2 corrigé ; relectures Opus des migrations lancées.
- 12/12 ~00:50 : verdicts BON sur #3582 et #3583 ; finitions déléguées (agent Sonnet) ; point déploiement noté.
- 12/12 22:45 UTC : L2 fusionnée ; fusion auto armée sur #3582 et #3583.
