112da887d0b09a93dc97c300fc6031b315f954f2 BON AVEC RÉSERVES

Relecture seule de la PR 4142, delta propre : le commit `112da887d0` (9 fichiers). Le reste de la branche (fondations, #4124, #4031) n'a pas été relu. Aucune modification de la PR.

## En bref

Le code est sain sur ce qui était demandé. La demande du client reste enregistrée et son accusé part quoi qu'il arrive dans la nouvelle partie. Les anciennes lignes ne changent pas. Réserve principale : rien, dans cette PR, ne traite une offre `appel_v4` arrivée à son heure limite (constat 1). Il faut le prévoir avant d'allumer l'interrupteur.

## Constats, du plus grave au moins grave

**1. Moyenne : le passage planifié ignore `appel_v4`.**
- Où : `src/server/equipe/demandes/garde.ts:777` (échéances), `:900` (`REGIMES_CONNUS` met `appel_v4` dans les régimes « connus », donc le filet des régimes inconnus le saute), `:968` (lignes orphelines : `garde_v3` seulement), rappels idem.
- Conséquence : une offre `appel_v4` qui arrive à son heure limite n'est jamais « reprise » en base et ne déclenche pas l'alerte interne « offre échue ». Une ligne dont la pose a échoué (`non_ecrit`) reste sans heure limite et sans reprise. Les lecteurs (`etat-rappel.ts:145`) la rangent bien « à l'équipe », donc la demande n'est pas cachée. Mais le signal interne qui existe pour `garde_v3` manque.
- Correctif : soit un passage `appel_v4` dans cette PR ou la suivante, soit une phrase claire dans la PR : « ne pas allumer `equipe.appel_reception` avant ce passage ». À confirmer par Will.

**2. Moyenne à basse : client sans SIRET, aucune comparaison avec les autres apporteurs.**
- Où : `garde.ts:497` (`if (!aLEquipe && siren)`), `enregistrer.ts:177`.
- Conséquence : sans SIREN, la pose saute les contrôles d'occupation (offre ou option d'un autre, prise en charge, entreprise de l'apporteur). Deux apporteurs peuvent chacun recevoir une offre sur la même entreprise inconnue, et rien ne les réconcilie plus tard. C'est dit par le test (« sans rien comparer »), donc voulu, mais c'est un risque métier à valider. Le contrôle « entreprise libre » est aussi contourné dans ce cas (il lui faut un SIRET).
- Correctif : décision de Will ; sinon, rapprocher plus tard par l'adresse e-mail (déjà fait pour un même apporteur seulement, `offreOuReservationEnCours`).

**3. Basse : « fermé » annoncé, mais ouvert si la table des retraits est absente.**
- Où : `garde.ts:159-165`. Un délégué absent (`?.`) ou une table absente (`P2021`/`P2022`) fait passer l'apporteur pour « non retiré ».
- Conséquence : seulement pendant un décalage worker/migration, et seulement interrupteur allumé. Le commentaire de tête dit « toute erreur rend null (fermé) » : ce n'est pas vrai pour ce cas.
- Correctif : rendre `null` dans ce cas, ou corriger le commentaire.

**4. Basse : angles non couverts par un test.**
- Aucun test pour : apporteur en pause, page provisoire, opposition, **avec** absence de SIRET. Le code est bon (`decision.ts` les teste avant le SIRET), mais rien ne le verrouille.
- Aucun test de double envoi du formulaire côté `appel_v4` (le chemin `P2002` existe, inchangé).
- « SIREN inactif » : aucune vérification dans le delta, aucun test. Je n'ai pas trouvé d'autre contrôle ; à confirmer si c'est attendu.
- Les heures limites ne sont pas testées dans ce delta (fonction réutilisée telle quelle). Je les ai vérifiées à la main, voir plus bas.

**5. Basse : écrans de suivi qui ne montrent pas `appel_v4`.**
- `suivi-garde.ts:202` et `console.ts:588` ne lisent que `garde_v3`. Une offre `appel_v4` n'apparaît donc ni dans « Suivi des offres » ni dans la chronologie d'offre. Elle apparaît dans la file de rappel. Sans doute voulu pour cette PR ; à noter.

## Points demandés

1. **Demande et accusé toujours faits** : oui. `traiter.ts:405` entoure l'appel de `try/catch` ; la demande (Submission) existe avant. Dans `enregistrer.ts`, tout le nouveau code avant la création de la ligne est protégé (`regimeDemande` ne lève jamais ; pose en `poserGardeSansBloquer`). `poserAppel` perdu ou en conflit rend `non_ecrit`, et l'e-mail part sans coordonnées. Je n'ai pas relu le contenu de l'accusé au client lui-même.
2. **Lecteurs** : espace apporteur, masque des coordonnées, état de rappel, file de rappel, relances, boutons de l'espace : tous gèrent `appel_v4` explicitement (fait par #4124) ; un régime vide ou `garde_v3` garde sa voie. Écarts : constats 1 et 5. Les tests unitaires du dossier `demandes` (dont `regime-appel-lecteurs`) passent.
3. **Cas limites** : sans SIRET (constat 2) ; apporteur résilié, non signé, retiré, avenant postérieur : couverts et refusés ; apporteur en pause : correct par le code, non testé ; sans avenant : pas de régime (testé) ; SIREN inactif : non traité ; demande de test : le délégué `soumissionsDeTest` est de nouveau importé et sert au filet, rien ne change pour `appel_v4` ; double envoi : inchangé.
4. **Heures limites**, calculées avec la fonction réelle (heure de Paris) :
   - vendredi 16 h 00 pile → lundi 11 h (16 h exclu, bon) ; 15 h 59 → vendredi 18 h ;
   - lundi 9 h 00 pile → 18 h ; 8 h 59 → 11 h ;
   - changement d'heure (29 mars, 25 octobre) : 11 h/18 h locales, aucun décalage ;
   - 25 décembre (férié) et week-end → lundi 28 à 11 h ; 1er janvier → lundi 4 janvier ;
   - 24 et 31 décembre avec demi-journée fermée : limite à 18 h le jour même, mais heure annoncée au client reportée au prochain jour ouvré à midi. Cohérent avec la garde existante, mais l'offre reste ouverte tout l'après-midi alors que personne n'est là : à savoir.
5. **Mutations** (tests unitaires seuls, puis Postgres réel pour la nouvelle partie) :
   - apporteur non signé accepté → rougit (1 test) ;
   - avenant accepté à l'instant même (`lt` → `lte`) → rougit, mais parce que la fausse base du test copie la forme exacte de la requête, pas par comportement ;
   - retrait ignoré → rougit ;
   - sans SIRET non levé (`enregistrer.ts`) → rougit ;
   - contrôle d'occupation d'autrui supprimé → **vert en unitaire**, 5 tests rouges sous Postgres ;
   - heure annoncée non écrite → **vert en unitaire**, 2 rouges sous Postgres ;
   - contrôle « entreprise de l'apporteur » supprimé → 1 rouge sous Postgres ;
   - retrait de l'isolation Serializable → **aucun test ne rougit** : c'est le verrou qui protège, pas l'isolation. À savoir si on la croit testée.
   Conclusion : la partie critique n'est prouvée que par `appel-reception-postgres.spec.ts`, qui tourne sous une autre configuration que les tests unitaires.
6. **Vérifications**
   - `tsc --noEmit` : propre.
   - `eslint` sur les 8 fichiers du delta : propre.
   - Vitest : dossier `src/server/equipe/demandes`, `interrupteurs.spec`, `option-appel*`, `src/lib/equipe`, plus `structure-document.spec.ts`, `rate-limit.spec.ts`, `limites-connexion-admin.spec.ts` : 125 fichiers, 1565 tests verts. Les erreurs Redis affichées sont du bruit (aucun Redis ici).
   - Test Postgres réel `appel-reception-postgres.spec.ts` : 13 verts (base locale, schéma posé par `migrate diff`).
   - Non fait : `vitest related` complet (942 fichiers) : trop long ici (coupé à 15 min), remplacé par les dossiers ci-dessus ; `next build` ; Prettier ; le test `option-appel-postgres.spec.ts` ; les sections hors delta de la branche.
