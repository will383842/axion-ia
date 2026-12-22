BON

Relecture de la PR #4553 (brouillon) au commit `fffa8928`, diff entier contre `origin/main` (11 fichiers, fusion sans conflit).

- Ajouté : texte de réinscription de `guide-ia-formulaire.ts` en « Axion-IA.com » (FR et EN). La règle du fichier impose une nouvelle version : v4 du 2026-12-22, archivée avec son empreinte ; v3 archivée intacte. Instantané et trois tests alignés.
- Sens et grammaire : bons partout, FR et EN cohérents. Aucun lien ni nom de PDF modifié, rien hors périmètre (blog, pied de page, carte, `_layout`). `guides-reseau.ts` et `consentements.ts` non touchés.
- Contrôles : Vitest ciblés 562 fichiers verts (1 ignoré), 12 224 tests ; tsc, eslint, prettier verts. La CI complète n'a pas tourné (brouillon).

À savoir, non bloquant :

- `questionnaires.ts` : cinq libellés de la v1 changent sur place, alors que son en-tête dit qu'une version publiée ne se modifie pas. Seule la marque change, identifiants intacts.
- Une personne désabonnée qui a déjà un jeton garde la version v3 en preuve, même si un nouvel e-mail affiche la v4 (comportement existant ; seule la marque diffère).
- À trancher par Will : « Axion-IA » seul reste dans `guides-reseau.ts:78` et dans la mention d'adresse personnelle (`guide-ia-formulaire.ts`, `TEXTE_MENTION.perso`, FR et EN).
