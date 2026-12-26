# R39 · Import automatique des nouvelles images : allumer, rattraper, éteindre

Ce que ça fait : après une mise en ligne qui touche les images, crée en base les fiches des lots
qui n'y sont pas encore. Ne modifie ni ne supprime jamais une fiche existante. Au-delà de
40 créations, tout est refusé.

- Interrupteur : variable de dépôt GitHub `IMPORT_IMAGES_AUTO`. Absente (ou toute autre valeur) =
  éteint. `essai` = compte sans écrire. `actif` = essai, puis création. **ÉTEINT par défaut.**
- Workflow : `image-bank-import-auto.yml`, lancé par le job `import_images` de `deploy-coolify.yml`.

## Lancer à la main

`sha` : le commit que le site sert, en 40 caractères.

```bash
curl -sI https://axion-ia.com/fr | grep -i x-axion-build-sha
gh workflow run image-bank-import-auto.yml --ref main -f sha=<commit en ligne> -f mode=essai
gh workflow run image-bank-import-auto.yml --ref main -f sha=<commit en ligne> -f mode=reel
```

Lire dans l'essai la ligne `PLAN creations=… presentes=… cachees=… attente=… erreurs=…`.
Le mode `reel` écrit en production, même si la variable est absente.

## Allumer

1. Vérifier que les secrets `HETZNER_SSH_KEY` et `COOLIFY_APP_UUID` existent. `HETZNER_HOST` est facultatif : sans lui, l'adresse habituelle du serveur est utilisée.
2. Lancer un essai à la main et vérifier le nombre annoncé.
3. Créer la variable avec la valeur `essai`. Vérifier le compte au prochain lot d'images.
4. Passer la variable à `actif`, **puis lancer une fois à la main en `mode=reel`**.

Le point 4 compte : changer la variable ne lance rien. Les images vues pendant l'essai ne sont
créées qu'au prochain lot d'images, ou par ce lancement à la main.

## Rattraper un import manqué

Un import manqué **n'est pas rejoué tout seul** : une mise en ligne sans image ne relance rien.
Cela arrive quand :

- l'import a échoué (issue `import-images-alerte` et message Telegram) ;
- le lancement a échoué (issue « Import des nouvelles images non lancé ») ;
- Coolify a dépassé l'attente de 25 minutes, même s'il a fini ensuite : le job est alors sauté,
  **sans alerte de l'import**.

Rien n'est perdu : chaque import compare toutes les fiches à la base, donc le prochain lot
d'images rattrape le retard. Pour ne pas attendre, corriger la cause, puis lancer à la main en
`essai` et en `reel`. Relancer ne crée jamais de doublon.

## Lire une alerte

| Étape rouge                               | Que faire                                                                                                                            |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Le commit est sur main et la prod le sert | Attendre la fin de la mise en ligne, relancer avec le commit en ligne                                                                |
| Essai à blanc                             | Rien n'est écrit. Corriger la fiche citée. Plus de 40 images : semis à la main (`image-bank-seed.yml`, portée `nouvelles-seulement`) |
| Import réel                               | Une partie des fiches peut être créée. Relancer : seules les manquantes le seront                                                    |
| Signaler les fiches en attente            | Les autres fiches sont créées. Ajouter les fichiers cités (`.webp`, `-thumb.webp`, `.avif`) dans `public/images`, mettre en ligne    |

## Éteindre

Supprimer la variable `IMPORT_IMAGES_AUTO`. Les fiches déjà créées restent.
