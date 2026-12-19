BON AVEC RÉSERVES

Tête relue : 3160cae5111c04f6bc7b9229f36b7f8f1d760694 (branche `claude/surveillance-demandes-2`, PR #4089). Aucun fichier de la PR modifié.

## Résumé
L'objectif est atteint : les erreurs du passage partent à Sentry par le nom d'erreur seul, 3 échecs de suite déclenchent Sentry puis le salon Incidents, le silence est de 6 h et le « rétabli » part une seule fois. Aucun bloquant. Deux points importants (« rétabli » perdu sans reprise, passage éteint pendant un incident) et quelques mineurs.

## Constats

### Bloquant
Aucun.

### Important
1. `src/server/equipe/demandes/suivi-echecs-alertes.ts` (branche `verdict === "ok"`, `redis.del(CLE_ETAT)`) : l'état « en cours » est supprimé AVANT l'envoi du « rétabli ».
   - Scénario : Telegram revient, un premier passage réussit, `del` rend 1, `envoyer(...)` échoue (Incidents encore muet, ou réseau instable). L'état est perdu et le « rétabli » ne sera jamais renvoyé. Le salon garde « alertes en échec » sans fin.
   - Correctif : supprimer l'état seulement après un envoi réussi, avec un verrou court (`SET NX EX 60`) pour garder « un seul gagnant » ; ou remettre `CLE_ETAT` si l'envoi échoue.
2. `src/server/equipe/demandes/alertes-reprise.ts` (retour anticipé quand l'interrupteur `fenetreRappel` est éteint, avant `suivre`) : si l'interrupteur est éteint pendant un incident, ni compteur ni « rétabli » n'avancent.
   - Scénario : incident signalé, interrupteur éteint puis rallumé 8 h plus tard : le « rétabli » arrive en retard et le compteur a pu expirer. Cas rare, mais le salon peut rester sur un message périmé.
   - Correctif : décision à prendre. Soit documenter, soit faire passer `suivre([])` aussi sur ce chemin.

### Mineur
1. `suivi-echecs-alertes.ts` (`incr` puis `expire`, deux appels non atomiques) : un arrêt entre les deux laisse un compteur sans TTL. Il se répare au prochain échec. Correctif : `multi().incr().expire()` ou script Lua.
2. `suivi-echecs-alertes.ts` : un passage « rien » ne remet pas le compteur à zéro, et le TTL glisse d'une heure à chaque échec. Deux échecs séparés par des passages vides, dans l'heure, comptent comme « de suite ». Acceptable ; à documenter.
3. `suivi-echecs-alertes.ts` : le paramètre `_maintenant` est inutilisé.
4. `src/server/queue/workers/apporteur-crons-worker.ts` (`passerReprise`, bloc garde) : l'erreur du régime garde, auparavant muette, part maintenant à Sentry à chaque passage de 5 min tant qu'elle dure. Le regroupement par empreinte limite le bruit, mais le volume change.
5. Le « silence 6 h » ne repose que sur un seul test (voir mutation 2) : couvert, sans marge.

## Réponses aux huit points
1. **Un échec de l'alerte ou de Redis ne fait pas échouer le passage : OK.** `suivre` est dans son propre `try/catch`, `suivreEchecsAlertes` ne lève pas, `signalerErreurReseau` ne lève pas, et il y a un `catch` par ligne et un `catch` global. Le test « un suivi qui lève ne bloque pas le passage » le prouve (mutation 3). Hors PR : une exception dans `passerRepriseDemandes` n'est pas couverte, comme avant.
2. **Le compteur peut atteindre 3 : OK.** Le cron est `*/5 * * * *` (`PATTERN_DEMANDES_REPRISE`, `queues.ts:316`). Trois passages en échec prennent 10 à 15 min, bien sous le TTL de 3600 s relancé à chaque échec. Une alerte qui échoue libère sa clé de dédup (`alerter` fait `libererDedup`), donc elle est retentée à chaque passage : l'échec se répète bien.
3. **Silence et « rétabli », deux workers et redémarrage : OK, avec la réserve importante n° 1.** `INCR`, `SET NX` (via `isDuplicate`) et `DEL` rendant 1 sont atomiques côté Redis ; l'état est en Redis (30 jours), donc survit à un redémarrage. Le cron est un job répétable unique (`jobId` fixe).
4. **Aucune donnée de personne : OK.** Sentry reçoit le nom d'étape et le nom de l'erreur (`erreurNeutre`) ; les journaux idem (`nomErreurNeutre`) ; les textes Telegram n'ont que des nombres (test « textes sans donnée personnelle »). Le prénom et l'entreprise restent dans l'alerte Clients d'origine, inchangée.
5. **Pas de boucle : OK.** Si Incidents est en panne, `envoyer` rend faux, la clé de signal est libérée et il y a une nouvelle tentative par passage de 5 min (pas de récursion, pas d'alerte d'alerte). La trace Sentry ne part qu'une fois par silence de 6 h et ne dépend pas de Telegram.
6. **Les autres crons du même worker sont inchangés : OK.** Dans `apporteur-crons-worker.ts`, seuls `passerReprise(job)` et son appel changent ; le test de surveillance du worker passe. Nuance : mineur n° 4.
7. **Mutations : les tests rougissent.**
   - M1, seuil 3 passé à 4 : 3 tests rouges.
   - M2, suppression du test de silence 6 h (`isDuplicate` du signal) : 1 test rouge.
   - M3, `suivre` hors `try/catch` dans `alertes-reprise.ts` : 1 test rouge.
   Le code a été remis à l'identique (`git checkout` des fichiers ; arbre propre).
8. **Commandes sur la tête 3160cae5 : vertes** (détail ci-dessous), avec la limite du `tsc` complet.

## Résultats réels des commandes
- `npx eslint` sur les 6 fichiers touchés : code de sortie 0, aucune erreur.
- `npx vitest related --run` sur les 6 fichiers touchés : la fin du journal ne montre que des tests passés ; je n'ai pas relevé le total.
- `npx vitest run` sur `alertes-reprise.spec.ts`, `suivi-echecs-alertes.spec.ts` et `apporteur-crons-surveillance.spec.ts` : 3 fichiers, 34 tests passés (9 dans `suivi-echecs-alertes.spec.ts`).
- `npx tsc --noEmit -p .` (projet entier) : mémoire épuisée (tas de 8 Go) ; non concluant. `tsc` sur un `tsconfig` limité aux fichiers de la PR et à leurs imports, après `prisma generate` : code de sortie 0, aucune erreur. La vérification complète reste à la CI (Gate A).
- Installation : `pnpm install --frozen-lockfile --ignore-scripts`, puis `pnpm prisma generate`.
