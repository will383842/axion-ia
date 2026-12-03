# Chaîne de réécriture des fiches de la galerie

Code : `scripts/image-bank/reecriture/`. Règles : `src/server/image-bank/reecriture/`.
Workflow : `.github/workflows/galerie-reecriture.yml` (lancement manuel seulement, depuis `main`).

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
