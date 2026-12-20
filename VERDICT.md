BON AVEC RÉSERVES — tête relue `55745336f296cd1739aed1493219e0906615cbc1` (branche `claude/appel-avant-allumage`, PR #4213, brouillon). Angle : global.

Rien ne bloque la fusion dans le code. Les sept points de `verdict/relecture-4213-finale` sont traités comme annoncé
par `verdict/corr-4213-finale`, et vérifiés ici. Deux réserves « importantes » : un contrôle ajouté sans aucun test qui
le tienne, et une description de PR qui ne dit pas tout. Le fichier `DECISIONS-WILL-REGLE-APPEL-2026-12-18.md` n'existe
pas sur `consignes/s3` : la règle a été jugée sur le runbook, les commentaires du code et les tests de la branche.

## Bloquant

Aucun.

## Important

1. **`src/features/apporteurs-reseau/avenant-page/acceptation-appel.ts:254-274`** : l'éligibilité relue avec `tx` sous
   le verrou (statut, SIREN, retrait, résiliation) n'est tenue par **aucun test**.
   - Essai fait ici : j'ai retiré localement les trois refus (statut, retrait, résiliation) de la transaction ;
     `avenant-appel-postgres` (18 tests) et les 5 fichiers unitaires de `avenant-page` (87 tests) restent **verts**.
     Remis aussitôt.
   - Scénario non couvert : un retrait ou une résiliation enregistré entre la lecture d'éligibilité (avant le verrou)
     et l'écriture. Une régression future (ex. une inversion de la condition sur `remisLe`) passerait sans bruit.
   - Correctif : un test Postgres qui pose le retrait (puis, dans un second cas, la résiliation en cours) pendant
     que la ligne de l'avenant est verrouillée, sur le modèle du test « A4 · avenant de contrat validé pendant que la
     ligne est verrouillée » ; attendu : refus « non éligible », ligne restée `propose`, aucune notification en file.
     Retirer la garde une fois et voir le test rougir.

2. **Description de la PR #4213** : elle n'a pas été mise à jour par la correction finale.
   - Le point 4 de la relecture précédente devait y être noté (consigne de correction ; le verdict de correction dit
     « à noter dans la description ») : ce n'est pas fait. La phrase « avec eux éteints, le comportement reste celui
     de la branche de départ » est donc incomplète : si `equipe.affectation_forcee` est déjà allumé et que des
     attributions existent, la file de rappel de l'équipe change dès la fusion (`file-rappel.ts:283-292`,
     `etat-rappel.ts:134` : ces demandes passent « attribuée », quel que soit leur régime). C'est voulu, il faut
     l'écrire.
   - Les corrections de la tête (offre réellement posée, éligibilité relue sous verrou, zones d'annonce fixes,
     vérification du worker dans le runbook) n'y figurent pas, et la ligne de fin attendue par les règles du dépôt
     (« 🤖 Generated with … ») manque.
   - Correctif : compléter la description (sans passer la PR en « prête »).

## Mineur

3. **`acceptation-appel.ts:211` et `:294`** : deux heures pour une même acceptation. La preuve (`preuve.accepteAt`)
   et le texte rempli (« date d'acceptation ») portent le `maintenant` pris AVANT la transaction ; la colonne
   `accepteAt` reçoit `maintenantTx`. L'écart est de quelques millisecondes, plus en cas d'attente du verrou ou de
   relance. L'effet juridique est daté par la notification (`notification-appel.ts`), donc sans conséquence ;
   mais une relecture de la preuve verra deux heures différentes. Correctif possible : écrire la colonne avec la
   même heure que la preuve, ou noter dans le commentaire que la colonne est l'heure d'écriture.

4. **`src/components/admin/apporteurs/fiche/FormulaireGesteAppel.tsx:31-40`** : les deux zones fixes règlent le
   changement de rôle. Restent deux détails : un même refus répété (même texte) ne change pas le contenu de la zone
   `alert`, donc n'est pas annoncé une seconde fois ; et la zone `status`, vide, porte
   `data-retour-avenant-appel="refus"` lors d'un refus (attribut trompeur pour un futur test). Correctif : vider la
   zone avant de poser le nouveau message (ou ajouter un compteur en `key`), et ne poser l'attribut d'état que sur la
   zone qui porte le texte.

5. **`src/components/admin/apporteurs/fiche/AffecterDeForce.tsx:207-212`** : la classe `min-h-11` est remplacée par un
   style en ligne `minHeight: 44px`. Même rendu, mais hors des classes et jetons de la charte. Sans effet fonctionnel.

6. **Gabarit `apporteur-examen-appel-non-retenu` sans `gabaritRepli`** (`courrier-examen-defavorable.ts:63`) : choix
   écrit, contraire à la règle générale d'`AGENTS.md`. La parade est maintenant dans le runbook (étape 4, contrôle du
   worker par son contenu). Rien à corriger ; à respecter à l'allumage.

## Vérifié sans constat

- **Règle « appel réel »** : une seule fonction (`receptionAppelEnService`, deux interrupteurs) lue à la naissance de
  l'offre (`garde.ts`, relue sans cache dans la transaction), au régime (`lireRegimeAppel`), au départ des e-mails
  (`relecture-au-depart.ts`), dans les émetteurs (`emetteurs-appel.ts`, `messages-gestes-appel.ts`) et au rattrapage.
  `offreDejaPosee` ne retient plus que `gardeJusquAt` ou un état né d'une offre. J'ai vérifié que `gardeJusquAt`
  est écrit à toute pose d'offre (y compris le doublon) et qu'aucune écriture ne le remet à vide : l'attribution
  (`attribution-appel.ts`) change `appelEtat` sans toucher `gardeJusquAt`, donc une offre réellement posée puis
  attribuée garde l'e-mail « attribuée », réception éteinte. `close_autre` ne peut toucher qu'une demande sans
  reprise, donc jamais une demande reprise « sans offre ».
- **Interrupteurs éteints** : aucune demande « appel » ne naît, aucun e-mail d'appel ne part sans offre posée, la vue
  de l'avenant reste `null` sans avenant accepté. Seule exception visible : le point 2 ci-dessus.
- **Sécurité** : gestes de l'avenant contrôlés côté serveur (`super_admin` / `contresigner`), acceptation refusée en
  « Voir en tant que » sur un apporteur réel, attribution sous `peutEngager` + interrupteur ; la fiche de demande
  n'affiche plus le formulaire quand une attribution existe (seul le résultat de l'envoi reste lu).
- **Données** : acceptation en Serializable avec `avecRelanceSerialisation`, `FOR UPDATE` en première requête,
  lectures par `tx`, alertes après la transaction ; aucune suppression, aucune migration, aucune dépendance ajoutée.
  Deux acceptations simultanées : couvert par le test Postgres A4 (une seule notification).
- **Mise à niveau** : la branche a 5 commits de retard sur `main` (dont l'avenant n° 2 et la table des codes de
  secours). Fusion d'essai locale sans conflit ; `tsc` propre et 50 fichiers de tests `avenant-page`, `avenant`,
  `server/email` verts sur le résultat fusionné (rien poussé).
- **Retour arrière** : le runbook interdit le retour à une version antérieure une fois `equipe.avenant_appel` allumé,
  et donne l'ordre d'extinction. Suffisant pour ce lot.

## Tests lancés (résultats réels, bac à sable : Postgres 16 jetable, Redis local, aucun envoi)

- `tsc --noEmit` : propre (tête relue, et résultat fusionné avec `main`).
- ESLint des fichiers changés : 0 erreur, 1 avertissement `no-console` déjà présent sur `main`
  (`cli/interrupteur.ts:205`). Prettier : propre.
- Vitest, dossiers touchés (`src/server/equipe/demandes`, `src/server/equipe/cli`, `src/lib/equipe`, `avenant-page`,
  `src/features/apporteurs-reseau/__tests__`, fiche apporteur, `src/server/email/__tests__`, `src/lib/email`, espace
  apporteur « demandes ») : **857 fichiers verts, 15 425 tests**, 61 sautés.
- `tests/unit/ci` en entier + `structure-document`, `rate-limit`, `limites-connexion-admin`,
  `delai-interne-sous-le-budget` : **252 fichiers verts, 1 sauté** (2 302 tests).
- Postgres, `tests/integration/apporteurs/` en entier (dont les 15 fichiers `*appel*`) : **24 fichiers, 861 tests
  verts**.
- Garde retirée une fois : l'éligibilité relue sous verrou (constat 1) : **aucun test ne rougit**. Remise.

## Non joué

- Playwright (parcours 29, 30, 31) : non rejoué ici (build complet nécessaire). Le parcours 29 corrigé avait été
  essayé vert par la relecture précédente ; il reste à juger sur la Gate B au passage en « prête ».
- `pnpm build` / `bundle:check` : non rejoués (la tête ne change que des fichiers serveur, un composant client
  de quelques lignes et des tests depuis la dernière mesure).
