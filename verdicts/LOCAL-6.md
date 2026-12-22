# LOCAL-6 : verdict

Branche `claude/local-souplesse-tests` (partie de `main`, #4406 déjà fusionnée), commit `b4182534`. Aucune PR ouverte.

- (b) « 1 300 000 habitants » contre 1 280 000 : refusé, test ajouté, vert d'emblée.
- (c) un second nombre en « points » à côté d'un taux en % : refusé, test ajouté, vert d'emblée.
- (h) « 4 000 créations d'entreprises ; 5 000 entreprises créées » : acceptait à tort. Le « 5 000 » était exempté, parce que « entreprises » est le mot-clé d'un autre indicateur. Corrigé dans `controle.ts` : un mot admis pour l'indicateur contrôlé compte comme son mot-clé (`motifListeBlanche`), et ne sert plus d'exemption dans `aUneAutreUnite`. Résultat : refus.
- Ajoutés, verts : virgule décimale, espace insécable dans « 1 280 000 », extrait sans point final.

`vitest run src/server/equipe/fiche-departement` : 347 verts. Hooks de commit passés, aucun contournement.
