# R43 — Mode télé (pic de visites annoncé)

- **Code** : R43
- **Version** : 1.0
- **Date dernière maj** : 2026-12-29
- **Sévérité** : 🟡 **P1 — important** (préparation d'un pic connu à l'avance)
- **Impact si non traité** : site lent ou indisponible au moment où le plus de monde arrive.

## Trigger

Passage à la télévision (ou tout pic annoncé : radio, grand média, campagne).

## Ce qu'il faut savoir avant

- Le serveur de production héberge **aussi** le staging, le worker, l'espace apporteurs, DocuSeal et le
  Studio. ⛔ **Aucun test de charge contre le site en ligne ni contre le staging.**
- Le serveur travaille déjà pour d'autres services avant tout pic. Les relevés de charge sont dans la
  documentation privée : ⛔ ne pas les recopier ici (dépôt public).
- `/fr/appel` n'est pas mise en cache : elle est rendue à chaque visite
  (`src/app/[locale]/appel/page.tsx`, `Cache-Control: private, no-cache, no-store` mesuré le 2026-08-27).
- Une adresse unique (`?fbclid=…`) arrive en principe au serveur, faute d'entrée de cache.
  **À VÉRIFIER** dans les réglages Cloudflare (clé de cache).

## Prérequis

- Droits sur GitHub (workflows), Coolify, Cloudflare et Hetzner. Les accès ne sont pas écrits ici.
- La date et l'heure du passage, et une personne devant l'écran pendant la diffusion.

## Étapes

### J-7

1. **Mesurer** (hors production) : `gh workflow run test-de-charge.yml`
   (`.github/workflows/test-de-charge.yml`, script `scripts/load-test-pic-tele.js`). Le dépôt
   est public : le rapport de chaque mode est joint au run **chiffré** (`rapport-charge.cms`). Le lire avec
   la clé privée, gardée hors du dépôt : `openssl cms -decrypt -inform PEM -in rapport-charge.cms -inkey <clé>`. C'est un **ordre de grandeur**, jamais une garantie (limites écrites dans le résumé).
2. **Décider d'agrandir le serveur, et le faire maintenant si c'est oui.** Un changement de type Hetzner
   **arrête le serveur** (site et tous les autres services) : jamais le jour même. Pour pouvoir revenir en
   arrière, **ne pas agrandir le disque**. **À VÉRIFIER** dans Hetzner : types disponibles, durée de
   l'arrêt, prix. Sauvegardes récentes avant l'arrêt (`scripts/backup-*.sh`, état **à vérifier**).
   Après redémarrage : `/api/healthz` répond, site, worker, staging, espace apporteurs et DocuSeal aussi.
3. **Fusionner ce qui doit être en ligne**, dont le drapeau `APPEL_CACHE_COURT`.
   Il est livré par la PR #5676, éteint par défaut, lu par le **site** seul : `/fr/appel` est gardée
   60 s en copie. Seule la valeur `true` exacte l'allume (`src/lib/http/cache-court-appel.ts`).

### J-1

1. **Allumer `APPEL_CACHE_COURT`**, avec l'accord du fondateur : workflow `coolify-drapeau.yml`, cible
   `site` (la cible par défaut redéploie aussi le worker, pour rien), valeur `true`, `redeploy=true`.
   Relire l'état avec `coolify-lire-drapeaux.yml`. À faire **avant** le gel. Ensuite, contrôler `/fr/appel` (commande ci-dessous) et une réservation de bout en bout.
2. **Geler les fusions et les mises en ligne** : ne plus rien fusionner sur `main`, ne lancer aucun
   workflow de mise en ligne, ne changer aucun drapeau. Chaque mise en ligne **vide tout le cache
   Cloudflare** (`purge_everything`, job `deploy` de `.github/workflows/deploy-coolify.yml`) et redémarre
   le site. Prévenir toutes les sessions et personnes qui fusionnent ; les PR restent en brouillon.
3. **Vérifier qu'aucune mise en ligne n'est en cours ni en retard.** La première commande doit rendre `0`,
   les deux suivantes le même commit. S'ils diffèrent, le passage planifié peut mettre en ligne pendant la
   diffusion : attendre qu'il ait fini, ou régler la panne avant.

   ```bash
   gh run list --workflow=deploy-coolify.yml --limit 30 --json status \
     --jq '[.[]|select(.status!="completed")]|length'
   curl -sI https://axion-ia.com/fr | grep -i '^x-axion-build-sha'
   gh api repos/{owner}/{repo}/commits/main --jq .sha
   ```

### H-1

1. **Mettre le générateur d'articles en pause** : console d'administration, Content-gen › Réglages ›
   Kill switch (`src/server/actions/content-gen/kill-switch.ts`, voir [R01](./R01-kill-switch.md)).
   Les nouvelles générations sont refusées. ⚠️ Passer par la console : la commande SQL de secours de R01
   écrit un champ `engaged` alors que le code lit `active`.
2. **Mettre le Studio en pause** (rendus et builds). **À VÉRIFIER** : aucun mécanisme de pause du Studio
   n'est dans ce dépôt. Même question pour le staging (arrêt temporaire dans Coolify).
   ⛔ Ne pas arrêter le worker du site : il envoie les e-mails de confirmation.
3. **Vérifier le cache des pages clés** :

   ```bash
   for p in /fr /fr/tarifs /fr/contact /fr/appel; do
     echo "== $p"
     curl -s -D - -o /dev/null -H 'Accept: text/html' "https://axion-ia.com$p" \
       | grep -iE "^(HTTP|cf-cache-status|cache-control|age|x-axion-build-sha)"
   done
   ```

   ⚠️ Pas de `curl -I` ici : `APPEL_CACHE_COURT` ne sert la copie qu'à une vraie visite de page (`GET` avec
   `Accept: text/html`). Avec `curl -I`, `/fr/appel` paraîtrait non mise en cache et ne serait pas réchauffée.

   Attendu au second passage : `cf-cache-status: HIT` sur `/fr`, `/fr/tarifs`, `/fr/contact`. `/fr/appel` :
   `BYPASS` sans le drapeau ; avec `APPEL_CACHE_COURT`, **à vérifier**. Un `BYPASS` ailleurs : chercher un
   `Set-Cookie` (`src/proxy.ts`) et contrôler la règle (`scripts/cf-cache-rule.mjs`, lecture seule sans
   `--apply`). Voir aussi [R20](./R20-cf-cache-stale.md).

   ⚠️ Durées de garde relevées le 2026-12-29 sur un build local, base vide : `/fr` `s-maxage=60`,
   `/fr/tarifs` 3600, `/fr/contact` 86400. Un `MISS` ou `EXPIRED` sur `/fr` une minute après n'est donc
   pas une panne. Valeurs en production : **à vérifier** avec la commande ci-dessus.

4. **Réchauffer le cache** : rejouer la boucle ci-dessus, et la répéter juste avant la diffusion. Le
   job `warm` de `deploy-coolify.yml` ne tourne qu'après une mise en ligne : ne pas en déclencher une pour
   cela. Le cache Cloudflare est propre à chaque centre de données : réchauffer depuis un poste en France.

### Pendant

Surveiller, sans rien déployer :

- le site lui-même, depuis un téléphone (4G) : `/fr`, `/fr/appel`, envoi d'un contact ;
- `https://axion-ia.com/api/healthz` ;
- processeur et mémoire du serveur (graphiques Hetzner ou Coolify, **à vérifier**) ;
- les alertes Telegram. L'uptime externe (`.github/workflows/uptime-external.yml`) est prévu toutes les
  5 minutes mais GitHub retarde souvent ses passages : ne pas compter dessus seul ;
- le disque (`scripts/vps/surveiller-disque.sh`, toutes les 10 minutes s'il est installé).

Si le site ralentit : vérifier que Studio et générateur sont bien en pause, arrêter le staging, ne **pas**
redémarrer le site pendant l'affluence (le redémarrage coupe tout le monde). Dernier recours, si le
serveur ne répond plus du tout : [mode maintenance](./maintenance-503.md) (`MAINTENANCE_SITE`), qui
redéploie et **fait perdre les formulaires** envoyés pendant la coupure.

### Après

1. Attendre que le trafic soit revenu à la normale (processeur proche de la médiane).
2. Éteindre `APPEL_CACHE_COURT` : même workflow, cible `site`, valeur `false` (le formulaire propose
   `true` par défaut), `redeploy=true`, sinon l'arrêt attend la prochaine mise en ligne.
3. Relâcher le kill switch (console, même page), reprendre le Studio et le staging.
4. Lever le gel. ⚠️ Une seule migration par mise en ligne : fusionner les lots en attente un par un
   (voir `AGENTS.md`).
5. Si le serveur a été agrandi : revenir au type précédent, à une heure creuse (nouvel arrêt du serveur).
6. Noter ce qui a été observé dans la documentation **privée**, ⛔ jamais ici (dépôt public).

## Vérification

- [ ] Avant : test J-7 lu, aucune mise en ligne en cours, `HIT` sur les pages en cache, générateur en pause.
- [ ] Après : kill switch relâché, gel levé, `/api/healthz` au vert, type de serveur voulu.

## Rollback

Chaque geste se défait dans la section « Après ». Le changement de type de serveur ne se défait que par un
nouvel arrêt, et seulement si le disque n'a pas été agrandi.

## Escalation

Le fondateur décide : agrandissement du serveur, gel, mode maintenance. Panne de mise en ligne :
[R10](./R10-coolify-deploy-fail.md). Retour arrière :
[retour-arriere-mise-en-ligne](./retour-arriere-mise-en-ligne.md).

## Lien ADR

ADR 0026 (image bâtie par GitHub Actions, tirée par Coolify).
