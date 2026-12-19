# Relecture écran et usage — PR #4166 (affichage d'une commission liée à un examen d'appel)

**Verdict : À CORRIGER** (un défaut bloquant côté console ; l'espace apporteur est bon avec réserves).

**Tête relue : `9dd5e83f72ff9dae8add8bd31b56202f21fac88b`** (branche `claude/commission-examen-affichage`), diff contre `origin/main` (56aefea030). La PR n'a pas été modifiée. L'argent relève d'une autre relecture.

Données : 100 % fictives (apporteurs « Alice Exemple » et « Bruno Temoin », entreprises « Atelier En Examen », etc.), base PostgreSQL locale jetable, aucun montant réel. Captures dans `captures/`.

## Ce qui a été joué

Un apporteur avec cinq cas (commission normale, en examen depuis 2 jours, examen clos favorable, clos défavorable, ancienne en examen depuis 40 jours, plus une ancienne versée) et un apporteur témoin sans examen. Espace actuel et espace V10, à 360, 390 et 1280 px ; console `apporteurs/commissions` à 360, 390 et 1280 px.

| Cas                           | Ce que voit l'apporteur                                                                              |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| normale                       | rien de plus                                                                                         |
| en examen                     | « En cours de vérification. Nous vous répondons avant le 1 janvier 2027. »                           |
| clos favorable                | « Vérification terminée. Votre commission suit son cours. »                                          |
| clos défavorable (non retenu) | aucune phrase (voulu par la PR)                                                                      |
| ancienne, examen > délai      | « En cours de vérification. Nous revenons vers vous. » (sans date : bon, pas de date passée promise) |
| ancienne versée               | rien de plus                                                                                         |

## Constats

### 1. BLOQUANT — console : les virements entièrement en examen n'apparaissent nulle part

`src/app/[locale]/(admin)/[adminPrefix]/apporteurs/commissions/page.tsx:362` (liste `enExamenSeules`) est écrite **à l'intérieur** du bloc « Commandes à attribuer », ligne 337 (`aAttribuer.length > 0 ?`).

- Ce qui se voit (joué, `captures/console-virements-360.png`) : le bloc « Virements à faire (3 · 311 €) » affiche **« 2 virements attendent la fin d'un examen. »** (ligne 387 et suivantes), puis la liste de 3 autres virements. Les deux virements annoncés ne sont **listés nulle part** : ni nom, ni phrase « Versement en attente », ni lien « Voir la demande », ni date limite. L'équipe lit un compteur sans pouvoir retrouver quoi.
- Inverse, quand il y a des commandes à attribuer : ces virements apparaîtraient sous le titre « Commandes à attribuer », au mauvais endroit (non joué, lu dans le code).
- Les tests de la PR ne le voient pas : ils vérifient le calcul, pas l'emplacement.
- Plus petit correctif : sortir le `<ul>` de `enExamenSeules` du bloc « Commandes à attribuer » et le placer dans le bloc « Virements à faire », sous la phrase d'en-tête (lignes ~387-396), avec un test de rendu qui exige le nom de l'apporteur quand `aAttribuer` est vide.

### 2. RÉSERVE — apporteur : la phrase se noie et ne dit ni quoi faire ni ce qu'il en est du virement

`src/app/apporteur/dossier/[id]/[jeton]/_vues/VueMesCommissions.tsx:67` et `…/_v10/commissions/LigneCommission.tsx:92` (captures `A-mes-*`, `A-v10-*`).

- La phrase est un `<p>` ordinaire, même corps et même poids que la ligne « Commission due · facture n° … échéance indiquée sur la facture : 24 décembre 2026 » juste au-dessus. À 360 px elle est la dernière ligne d'un bloc de six ; un novice peut ne pas la voir.
- Elle ne dit jamais « vous n'avez rien à faire » (le novice se demande s'il doit appeler, renvoyer un document).
- Contradiction visible : la carte affiche « échéance : 24 décembre 2026 » et « Télécharger la facture », mais la réponse est promise « avant le 1 janvier 2027 », et les blocs « Prochain versement » / « Virement à venir » en haut **omettent** cette commission sans le dire. Le novice ne sait pas si son virement est retardé.
- Plus petit correctif : ajouter à la phrase en cours « Vous n'avez rien à faire. Votre virement attend cette vérification. » (une phrase de plus dans `textes-verification.ts`), et la mettre en gras ou en première ligne de la carte.

### 3. RÉSERVE — clos défavorable : une commission « due » avec échéance, sans explication

Cas « Cabinet Examen Defavorable » : la carte garde « Commission due · … échéance : 24 décembre 2026 », avec facture téléchargeable, et elle est absente des virements à venir. La PR assume que « sa notification est à part » ; si cette notification n'existe pas ou n'est pas arrivée, l'apporteur voit un montant dû qui ne vient jamais. Aucun motif interne n'est montré (bon). Correctif : une phrase neutre, ou vérifier que la notification est bien émise avant la mise en ligne.

### 4. MINEUR — « le 1 janvier 2027 »

Le format de date existant écrit « 1 janvier » (au lieu de « 1er janvier »). Antérieur à la PR (même formateur que les autres dates), à corriger ailleurs.

### 5. MINEUR — double mention possible

Dans mon jeu de données, chaque entreprise porte aussi « En attente d'une réponse — nous revenons vers vous » (statut d'attribution, absent de mon amorçage de réservations, identique sur `main`). Si cela se produit en vrai, deux phrases « nous revenons vers vous » se suivent. À vérifier sur des données réelles.

## Ce qui est bon

- **Sans examen, écrans identiques à `main`** : HTML et texte de l'apporteur témoin comparés octet à octet, espace actuel et V10, pages `mes-commissions` et `commissions` : aucune différence. Pour l'apporteur avec examens, la seule différence est l'ajout des trois phrases.
- Mots simples, aucun terme juridique ou technique, aucun motif interne ni lien vers la demande côté apporteur.
- Aucun débordement horizontal à 360, 390 et 1280 px (`scrollWidth` = `clientWidth`) sur l'espace et la console.
- Pas de date passée promise ; la date est omise quand le délai est dépassé.
- Clavier et annonces : page rendue côté serveur, aucun élément interactif ajouté côté apporteur, donc rien à annoncer ; côté console `role="status"` sur l'en-tête, correct.

## Commandes lancées (tête 9dd5e83f)

- `tsc --noEmit` : OK (code 0, avec `--max-old-space-size=10000` ; le tas par défaut de 8 Go est insuffisant).
- `eslint` sur les fichiers `.ts/.tsx` touchés : OK, aucune sortie.
- `vitest` : les deux specs unitaires de la PR + `tests/unit/ci`, sans `DATABASE_URL` exporté : **248 fichiers, 2269 tests passés, 11 sautés, 0 échec**.

## Non vérifié

- Les deux specs d'intégration de la PR (`tests/integration/apporteurs/commission-examen-affichage.spec.ts`, `versement-pendant-un-examen.spec.ts`) : non lancées (base exigée nommée « test »).
- Contrastes : non mesurés (pas d'outil d'audit lancé) ; la phrase reprend la couleur et la taille du texte voisin, donc au moins celles de l'existant.
- Lecteur d'écran réel : non essayé. Navigation au clavier : aucune nouveauté interactive côté apporteur, pas testée au clavier.
- Console avec des commandes à attribuer, et avec examen ouvert sur une partie seulement d'une autofacture : lus dans le code, non joués.
- Données réelles et déploiement : aucun.
