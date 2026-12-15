# Diag lot0

## git ls-remote origin feat/images-systeme-lot0
```
99dd0bb43d3038bc1dd97f9d5291c30a9c9fa384	refs/heads/feat/images-systeme-lot0
```

## Fichiers src/lib/images/
```
src/lib/images/__tests__/aide.ts
src/lib/images/__tests__/aucun-tiers.spec.ts
src/lib/images/__tests__/bundle.spec.ts
src/lib/images/__tests__/contraste.spec.ts
src/lib/images/__tests__/flex-seulement.spec.ts
src/lib/images/__tests__/logo.spec.ts
src/lib/images/__tests__/marque.spec.ts
src/lib/images/__tests__/mots-interdits.spec.ts
src/lib/images/__tests__/pas-texte-seul.spec.ts
src/lib/images/__tests__/polices.spec.ts
src/lib/images/__tests__/prix-chiffres.spec.ts
src/lib/images/__tests__/rendu.spec.ts
src/lib/images/__tests__/url-cache.spec.ts
src/lib/images/cache.ts
src/lib/images/charte.ts
src/lib/images/contraste.ts
src/lib/images/fixtures.ts
src/lib/images/formats.ts
src/lib/images/index.ts
src/lib/images/logo.ts
src/lib/images/photos.ts
src/lib/images/polices.ts
src/lib/images/regles.ts
src/lib/images/roles/article.tsx
src/lib/images/roles/citation.tsx
src/lib/images/roles/collaborateur.tsx
src/lib/images/roles/commun.tsx
src/lib/images/roles/donnees.tsx
src/lib/images/roles/evenement.tsx
src/lib/images/roles/fondateur.tsx
src/lib/images/roles/hub-equipe.tsx
src/lib/images/roles/index.ts
src/lib/images/roles/marque.tsx
src/lib/images/roles/offre.tsx
src/lib/images/roles/rejoindre.tsx
src/lib/images/roles/service.tsx
src/lib/images/roles/ville.tsx
src/lib/images/socle/Arches.tsx
src/lib/images/socle/Cachet.tsx
src/lib/images/socle/Cadre.tsx
src/lib/images/socle/CarteInclinee.tsx
src/lib/images/socle/Motif.tsx
src/lib/images/socle/Pastille.tsx
src/lib/images/socle/Photo.tsx
src/lib/images/socle/SouligneMain.tsx
src/lib/images/socle/TamponLieu.tsx
src/lib/images/socle/TitreAccent.tsx
src/lib/images/socle/TrameFrance.tsx
src/lib/images/socle/index.ts
src/lib/images/socle/style.ts
src/lib/images/url.ts
```

## git log -5
```
99dd0bb43 feat(images): lot 0 du système d'images publiques unique (module, tests, planche)
85d7fa0b6 fix(equipe): plan des pages avec les fiches publiées, pied de page sans apporteur (#3720)
b45c38780 feat(equipe): fiche collaborateur sans intitulé libre, mention « depuis <mois année> » (#3713)
af7487393 feat(console): e-mails envoyés sur la fiche apporteur (#3710)
d71deb04d fix(console): « Commandes » rangée avec les outils épinglés, fin du groupe à part (#3718)
```

## Résultat de l'étape 2 : BLOQUÉE (aucun changement fait sur feat/images-systeme-lot0)

1. `git worktree add /tmp/lot0 origin/feat/images-systeme-lot0` (sandbox, puis hors sandbox) :
   `fatal: could not create directory of '/home/runner/work/axion-ia/axion-ia/.git/worktrees/lot0': Read-only file system`
2. Repli, `git switch -C feat/images-systeme-lot0 origin/feat/images-systeme-lot0` dans le dépôt principal :
   `error: unable to unlink old 'package.json': Device or resource busy`
   `fatal: cannot create directory at 'scripts/images': Read-only file system`
   Le checkout a échoué à mi-parcours ; l'arbre a été restauré (`git checkout -- .`), branche restée `chore/diag-lot0`.
3. Plaquette lue (`git show origin/docs/plaquette-images-reference:docs/images/plaquette-identite-visuelle.html`, 16931 octets) : lecture OK.

Conséquence : les gabarits de `src/lib/images/` n'ont pas été alignés, rien n'a été poussé sur `feat/images-systeme-lot0` (reste à 99dd0bb43).
Il faut un environnement où `.git/worktrees` et `scripts/` sont inscriptibles. Aucune différence de `pnpm-lock.yaml` constatée (checkout interrompu).
