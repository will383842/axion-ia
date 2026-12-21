# VERDICT CARTE-1 : les personnes sur la carte

PR : #4374 (brouillon), branche `claude/carte-personnes`, commits a3157197 et ed08a10e.

## Fait

- Noyau partagé points + petites fiches + siège (`NoyauCarte.tsx`), utilisé par `CarteHub` et par `usage="collaborateurs"` de `CarteFranceUnique` (appels des 5 pages inchangés, sauf `miniFiches` lu via `equipe.mini_fiche_carte`).
- Un point par personne (même `preparerCarte` que le hub : groupes, `estPlacable`, outre-mer), plus le siège ; plus aucun rond régional.
- Survol, focus clavier et premier appui tactile (radio `.tact-r`) ouvrent la fiche (photo ou avatar, nom, rôle « Collaborateur/Collaboratrice », ville, lien). Aucun « apporteur » dans le rendu.
- Siège : fiche sur le hub et les autres cartes, légende au symbole plein, un seul point si le responsable est aussi placé.
- Feuille `.cpers` (jetons, aucun hex), une fois par page ; marques et avatars en ligne (aucun sprite requis). Fiche tenue dans le cadre de la carte par calcul CSS.
- Provisoires : `provisoire: true` posé d'après la liste des provisoires, exclues de l'`ItemList` ; `/fr/equipe` n'émet plus qu'un `ItemList` ; clés `provisoires-carte` v2, `carte-collaborateurs` v3, `equipe-accueil` v4. Rien allumé.
- Corrections de relecture : classes `cpers` / `cpers-om` séparées, ancres des liens « +N », marque `provisoire` sans date de fin.

## Preuves

- Vitest : `src/components/equipe`, `carte-france`, `src/lib/equipe` (159 fichiers, 1898 tests) ; pages touchées (32 fichiers, 331 tests) ; `tests/unit/ci` et `src/server/ops` (258 fichiers, 2336 tests) : tout vert. Nouveaux tests : `carte-personnes.spec.tsx`, ajout dans `carte-source.spec.ts`.
- `tsc --noEmit` : OK. Prettier, ESLint, anti-hex, radius : OK via le hook de commit (sans contournement).
- Rendu réel : carte rendue en HTML statique avec fiches FICTIVES (Lille, Brest, Nice, Strasbourg, Perpignan, Paris, siège), ouverte dans Chromium à 1440 px, 390 px et 390 px tactile : survol, focus clavier, appui tactile, lien de chaque fiche ; aucune fiche coupée (dans l'écran et dans la carte), aucun défilement horizontal.

## Réserves

- `pnpm pre-pr` NON lancé (mémoire du bac à sable) ; la CI fait foi.
- Le rendu Chromium utilise un habillage minimal du cadre (pas la feuille Tailwind ni la vraie page) : la mise en page réelle des 5 pages n'a pas été vue.
- Le clic ne navigue pas dans le test (liens relatifs d'un fichier statique) : seul le `href` a été vérifié.
- Avec le tactile, une fiche ouverte reste ouverte jusqu'à un autre appui sur un point (comportement du hub, sans JavaScript) et peut en recouvrir un voisin.
- La photo de la fiche fermée est évitée (`display:none`), mais non mesurée en réseau.
- Les points du hub passent à 26/22 px ; l'aspect du hub en vrai n'a pas été revu à l'œil.
- Le « Siège » est affiché au centre de Grenoble : une personne de Grenoble le recouvre en partie (comme sur le hub avant).
