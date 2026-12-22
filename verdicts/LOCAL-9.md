# LOCAL-9 — NON FAIT (essai rouge non obtenu)
Commit des tests : b05956bae4 sur claude/local-souplesse-tests (poussé une fois, tests seuls, controle.ts intact).
Tests ajoutés : 2 refus (chiffre contrôlé = 95 000 pour creations_entreprises ; 120 000 pour offres_emploi), motif chiffre_* vérifié.
Essai rouge : avec controle.ts d'avant 6d93e3883a (et d'avant b4182534c3), ces 2 refus restent VERTS : l'ancien filtre refusait déjà, il ne les fait pas rougir. Seuls les tests « accepté » rougissent.
Ces 2 cas gardent donc le correctif contre une régression vers l'acceptation, mais ne reproduisent pas le défaut d'origine.
Tests : 353 verts (7 fichiers fiche-departement), hooks de commit passés (typecheck relancé avec plus de mémoire après un abandon mémoire).
