# R42 · Règle du proxy « origine Cloudflare » et contrôle en lecture

Deux workflows **manuels**, réservés au propriétaire du dépôt, sur `main` seulement.

## Avant la première fois

Le secret `HETZNER_HOST` (adresse du serveur) doit exister : aucune adresse n'est écrite dans ces workflows, et une
simple variable de dépôt s'afficherait dans le journal. Sans lui, ils s'arrêtent avant toute connexion. `HETZNER_SSH_KEY`,
`COOLIFY_URL`, `COOLIFY_API_TOKEN`, `COOLIFY_APP_UUID`, `COOLIFY_WORKER_APP_UUID` et les secrets `R2_*` servent déjà à d'autres workflows.

Obligatoire : la variable de dépôt `EMPREINTE_HOTE_SSH`, empreinte de la clé d'hôte du serveur (`SHA256:…`, rendue sur le
serveur par `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`). Seule la clé d'hôte qui porte cette empreinte est
acceptée ; variable absente, les deux workflows s'arrêtent avant toute connexion.

## `controle-production-lecture.yml`

```bash
gh workflow run controle-production-lecture.yml
```

Des lignes prévues et une note, rien d'autre : antivirus depuis le site et depuis le worker (oui / non),
`CANDIDATS_REPONSES_RECUES_ENABLED` dans le worker (allumé / éteint), version majeure de Traefik (« 3.x »), dossier dynamique surveillé
(oui / non), noms des points d'entrée, date du dernier passage du miroir des documents, puis :

- **espaces de copie verrouillés** : `axion-ia-backups-base-immutable` depuis le serveur, avec les clés que la
  sauvegarde quotidienne lit dans le conteneur du site ; ce même espace et `axion-ia-backups-immutable` depuis le
  runner, avec les secrets R2 de la CI. « lisible », « refusé » (les clés n'y ont pas droit) ou « injoignable » (pas de
  réponse, panne, ou espace introuvable à cette adresse). **La lecture ne prouve pas l'écriture** : aucun objet d'essai
  n'est déposé, il y resterait ;
- **deux nombres**, lus dans une transaction en lecture seule : sessions de test interne, et inscriptions de test
  interne dont la session ne l'est pas ;
- **contrat apporteur, version suivante déjà signée ou proposée** (même transaction) : « aucune » ou « au moins une »,
  jamais un nombre. Un avenant décliné ou retiré compte aussi. « au moins une » laisse le run vert : lire la ligne.

- **scripts de sauvegarde du serveur** : pour chacun, identique à celui de `main` (« oui », « non », « absent »), par
  empreinte. « non » : le recopier (`scripts/vps/README.md`, « Redéploiement ») ;
- **certificat que l'origine sert pour coolify** : jours restants, et moyen de renouvellement de l'émetteur qui garde
  ce certificat. « http » passe par le port 80, que la règle ne ferme pas ; « dns » ne dépend pas de l'origine ;
  « tls » passe par le port 443, que la règle ferme à Let's Encrypt : ce certificat ne se renouvellerait pas ;
- **copie verrouillée de la base**, depuis le runner : âge du plus récent objet, nombre d'objets de moins de 48 h,
  taille plausible (au moins 1 Mo et la moitié du plus gros), verrou couvrant les copies quotidiennes. Le verrou ne se
  lit pas par l'API S3 : il demande le secret facultatif `CLOUDFLARE_R2_LECTURE_TOKEN` (jeton Cloudflare, lecture seule
  de R2). Sans lui : « non contrôlé (jeton absent) », et le run reste vert.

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

La simulation compare les plages aux listes officielles de Cloudflare, joue la règle sur le runner dans la même image de
Traefik que le serveur (désignée par son empreinte) et relève l'état de référence ; elle n'écrit
rien. Seul `OUI` exact écrit. Garder une session SSH ouverte pendant la première pose.

`poser` s'arrête sans rien écrire si :

- les plages diffèrent des listes officielles, ou si l'une d'elles est vide ou impossible à télécharger ;
- un déploiement est en cours ou en file (contrôlé avant le relevé, puis juste avant l'écriture) ;
- le port 80 ne redirige pas vers HTTPS sur `/`, `/app` et `/terminal/ws` ;
- la page, le port 80 ou un seul domaine publié par le proxy ne répond pas, même s'il ne répondait déjà pas la veille :
  une absence de réponse ne se compare pas. Retirer d'abord du proxy un domaine qui n'existe plus.
  Seule exception : une adresse `sslip.io` que Coolify crée seul (conteneur sans page web), muette avant la pose, est
  écartée ; le journal donne leur nombre.

**IPv6** : contrôlée depuis le runner et depuis le serveur lui-même. « non vérifié » veut dire « pas de réponse », jamais
« bon » : le runner de GitHub n'a en général pas d'IPv6. Une réponse autre que 403 après la pose fait retirer le fichier.

Le contrôle qui suit la pose exige : la règle agit ; l'API passe toujours par Cloudflare ; la page et le port 80
répondent comme avant ; tous les autres domaines publiés par le proxy aussi. Sinon le fichier est retiré tout seul.
Si le run disparaît, le serveur retire lui-même un fichier non confirmé, 15 minutes après la pose.
Si le serveur redémarre pendant ces 15 minutes, ce retrait n'a pas lieu : `etat` signale alors une pose jamais confirmée,
et il faut lancer `retirer`.

## Retour arrière

```bash
gh workflow run origine-cloudflare.yml -f action=retirer -f domaine=coolify -f confirmer=OUI
```

Quelques secondes, sans redémarrage, même si le proxy est arrêté ou n'est plus conforme : l'étape « État » peut alors être
en échec, le retrait a lieu quand même. À la main, en SSH : supprimer
`/data/coolify/proxy/dynamic/origine-cloudflare.yaml`, et lui seul.

## Changer la règle

Les plages viennent de `src/lib/client-ip-core.ts` ; `tests/unit/ci/origine-cloudflare.spec.ts` rougit si les deux
listes diffèrent. Après fusion : `retirer`, puis `poser` (une règle en place n'est jamais écrasée). `poser` compare
aussi la règle aux listes officielles de Cloudflare ; pour une règle déjà en place, relancer la simulation de temps en temps.
