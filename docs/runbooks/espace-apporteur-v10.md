# Espace apporteur, nouvel écran (V10)

Mode d'emploi : allumer le nouvel espace, l'éteindre, vérifier. Puis le suivi des erreurs et le
seuil qui fait éteindre.

⛔ **Aucun allumage sans l'accord écrit de la direction, pour ce geste-là.** Un accord pour le
dossier d'essai ne vaut ni pour des pilotes, ni pour tous. Les gestes sont faits par la personne
chargée des mises en ligne. Éteindre ne demande aucun accord.

⚠️ Aucun identifiant de dossier dans ce dépôt (public), ni dans une PR ou un commentaire. La liste
des pilotes est tenue dans le dossier interne (y noter aussi l'accord de la direction et la durée
mesurée du retour arrière).

## En bref

| Je veux                     | Réglage (site seulement)        | Valeur                           |
| --------------------------- | ------------------------------- | -------------------------------- |
| L'essai ou des pilotes      | `APPORTEUR_ESPACE_V10_PILOTES`  | identifiants de dossiers         |
| Allumer pour tous           | `APPORTEUR_ESPACE_V10_ENABLED`  | `true`                           |
| **Tout éteindre**           | `ENABLED` **et** `PILOTES`      | `false`, puis liste vide         |
| La console du nouvel espace | `APPORTEUR_CONSOLE_V10_ENABLED` | `true` / `false` (voir plus bas) |

- Seule la valeur exacte `true` allume. Absent = éteint.
- Un pilote voit le nouvel espace **même** interrupteur éteint : mettre `ENABLED` à `false` ne
  suffit pas tant que la liste n'est pas vide.
- Le nouvel espace n'a ni tâche de fond ni table : rien à poser sur le worker, rien à migrer.
  Exceptions, si on les a allumés : carnet, compléments d'entreprise, retours. Ils ont leurs tables et
  leurs propres réglages, à éteindre à part.
- L'espace fermé (contrat terminé) et la signature ont eux aussi leur nouvel écran.

## Les deux outils

Deux actions GitHub, lancées depuis `main` (écran « Actions », ou `gh`) :

- **lire** : `coolify-lire-drapeaux.yml`. Lecture seule. Affiche `true`, `false`, `absent` et, pour
  les pilotes, leur **nombre** seulement.
- **poser** : `coolify-drapeau.yml`. Écrit le réglage puis redéploie (`redeploy` à `true`, défaut :
  le laisser). Allumer exige le champ `confirmation_allumage` = `ALLUMER <NOM_DU_REGLAGE>`.

⚠️ Poser les réglages V10 et écrire la confirmation demandent la version des outils livrée par la
PR « Outils : lire et allumer les réglages des apporteurs ». Avant de commencer, ouvrir l'action
« poser » : la liste `cle` doit proposer `APPORTEUR_ESPACE_V10_PILOTES`. Sinon, ne rien allumer.

```bash
gh workflow run coolify-lire-drapeaux.yml --ref main
gh run list --workflow=coolify-lire-drapeaux.yml --limit 1   # puis : gh run view <numéro> --log
```

Attendre la fin d'une action « poser » :

```bash
gh run list --workflow=coolify-drapeau.yml --limit 1   # vérifier que l'heure du lancement est bien la vôtre (il met quelques secondes à apparaître)
gh run watch <numéro>   # le numéro est dans la colonne ID de la liste
```

## Avant d'allumer (même pour le seul dossier d'essai)

- [ ] Les conditions d'allumage (dossier interne) sont entièrement cochées, recette et relectures
      comprises.
- [ ] L'accord écrit de la direction pour ce geste est noté dans le dossier interne.
- [ ] Le relevé quotidien des erreurs est prêt (plus bas).
- [ ] Aucune migration et aucune autre mise en ligne ce jour-là.
- [ ] `equipe.fenetre_rappel` (console, Apporteurs, « Interrupteurs du réseau ») reste allumé.
- [ ] Aucune mise en ligne en cours :

```bash
gh run list --workflow=deploy-coolify.yml --limit 3 --json status \
  --jq '[.[]|select(.status=="in_progress" or .status=="queued")]|length'   # attendu : 0
```

## Allumer pour un dossier d'essai ou des pilotes

**Le dossier d'essai** : un dossier de l'équipe, jamais celui d'un vrai apporteur, **contrat signé** et non restreint, dont la note interne commence par `ESSAI recette ` (avec l'espace). S'il n'existe pas, le faire créer par la session technique **avant** de demander le oui. Il en faut un second, hors de la liste, pour comparer.

1. Demander l'accord : « Peut-on allumer le nouvel espace pour un seul dossier d'essai de
   l'équipe, pendant deux jours ? »
2. Prendre l'identifiant du dossier : console, Apporteurs, ouvrir la fiche ; c'est la suite de
   caractères après `/apporteurs/` dans l'adresse. En minuscules, 20 au plus, séparés par des
   virgules, sans espace.
3. Poser la liste **complète** (elle remplace la précédente) :

```bash
gh workflow run coolify-drapeau.yml --ref main \
  -f cle=APPORTEUR_ESPACE_V10_PILOTES -f cible=site \
  -f valeur="<identifiant1>,<identifiant2>" \
  -f confirmation_allumage="ALLUMER APPORTEUR_ESPACE_V10_PILOTES"
```

4. Vérifier (section « Vérifier »). Le nombre de pilotes lu doit être celui de la liste.

L'essai d'équipe dure deux jours. Depuis la console, fiche du dossier d'essai : « Voir son
espace », puis « Ouvrir son espace ». Comparer les montants au centime avec la console, puis essayer
le retour arrière en le chronométrant.

⚠️ Sur un dossier d'essai, **tout est actif dès l'ouverture** : il n'y a ni mode consultation, ni
« Agir comme lui ». Une déclaration, un e-mail ou une signature y est réelle. N'utiliser que des
adresses de l'équipe et ne déclarer aucune vraie entreprise.

Sur un vrai dossier, l'espace s'ouvre en consultation ; le bouton du bandeau s'appelle « Agir à sa
place ».

## Allumer pour tous

Seulement après les deux jours d'essai d'équipe et l'essai sur des dossiers inventés, un par sorte
de contrat, un matin de semaine, sans autre mise en ligne, les PDF remis relus. Demander l'accord : « Peut-on allumer le nouvel espace pour tous, tel matin ? »

```bash
gh workflow run coolify-drapeau.yml --ref main \
  -f cle=APPORTEUR_ESPACE_V10_ENABLED -f cible=site -f valeur=true \
  -f confirmation_allumage="ALLUMER APPORTEUR_ESPACE_V10_ENABLED"
```

Puis vérifier, et tenir le relevé des erreurs sept jours. L'ancien espace reste en place au moins
30 jours ; le retirer demande un autre oui, et supprime le retour arrière.

## Éteindre (retour arrière)

Sans discuter dès que le seuil est atteint. Ne pas attendre : si une mise en ligne est en cours,
lancer quand même et vérifier à la fin.

**Pilote ou essai** : retirer le dossier de la liste (reposer la liste sans lui), ou la vider :

```bash
gh workflow run coolify-drapeau.yml --ref main \
  -f cle=APPORTEUR_ESPACE_V10_PILOTES -f cible=site -f valeur=""
```

**Allumé pour tous** : éteindre l'interrupteur, puis vider la liste :

```bash
gh workflow run coolify-drapeau.yml --ref main \
  -f cle=APPORTEUR_ESPACE_V10_ENABLED -f cible=site -f valeur=false
```

Attendre la fin de cette action avant de lancer la suivante (la liste vide, commande ci-dessus) :

```bash
gh run list --workflow=coolify-drapeau.yml --limit 1   # vérifier que l'heure du lancement est bien la vôtre (il met quelques secondes à apparaître)
gh run watch <numéro>   # le numéro est dans la colonne ID de la liste
```

Si l'outil refuse la valeur vide, ou si GitHub est indisponible : dans Coolify, application du
**site**, variables d'environnement, vider `APPORTEUR_ESPACE_V10_PILOTES` (ou mettre
`APPORTEUR_ESPACE_V10_ENABLED` à `false`), puis **Redeploy**. « Restart » ne relit pas les
variables.

**Durée visée : 10 minutes** entre la décision et l'ancien espace servi. Ce chiffre est un
objectif, pas une mesure : la mesure est faite pendant l'essai d'équipe et notée ici.

**Ce qui revient** : l'espace actuel, entier. **Ce qui reste**, valable dans les deux espaces :
avenants acceptés, appels déclarés, demandes de changement de compte ou d'e-mail, photos changées,
règlements acceptés. Le worker des e-mails, lui, ne revient jamais en arrière.

## Vérifier (après chaque allumage ou extinction)

1. L'action « poser » est verte.
2. Dans Coolify, le redéploiement du site est terminé avec succès (l'action le lance sans
   l'attendre).
3. L'action « lire » montre sur le **site** la valeur attendue : `true`, `false` ou `absent`, et le
   nombre de pilotes (« 0 pilote(s) » ou `absent` = personne). Elle lit le réglage posé, pas ce que
   le serveur sert : le point 4 reste obligatoire.
4. Depuis la console, fiche du dossier d'essai, « Voir son espace » puis « Ouvrir son espace »
   (administrateurs) : ouvrir l'accueil, les commissions et « Mes documents » (dans le nouvel
   espace : « Mon compte »). La photo : nouvelle page allumé ; éteint, elle
   se trouve dans « Mes documents » et l'adresse de la nouvelle page (elle finit par `/photo`) ramène à l'accueil du dossier, c'est
   normal. Allumé pour ce dossier : nouveau dessin. Éteint : ancien dessin. Un dossier d'essai hors
   liste garde l'ancien dessin tant que « pour tous » est éteint.
5. Aucun document, montant ou avenant introuvable, aucune erreur nouvelle (relevé ci-dessous).

## La console du nouvel espace

Geste à part, à une autre date qu'un allumage de l'espace, et sans migration ce jour-là. Avant :

- les conditions de la console sont entièrement cochées (dossier interne),
  dont « rien de perdu », les listes et exports, et les mêmes chiffres que l'espace ;
- les comptes administrateurs se protègent par la double authentification (console, écran
  `2fa/setup`) ;
- la recette de la console est faite, sans défaut ouvert ;
- les droits des rôles limités sont vérifiés (écrans, menus, exports) ;
- l'accord écrit de la direction.

```bash
gh workflow run coolify-drapeau.yml --ref main \
  -f cle=APPORTEUR_CONSOLE_V10_ENABLED -f cible=site -f valeur=true \
  -f confirmation_allumage="ALLUMER APPORTEUR_CONSOLE_V10_ENABLED"
```

Éteindre : même commande avec `-f valeur=false`, sans confirmation.

## Suivi des erreurs : quand éteindre

### Ce que porte une erreur

Deux étiquettes dans Sentry, sur les erreurs serveur de l'espace apporteur
(`src/instrumentation.ts`) :

| Étiquette | Valeurs                                                                      |
| --------- | ---------------------------------------------------------------------------- |
| `ecran`   | le modèle de la route (`/apporteur/dossier/[id]/[jeton]/...`), ou `autre`    |
| `espace`  | `actuel`, `v10`, ou `inconnu` (pilotes désignés et dossier non identifiable) |

`espace` dit ce que l'interrupteur et la liste des pilotes donnent à cet apporteur.

⚠️ **Limite.** Les erreurs survenues **dans le navigateur** n'arrivent pas dans Sentry depuis
l'espace apporteur (la règle de sécurité de ses pages n'autorise que le site lui-même) : « zéro » ne
prouve rien. Pendant l'essai d'équipe, garder la console du navigateur ouverte pendant les parcours,
sur ordinateur au moins, et noter les erreurs dans le relevé.

### Relevé quotidien

Tenu chaque jour pendant les deux jours d'essai d'équipe et les sept jours après l'ouverture à tous, et
noté dans le dossier interne.
Dans Sentry, sur la production :

1. Erreurs qui ont l'étiquette (`has:ecran`), groupées par `ecran`, sur les dernières 24 h.
2. Le même comptage sur les mêmes 24 h de la semaine d'avant.
3. Erreurs `ecran:autre` : les ouvrir une par une et dire de quel écran elles viennent.
4. Erreurs de la console : elles n'ont pas l'étiquette `ecran`, les chercher par `transaction`
   contenant `/apporteurs`.
5. Documents, montants ou avenants signalés introuvables (suivi des erreurs et retours reçus).
6. Ouvrir l'écran « Challenge » des dossiers d'essai et le comparer à la console. « Momentanément
   indisponible » : la lecture est en panne. La liste « Vos challenges » de l'accueil du nouvel
   espace, elle, disparaît sans rien envoyer à Sentry quand sa lecture échoue.

Ne pas compter les erreurs qui portent `service: alerte-urgente` : c'est une alerte Telegram non
partie, pas une panne d'écran.

Modèle, à recopier (ne jamais y coller d'adresse ni d'identifiant) :

```
Relevé des erreurs, espace apporteur — AAAA-MM-JJ, fait à HH:MM
| Écran (modèle) | Espace | 24 h | Même jour, semaine d'avant | Argent / contrat / accès ? |
|----------------|--------|------|----------------------------|----------------------------|
|                |        |      |                            |                            |
Erreurs « autre » examinées :
Erreurs de la console :
Écran « Challenge » comparé à la console :
Document, montant ou avenant introuvable : non / oui (lequel)
Seuil atteint : non / oui -> éteint à HH:MM
```

### Seuil qui fait éteindre, sans discuter

- **une seule** erreur sur un écran d'argent, de contrat ou d'accès ;
- **ou trois** erreurs du même écran en 24 heures ;
- **ou** un document, un montant ou un avenant introuvable.

| Famille | Écrans (après `/apporteur/dossier/[id]/[jeton]`, sauf mention)                                                                |
| ------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Argent  | `/commissions`, `/mes-commissions`, `/factures...`, `/releves/...`, `/fiche-commissions`, `/challenge...`                     |
| Contrat | `/contrat`, `/avenant...`, `/charte`, `/documents`                                                                            |
| Accès   | la page d'accueil du dossier, et `/apporteur/dossier/retrouver`, `.../compte/...`, `.../email/...`, `.../demande-contrat/...` |

« Sans incident » veut dire : relevé fait **chaque jour** et seuil jamais atteint. Un jour sans
relevé ne compte pas.

### Vérifier en préproduction

⚠️ **Non fait** (préproduction non accessible au moment d'écrire ce lot).

1. Sur la préproduction, avec `SENTRY_DSN` posé et un dossier d'essai inventé.
2. Provoquer une erreur sur une page de l'espace (par exemple en rendant la base de la
   préproduction indisponible le temps d'un chargement), puis sur un bouton (action).
3. Dans Sentry, chercher `ecran:"/apporteur/dossier/[id]/[jeton]/commissions"` : l'erreur doit
   sortir, avec `espace`.
4. Lire les deux étiquettes : ni jeton, ni identifiant.
