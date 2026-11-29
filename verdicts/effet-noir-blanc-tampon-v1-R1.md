VERDICT OK sha=b4f585ac (R1) — 3 fichiers (+426, tous nouveaux : noir-blanc-tampon.ts, tampon-echec.tsx, noir-blanc-tampon.test.ts), vitest 23/23 verts, tsc sans erreur dans les fichiers touchés, aucune mutation lancée

Tête vérifiée : b4f585ac6145e834f9f971b27e9327b82593f54d (conforme).

## Périmètre

- `git diff --stat origin/master...` : 3 fichiers, uniquement des créations. Aucun fichier de `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`. Aucun secret.
- Cohérent avec le nom de branche. Pièce éteinte (`NOIR_BLANC_TAMPON_ACTIF = false`) et non inscrite au registre (test « la pièce n'est pas inscrite au registre »). Aucun test existant de master n'est modifié (aucune fiche fournie : rien à comparer sur un élargissement).
- Les imports (`habillage-commun/noir-blanc`, `petits-objets/{contrat,graine,progres,TraceSvg,zones,tons}`) existent tous sur master.

## Comportements et tests nommés

- Plage → tampon à +0,2 s, fin de plage, arrondi au millième : « 1 plage… », « 2 plages… sans dérive au millième ».
- 0 plage, entrées non finies, entrée non-tableau : « 0 plage → aucun tampon », « entrées non finies ignorées, jamais d'exception ».
- Liste fermée et figée, validation casse/espaces : « liste fermée et figée… », « les textes de la liste passent… », « texte hors liste → null… ».
- Frappe 1,4 → 1 en 3 images : « frappe : échelle 1,4 → 1 en 3 images, puis tenue ».
- Inclinaison ≤ 10°, déterministe : « inclinaison ≤ 10°, tirée de la graine ».
- Couleurs de la charte, sans filtre : « couleurs de la charte seulement, aucun filtre ni masque ».
- Pas de « Wasted » : test de rendu et garde statique.
- Placement centré hors ZONE_VISAGE et hors BANDE_SOUS_TITRES en 9:16 et 16:9, même taille physique : tests `placement`.
- Durées 1 s et 3 s, entrée invalide : testés.

## Limites de la vérification (à connaître)

- `pnpm install --frozen-lockfile` impossible (magasin pnpm en lecture seule) et `npm ci` échoue. Les tests et `tsc` ont été lancés avec le `node_modules` du dépôt axion-ia lié dans le clone du Studio, pas avec le lockfile du Studio. Résultat concluant (23/23), mais pas strictement identique à la CI du Studio.
- `tsc --noEmit -p .` complet : le filtre sur les deux fichiers source ne remonte aucune erreur. Le décompte global des erreurs n'a pas abouti dans le délai ; « aucune erreur neuve » n'est donc établi que pour les fichiers touchés, avec des dépendances de substitution.
- Le reste de la suite vitest du Studio n'a pas été lancé (seul le fichier touché l'a été).

REMARQUES NON BLOQUANTES :

- Aucune mutation testée. Trous probables : `Math.round(...*100)/100` dans `angleTampon` et le clamp ne sont éprouvés que par les bornes ; `cadreTamponEchec` n'est pas testé quand la zone libre est trop petite (branche `Math.max(hautLibre, ...)`).
- `tamponsDesPlages` ne teste pas une plage inversée (fin < début) ni de longueur < 2 : elle produit un tampon avec `finSec < debutSec`, et un tampon posé à +0,2 s peut dépasser la fin d'une plage plus courte que 0,2 s. Défaut sans effet tant que la pièce est éteinte et sans appelant ; à trancher avant l'allumage.
- Le test « sortie en 6 images » fige les indices 54-59, ce qui dépend de `phaseObjet` : fragile si ce module évolue.
- Les gardes statiques lisent le code source par regex (fragile aux reformatages).
