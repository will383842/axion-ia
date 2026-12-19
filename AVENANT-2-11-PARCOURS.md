# Tâche : parcours d'acceptation de l'avenant n° 2 (contrat 2.11), éteint

Deux PR en BROUILLON, aucune fusion, aucun interrupteur allumé, aucun envoi. Les textes sont VALIDÉS : ne changer AUCUN caractère de `TEXTE_AVENANT_2_11`, de `CONTRAT_V2_11_MARKDOWN`, des libellés `CASES_AVENANT_2_11` ni des textes 2.8. Un problème de texte se signale dans le verdict.

Commence par lire en entier : `src/features/apporteurs-reseau/avenant/*.ts`, `contrat-v2-11.ts`, `interrupteur-reservation-suffit.ts`, `regles-dossier.ts`, `src/app/apporteur/dossier/[id]/[jeton]/avenant/*`, `src/components/admin/apporteurs/fiche/BlocAvenant.tsx` et `ProposerAvenantATous.tsx`. Écris d'abord un plan court dans le verdict, puis code.

## PR 1 : migration seule
Branche `claude/avenants-index-en-cours`, depuis `origin/main`. Titre : « feat(db): plusieurs avenants enregistrés par apporteur ».
Aujourd'hui l'index unique partiel `apporteur_avenants_une_active_uniq` couvre `propose`, `accepte`, `enregistre` : un apporteur dont l'avenant n° 1 est enregistré ne peut pas recevoir le n° 2. Nouvelle règle : une seule ligne EN COURS (`propose`, `accepte`) par apporteur, et une seule ligne `enregistre` par apporteur ET par version cible. Créer les nouveaux index AVANT de retirer l'ancien. `rollback.sql`, commentaire du schéma à jour, test de migration sur le modèle de `tests/unit/ci/apporteurs-avenants-migration-additive.spec.ts`, et toute garde de CI des migrations satisfaite. Le code actuel doit se comporter exactement pareil avec le nouvel index (l'expliquer). Aucune donnée modifiée. Dire clairement dans la PR : « PR à migration : fusion seulement sur ordre, une migration à la fois ».

## PR 2 : parcours
Branche `claude/avenant-2-11-parcours`, depuis `origin/claude/contrat-2-11-corrections` (y fusionner la branche de la PR 1). Titre : « feat(apporteurs): parcours de l'avenant n° 2, éteint ».
1. Tout est derrière `contrat2_11Actif()`. Éteint : HTML, requêtes, e-mails et console STRICTEMENT identiques à aujourd'hui (tests qui le prouvent).
2. Ne PAS changer `VERSION_AVENANT_CIBLE` en dur : une fonction rend la cible d'un apporteur. Version en vigueur = celle du dernier avenant ENREGISTRÉ (date d'effet atteinte), sinon la version signée. En vigueur 2.6 : avenant n° 1 (2.8) comme aujourd'hui. En vigueur 2.8 ou 2.9 (y compris signé 2.6 puis passé en 2.8 par l'avenant n° 1) et interrupteur allumé : avenant n° 2. En vigueur 2.11 : rien. La `versionDepart` écrite est la version EN VIGUEUR.
3. `avenantActif` et ses appelants (console, fiche, espace, documents, accueil, espace V10) : avec deux lignes, l'accueil montre celle en cours, les documents listent TOUTES les pièces enregistrées ; jamais la première ligne trouvée au hasard. Ne pas modifier l'apparence de l'espace V10, seulement la ligne lue.
4. Remplissage par `remplirTexteAvenant2_11`, empreintes de l'avenant et du contrat écrites comme pour 2.8 et vérifiées à l'acceptation (refus clair si elles ne correspondent plus).
5. Acceptation : les quatre cases de `CASES_AVENANT_2_11`, trois obligatoires, la quatrième (page et photo) FACULTATIVE, jamais cochée d'avance, refusable sans conséquence sur l'avenant. Chaque case, son libellé exact et sa valeur vont dans `preuve` (comme 2.8 : IP hachée, navigateur). Contrôle refait côté serveur. Double clic et deux onglets sans double effet.
6. Écran simple pour un débutant : d'abord le résumé de `resume-changements.ts` (y compris ce qui est moins favorable), ensuite le texte complet, puis les cases, un seul bouton principal, résultat visible après le clic, refus possible sans conséquence sur le contrat en cours. Lisible à 360 px, clavier et lecteur d'écran, aucun mot technique. Respecter le plafond de poids de la page.
7. Pièces : l'avenant accepté et le contrat 2.11 remis et téléchargeables ; noms de fichiers distincts de ceux du n° 1 ; aucune pièce du n° 1 écrasée.
8. Effet : `regles-dossier.ts` et la validation au rendez-vous RÉSERVÉ doivent reconnaître un avenant 2.11 enregistré, et seulement pour les rendez-vous réservés après sa date d'effet (article 3). Prouver par un test que le taux, la part de parrainage et la grille lus sont ceux que le texte annonce, et que les commissions déjà nées ne changent pas.
9. Console : même bloc que le n° 1 ; ne propose le n° 2 qu'aux apporteurs éligibles ; « Proposer à tous » ne mélange jamais les deux avenants ; enregistrement et e-mails avec le bon numéro et la bonne version. Aucun envoi sans clic.
10. Nouveau signataire : tant que l'interrupteur est éteint, contrat actuel inchangé. Allumé : dire dans le verdict ce qui se passe pour une première signature, sans l'activer si ce n'est pas déjà prévu par le code.

Ne pas toucher à `avenant-page/**`, `avenant-appel/**`, `src/server/equipe/**` ni aux modèles d'e-mails partagés au-delà du strict nécessaire (autre branche en cours : `claude/appel-avenant`).

Tests : unitaires, composant, Postgres réel pour les index, l'acceptation concurrente et le passage 2.6 → 2.8 → 2.11. Puis typage, ESLint, Prettier, gardes `tests/unit/ci`. Pousse à chaque étape.

Verdict : branche `verdict/avenant-2-11-parcours`, `VERDICT.md` : têtes des deux PR, plan, tests réellement lancés, ce qui n'est pas testé, ordre de mise en service, écarts.
Fin des commits : « Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com> ».
