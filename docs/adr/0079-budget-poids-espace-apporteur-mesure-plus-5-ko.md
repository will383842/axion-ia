# ADR 0079 — Espace apporteur : plafond de poids par page = poids mesuré + 5 Ko

- Statut : accepté (décision du propriétaire, 04/12/2026 ; mise en œuvre 05/12/2026)
- Remplace, **pour les pages `/apporteur…` seulement**, la cible de 75 Ko gz de First Load JS par route (AGENTS.md).

## Contexte

Les pages de l'espace apporteur sont derrière un lien secret, `noindex`, hors des 15 pages stratégiques. La cible de 75 Ko n'y a jamais été tenable : le shell partagé pèse à lui seul plus (cf. dette ouverte AGENTS.md) et aucune gate ne mesurait le First Load par route. Le seul contrôle était la somme « Routes /apporteur/dossier » (51 KB, `size-limit`), qui somme les chunks de page sans voir le shell ni une page en particulier.

## Décision

Chaque page `/apporteur…` a un plafond = **poids réellement mesuré + 5 Ko** (First Load JS gzippé : page + layouts + racine, dédupliqués, gzip 9, via `scripts/ci/mesure-poids-routes.mjs`). Les plafonds sont dans `scripts/ci/plafonds-poids-apporteur.json`.

Mesure du 05/12/2026 : **132,7 Ko** pour les 16 pages (toutes 100 % serveur, mêmes 4 chunks partagés) → plafond **137,7 Ko** chacune.

Vérification : `pnpm bundle:apporteur` (`scripts/ci/verifie-plafonds-apporteur.mjs`), étape bloquante du job Gate B de `ci.yml`, juste après « Poids du bundle », sur le `.next` déjà construit (aucun build en plus). Elle échoue si une page dépasse son plafond, si une page n'a pas de plafond, ou si rien n'est mesuré.

## Cliquet

Un plafond ne monte que par un ADR. Une nouvelle page apporteur doit ajouter sa ligne (mesure + 5 Ko). Aucun contrôle existant n'est relâché : la clé `size-limit` de `package.json` (dont le bucket « Routes /apporteur/dossier ») et `bundle:check` sont inchangés.

## Limite

La mesure vient d'un build `--experimental-build-mode compile` ; la gate lit un build complet. Les 5 Ko absorbent l'écart éventuel ; s'il le dépassait, recaler par ADR après mesure, pas à l'œil.
