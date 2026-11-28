VERDICT A CORRIGER sha=6b2c0ca8 (AUDIT) : src/services/tableau-creation.ts:1396, le prix prend la portée des prononciations sur `video.distribution[0]` AVANT la distribution réécrite à la l. 1413, et la commande prend celle d'APRÈS (prouvé : 21 c annoncés, 26 c pour le moteur) ; calculer `distribution` avant le prix et l'utiliser pour les deux, puis ajouter un test avec une prononciation à portée (la mutation 5 survit)

# Audit argent · sécurité · données : studio, branche `video/S2-16-c-v20l`

- Tête vérifiée : `6b2c0ca80e0a435e01bfd16040a8e8d2444871b9` (commence par `6b2c0ca8` : la tête n'a pas changé).
- Dépôt : `studio-axion-ia-public`, cloné en lecture seule dans le répertoire temporaire. Aucun fichier du Studio n'a été modifié ni poussé : les mutations et le test d'audit ont été retirés (`git status` propre côté `src/`, `tests/`).
- Dépendances : `pnpm install --frozen-lockfile` (avec un magasin temporaire : le magasin par défaut est en lecture seule).

## 1. Le diff (`git diff --stat origin/master...origin/video/S2-16-c-v20l`)

```
 src/moteurs/montage-tableau/index.ts               |   4 +-
 src/services/tableau-creation.ts                   |  13 +-
 .../tableau/prononciations-branchees-v20l.test.ts  | 243 +++++++++++++++++++++
 tests/usine/inventaire/tableau.test.ts             |   3 +-
 4 files changed, 260 insertions(+), 3 deletions(-)
```

- Diff petit et cohérent avec le nom de la branche : la base de prononciation est appliquée au tableau derrière un réglage `tableau.prononciations`, éteint par défaut. Il est figé dans les entrées du tableau au lancement, et le prix annoncé en tient compte.
- Chemins interdits : aucun fichier touché dans `.github/**`, `deploiement/**`, `outils/gardes/**` ou `scripts/echecs-connus.json`. Aucun secret ajouté. Les seuls ajouts dans `process.env` sont dans le test (`SESSION_SECRET` factice, empreinte argon2 d'un mot de passe de test).
- Données : aucune suppression ni exposition de données de personnes. Le diff lit `prononciations.lister()` et écrit un booléen dans les entrées de la vidéo.
- Garde de test : `tests/usine/inventaire/tableau.test.ts` passe de 4 à 5 constantes. C'est un ajout déclaré avec son motif (`etat: "eteint"`), et non un affaiblissement : aucune garde existante n'est retirée ni relâchée.

## 2. Tests et types

- `npx vitest run tests/tableau/prononciations-branchees-v20l.test.ts tests/usine/inventaire` : **13 fichiers, 298 tests, tous verts**.
- `npx tsc --noEmit -p .` (avec `--max-old-space-size=10240`, sinon le processus manque de mémoire) : la tête a des erreurs préexistantes (`remotion` absent, `RouteContext` et `LayoutProps` non générés). Je les ai comparées à celles de `origin/master` : **aucune erreur neuve**. La tête en a même 3 de moins que master, qui a avancé depuis.
- Chaque comportement ajouté a un test nommé d'après sa promesse : drapeau absent, `true`, base vide, valeurs autres que `true`, priorité des outils, retouche d'un tableau ancien, réglage absent, `true` exact, lecture en échec, prix égal au montant réservé. **Exception : la portée voix/personnage du prix**, voir les points 3 et 4.

## 3. Mutations (appliquées une à une sur la tête, puis annulées)

| #   | Mutation                                                                                        | Résultat                                                                       |
| --- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| M1  | `tableau-creation.ts:1396`, le prix ignore la base (`[]` même si le réglage vaut `true`)        | 🔴 rouge : « prix au lancement = montant réservé par le moteur, drapeau true » |
| M2  | `index.ts:421`, `=== true` retiré (toute valeur vraie allume)                                   | 🔴 rouge : « (d) drapeau autre que true exact »                                |
| M3  | `tableau-creation.ts:1394`, `.catch(() => true)` (lecture en échec = allumé)                    | 🔴 rouge : « (h) lecture du réglage en échec : éteint »                        |
| M4  | `index.ts:421`, `!reste.prononciations &&` retiré (la commande écrase la liste des outils)      | 🔴 rouge : « (i) des outils qui fournissent DÉJÀ leur liste l'emportent »      |
| M5  | `tableau-creation.ts:1396`, portée remplacée par `{}` (le prix ignore la voix et le personnage) | 🟢 **SURVIT** : 10/10 verts                                                    |

M5 survit parce que le test de prix n'inscrit qu'une prononciation **sans portée**. Le commentaire « même liste et même portée que la commande » n'est donc couvert par aucun test.

## 4. Défaut prouvé : le prix annoncé n'est pas le montant dépensé

Chemin de l'argent pour le tableau. `fabriquerVideoTableau` calcule le prix annoncé et exige un accord au moins égal. Ensuite le moteur du tableau rend `estimer() = 0` au lancement commun (`fabrication.ts`). La voix est contrôlée et réservée seulement dans le moteur (`fabriquer.ts:929`, `avantLecture: () => o.budget.verifierEtReserver(estimation)`). Ce contrôle a lieu **avant l'appel** : un plafond et un refus préalable existent bien, contre le budget du mois et les crédits.

Mais l'accord transmis à cette réservation est l'**estimation du moteur lui-même** (`tableau-branchements.ts:142`, `verifierEtReserverSelonOrigine(c.origine, …, e.centimes, …)`), et non le montant que Will a confirmé. La seule garantie que Will ne paie pas plus que ce qu'il a vu est donc que le prix de `fabriquerVideoTableau` soit égal à l'estimation du moteur.

Or :

- `tableau-creation.ts:1396` : la portée du prix vient de `video.distribution[0]`, lue **avant** `enregistrerScriptDuBrouillon` ;
- `tableau-creation.ts:1413` : la distribution écrite sur la vidéo, que lit `construireCommande` (`fabrication.ts:387`, `prononciationsActives(…, { voixId: distribution[0]?.voixId, personnageId: distribution[0]?.personnageId })`), est **remplacée** par `distributionDuTableau()` quand elle n'a pas de `personnageId`.

**Reproduction.** J'ai écrit un test d'audit temporaire, ajouté puis retiré du clone : il réutilise les aides du test de la branche et une base en mémoire.

1. Brouillon créé alors qu'aucun personnage « moi » n'existe : distribution `[{ role: "voix", source: "double" }]`.
2. Un « moi » (`moi-1`) est créé avant « Fabriquer », avec une prononciation réservée à ce personnage (`portee: { personnageId: "moi-1" }`). Le réglage `tableau.prononciations` vaut `true`.
3. Résultat :

```json
{
  "avant": [{ "role": "voix", "source": "double" }],
  "apres": [{ "role": "voix", "source": "double", "personnageId": "moi-1" }],
  "lance": "lancee",
  "prixAnnonce": 21,
  "moteur": 26
}
```

Will confirme 21 c. La commande porte la prononciation réservée au personnage, donc le texte lu est plus long et le moteur réserve 26 c, sans redemander d'accord. L'écart est borné par le budget du mois, mais **le montant confirmé n'est pas le plafond réel**. C'est exactement ce que le « correctif du prix » de cette branche prétend empêcher.

## 5. Ce qu'il faut faire

1. Dans `src/services/tableau-creation.ts`, calculer la distribution de lancement (aujourd'hui l. 1413 : `aJour.distribution.some(x => x.personnageId) ? aJour.distribution : await distributionDuTableau()`) **avant** le prix. La même valeur doit servir au contexte de `prononciationsActives` du prix (l. 1396) et être écrite sur la vidéo. Une seule source, comme pour le drapeau.
2. Ajouter dans `tests/tableau/prononciations-branchees-v20l.test.ts` un cas dont le nom dit la promesse, par exemple « prix au lancement = montant réservé, prononciation réservée au personnage, brouillon créé avant le personnage ». Il doit rougir sous M5 et sur la tête actuelle.
3. Relancer les mutations M1 à M5 : toutes doivent rougir.
