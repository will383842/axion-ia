A CORRIGER

Relecture lecture seule de la PR #4037 (tête 4255eec0, `claude/lot13-surveillance-pannes`), surveillance du passage des demandes, partie 1. Base lue : `origin/main` d12483dc.

Périmètre vérifié : 4 fichiers (`surveillance-passages.ts` + son spec, `apporteur-crons-worker.ts` + son spec). Aucun `garde-demande.ts`, `garde-clic.ts`, `relances.ts`, workflow ni migration touché. `alerte-telegram.ts` non touché non plus.

## Constats

1. **Bloquant (conception) — `src/server/queue/workers/apporteur-crons-worker.ts:~284`.** Le contrôle tourne dans `passerSurveillance`, lancé par le job `invitation-auto`, donc dans le même worker que le passage surveillé. Si le worker est arrêté, rien n'est contrôlé et aucune alerte ne part. Or le texte dit « Vérifier le worker ». L'alerte ne couvre que les pannes partielles : `passerReprise` qui lève, ou un job `demandes-reprise` bloqué ou en échec pendant que `invitation-auto` tourne. La PR ne dit nulle part que le worker à l'arrêt n'est pas couvert. Il faut soit le documenter et reformuler le texte, soit déplacer le contrôle hors du worker (sonde externe ou autre processus).

2. **Moyen — `src/features/apporteurs-reseau/surveillance-passages.ts:~200`.** Le commentaire dit « clé = heure de Paris », mais `maintenant.toISOString().slice(0, 13)` donne l'heure UTC. Le test l'entérine (`demandes-reprise-2026-12-01T12`). Le comportement est acceptable, le commentaire est faux. Conséquence : la fenêtre de dédoublonnage de 3600 s est calée sur l'heure UTC, donc deux alertes peuvent partir à moins d'une heure d'écart à cheval sur un changement d'heure (12:58 puis 13:02). À corriger, soit la clé soit le commentaire.

3. **Moyen (spam) — `surveillance-passages.ts:~190-215`.** Pendant une panne longue, une alerte part toutes les heures, de jour comme de nuit, le week-end et les jours fermés. Le passage tourne en `*/5 * * * *` sans condition d'heure, donc « jours fermés » n'excuse rien et la panne est réelle à toute heure. Mais 24 messages par jour dans le salon Incidents, sans message de retour à la normale, est bruyant. Suggestion : plafonner (par exemple une alerte, une relance à 6 h), et poster un « rétabli » à la reprise.

4. **Mineur (justesse du texte) — `surveillance-passages.ts:~183`.** « Les alertes « à appeler » ne partent plus » n'est exact que si l'interrupteur `fenetreRappel` est allumé (`alertes-reprise.ts:~36` sort sans rien faire sinon). Le passage et son horodatage tournent même interrupteur éteint (cron « posé MÊME interrupteur éteint », `queues.ts:~1982`). L'alerte peut donc annoncer une perte qui n'a pas lieu. Pas de faux positif de retard, mais le libellé est trop affirmatif.

5. **Mineur — `apporteur-crons-worker.ts:~284-288`.** Second `import()` dynamique du même module juste après le premier, à fusionner dans un seul. Le contrôle des demandes est placé après `verifierPassages` dans le même `try`. Les deux fonctions ne lèvent pas, donc pas de défaut réel. Mais si `verifierPassages` levait un jour, le contrôle des demandes serait sauté. Un `try` séparé coûte peu.

6. **Mineur — `apporteur-crons-worker.ts:~482`.** L'horodatage n'est posé qu'en fin de `passerReprise`, sans exception. `passerGardes` avale ses erreurs (try/catch interne), donc une panne du régime garde ne rend pas le passage « en retard ». C'est voulu et cohérent avec « jamais bloquant ». À noter seulement : l'alerte ne surveille que `passerRepriseDemandes` et `passerAlertesDemandes`.

## Vérifié, sans défaut

- **Clé absente = silence** (`demandesEnRetard(null)` rend faux) : pas de fausse alerte au premier déploiement ni après un Redis vidé. Le premier passage `*/5` repose la clé. Stub `stub.invalid` : `lireDernierPassage` rend `null`, silence au build.
- **Seuil** : strictement `> 20 min` (20 min pile = non). Testé (25, 20, 5 min, null).
- **Contenu de l'alerte** : aucun nom de tiers, aucun téléphone, aucune donnée client. Seul le nombre de minutes y figure.
- **Salon** : `incidents` existe dans `routing.ts` (repli SYSTEM puis chat par défaut). Cible absente : silence, sans lever.
- **Telegram refuse** : la clé de dédoublonnage est libérée, donc nouvel essai au passage suivant (5 min), sans rafale tant que Telegram répond `false` (un seul essai par passage). Testé.
- **Interrupteurs** : la PR n'en ajoute aucun et n'en allume aucun. La surveillance est active dès la fusion, sans interrupteur propre. C'est défendable puisqu'elle se tait quand la clé est absente, mais le brief demandait « éteints par défaut » : à valider par Will.
- **Compatibilité app/worker (fenêtre de mise en ligne)** : aucun nouveau nom de job, aucune forme de charge BullMQ, aucune migration, et `PassageSurveille` / `SEUIL_HEURES` sont inchangés (les passages d'argent ne sont pas touchés). Une ancienne app avec un nouveau worker, ou l'inverse, ne casse rien. Pendant un redéploiement du worker (quelques minutes), la marge de 20 min suffit.
- **Tests réels** : les mocks sont cohérents avec le module (Redis en mémoire, Telegram, dédoublonnage). Texte exact assert. La remise à zéro de `redis.get` dans `beforeEach` corrige bien la fuite du test « Redis en panne ».

## Lacune de test

7. **`apporteur-crons-surveillance.spec.ts`** : rien n'asserte que `passerReprise` pose bien l'horodatage `"demandes-reprise"` en fin de passage (le test voisin « horodatage » ne couvre que les passages d'argent). Si l'appel `noterReussite("demandes-reprise")` disparaissait, une alerte permanente apparaîtrait sans qu'aucun test rougisse. À ajouter, avec le cas inverse : pas d'horodatage si `passerRepriseDemandes` lève.

## Conflits probables

- `alerte-telegram.ts` (fichier chaud) : **non touché par #4037**, donc aucun conflit direct. La PR #4030 (`claude/offre-priorite-lot-b`, ouverte) le modifie, ainsi que `alertes-reprise.ts` : ces deux fichiers sont ceux que la partie 2 doit toucher. **Conflit probable entre la partie 2 et #4030**, pas avec #4037. Attendre la fusion de #4030, puis rebaser la partie 2.
- `surveillance-passages.ts` et `apporteur-crons-worker.ts` : aucune autre PR ouverte ne les modifie. Dernier commit sur `main` : #3965. Pas de conflit attendu.

## Conclusion

Le code est exact et bien testé sur ce qu'il couvre. Le constat 1 est le seul vrai bloquant : l'alerte ne se déclenche pas quand le worker est entièrement à l'arrêt, alors que son texte invite à « vérifier le worker ». Les constats 2, 3 et 7 sont à corriger avant de passer la PR en « prête ». Les constats 4 à 6 relèvent du polissage.
