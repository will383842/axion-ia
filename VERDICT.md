# Verdict PR #4139 (claude/appel-echeance), ajouts après claude/appel-fondations (559f040e)

**BON AVEC RÉSERVES**

Tête relue : `13a5975e73` (41 fichiers, `git diff 559f040e..13a5975e73`). Lu en entier : `echeance-appel.ts`, `masque-coordonnees.ts`, `etat-rappel.ts` (bloc appel), `relances.ts`, `garde.ts` (`passerRegimesInconnus`, `regimeDemande`), `option-appel.ts`, branchement worker, actions de l'espace.

## Tests joués

- `src/server/equipe/demandes`, `src/lib/equipe`, `src/server/actions/equipe` : **137 fichiers, 1779 tests verts**.
- `tests/integration/apporteurs/echeance-appel-postgres.spec.ts` (12 cas : −1 ms, heure exacte, +1 ms, contact simultané, deux passages, panne au milieu, occupation tardive, sans SIREN, index libéré, réparation, écrivains) : **NON JOUÉ**, pas de Postgres dans la routine ; à lire dans la CI.
- Types (`tsc`) : non joués ici.

## Heures

- Frontière cohérente partout : `lte maintenant` à la requête (`echeance-appel.ts:211-212`), `limite > maintenant ⇒ rien` dans la transaction (`:164`), masque « exactement à l'heure = échu » (`masque-coordonnees.ts:356`), `relances.ts:1130-1133`, `etat-rappel.ts` (`t < limite`). Pas de trou ni de chevauchement d'une milliseconde.
- Reprise et prise en charge datées de la LIMITE, contrôle d'occupation à l'heure relue : bien séparés (`enregistreeAt` / `maintenant`, `prise-en-charge-societe.ts`).

## Écrivains de `repriseAt`

Tous les écrivains hors régime appel portent `HORS_REGIME_APPEL` (`reprise.ts`, `fenetre.ts`, `actions/equipe/demandes.ts`, `garde-repository.ts`), ou filtrent déjà `regime: garde_v3` (`garde.ts` : échéances, doublons, orphelines, restauration, inconnus, `garde-clic.ts`). Le filtre est écrit en `OR` pour garder les lignes sans régime. Le test `echeance-appel-ecrivains` fige la liste des fichiers. Rien d'oublié trouvé.

## Régimes anciens

Vides et `garde_v3` : branches `etatRappel`, masque, file, libellés inchangées (`regime && regime !== "garde_v3"` partout). Régime inconnu : toujours masqué, jamais caché de la file, repris par `passerRegimesInconnus` sans prise en charge ni e-mail. `regimeDemande` rend `null` : aucune ligne `appel_v4` ne peut naître dans ce lot.

## Constats

1. **`apporteur-crons-worker.ts:471` — appel non protégé en tête de `passerReprise`.** `await (await import(...)).passerEcheancesAppel(...)` n'est pas dans un `try/catch`, alors que le bloc garde juste dessous l'est. Le module journalise ses erreurs, mais un échec d'import ou de chargement (worker en avance sur un fichier, erreur de module) ferait tomber tout le passage : garde, reprise habituelle et alertes. Correctif : même gabarit que le bloc garde (`try { … } catch (err) { console.error(…nomErreurNeutre(err)); captureWorkerError(…) }`).
2. **`echeance-appel.ts:248-259` — la réparation relit 200 lignes à chaque passage.** Chaque ligne échue sur 60 jours ouvre une transaction Serializable avec verrou, même quand la prise en charge existe (cas normal). Au-delà de 200 lignes échues dans la fenêtre, les plus anciennes ne sont plus jamais examinées (`orderBy repriseAt desc`, `take: LOT`). Correctif court : exclure en base les lignes qui ont déjà prise en charge ou trace de refus (sous-requête, ou colonne de marque), ou borner la fenêtre à quelques jours.
3. **`echeance-appel.ts:204-218` — ligne `appel_v4` sans `appelEtat` et sans `gardeJusquAt`.** Aucun passage ne la prend (`passerOrphelines` et `passerRegimesInconnus` ne visent pas `appel_v4`, `garde.ts:1025`). Aujourd'hui sans effet (pas d'écrivain), mais le lot suivant ouvrira ce cas. Correctif : orpheline appel_v4 reprise après 10 min comme `passerOrphelines`, ou test qui fige ce choix.
4. **`echeance-appel.ts:204-227` — une ligne qui échoue à chaque passage reste en tête.** `orderBy id`, `take 200` : 200 lignes en panne persistante affameraient les suivantes. Théorique ; à surveiller, ou trier par heure limite et sauter les échecs répétés.
5. **Réparation et prise en charge supprimée à la main** (`:273-282`) : la réparation recrée toute prise en charge `systeme` absente à la date de limite, y compris une supprimée volontairement par la console dans les 60 jours. À confirmer qu'aucune suppression n'existe ; sinon marquer la ligne.
6. **Nit `etat-rappel.ts:11`** : `MotifReprise` ne contient pas `appel_echu` (valeur écrite à `:177`), alors que `garde_echue` y figure. Ajouter le motif et son libellé de console pour qu'aucune carte n'affiche un motif brut.
7. **Tests manquants (unitaires, hors Postgres)** : `echeance-appel.ts` n'a que le test de liste d'écrivains en unitaire ; tout le comportement repose sur le test Postgres. Ajouter des cas à base simulée pour la frontière exacte, `appelEtat` inconnu (jamais repris), ligne sans limite, et refus `occupee` tracé une seule fois. Pas de test non plus pour le constat 3.

Aucun montant, secret, donnée réelle ni scénario d'abus dans cette note.
