À CORRIGER

# Relecture AU4 : PR n° 4530, `claude/au4-emetteurs-demande-appel` (commit b83d77c8) contre `origin/main`

Interrupteur éteint, la PR ne change rien : aucun e-mail, aucune mise en file, aucune lecture de demande. Les problèmes 1 à 4 n'apparaissent qu'une fois `equipe.e_mails_demande_appel` allumé, mais ils sont à corriger avant la fusion : la relecture demandée porte aussi sur l'allumage.

## Problèmes bloquants

1. **La décision « maintenir » part à un apporteur qui n'a rien noté.** `src/server/equipe/demandes/emetteurs-appel.ts:520-531` (`lireDeclaration`), appelée depuis `src/server/equipe/demandes/examen-appel.ts:891`.
   Le journal contient aussi les appels saisis par l'équipe (`auteur: "societe"`, `appel-equipe.ts:304`), et ces lignes portent l'`apporteurId` de la demande (`appel-equipe.ts:407`). Elles sont créées `coherent` sans `controleAt`, donc proposées à l'examen dans la console (`BlocAppel.tsx:61-66`). Clore un tel examen par « maintenir » envoie à l'apporteur « Nous maintenons l'appel que vous avez noté », ce qui est faux.
   Vérifié par un test jetable : avec une ligne `auteur: "societe"`, le résultat est `mis-en-file` au lieu de `ignore`.
   Correction : lire `auteur` dans `lireDeclaration` et rendre `null` si `auteur !== "apporteur"`. Retirer aussi le repli `a.apporteurId ?? l.apporteurId` (l. 530) : si la ligne n'a pas d'apporteur, celui de la demande peut être une autre personne. Ajouter un test par cas.

2. **L'interrupteur n'est pas relu au moment du départ.** `src/server/email/relecture-au-depart.ts:941` (rappel), `:857-869` et `:951` (question) ; la décision n'a aucune entrée dans le registre `RELECTURES_AU_DEPART`.
   Il n'est lu qu'à la mise en file. Un e-mail déjà en file (réessai, limite horaire, corbeille de validation) part donc même si l'on éteint entre-temps. Pour la question et la décision, l'opposition de l'apporteur et le fait qu'il soit toujours actif ne sont pas relus non plus, alors que le rappel les relit.
   Correction : dans les lecteurs des trois gabarits, rendre un motif de retenue si `equipe.e_mails_demande_appel` est éteint ; ajouter un lecteur pour la décision ; pour la question et la décision, appliquer aussi `adresseOpposee` et `motifApporteurInactif`. Lire la clé avec une lecture qui lève si la base est muette (comme `receptionAppelEnService`), et non avec `interrupteurEquipeActif`, qui rend « éteint » sur erreur et annulerait l'envoi sans bruit. Tests : éteint après la mise en file = retenu, pour les trois.

3. **Doublons du rappel quand l'e-mail passe par la corbeille de validation.** `src/server/equipe/demandes/rappel-offre-appel.ts:47-50` et `emetteurs-appel.ts:482-514`.
   Le passage tourne toutes les 5 minutes et rappelle `envoyer` pendant toute la dernière heure de l'offre. Le `jobId` stable protège la file, pas la corbeille : `enqueueEmail` y gare l'e-mail (`queues.ts:1466`) avant toute vérification du `jobId`, et `email_outbox.job_id` n'a qu'un index simple, pas unique. Si une règle de validation couvre ce gabarit, jusqu'à une douzaine de lignes identiques sont créées, et chaque ligne approuvée part sous sa propre clé `outbox-<id>`. Constat fait par lecture du code, non rejoué sur une base.
   Correction : avant `envoyer`, sortir en `deja` si le `jobId` est déjà au journal (`dejaEnvoye`) ou déjà garé (`jobIdDejaGare`, `outbox-service.ts:132` ; `null` = on ne sait pas = ne pas envoyer). `dejaEnvoye` seul ne suffit pas : il ne lit que `email_logs`. Le rappel du régime « garde » réserve la ligne en base avant l'envoi (`garde.ts`, `passerRappels`) : même garantie attendue ici. Test : deux passages en mode validation = une seule ligne garée.

4. **Les deux branchements ne sont pas prouvés par les tests.** Mutations jouées dans une copie à part, tous les tests concernés sont restés verts :
   - appel de `decisionMaintenue` retiré de `cloreExamen` (`examen-appel.ts:891`) : `examen-appel.spec.ts`, `examen-appel-action.spec.ts` et les deux nouveaux fichiers restent verts ;
   - appel de `passerRappelsOffreAppel` neutralisé dans le worker (`apporteur-crons-worker.ts:526`) : le test de garde reste vert, car il cherche seulement le nom dans le fichier.
   Correction : dans `examen-appel.spec.ts`, vérifier que « maintenir » appelle `decisionMaintenue` une fois avec le bon `ligneId`, que « ne pas retenir » ne l'appelle jamais, et qu'une erreur de sa part laisse la clôture réussie ; dans un test du worker, simuler le module et vérifier l'appel lors d'un passage `demandes-reprise`.

## Points secondaires

5. **La question ne partira jamais pendant un examen ouvert.** `emetteurs-appel.ts:546` et `relecture-au-depart.ts:857-869` tiennent `controleAt` non vide pour « déjà tranchée », alors que l'ouverture de l'examen pose déjà `controleAt` (avec `controle = "doute"`). Vérifié par un test jetable : `ignore`. Sans effet aujourd'hui (aucun appelant), à corriger avant de brancher le bouton : tranchée = `controleAt` posé et `controle` différent de `doute`. Le catalogue et l'interrupteur annoncent pourtant déjà cet e-mail : dire « pas encore branché ».
6. **Rappel oublié s'il y a beaucoup d'offres.** `rappel-offre-appel.ts:27-40` prend 50 offres sans filtrer sur le choix de l'apporteur ; les offres finissent souvent à la même heure (11 h ou 18 h). Au-delà de 50, un apporteur qui a coché le rappel peut ne jamais l'avoir. Correction : filtrer avec `apporteursAvecRappel`, comme `garde.ts:834`.
7. **Décision non envoyée = silence.** `examen-appel.ts:891-897` ignore le résultat (`indisponible`) et l'erreur : ni trace, ni alerte, ni rejeu, contrairement au courrier « non retenu ». Au minimum, le journaliser (code seul).
8. **Journal trompeur.** `mis` compte 1 à chaque passage même quand la file écarte le doublon : « 1 mis en file » toutes les 5 minutes. Réglé par la correction 3. Le test « rappel une fois » simule lui-même l'écartement du doublon : il prouve que la clé est stable, pas qu'il n'y a pas de doublon.
9. **Commentaires périmés** : « DORMANTS, aucun émetteur » dans `demande-appel.tsx:1`, `templates/index.tsx:936`, `relecture-au-depart.ts:697`, `queue/types.ts:239` ; « Seul e-mail : à la clôture ne pas retenir » dans l'en-tête de `examen-appel.ts`.
10. Un examen « maintenir » qui pose aussi la réservation envoie deux e-mails de suite (« réservée », puis la décision). À valider.

## Ce qui est bon

- Éteint par défaut : clé absente, erreur de lecture et build rendent « éteint ». Aucun autre interrupteur `equipe.*` modifié ou allumé ; aucune migration, aucun seed.
- Deux conteneurs : les trois gabarits sont déjà connus du worker sur `main`, la charge `v: 1` est inchangée, la forme de la tâche `demandes-reprise` aussi. Aucune colonne ni énumération nouvelle. L'ordre « worker à jour, puis allumage » reste nécessaire.
- Clôture d'examen : l'envoi vient après la transaction et la trace ; une erreur ne défait rien. « Ne pas retenir » garde son seul courrier. Le motif interne n'est jamais envoyé.
- Rappel : envoyé seulement à l'apporteur chargé de la demande, s'il l'a demandé, offre encore ouverte ; ces états, l'opposition et l'apporteur actif sont relus au départ. Pas de double emploi avec le rappel du régime « garde » (régimes distincts).
- Textes : « Axion-IA.com » en entier, pas de « Aucun gain garanti », pas d'ancien slogan, aucune coordonnée du client.
- Build avec stubs (par lecture, build non joué) : rien ne lit la base au chargement ; les nouveaux modules sont importés à l'appel depuis le worker et la clôture ; `lireInterrupteursEquipe` rend « éteint » sous `stub.invalid`.

## Tests joués

- `pnpm install --frozen-lockfile` : OK.
- `vitest run src/features/apporteurs-reseau src/server/email src/server/queue/workers src/server/equipe` (en 4 parts) : 885 fichiers verts, 11 927 tests passés, 64 ignorés, 7 à écrire, 0 échec.
- Tests voisins (`src/lib/email`, gardes et écrans qui citent les fichiers touchés) : 220 fichiers, 7 435 tests passés, 0 échec.
- `tsc --noEmit` (12 Go) : 0 erreur. ESLint et Prettier sur les 15 fichiers touchés : propres.
- Tests jetables et mutations (points 1, 4 et 5) : joués dans une copie à part, supprimée ensuite ; rien n'a été modifié sur la branche de la PR.
- Non joués : `next build`, tests sur une vraie base, E2E. La PR est en brouillon et la CI de ce commit est annulée ou sautée : elle n'apporte aucun signal.
