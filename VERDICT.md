# Verdict relecture PR #4043 (B2, alerte sans fenêtre) : BON

Relecture en lecture seule, sans exécution des tests (node_modules absent de la routine) : analyse statique du diff et du code appelé.

1. **Règle B2 respectée.** `src/server/equipe/demandes/alertes-reprise.ts:19` ajoute `"sans_fenetre"` à `MOTIFS_ALERTES`. `alertes-reprise.ts:112` saute l'étape `reprise` pour ce motif. `non_recontacte` reste déclenché par `phase === "alerte"` (`alertes-reprise.ts:121`), donc au seuil de 120 min ouvrées (`src/lib/equipe/fenetre-rappel.ts:8`). Le diff ne touche ni `equipe.fenetre_rappel` ni aucun interrupteur : la lecture de l'interrupteur (`alertes-reprise.ts:36`) est inchangée.
2. **Cas limites : corrects par construction.** Le début du tour est `repriseAt` (= réception, posée par `fenetre.ts:83`). Le décompte passe par `minutesOuvreesEntre` (`src/lib/heures-ouvrees.ts:77`), qui exclut week-ends et fériés et borne à 9 h–19 h. Une réception le vendredi à 18 h, un samedi, un férié ou avant 9 h ne compte donc qu'à partir de la prochaine ouverture. La fenêtre de lecture de 5 jours (`alertes-reprise.ts:18`) couvre le long week-end férié.
3. **Pas de double alerte.** Pour `sans_fenetre`, en phase `axion_maintenant` il n'y a aucune alerte, ce qui est voulu. En phase `alerte` il y a une seule alerte `non_recontacte`. L'idempotence Redis reste dans `alerter`.
4. **Tests qui rougissent si le code est cassé (partiel).**
   - Retirer le saut de `reprise` : le test de `alertes-reprise.spec.ts` (ajouté vers la ligne 217, « 2 h 01 ») rougit (`etape` attendu `["non_recontacte"]`, et `reprise: 0`).
   - Retirer `sans_fenetre` de `MOTIFS_ALERTES` : seule l'assertion `where` modifiée (`alertes-reprise.spec.ts:131`) rougit, car `findMany` est mocké. C'est suffisant mais fragile.
   - Casser `non_recontacte` : le test « 2 h 01 » rougit.
5. **Tests manquants (non bloquant).** Aucun test de `sans_fenetre` pour : réception le vendredi tard ou le week-end, jour férié, réception avant 9 h, seuil exact à 120 min (inclusif, `>=` dans `etat-rappel.ts:117`). Ajouter au moins un cas week-end ou férié et le cas des 120 min pile.
6. **Nit.** Le titre du test `alertes-reprise.spec.ts:~128` (« motifs autres que échéance / e-mail non remis ») est périmé : il omet `sans_fenetre`. L'en-tête du fichier (`alertes-reprise.ts:1-3`) ne mentionne pas non plus ce motif ; le commentaire de la ligne 20 le fait déjà.
7. **Contenu interdit : aucun.** Aucun montant, secret, jeton ou donnée personnelle dans le diff. Aucune occurrence de « Grenoble » ni de « Aucun gain garanti ». Le texte reste dans la charte (aucune coordonnée dans l'alerte).
8. **Périmètre.** Seulement 2 fichiers modifiés (`alertes-reprise.ts`, `alertes-reprise.spec.ts`), 23 ajouts et 2 suppressions. Pas de migration ni de contrat app↔worker modifié (`sans_fenetre` existe déjà dans `MotifReprise` et le schéma Prisma) : aucun risque lié à la fenêtre app/worker.

Conclusion : à fusionner. Les points 5 et 6 sont des améliorations facultatives.
