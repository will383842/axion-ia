# Parcours d'essai : attribution d'une demande par l'équipe

Pars de `origin/claude/appel-assemblage` (tête attendue `13a22474de`) ; si cette branche a disparu car fusionnée, pars de `origin/main`. Branche neuve : `claude/parcours-attribution-equipe`. PR vers `main` en BROUILLON, aucune fusion.

Pour lire et chercher : outils Read, Grep, Glob. Commandes Bash simples, une à la fois.

## À faire
Un nouveau parcours Playwright `tests/e2e/apporteurs-ui/31-attribution-par-l-equipe.spec.ts`, sur le modèle des parcours 27 et 29 et de leurs outils (`outillage/aides-demandes.ts`, `outillage/monde-demandes.ts`). Il pose des interrupteurs globaux : il doit prendre `prendreVerrouInterrupteurs` en premier dans `beforeAll` et le libérer en dernier, dans un `finally` de `afterAll`, exactement comme le 27.

Tout se fait par l'écran, comme un utilisateur :
- (a) une demande sans preneur est attribuée par l'équipe depuis la console, avec un motif : l'écran dit le résultat, la demande montre « Attribuée à un apporteur », l'espace de l'apporteur la montre ;
- (b) motif trop court : refus lisible, rien d'écrit ;
- (c) demande déjà suivie par un autre : refus lisible, rien d'écrit ;
- (d) propre entreprise de l'apporteur (même SIREN) : le comportement prévu par le code est visible, sans commission automatique ;
- (e) un rôle sans droit ne voit pas le geste ;
- (f) les cas (a) et (b) à 390 px de large, au clavier pour un des deux.

Ne modifie pas le code du produit. Si un défaut du produit apparaît, ne le contourne pas : écris le cas en `test.fixme` avec la raison et décris-le dans le verdict. N'étends les outils communs que par ajout. Le parcours doit durer moins de 3 minutes.

## Preuves
Joue le parcours sur le serveur construit avec base et Redis locaux (au moins 2 fois de suite, vert), puis les parcours 27 et 31 ensemble pour prouver qu'ils ne se gênent pas. Types, ESLint, Prettier sur les fichiers touchés. Dis franchement ce qui n'a pas pu être joué.

Livraison : PR en brouillon, puis branche `verdict/parcours-attribution` avec `VERDICT.md`. Aucun détail privé, dépôt public.
