# R42 · Règle du proxy « origine Cloudflare » et contrôle en lecture

Deux workflows **manuels**, réservés au propriétaire du dépôt, sur `main` seulement.

## Avant la première fois

Le secret `HETZNER_HOST` (adresse du serveur) doit exister, ou à défaut la variable de dépôt `VPS_HOST` : aucune
adresse n'est écrite dans ces workflows. Sans elle, ils s'arrêtent avant toute connexion. `HETZNER_SSH_KEY`,
`COOLIFY_URL`, `COOLIFY_API_TOKEN`, `COOLIFY_APP_UUID`, `COOLIFY_WORKER_APP_UUID` et les secrets `R2_*` servent déjà à d'autres workflows.

## `controle-production-lecture.yml`

```bash
gh workflow run controle-production-lecture.yml
```

Douze lignes et une note, rien d'autre : antivirus depuis le site et depuis le worker (oui / non),
`CANDIDATS_REPONSES_RECUES_ENABLED` dans le worker (allumé / éteint), version de Traefik, dossier dynamique surveillé
(oui / non), noms des points d'entrée, date du dernier passage du miroir des documents, puis :

- **espaces de copie verrouillés** : `axion-ia-backups-base-immutable` depuis le serveur, avec les clés que la
  sauvegarde quotidienne lit dans le conteneur du site ; ce même espace et `axion-ia-backups-immutable` depuis le
  runner, avec les secrets R2 de la CI. « lisible », « refusé » (les clés n'y ont pas droit) ou « injoignable » (pas de
  réponse, panne, ou espace introuvable à cette adresse). **La lecture ne prouve pas l'écriture** : aucun objet d'essai
  n'est déposé, il y resterait ;
- **deux nombres**, lus dans une transaction en lecture seule : sessions de test interne, et inscriptions de test
  interne dont la session ne l'est pas.

Comment lire :

- « illisible » ou « inconnu » : contrôle impossible. Les autres contrôles ont lieu, puis le run est rouge. Un « non »,
  un « éteint », un « refusé » ou un « injoignable » laisse le run vert : lire les lignes.
- La date du miroir est celle de la dernière écriture de son journal. Elle dit qu'il a tourné, pas qu'il a réussi.

## `origine-cloudflare.yml`

Pour les domaines listés dans `scripts/vps/origine-cloudflare.yaml`, une demande HTTPS n'est servie que si elle vient
de Cloudflare ou d'un réseau privé ; sinon, 403. Les ports 22 et 80 ne changent pas. Rien n'est relancé.

Dans cet ordre, hors mise en ligne :

```bash
gh workflow run controle-production-lecture.yml
gh workflow run origine-cloudflare.yml -f action=etat   -f domaine=coolify -f confirmer=non
gh workflow run origine-cloudflare.yml -f action=poser  -f domaine=coolify -f confirmer=non   # simulation
gh workflow run origine-cloudflare.yml -f action=poser  -f domaine=coolify -f confirmer=OUI
```

La simulation joue la règle dans un Traefik de même version sur le runner et relève l'état de référence ; elle n'écrit
rien. Seul `OUI` exact écrit. Garder une session SSH ouverte pendant la première pose.

Le contrôle qui suit la pose exige : la règle agit ; l'API passe toujours par Cloudflare ; la page et le port 80
répondent comme avant ; tous les autres domaines publiés par le proxy aussi. Sinon le fichier est retiré tout seul.
Si le run disparaît, le serveur retire lui-même un fichier non confirmé, 15 minutes après la pose.

## Retour arrière

```bash
gh workflow run origine-cloudflare.yml -f action=retirer -f domaine=coolify -f confirmer=OUI
```

Quelques secondes, sans redémarrage. À la main, en SSH : supprimer
`/data/coolify/proxy/dynamic/origine-cloudflare.yaml`, et lui seul.

## Changer la règle

Les plages viennent de `src/lib/client-ip-core.ts` ; `tests/unit/ci/origine-cloudflare.spec.ts` rougit si les deux
listes diffèrent. Après fusion : `retirer`, puis `poser` (une règle en place n'est jamais écrasée). Une plage nouvelle
chez Cloudflare et absente ici serait refusée : comparer à la liste officielle avant chaque pose.
