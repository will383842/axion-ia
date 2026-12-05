# Dépôt d'un article du plan 365 rédigé hors de l'application

Deux façons de produire un article du plan 365 :

1. **API Claude** (chaîne existante, `CONTENT_PLAN_365`) ;
2. **rédaction hors de l'application** (abonnement Claude de la personne), puis **dépôt** par ce
   script dans la même chaîne de relecture.

Le dépôt ne fait **aucun appel payant** (ni génération, ni Voyage), ne lit **aucun jeton
d'abonnement**, **ne publie rien** et ne met rien en file. Il crée un `ContentGenJob` dans le même
état qu'un article généré en attente : `needs_review` + fiche `ReviewQueue` en attente, visible
dans la console (relecture) avec _Publier_ / _Renvoyer_. La publication exige toujours une
approbation humaine (garde plan 365). Aucune migration.

## Lancer

Depuis le serveur, dans le conteneur **worker** (il porte `src/` et `tsx`) :

```bash
# essai à blanc (par défaut) : contrôle tout, n'écrit rien
docker exec -i <conteneur-worker> node_modules/.bin/tsx \
  src/server/content-gen/depot/deposer.ts --id E01 < article.md

# écriture réelle
docker exec -i <conteneur-worker> node_modules/.bin/tsx \
  src/server/content-gen/depot/deposer.ts --id E01 --ecrire < article.md
```

`--id` est l'identifiant du sujet dans le plan (`E01`, `C035`…). Code de sortie : `0` essai ou
dépôt réussi, `2` refus (rien d'écrit), `1` erreur d'usage ou panne.

## Format du fichier

Un en-tête entre deux lignes `---`, puis le corps en markdown.

```markdown
---
titre: Comment former une équipe à l'IA ?
slug: former-equipe-ia
meta_description: Une méta description de 140 à 160 caractères, avec le bénéfice et le mot-clé.
mot_cle: former équipe ia
meta_titre: Former une équipe à l'IA (facultatif, 49 car. max)
tags: formation, ia
reponse_directe: facultatif ; sinon le 1er paragraphe avant le premier ##
point_cle: facultatif
---

Réponse directe de 40 à 80 mots, qui contient le mot-clé (1er paragraphe avant le premier `##`).

## Première section

Paragraphes, **gras**, _italique_, [lien](https://exemple.fr), listes `- ` ou `1. `, citations `> `.

### Sous-section

## FAQ

### Une question ?

Réponse en texte (40 à 55 mots conseillés).

### Une autre question ?

Réponse.

## Sources

- [INSEE — titre](https://www.insee.fr/…)
- [DARES — titre](https://dares.travail-emploi.gouv.fr/…)
```

Règles :

- **Obligatoires** : `titre`, `slug` (minuscules, chiffres, tirets), `meta_description`, `mot_cle`,
  une réponse directe, au moins une section `## …`. Clés d'en-tête acceptées sans accent ni
  majuscule (`mot-clé` = `mot_cle`) ; toute autre clé est refusée.
- **Titre** : le titre publié est celui du **plan** (comme à la génération) ; un titre différent
  dans le fichier est remplacé et signalé.
- `## FAQ` (ou `## Questions fréquentes`) : une `### Question` par entrée, réponse en dessous.
  `## Sources` : liens `http(s)` seulement. Ces deux sections ne vont pas dans le corps ; les
  sources sont posées en section « Sources » comme à la génération.
- **Tableaux** : syntaxe markdown à barres (`| A | B |`, ligne `| --- | --- |`, puis les lignes) →
  vrai `<table>` (`thead`/`tbody`), comme un article généré ; l'alignement `:--:` est ignoré. Une
  ligne à barres sans ligne de séparation reste du texte. Les cellules acceptent gras, liens, code.
- **Apports originaux** (critère B07 de la porte) : `<!--apport:B-->…<!--/apport-->`, type `A`
  (exemple), `B` (chiffre sourcé, lien externe + année), `C` (angle PME française) ou `D`. Même
  grammaire que la génération (`porte-qualite/apports.ts`, casse et espaces libres), seul HTML brut
  accepté. La porte les lit ; ils sont **retirés avant stockage** : jamais dans `bodyHtml`,
  `bodyText`, la FAQ, ni à l'écran. Le texte entre les marqueurs reste dans l'article. Sans
  marqueur, B07 reste en défaut, comme à la génération (aucun critère modifié).
- Pas de `<h1>` : le titre est rendu par la page. HTML brut échappé ; le HTML final est assaini
  comme toute sortie du générateur.
- Conseils signalés en avertissement (sans refuser) : méta 140-160 caractères, réponse directe
  40-80 mots, FAQ de 4 questions ou plus, au moins une source.

## Contrôles (gratuits, les mêmes que la génération)

Refus (rien n'est écrit) : sujet inconnu ; clé `plan365:v1:<id>` déjà prise (**jamais deux fois**,
même annulée) ; format invalide ; sujet écarté par le pré-contrôle du plan (règles de marque,
interdits, doublon publié) ; slug déjà publié ; **interdits de publication** sur toute la surface
(titre, méta, slug, réponse, FAQ, corps…) ; doublon de titre avec un job récent.

Déposé avec **barrières de relecture** (visibles à l'écran) : section manquante, texte trop court
(< 850 mots), accroche trop proche d'un article publié, structure H2/H3 trop proche, soft-404.
Notes SEO, lisibilité, qualité calculées par les mêmes fonctions ; **verdict de la porte qualité**
consigné dans `content_quality_verdicts` (mode « ombre », comme en observation).
