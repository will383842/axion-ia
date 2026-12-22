# Chaîne de réécriture des fiches de la galerie

Code : `scripts/image-bank/reecriture/`. Règles : `src/server/image-bank/reecriture/`.
Workflow : `.github/workflows/galerie-reecriture.yml` (lancement manuel seulement, depuis `main`).

## Deux niveaux de défaut

**Bloquant** (la fiche est refusée) : prix ou promesse de résultat, information inventée,
texte infidèle à l'image, Grenoble hors de sa fiche, mention « générée par IA », faux
collaborateurs et autres termes interdits, texte copié d'une fiche à l'autre, structure
invalide (JSON, champs obligatoires, longueurs, liens hors liste), phrase de plus de 30 mots.

**Avertissement** (signalé sans refuser) : phrase de 21 à 30 mots, mot approximatif pour un
élément visible, tournure, répétition légère, style, ouverture proche de la formule du pilote,
désaccord de style entre contrôleurs.

- Les contrôleurs et le pilote classent chaque reproche (`bloquant`). Non classé = bloquant.
  Les critères 1 à 7 et 10 restent bloquants quel que soit l'avis.
- Le rédacteur reçoit aussi les avertissements et les corrige tant qu'il reste des tours.
  Au 3e tour (ou chez l'arbitre), une fiche sans défaut bloquant est `validee`.
- Un reproche sans preuve reste à prouver : bloquant, il part à l'arbitre.
- Les avertissements restants sont listés dans `tableau.md` et `apercu.md`.

## 1. Calibration (L0, 10 fiches, aucune écriture en base)

```bash
gh workflow run galerie-reecriture.yml -R will383842/axion-ia --ref main \
  -f etape=proposer -f lots=L0
```

La chaîne s'arrête après ces 10 fiches. Artefact `galerie-g9-11-propositions` :
`apercu.md` (avant / après), `tableau-g9-11.json`, `fiches-validees.json`,
`unicite-avant.json`, `unicite-apres.json`, `depense.json`.

## 2. Les autres lots, après accord

```bash
gh workflow run galerie-reecriture.yml -R will383842/axion-ia --ref main \
  -f etape=proposer -f lots=tous -f reprise_run_id=<run L0>
```

`reprise_run_id` : les fiches déjà validées ou refusées ne sont pas repayées.
`refaire=<slug>` recalcule une fiche. Le plafond (90 $ au plus) est cumulé sur tous les
runs, avec ou sans reprise (artefacts `galerie-g9-11-depense`, 90 jours). Chaque run reporte
le cumul des précédents, dans son artefact et en annotation (utilisée si l'artefact a expiré) ;
si aucune des deux ne donne une dépense passée, le run est refusé. Ne relancez pas un run :
lancez-en un nouveau.

## 3. Appliquer (la colonne `faq` doit être en ligne)

```bash
gh workflow run galerie-reecriture.yml -R will383842/axion-ia --ref main \
  -f etape=appliquer -f source_run_id=<run proposer> -f slugs=<3 slugs> \
  -f confirmation="APPLIQUER LES FICHES VALIDEES"
```

Sauvegarde complète FR + EN sur le serveur seulement (`/root/sauvegardes/galerie-g9-11/`,
droits 600, avec le journal), relue avant la première écriture. L'artefact (90 jours) ne porte
que les valeurs avant des lignes FR publiées visées. Contrôler les 3 fiches, puis relancer sans `slugs`.

Seules les fiches validées sont publiées. Une fiche refusée, ou écartée par le dernier
contrôle, est annoncée et ne retient aucune autre ; l'étape s'arrête s'il n'en reste aucune.

La colonne `faq` reçoit `[{ "question": "…", "reponse": "…" }]` : la page doit lire ce format.

## 4. Rétablir, vérifier

```bash
gh workflow run galerie-reecriture.yml -R will383842/axion-ia --ref main \
  -f etape=retablir -f source_run_id=<run appliquer> -f confirmation="RETABLIR LA SAUVEGARDE"
gh workflow run galerie-reecriture.yml -R will383842/axion-ia --ref main -f etape=verifier
```

## Secrets

- `ANTHROPIC_API_KEY_COMPTE_B`, repli `ANTHROPIC_API_KEY_COMPTE_A` (compte à sec) : proposer.
- `HETZNER_SSH_KEY`, `COOLIFY_APP_UUID`, `HETZNER_HOST` (adresse du serveur) : appliquer, retablir.

## Reprise des anciennes fiches (2026-12-22)

`propositions-essai/fiches-validees.json` reste la source des textes. Pour les reporter en base sans
cette chaîne, la portée `maj-textes-lots` de `image-bank-seed.yml` lit aussi
`private/image-bank/anciennes-fiches.json` (images cachées exclues), que l'image Docker embarque :
**mettre en ligne avant de lancer**, sinon le passage est refusé.

Les 14 fiches du fondateur y sont aussi. Leurs textes viennent de `williams/fiches.json` (7 scènes) et
de `williams/portraits.json` (7 portraits). Les textes en base des portraits n'ont jamais été dans le
dépôt : la portée les saute et les liste « retouchés à la main ».

Après tout changement de texte :

```bash
node scripts/image-bank/anciennes-fiches.cjs
node scripts/image-bank/anciens-textes.cjs
```
