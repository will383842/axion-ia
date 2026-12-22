BON

PR #4556, commit 4960bbc5, diff entier contre `origin/claude/au6-commission-partners` (6 fichiers). Aucun défaut bloquant.

1. **Empreinte stable.** Même valeur avec CRLF, BOM, ordre des fichiers inversé, autre fuseau et autre langue. Un commentaire ou un espacement ne la change pas.
2. **Grille.** Contrôle vert : v5 = `pricing.ts`. v1 à v4 intactes ; de v4 à v5, seuls changent version, date, hash et `grilleVersionEvenement`.
3. **Devis limites (joués).** Ligne nulle : calculée à 0. Nulle, positive et négative, ou quantité négative : une ligne au total, à qualifier. Arrondi à -0 : pas pris pour un négatif ; à -1 centime : regroupé. Total négatif : rien ne part. Remise globale absente des lignes : refus sur la somme, comme avant (`Devis` n'a pas de champ remise).
4. **Périmètre.** `regles.ts`, contrat v3, migrations, CI, Dockerfile non touchés. `devis.emis` ne porte aucun montant : non concerné.
5. **Données personnelles.** Aucune : le journal ne cite que l'identifiant du devis, la ligne regroupée que le nombre de lignes.

Verts : partners 190 tests, partners-sync 240, `tsc` (tas de 12 Go comme en CI ; à 8 Go, mémoire épuisée), ESLint, Prettier, inertie, cliquet. Non joués : CI complète, intégration Postgres, E2E.

**Non bloquant**
- `version-des-regles.spec.ts:111` : l'empreinte couvre 42 déclarations, dont des aides sans règle (`instant`, `exige`). Renommer une variable, retoucher un libellé ou ôter `export` d'une fonction rougit et oblige à republier la grille. Prudent et annoncé par AU9, mais coûteux ; ignorer `export` serait simple.
- `producteurs/devis.ts:288` : `JOURNEES_PAR_DUREE` (durée vers journées) identifie le palier mais reste hors empreinte ; le modifier ne change pas la version. Trou déclaré par AU9 (« durées des offres »).
