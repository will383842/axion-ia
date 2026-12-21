# Verdict LOCAL-3 : affichage de la fiche locale

Branche de travail : `claude/local-affichage` (partie de `claude/local-socle`). Pas de PR ouverte.

## Fait

- 3.1 `src/lib/equipe/fiche-departement-lecture.ts` : lecture serveur, exige l'interrupteur d'affichage ; éteint, panne, base `stub.invalid`, fiche absente/brouillon/archivée/illisible, code invalide = `null`. Ne lève jamais.
- 3.2 `src/components/equipe/fiche-departement/FicheDepartement.tsx` : composant serveur, sans `"use client"`. `FicheDepartement` (chiffres avec année et source cliquable, secteurs, métiers, villes liées si `isVilleIndexable`, « Nous intervenons partout en France. ») et `FicheDepartementResume` (2 à 3 secteurs + lien vers le département, aucun chiffre).
- 3.3 Page du département : 3 lignes ajoutées (lecture dans le `Promise.all` existant, composant entre `dep-liste` et la nav).
- 3.4 Page finale `[slug]` (branche `membre`) : section après `ProfilCollaborateur`, import paresseux, `ProfilCollaborateur` non touché.
- Aucune migration, aucun appel d'API, aucun interrupteur allumé, aucun JS client ajouté.

## Tests lancés (résultats réels)

- Vitest ciblé : `fiche-departement.spec.tsx` + `fiche-departement-lecture.spec.ts` = 10/10. Chaque chiffre a année + lien https `noopener` ; aucun mot interdit (apporteur, provisoire, « Axion-IA » seul) ; résumé sans chiffre ni source ; absence de `use client`/hooks.
- Vitest `src/components/equipe`, `src/app/[locale]/equipe/[slug]` et les specs liées aux deux pages : tout vert (60/60 sur le dossier `[slug]` après passage de l'import en paresseux ; un premier import statique avait cassé 2 suites, corrigé).
- Prettier, ESLint : propres. `tsc --noEmit` (13 Go) : aucune erreur. Hooks de commit (anti-SIREN, anti-hex, use-client, radius, typecheck) passés.
- Chromium, fiche fictive : 1440 px et 390 px, `scrollWidth == innerWidth` (aucun défilement horizontal). Captures : `verdict/local-3-1440.png`, `verdict/local-3-390.png` (polices de repli : les webfonts ne sont pas chargées dans ce montage statique).

## Pas fait / incertain

- « Sans fiche, HTML identique » : garanti par construction (`null` = rien rendu) et par le test de lecture, pas par une comparaison HTML de la page complète.
- First Load JS non mesuré (pas de `next build` ici) ; attendu 0 de différence : composant serveur, import paresseux côté page finale.
- Capture faite sur un montage statique (CSS Tailwind compilé du dépôt), pas sur la vraie page ni avec les polices de la charte.
- Les pages partagées bougeront avec la carte (CARTE-2) : conflits possibles mineurs, ajouts courts et isolés pour les limiter.
- Aucun test de page complète avec fiche + interrupteur allumé (rendu des deux pages async non couvert).
