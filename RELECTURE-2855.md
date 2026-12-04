VERDICT: BON

# Relecture de la PR #2855 — `fix/sentry-worker-observatoire`

Tête relue : `bcb220d0` (b41b94b7 + fusion de `main` f221a646). Lecture seule : la branche de la PR n'a pas été modifiée.
Relecture du 2026-12-04, faite en essayant de casser la PR, avec `pnpm install --frozen-lockfile` sur le paquet installé (`@sentry/nextjs` 10.70.0).

Aucun défaut bloquant. Trois remarques non bloquantes sont listées en fin de document : deux trous du cliquet et un test qui ne prouve pas l'envoi.

## 1. Aucun changement de comportement hors du rapport d'erreur — ✅

- **Contrôle mécanique sur les 25 modules applicatifs.** Pour chaque fichier, j'ai pris la version de `main`, remplacé `Sentry.captureException(` par `capturerException(` et `Sentry.captureMessage(` par `capturerMessage(`, puis retiré les lignes d'import. Après suppression des blancs, le résultat est **identique octet pour octet** à la version de la PR. Seules exceptions : deux virgules finales que Prettier a retirées (`horodatage-signature.ts`, `verrou-dossier-garde.ts`) et `opposition-jeton.ts`, relu à la main. Les arguments, l'ordre des effets, les `await`, les `return` et les `throw` sont donc inchangés.
- **Valeur rendue.** L'ancien appel rendait l'identifiant d'événement, la nouvelle aide rend `void`. Aucun site n'utilise ce retour. Le seul usage en expression est `.catch((e) => capturerException(e))` dans `envoyer-reponse.ts:315`, et cette promesse n'est pas lue.
- **`opposition-jeton.ts:170`.** L'import dynamique vise désormais l'aide au lieu de `@sentry/nextjs`. Le `.catch(() => {})` est conservé et le module reste pur (import dynamique).
- **Le seul changement voulu, et il n'existe que dans le worker.** Sous Next, l'espace de noms expose `captureException`, donc le comportement est strictement identique. Sous tsx, les anciens `catch { Sentry.capture…() }` levaient un `TypeError` qui **sortait du bloc `catch`** : la fonction échouait au lieu d'absorber l'erreur comme le code l'annonce. Désormais l'erreur est absorbée et rapportée. C'est exactement l'intention écrite dans chaque bloc (« jamais bloquant »).
  - Cas sensible, `rgpd-erase.ts:3447` (`eraseReseauApporteurForEmail`) : en cas de panne R2, l'anonymisation se poursuit et le PDF reste dans R2. C'est le contrat documenté (l. 3440-3442) et le comportement actuel sous Next.
  - J'ai vérifié que `erasePiecesJointesContactForEmail`, `eraseCrmOutboxForEmail` et `eraseReseauApporteurForEmail` ne sont appelées que depuis `newsletter/effacer.ts`, lui-même atteint par la console (`features/admin-newsletter/actions.ts`), pas par un worker. Effet nul sur l'effacement RGPD en production.

## 2. L'aide ne lève jamais et rapporte réellement sous Next ET sous tsx — ✅

- **Sous tsx, mesuré avec le paquet installé.** Un script `tsx` important l'aide donne :
  - `import * as Sentry` expose **29 clés**, sans `captureException` ni `captureMessage` ;
  - `createRequire(import.meta.url)("@sentry/nextjs")` porte les deux fonctions, et c'est **la même instance** (`cjs.captureException === ns.default.captureException`) ;
  - après `init({ beforeSend })`, les trois appels (`capturerException` avec `tags`, `capturerMessage` avec `{ level, extra }`, `capturerMessage` avec `"warning"`) **arrivent dans `beforeSend`**, avec le niveau, les tags et les extra intacts.
- **Sous Next (webpack).** J'ai lancé `next build --webpack --experimental-build-mode compile` avec les stubs de l'ADR 0026 : « Compiled successfully in 7.3min ». Dans `chunks/22491.js`, webpack a réécrit `createRequire(import.meta.url)("@sentry/nextjs")` en `c(290891)`, c'est-à-dire **le même module** que l'import statique. Il n'y a ni double instance de Sentry ni dépendance dynamique non résolue. L'appel direct (`e[a]`) est résolu en premier.
- **Ne lève jamais.** Chaque appel est enveloppé dans `try/catch`, et `chargerCjs` mémorise un échec (`null`). Les tests le couvrent : module sans fonction, et fonction qui lève.

## 3. Aucune donnée personnelle nouvelle vers Sentry — ✅

- Les arguments (`err`, `tags`, `extra`, message) sont identiques avant et après (cf. §1) : aucun contexte, aucun extra et aucun tag ajouté.
- Seule nuance : sous le worker, des événements qui n'atteignaient jamais Sentry (à cause du `TypeError`) partent désormais. Ils passent par l'`init` du worker (`sentry-worker-init.ts:64`, `optionsSentryServeur` → `piiScrubBeforeSend` / `piiScrubBeforeSendTransaction`). La même instance est confirmée au §2, et le test existant « un événement atteint réellement le client, dans le runtime du worker » est vert. Ces événements portent les mêmes champs que leurs jumeaux côté Next, qui partent déjà aujourd'hui.

## 4. Imports : worker, bundle navigateur, Edge — ✅

- `sentry-capture.ts` n'a pas de `server-only` (en-tête l. 1) et importe seulement `node:module` et `@sentry/nextjs`.
- Dans le build, la chaîne `sentry-capture` n'apparaît **dans aucun fichier de `.next/static`** (bundle navigateur), ni dans `middleware.js`, `proxy.js.map`, `edge-chunks/*` ou `edge-instrumentation.js`. `node:module` et `createRequire` sont absents de `.next/static`.
- `instrumentation.ts` ne l'atteint que dans la branche `NEXT_RUNTIME === "nodejs"` (l. 6-22).

## 5. Tests réels — ✅ (avec une réserve, cf. R3)

- Les 118 tests de `src/lib/observability`, `src/server/queue/lib` et `analysis-sans-capture-exception` sont verts.
- Les 150 fichiers de spec qui importent un module touché sont verts : 2 179 tests passés, 5 sautés. Les specs qui espionnent `captureException` via `vi.mock` passent toujours, car l'aide relit l'espace de noms à chaque appel.
- **Ces tests discriminent.** Copiés sur `main`, `aucun-module-du-worker-n-appelle-sentry-a-nu.spec.ts` (« aucun module atteignable ne porte d'appel nu ») et `analysis-sans-capture-exception.spec.ts` **échouent**. Sur la PR, ils passent.

## Remarques non bloquantes (suivi conseillé)

**R1 — Le cliquet ne voit que l'identifiant `Sentry.`.** Les accès par import dynamique lui échappent, et ils perdent le rapport en silence sous tsx (pas de masquage, grâce au `try/catch`) :
- `src/server/notifications/channels/sentry.ts:27` charge `await import("@sentry/nextjs")`. Ensuite `sentry.addBreadcrumb` (l. 69) lève, l'erreur est absorbée et la fonction rend `false` ; `signalerIncident` (l. 53) ne rapporte rien. **Le canal Sentry du hub de notifications est donc muet dans le worker.**
- `src/server/notifications/channels/telegram.ts:269-272` : même motif, l'échec Telegram n'est pas rapporté depuis le worker.

Correctif : remplacer ces imports dynamiques par `import("@/lib/observability/sentry-capture")` (et, pour `addBreadcrumb`, ajouter une aide `ajouterFilAriane` sur le même principe). Étendre ensuite `APPEL_DIRECT` (`aucun-module-…spec.ts:23`) pour qu'il refuse tout `import("@sentry/nextjs")` dans un module atteignable, hors `sentry-capture.ts` et `queue/lib/sentry-worker*.ts`.

**R2 — Périmètre exempté.** `EXEMPTES = ["src/features/apporteurs-reseau/"]` (`aucun-module-…spec.ts:21`) laisse `src/features/apporteurs-reseau/facturation.ts:1141` (`Sentry.captureMessage`, IBAN_EMPREINTE_SECRET absent), qui est atteint par le worker. L'appel est sous `try/catch`, donc rien n'est masqué, mais l'alerte n'est pas envoyée depuis le worker. La PR l'annonce comme « traité à part » : à faire, puis retirer l'exemption pour que le cliquet couvre tout.

**R3 — Le test unitaire ne prouve pas l'envoi par le repli.** Dans `sentry-capture.spec.ts:27`, `vi.mock` n'intercepte pas `createRequire`. Le repli appelle donc le vrai paquet, sans `init`, et le test ne vérifie que l'absence d'exception. La preuve d'envoi sous tsx vient de ma mesure manuelle (§2), pas de la CI.

Correctif : ajouter un test qui lance `tsx` en sous-processus, sur le modèle de « le worker initialise Sentry », avec `init({ beforeSend })` et l'assertion qu'un événement émis par `capturerException` est reçu.

**R4 (détail) — Typage.** `hint?: unknown` (`sentry-capture.ts:41,50`) désactive la vérification de forme du second argument : une faute de frappe comme `extras` ou `tag` passerait la compilation. Correctif : typer avec `Parameters<typeof Sentry.captureException>[1]` et `Parameters<typeof Sentry.captureMessage>[1]`.
