# Deux retouches sur des PR existantes (tu es autorisé à pousser sur leurs branches)

1. **#4218** (`fix(apporteurs): restes R1 à R3`) est en conflit : sa base #4205 a été fusionnée (squash). Rebase la branche sur `origin/main` (`git rebase --onto origin/main 785cb66bab <branche>` puis résous), garde exactement les 4 fichiers de la PR, rejoue tsc + eslint + les tests cités dans `git show origin/verdict/relecture-4218-4219:VERDICT.md`, puis `git push --force-with-lease`. N'ajoute rien d'autre.
2. **#4219** (page provisoire enrichie) : lis les réserves 2 et 3 du même verdict et `docs/charte/CHARTE-AXION-IA-COM.md`.
   - Bouton principal « Écrire à {prénom} » de la page provisoire : en orange brique (variante ou classe déjà existante de la charte, pas de nouvelle couleur en dur), seulement dans `ProfilProvisoire.tsx` (ne change pas `Cta` pour tout le site).
   - Les trois étapes numérotées : en colonne (une étape par ligne, galet à gauche, texte sur une ligne) pour qu'elles ne s'écrasent pas sur 3-4 lignes ; même rendu à 390 et 1280 px.
   - Aucun JavaScript client, aucune image, rien sur la personne. Mets à jour le test. Refais les captures 390 et 1280 px et pousse-les sur la branche `verdict/retouches-4219` dans `captures/`.
Verdict dans `VERDICT.md` sur `verdict/retouches-4219` : `FAIT — #4218 tête X, #4219 tête Y` + ce qui a été joué.
