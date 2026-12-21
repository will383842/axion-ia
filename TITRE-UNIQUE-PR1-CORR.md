# PR-1 (#4309) : correction n°3, dernière (Tour, 21/12 03:25 UTC)

Branche feat/titre-unique-21-types (tête 97991eb9). UN commit, PR reste en brouillon. Tests CIBLÉS + `pnpm tsc --noEmit -p .`. Pas de --no-verify. Petit périmètre : ne touche rien d'autre.

1. shared/titre-unique.ts `choisirMetaTitre` : appliquer aussi le contrôle de doctrine (checkDoctrine ou équivalent déjà utilisé par B11 : mots forts, promesses) à chaque candidat. Quand un candidat (impose/brief/question) est rejeté, rendre le MOTIF (ex. `defauts: ["mot_cle_loin"]` ou `motifRejet`) et faire en sorte que B11 affiche ce vrai motif au lieu de « à rédiger ».
2. generators/v7-phase8-shared.ts l.393-405 : les `continue` restants (H1 ou metaTitle sans mot-clé, metaTitle < 15) ne doivent plus pouvoir mener au `throw` « aucun output valide » : même traitement que le point 2 de la correction n°2 (défauts dans issues, bestParsed calculé, nouvel essai seulement si iteration < MAX). Test AVEC primaryKeyword fourni : 3 essais sans le mot-clé → dernière sortie rendue, pas d'exception.
3. __tests__/titre-unique-correction-2.spec.ts : le test « fort/promesse » doit pouvoir rougir : un metaTitle de brief avec promesse (« garanti », « sans risque ») → source ≠ "brief" ET motif de doctrine présent. Ajouter un test du chemin metaTitreImpose (CSV) → porte → B11 ok.
4. content-publish-worker.ts:2033 et :2050 (`|| null`) : un test qui rougirait si on remettait `metaTitle` tel quel (metaTitle "" → écrit null).

À la fin : commentaire court sur #4309 (point → fichier → test, tsc 0, tests verts).
