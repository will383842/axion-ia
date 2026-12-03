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

`reprise_run_id` : les fiches déjà validées ou refusées ne sont pas repayées, et la dépense
des runs précédents reste comptée dans le plafond (90 $ au plus). Sans lui, le compteur
repart de zéro. `refaire=<slug>` recalcule une fiche.

## 3. Appliquer (la colonne `faq` doit être en ligne)

```bash
gh workflow run galerie-reecriture.yml -R will383842/axion-ia --ref main \
  -f etape=appliquer -f source_run_id=<run proposer> -f slugs=<3 slugs> \
  -f confirmation="APPLIQUER LES FICHES VALIDEES"
```

Sauvegarde FR + EN (serveur `/root/sauvegardes/galerie-g9-11/` et artefact 90 jours) avant la
première écriture. Contrôler les 3 fiches, puis relancer sans `slugs`.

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
