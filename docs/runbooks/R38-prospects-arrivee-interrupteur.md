# R38 · Arrivée du prospect : allumer et éteindre `PROSPECTS_ARRIVEE_ENABLED`

Ce que ça allume (C7a) : après « Accepter » sur la bannière cookies, le site retient la page
d'arrivée (chemin public seul), un canal en un mot (google, bing, ia, direct, autre) et le jour.
Ces trois valeurs suivent ensuite le rendez-vous (`/appel/reserver`) et la demande de contact,
et alimentent l'onglet « Prospects » du pilotage SEO.

- Interrupteur lu par le **site seulement**. La purge à 13 mois du worker ne lit pas le drapeau :
  elle tourne toujours, même éteint (une trace déjà écrite est purgée après extinction).
- Allumé par la valeur exacte `true`. Tout le reste = éteint. **ÉTEINT par défaut.**

## Avant d'allumer

1. La notice cookies / vie privée (C7d) mentionne la page et le canal d'arrivée, et la bannière
   en parle. Sans elle, ne pas allumer.
2. La base porte les colonnes d'arrivée (migration du chantier C7a déjà déployée : vérifier,
   un déploiement vert ne le prouve pas, cf. AGENTS.md).
3. Le site est à jour (`curl -sI https://axion-ia.com/fr | grep -i x-axion-build-sha`).

## Allumer

```bash
gh workflow run coolify-drapeau.yml -f cle=PROSPECTS_ARRIVEE_ENABLED -f valeur=true -f cible=site
```

La cible `site` est la seule acceptée (le workflow refuse `les-deux` et `worker`). Il redéploie
le site : un simple « Restart » ne recharge pas la variable. Attendre la fin du job.

Vérifier : accepter la bannière sur une page publique ; le cookie d'arrivée apparaît ; un
rendez-vous de test montre sa page et son canal ; l'onglet Prospects n'affiche plus « éteint »
(les cases de moins de 3 personnes restent masquées, c'est voulu).

## Éteindre

```bash
gh workflow run coolify-drapeau.yml -f cle=PROSPECTS_ARRIVEE_ENABLED -f valeur=false -f cible=site
```

Effet : plus de cookie ni d'écriture ; l'onglet Prospects repasse à « éteint ». Les lignes déjà
écrites restent jusqu'à la purge à 13 mois (le worker la fait sans drapeau). Pour un effacement
immédiat, c'est une demande RGPD à traiter à part, pas ce runbook.
