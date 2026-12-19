# Outil de recette globale 2027 (étapes 1 à 3 du plan)

Outil **hors CI** (aucun workflow, aucun `package.json` touché) : il ne s'allume que si on le lance. Il n'écrit que dans son dossier de sortie.

```bash
node scripts/recette-2027/recette.mjs --base https://… [options]
```

| Option                                                                                                                                                                                    | Effet                                                                                                                               |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `--base URL`                                                                                                                                                                              | site à contrôler (défaut `http://localhost:3000`)                                                                                   |
| `--apercu`                                                                                                                                                                                | ouvre chaque page en **aperçu** (draftMode, `/api/refonte/apercu?on=1`) ; sans lui, le site public                                  |
| `--routes /fr,/fr/contact` ou `--routes-file f.txt`                                                                                                                                       | liste explicite (une route par ligne, `#` = commentaire)                                                                            |
| `--refaites`                                                                                                                                                                              | restreint aux familles à `"nouvelle"` dans `src/lib/refonte/pages.ts` (header/footer exclus) ; si aucune, toutes les routes réelles |
| `--largeurs 390,1440`, `--sans-appareils`, `--sans-axe`, `--sans-liens`, `--locale fr`, `--racine DOSSIER` (dépôt lu pour l'inventaire), `--concurrence N`, `--limite N`, `--out DOSSIER` | réglages                                                                                                                            |

**Inventaire (étape 1)** : sans `--routes`, routes statiques réelles de `src/app/[locale]` (hors console admin, segments dynamiques, `design`), plus les familles lues dans `pages.ts`. Les pages dynamiques (blog, implantations…) se passent en `--routes-file`.

**Aperçu** : variable `RECETTE_STORAGE_STATE` (état Playwright d'une session admin) ou `RECETTE_ADMIN_EMAIL` + `RECETTE_ADMIN_PASSWORD` (+ `ADMIN_URL_PREFIX`) pour une connexion sans 2FA. L'outil refuse de continuer si le cookie d'aperçu n'est pas posé. Navigateur imposé : `RECETTE_CHROMIUM=/chemin/chrome`.

**Contrôles** : 9 largeurs (320 à 1440) + iPhone SE + Galaxy S (échelle plafonnée à 2) ; débordement horizontal, texte < 16 px (≤ 480 px), images déformées (`object-fit: fill`), liens internes en 404 (un contrôle par URL), erreurs console, axe WCAG 2.x A/AA (390 et 1440), un seul H1, title/description, JSON-LD présent et valide. Captures pleine page (JPEG, tronquées à 16 000 px, signalé par `captureTronquee`).

**Sortie** (`--out`, défaut `recette-2027-sortie/<date>/`) : `planche.html` (téléphone 390 et ordinateur 1440 côte à côte, page par page, autres largeurs repliées), `rapport.json`, `captures/`. Code de sortie 1 s'il y a des défauts.

**Non couvert** (étapes 3 en partie, 4, 5, 6) : poids et Core Web Vitals, formulaires, lecture des textes, parcours, vrais appareils.
